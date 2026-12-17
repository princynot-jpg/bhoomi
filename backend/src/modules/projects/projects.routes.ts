import { Router, type Request } from "express";
import { Types } from "mongoose";
import { z } from "zod";
import { requireAuth } from "../../middleware/requireAuth.js";
import { requirePrivilegedMfa } from "../../middleware/requirePrivilegedMfa.js";
import { roleGuard } from "../../middleware/roleGuard.js";
import { validateBody } from "../../middleware/validate.js";
import { AppError } from "../../utils/AppError.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { PROJECT_STAGES, Project } from "./project.model.js";
import { assertNextProjectStage } from "./project.lifecycle.js";

const projectsRouter = Router();
const projectSchema = z.object({
  reference: z.string().trim().min(1).max(40).transform((reference) => reference.toUpperCase()),
  title: z.string().trim().min(2).max(160),
  district: z.string().trim().min(1).max(100),
  state: z.string().trim().min(1).max(100),
  agency: z.string().trim().min(1).max(160),
  projectType: z.string().trim().min(1).max(80),
  estimatedAreaHectares: z.number().min(0.01).max(1_000_000),
  description: z.string().trim().max(2000).optional(),
}).strict();
const stageSchema = z.object({
  stage: z.enum(PROJECT_STAGES),
  note: z.string().trim().max(500).optional(),
}).strict();

function projectScope(request: Request) {
  const user = request.user;
  if (!user) throw new AppError(401, "TOKEN_INVALID", "A valid access token is required.");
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

function assertCreateScope(request: Request, input: z.infer<typeof projectSchema>) {
  const user = request.user;
  if (!user) throw new AppError(401, "TOKEN_INVALID", "A valid access token is required.");
  if (user.role === "ADMIN" || user.role === "CENTRAL") {
    return { state: input.state, district: input.district };
  }
  if (!user.state || input.state !== user.state) {
    throw new AppError(403, "FORBIDDEN", "Projects can only be created within your assigned state.");
  }
  if (user.role === "STATE" && input.district) {
    return { state: user.state, district: input.district };
  }
  if (!user.district || input.district !== user.district) {
    throw new AppError(403, "FORBIDDEN", "Projects can only be created within your assigned district.");
  }
  return { state: user.state, district: user.district };
}

projectsRouter.use(requireAuth, requirePrivilegedMfa);

projectsRouter.get("/", asyncHandler(async (request, response) => {
  const projects = await Project.find(projectScope(request))
    .sort({ updatedAt: -1 })
    .limit(500)
    .lean();
  response.json({ success: true, data: { projects } });
}));

projectsRouter.get("/summary", asyncHandler(async (request, response) => {
  const grouped = await Project.aggregate([
    { $match: projectScope(request) },
    {
      $group: {
        _id: "$stage",
        count: { $sum: 1 },
        estimatedAreaHectares: { $sum: "$estimatedAreaHectares" },
      },
    },
  ]);
  const byStage = grouped.map((item) => ({
    stage: item._id,
    count: item.count,
    estimatedAreaHectares: item.estimatedAreaHectares,
  }));
  response.json({
    success: true,
    data: {
      totalProjects: byStage.reduce((total, item) => total + item.count, 0),
      estimatedAreaHectares: byStage.reduce((total, item) => total + item.estimatedAreaHectares, 0),
      byStage,
    },
  });
}));

projectsRouter.post(
  "/",
  roleGuard("ADMIN", "CENTRAL", "STATE", "LAA", "PIA"),
  validateBody(projectSchema),
  asyncHandler(async (request, response) => {
    const user = request.user;
    if (!user) throw new AppError(401, "TOKEN_INVALID", "A valid access token is required.");
    const input = projectSchema.parse(request.body);
    const scope = assertCreateScope(request, input);
    const { description, ...projectInput } = input;
    const now = new Date();
    let project;
    try {
      project = await Project.create({
        ...projectInput,
        ...(description !== undefined ? { description } : {}),
        ...scope,
        stage: "Project Proposal",
        createdBy: user.id,
        updatedBy: user.id,
        activity: [{
          action: "created",
          toStage: "Project Proposal",
          actorId: user.id,
          actorName: user.name,
          occurredAt: now,
        }],
      });
    } catch (error) {
      if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) {
        throw new AppError(409, "CONFLICT", "A project with this reference already exists in the district.");
      }
      throw error;
    }
    response.status(201).json({ success: true, data: { project } });
  }),
);

projectsRouter.patch(
  "/:id/stage",
  roleGuard("ADMIN", "CENTRAL", "STATE", "LAA", "PIA"),
  validateBody(stageSchema),
  asyncHandler(async (request, response) => {
    const id = request.params.id;
    if (!id || Array.isArray(id) || !Types.ObjectId.isValid(id)) {
      throw new AppError(400, "INVALID_ID", "Project ID is invalid.");
    }

    const { stage: nextStage, note } = stageSchema.parse(request.body);
    const project = await Project.findOne({ _id: id, ...projectScope(request) });
    if (!project) throw new AppError(404, "NOT_FOUND", "Project was not found in your workspace.");

    assertNextProjectStage(project.stage, nextStage);

    const user = request.user;
    if (!user) throw new AppError(401, "TOKEN_INVALID", "A valid access token is required.");
    const previousStage = project.stage;
    const now = new Date();
    project.stage = nextStage;
    project.updatedBy = new Types.ObjectId(user.id);
    project.activity.push({
      action: "stage_changed",
      fromStage: previousStage,
      toStage: nextStage,
      ...(note ? { note } : {}),
      actorId: new Types.ObjectId(user.id),
      actorName: user.name,
      occurredAt: now,
    });
    try {
      await project.save();
    } catch (error) {
      if (error instanceof Error && error.name === "VersionError") {
        throw new AppError(409, "CONCURRENT_UPDATE", "This project changed while you were updating it. Reload and try again.");
      }
      throw error;
    }
    response.json({ success: true, data: { project } });
  }),
);

projectsRouter.get("/:id/history", asyncHandler(async (request, response) => {
  const id = request.params.id;
  if (!id || Array.isArray(id) || !Types.ObjectId.isValid(id)) {
    throw new AppError(400, "INVALID_ID", "Project ID is invalid.");
  }
  const project = await Project.findOne({ _id: id, ...projectScope(request) })
    .select("reference activity")
    .lean();
  if (!project) throw new AppError(404, "NOT_FOUND", "Project was not found in your workspace.");
  response.json({ success: true, data: { reference: project.reference, activity: project.activity } });
}));

export { projectsRouter };
