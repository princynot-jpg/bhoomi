import { Schema, model, Types } from "mongoose";

export const PROJECT_STAGES = [
  "Project Proposal",
  "Verification",
  "Approval",
  "GIS Land Mapping",
  "Notification",
  "Compensation",
  "Possession",
  "R&R",
  "Final Status",
] as const;
export type ProjectStage = (typeof PROJECT_STAGES)[number];

export interface ProjectActivity {
  action: "created" | "stage_changed";
  fromStage?: ProjectStage;
  toStage: ProjectStage;
  note?: string;
  actorId: Types.ObjectId;
  actorName: string;
  occurredAt: Date;
}

export interface ProjectData {
  reference: string;
  title: string;
  district: string;
  state: string;
  agency: string;
  projectType: string;
  estimatedAreaHectares: number;
  description?: string;
  stage: ProjectStage;
  createdBy: Types.ObjectId;
  updatedBy: Types.ObjectId;
  activity: ProjectActivity[];
  createdAt?: Date;
  updatedAt?: Date;
}

const activitySchema = new Schema<ProjectActivity>(
  {
    action: { type: String, enum: ["created", "stage_changed"], required: true },
    fromStage: { type: String, enum: PROJECT_STAGES },
    toStage: { type: String, enum: PROJECT_STAGES, required: true },
    note: { type: String, trim: true, maxlength: 500 },
    actorId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    actorName: { type: String, required: true, trim: true, maxlength: 120 },
    occurredAt: { type: Date, required: true },
  },
  { _id: false },
);

const projectSchema = new Schema<ProjectData>(
  {
    reference: { type: String, required: true, trim: true, maxlength: 40 },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    district: { type: String, required: true, trim: true, maxlength: 100, index: true },
    state: { type: String, required: true, trim: true, maxlength: 100, index: true },
    agency: { type: String, required: true, trim: true, maxlength: 160 },
    projectType: { type: String, required: true, trim: true, maxlength: 80 },
    estimatedAreaHectares: { type: Number, required: true, min: 0.01, max: 1_000_000 },
    description: { type: String, trim: true, maxlength: 2000 },
    stage: { type: String, enum: PROJECT_STAGES, required: true, default: "Project Proposal" },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    activity: { type: [activitySchema], default: [] },
  },
  { timestamps: true, optimisticConcurrency: true },
);
projectSchema.index({ state: 1, district: 1, reference: 1 }, { unique: true });

export const Project = model<ProjectData>("Project", projectSchema);
