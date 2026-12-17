import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { env } from "../config/env.js";
import { AppError } from "./AppError.js";

function encryptionKey(): Buffer {
  if (!env.MFA_ENCRYPTION_KEY) {
    throw new AppError(503, "MFA_NOT_CONFIGURED", "MFA_ENCRYPTION_KEY must be configured before setting up MFA.");
  }
  return Buffer.from(env.MFA_ENCRYPTION_KEY, "hex");
}

export function encryptMfaSecret(secret: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [iv, tag, ciphertext].map((part) => part.toString("base64url")).join(".");
}

export function decryptMfaSecret(encrypted: string): string {
  const parts = encrypted.split(".");
  if (parts.length !== 3) throw new AppError(500, "MFA_SECRET_INVALID", "Stored MFA data is invalid.");
  const [encodedIv, encodedTag, encodedCiphertext] = parts;
  if (!encodedIv || !encodedTag || !encodedCiphertext) {
    throw new AppError(500, "MFA_SECRET_INVALID", "Stored MFA data is invalid.");
  }
  try {
    const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(encodedIv, "base64url"));
    decipher.setAuthTag(Buffer.from(encodedTag, "base64url"));
    return Buffer.concat([
      decipher.update(Buffer.from(encodedCiphertext, "base64url")),
      decipher.final(),
    ]).toString("utf8");
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError(500, "MFA_SECRET_INVALID", "Stored MFA data could not be decrypted.");
  }
}
