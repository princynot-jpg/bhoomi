import { describe, expect, it } from "vitest";
import { decryptMfaSecret, encryptMfaSecret } from "../src/utils/mfaEncryption.js";
import { loginSchema } from "../src/modules/auth/auth.schemas.js";

describe("authenticator MFA", () => {
  it("encrypts TOTP seeds and detects tampering", () => {
    const secret = "JBSWY3DPEHPK3PXP";
    const encrypted = encryptMfaSecret(secret);
    const [iv, tag, ciphertext] = encrypted.split(".");
    if (!iv || !tag || !ciphertext) throw new Error("Encrypted test value has an invalid shape.");

    expect(encrypted).not.toContain(secret);
    expect(decryptMfaSecret(encrypted)).toBe(secret);
    const changedTag = `${tag.startsWith("A") ? "B" : "A"}${tag.slice(1)}`;
    expect(() => decryptMfaSecret(`${iv}.${changedTag}.${ciphertext}`)).toThrow("could not be decrypted");
  });

  it("accepts only six-digit optional login codes", () => {
    const credentials = { email: "officer@example.gov.in", password: "example-password" };
    expect(loginSchema.safeParse(credentials).success).toBe(true);
    expect(loginSchema.safeParse({ ...credentials, mfaCode: "123456" }).success).toBe(true);
    expect(loginSchema.safeParse({ ...credentials, mfaCode: "12345x" }).success).toBe(false);
  });
});
