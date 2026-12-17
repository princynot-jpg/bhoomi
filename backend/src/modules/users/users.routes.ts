import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { Types } from "mongoose";
import { generateSecret, generateURI, verify } from "otplib";
import { z } from "zod";
import { requireAuth } from "../../middleware/requireAuth.js";
import { roleGuard } from "../../middleware/roleGuard.js";
import { validateBody } from "../../middleware/validate.js";
import { AppError } from "../../utils/AppError.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { User } from "./user.model.js";
import { decryptMfaSecret, encryptMfaSecret } from "../../utils/mfaEncryption.js";

const usersRouter = Router();
const profileSchema = z.object({
  name: z.string().trim().min(2).max(120),
  position: z.string().trim().max(160),
  state: z.string().trim().min(1).max(100),
  district: z.string().trim().min(1).max(100),
  avatarDataUrl: z.union([
    z.string()
      .max(50_000)
      .regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/, "Upload a valid profile image."),
    z.null(),
  ]),
}).strict();
const verificationDecisionSchema = z.object({
  decision: z.enum(["verified", "rejected"]),
}).strict();
const mfaCodeSchema = z.object({ code: z.string().regex(/^\d{6}$/) }).strict();
const mfaVerificationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
});

function assertPrivilegedMfaAccount(request: import("express").Request) {
  const user = request.user;
  if (!user) throw new AppError(401, "TOKEN_INVALID", "A valid access token is required.");
  if (user.role !== "ADMIN" && user.role !== "CENTRAL") {
    throw new AppError(403, "FORBIDDEN", "Authenticator MFA is currently required only for privileged accounts.");
  }
}

usersRouter.get(
  "/me",
  requireAuth,
  asyncHandler(async (request, response) => {
    const user = await User.findById(request.user?.id);
    if (!user) throw new AppError(404, "NOT_FOUND", "User profile was not found.");
    response.json({ success: true, data: { user } });
  }),
);

usersRouter.patch(
  "/me",
  requireAuth,
  validateBody(profileSchema),
  asyncHandler(async (request, response) => {
    const user = await User.findByIdAndUpdate(
      request.user?.id,
      { $set: request.body },
      { new: true, runValidators: true },
    );
    if (!user) throw new AppError(404, "NOT_FOUND", "User profile was not found.");
    response.json({ success: true, data: { user } });
  }),
);

usersRouter.post(
  "/me/mfa/setup",
  requireAuth,
  asyncHandler(async (request, response) => {
    assertPrivilegedMfaAccount(request);
    const user = await User.findById(request.user?.id).select("+pendingMfaSecretEncrypted");
    if (!user) throw new AppError(404, "NOT_FOUND", "User profile was not found.");
    if (user.mfaEnabled) throw new AppError(409, "MFA_ALREADY_ENABLED", "Authenticator MFA is already enabled.");

    const secret = generateSecret();
    user.pendingMfaSecretEncrypted = encryptMfaSecret(secret);
    await user.save();
    const otpauthUri = await generateURI({
      issuer: "Bhoomi Setu",
      label: user.email,
      secret,
    });
    response.json({ success: true, data: { secret, otpauthUri } });
  }),
);

usersRouter.post(
  "/me/mfa/enable",
  requireAuth,
  mfaVerificationLimiter,
  validateBody(mfaCodeSchema),
  asyncHandler(async (request, response) => {
    assertPrivilegedMfaAccount(request);
    const user = await User.findById(request.user?.id).select("+pendingMfaSecretEncrypted");
    if (!user) throw new AppError(404, "NOT_FOUND", "User profile was not found.");
    if (user.mfaEnabled) throw new AppError(409, "MFA_ALREADY_ENABLED", "Authenticator MFA is already enabled.");
    if (!user.pendingMfaSecretEncrypted) {
      throw new AppError(409, "MFA_SETUP_REQUIRED", "Start MFA setup before verifying an authenticator code.");
    }

    const secret = decryptMfaSecret(user.pendingMfaSecretEncrypted);
    if (!(await verify({ secret, token: request.body.code })).valid) {
      throw new AppError(400, "MFA_INVALID", "The authenticator code is invalid.");
    }
    user.mfaSecretEncrypted = user.pendingMfaSecretEncrypted;
    user.set("pendingMfaSecretEncrypted", undefined);
    user.mfaEnabled = true;
    user.mfaEnabledAt = new Date();
    await user.save();
    response.json({ success: true, data: { mfaEnabled: true } });
  }),
);

usersRouter.post(
  "/me/mfa/disable",
  requireAuth,
  mfaVerificationLimiter,
  validateBody(mfaCodeSchema),
  asyncHandler(async (request, response) => {
    assertPrivilegedMfaAccount(request);
    const user = await User.findById(request.user?.id).select("+mfaSecretEncrypted +pendingMfaSecretEncrypted");
    if (!user) throw new AppError(404, "NOT_FOUND", "User profile was not found.");
    if (!user.mfaEnabled || !user.mfaSecretEncrypted) {
      throw new AppError(409, "MFA_NOT_ENABLED", "Authenticator MFA is not enabled.");
    }
    if (!(await verify({ secret: decryptMfaSecret(user.mfaSecretEncrypted), token: request.body.code })).valid) {
      throw new AppError(400, "MFA_INVALID", "The authenticator code is invalid.");
    }
    user.mfaEnabled = false;
    user.mfaEnabledAt = null;
    user.set("mfaSecretEncrypted", undefined);
    user.set("pendingMfaSecretEncrypted", undefined);
    await user.save();
    response.json({ success: true, data: { mfaEnabled: false } });
  }),
);

usersRouter.get(
  "/pending-verification",
  requireAuth,
  roleGuard("ADMIN"),
  asyncHandler(async (_request, response) => {
    const users = await User.find({ verificationStatus: "pending", isDeleted: false })
      .select("_id name email agency position state district role verificationStatus createdAt")
      .sort({ createdAt: 1 })
      .lean();
    response.json({
      success: true,
      data: {
        users: users.map((user) => ({
          id: user._id.toString(),
          name: user.name,
          email: user.email,
          agency: user.agency,
          position: user.position,
          state: user.state,
          district: user.district,
          role: user.role,
          verificationStatus: user.verificationStatus,
          createdAt: user.createdAt,
        })),
      },
    });
  }),
);

usersRouter.patch(
  "/:id/verification",
  requireAuth,
  roleGuard("ADMIN"),
  validateBody(verificationDecisionSchema),
  asyncHandler(async (request, response) => {
    const id = request.params.id;
    if (!id || Array.isArray(id) || !Types.ObjectId.isValid(id)) {
      throw new AppError(400, "INVALID_ID", "User ID is invalid.");
    }

    const { decision } = verificationDecisionSchema.parse(request.body);
    const user = await User.findOneAndUpdate(
      { _id: id, verificationStatus: "pending", isDeleted: false },
      {
        $set: {
          verificationStatus: decision,
          verificationReviewedAt: new Date(),
          verificationReviewedBy: request.user?.id,
          isActive: decision === "verified",
        },
      },
      { new: true, runValidators: true },
    ).select("_id name email verificationStatus");

    if (!user) {
      throw new AppError(404, "NOT_FOUND", "Pending verification request was not found.");
    }

    response.json({
      success: true,
      data: {
        user: {
          id: user._id.toString(),
          name: user.name,
          email: user.email,
          verificationStatus: user.verificationStatus,
        },
      },
    });
  }),
);

export { usersRouter };
