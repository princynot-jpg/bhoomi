import bcrypt from "bcryptjs";
import { z } from "zod";
import { connectDatabase, disconnectDatabase } from "../config/db.js";
import { env } from "../config/env.js";
import { User } from "../modules/users/user.model.js";

class ProvisioningError extends Error {}

const configSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.email().max(254).transform((email) => email.toLowerCase()),
  password: z.preprocess(
    (value) => value === "" ? undefined : value,
    z.string().min(12).max(128).optional(),
  ),
});

async function createFirstAdmin(): Promise<void> {
  const parsed = configSchema.safeParse({
    name: process.env.BOOTSTRAP_ADMIN_NAME,
    email: process.env.BOOTSTRAP_ADMIN_EMAIL,
    password: process.env.BOOTSTRAP_ADMIN_PASSWORD,
  });
  if (!parsed.success) {
    throw new ProvisioningError(
      "Set a valid BOOTSTRAP_ADMIN_NAME and BOOTSTRAP_ADMIN_EMAIL; when creating a new account, also set a password of at least 12 characters.",
    );
  }

  await connectDatabase();

  try {
    if (await User.exists({ role: "ADMIN", isDeleted: false })) {
      throw new ProvisioningError("An administrator already exists; first-admin provisioning is disabled.");
    }

    const existingUser = await User.findOne({ email: parsed.data.email });
    if (existingUser?.isDeleted) {
      throw new ProvisioningError("That email belongs to a deleted account; use a different email.");
    }

    if (existingUser) {
      existingUser.role = "ADMIN";
      existingUser.verificationStatus = "verified";
      existingUser.verificationReviewedAt = new Date();
      existingUser.verificationReviewedBy = null;
      existingUser.isActive = true;
      await existingUser.save();
      console.log(`Promoted the existing account ${existingUser.email} to administrator.`);
      return;
    }

    if (!parsed.data.password) {
      throw new ProvisioningError(
        "Set BOOTSTRAP_ADMIN_PASSWORD in backend/.env to create a new account.",
      );
    }

    await User.create({
      name: parsed.data.name,
      email: parsed.data.email,
      passwordHash: await bcrypt.hash(parsed.data.password, env.BCRYPT_ROUNDS),
      role: "ADMIN",
      verificationStatus: "verified",
      verificationReviewedAt: new Date(),
      verificationReviewedBy: null,
      isActive: true,
    });
    console.log(`Created the first administrator account ${parsed.data.email}.`);
  } finally {
    await disconnectDatabase();
  }
}

void createFirstAdmin().catch((error: unknown) => {
  if (error instanceof ProvisioningError) {
    console.error(error.message);
  } else {
    console.error("Administrator provisioning failed. Check database connectivity and server logs.");
  }
  process.exitCode = 1;
});
