import type { RequestHandler } from "express";
import { AppError } from "../utils/AppError.js";

export const requirePrivilegedMfa: RequestHandler = (request, _response, next) => {
  const user = request.user;
  if (
    user
    && (user.role === "ADMIN" || user.role === "CENTRAL")
    && !user.mfaEnabled
  ) {
    next(new AppError(403, "MFA_ENROLLMENT_REQUIRED", "Set up authenticator MFA before accessing privileged workspace data."));
    return;
  }
  next();
};
