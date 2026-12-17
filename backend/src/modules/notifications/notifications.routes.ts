import { Router } from "express";
import { Types } from "mongoose";
import { requireAuth } from "../../middleware/requireAuth.js";
import { requirePrivilegedMfa } from "../../middleware/requirePrivilegedMfa.js";
import { AppError } from "../../utils/AppError.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { Project } from "../projects/project.model.js";
import { User } from "../users/user.model.js";

const notificationsRouter = Router();

function notificationScope(user: NonNullable<Express.Request["user"]>) {
  if (user.role === "ADMIN" || user.role === "CENTRAL") return {};
  if (!user.state) {
    throw new AppError(403, "SCOPE_REQUIRED", "Your account must have a state assigned.");
  }
  if (user.role === "STATE") return { state: user.state };
  if (!user.district) {
    throw new AppError(403, "SCOPE_REQUIRED", "Your account must have a district assigned.");
  }
  return { state: user.state, district: user.district };
}

notificationsRouter.use(requireAuth, requirePrivilegedMfa);

notificationsRouter.get("/", asyncHandler(async (request, response) => {
  const user = request.user;
  if (!user) throw new AppError(401, "TOKEN_INVALID", "A valid access token is required.");
  const profile = await User.findById(user.id).select("notificationsLastReadAt").lean();
  if (!profile) throw new AppError(404, "NOT_FOUND", "User profile was not found.");
  const lastReadAt = profile.notificationsLastReadAt ?? new Date(0);
  const scope = notificationScope(user);
  const userId = new Types.ObjectId(user.id);
  const events = await Project.aggregate([
    { $match: scope },
    { $unwind: "$activity" },
    { $match: { "activity.actorId": { $ne: userId } } },
    { $sort: { "activity.occurredAt": -1 } },
    { $limit: 50 },
    {
      $project: {
        _id: 0,
        id: {
          $concat: [
            { $toString: "$_id" },
            "-",
            { $toString: "$activity.occurredAt" },
            "-",
            "$activity.action",
            "-",
            "$activity.toStage",
          ],
        },
        reference: 1,
        projectTitle: "$title",
        action: "$activity.action",
        stage: "$activity.toStage",
        actorName: "$activity.actorName",
        occurredAt: "$activity.occurredAt",
        isRead: { $lte: ["$activity.occurredAt", lastReadAt] },
      },
    },
  ]);
  const unreadResult = await Project.aggregate([
    { $match: scope },
    { $unwind: "$activity" },
    {
      $match: {
        "activity.actorId": { $ne: userId },
        "activity.occurredAt": { $gt: lastReadAt },
      },
    },
    { $count: "count" },
  ]);
  const unreadCount: number = unreadResult[0]?.count ?? 0;
  response.json({
    success: true,
    data: {
      notifications: events,
      unreadCount,
    },
  });
}));

notificationsRouter.patch("/read", asyncHandler(async (request, response) => {
  const user = request.user;
  if (!user) throw new AppError(401, "TOKEN_INVALID", "A valid access token is required.");
  const result = await User.updateOne({ _id: user.id }, { $set: { notificationsLastReadAt: new Date() } });
  if (result.matchedCount !== 1) throw new AppError(404, "NOT_FOUND", "User profile was not found.");
  response.json({ success: true, data: { markedRead: true } });
}));

export { notificationsRouter };
