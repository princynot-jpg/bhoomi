import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { requireAuth } from "../../middleware/requireAuth.js";
import { validateBody } from "../../middleware/validate.js";
import { AppError } from "../../utils/AppError.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { getAssistantReply } from "./assistant.reply.js";

const assistantRouter = Router();
const messageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().trim().min(1).max(3_000),
}).strict();
const chatSchema = z.object({
  messages: z.array(messageSchema).min(1).max(12)
    .refine((messages) => messages[messages.length - 1]?.role === "user", {
      message: "The latest message must be from the user.",
    }),
}).strict();

const chatRateLimit = rateLimit({
  windowMs: 60_000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (request) => request.user?.id ?? "unknown",
  message: {
    success: false,
    error: { code: "RATE_LIMITED", message: "Please wait a moment before sending another message." },
  },
});

assistantRouter.use(requireAuth);

assistantRouter.post(
  "/chat",
  chatRateLimit,
  validateBody(chatSchema),
  asyncHandler(async (request, response) => {
    const { messages } = chatSchema.parse(request.body);
    const latestMessage = messages[messages.length - 1];
    if (!latestMessage) throw new AppError(400, "VALIDATION_ERROR", "A user message is required.");
    response.json({ success: true, data: { reply: getAssistantReply(latestMessage.content) } });
  }),
);

export { assistantRouter };
