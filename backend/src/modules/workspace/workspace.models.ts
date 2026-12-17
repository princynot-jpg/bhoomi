import { Schema, model } from "mongoose";

interface LocationFields {
  state: string;
  district: string;
}

export interface GeoJsonGeometry {
  type: "Polygon" | "MultiPolygon";
  coordinates: number[][][] | number[][][][];
}

interface SpatialFields {
  centroid?: [number, number];
  geometry?: GeoJsonGeometry;
  areaHectaresSpatial?: number;
  spatialSource?: "Map drawing" | "Device GPS" | "Imported GeoJSON";
}

export interface LandParcelData extends LocationFields, SpatialFields {
  reference: string;
  project: string;
  surveyNumber: string;
  houseNumber?: string;
  ownerName: string;
  areaHectares: number;
  status: "Identified" | "Verified" | "Under acquisition" | "Possession";
}

export interface CompensationData extends LocationFields {
  reference: string;
  project: string;
  parcelReference: string;
  recipient: string;
  awardAmount: number;
  paidAmount: number;
  status: "Assessment" | "Approved" | "Partially paid" | "Paid";
}

export interface RehabilitationData extends LocationFields {
  reference: string;
  project: string;
  familyName: string;
  affectedMembers: number;
  entitlement: string;
  status: "Verification" | "Eligible" | "Support in progress" | "Completed";
}

const locationFields = {
  state: { type: String, required: true, trim: true, maxlength: 100, index: true },
  district: { type: String, required: true, trim: true, maxlength: 100, index: true },
};

const spatialFields = {
  centroid: { type: [Number], index: "2dsphere" },
  geometry: {
    type: {
      type: String,
      enum: ["Polygon", "MultiPolygon"],
    },
    coordinates: { type: [] },
  },
  areaHectaresSpatial: { type: Number, min: 0 },
  spatialSource: {
    type: String,
    enum: ["Map drawing", "Device GPS", "Imported GeoJSON"],
  },
};

const landParcelSchema = new Schema<LandParcelData>(
  {
    ...locationFields,
    ...spatialFields,
    reference: { type: String, required: true, trim: true, maxlength: 40 },
    project: { type: String, required: true, trim: true, maxlength: 160 },
    surveyNumber: { type: String, required: true, trim: true, maxlength: 80 },
    houseNumber: { type: String, trim: true, maxlength: 40 },
    ownerName: { type: String, required: true, trim: true, maxlength: 120 },
    areaHectares: { type: Number, required: true, min: 0.01, max: 1_000_000 },
    status: {
      type: String,
      enum: ["Identified", "Verified", "Under acquisition", "Possession"],
      default: "Identified",
      required: true,
    },
  },
  { timestamps: true },
);
landParcelSchema.index({ state: 1, district: 1, reference: 1 }, { unique: true });

const compensationSchema = new Schema<CompensationData>(
  {
    ...locationFields,
    reference: { type: String, required: true, trim: true, maxlength: 40 },
    project: { type: String, required: true, trim: true, maxlength: 160 },
    parcelReference: { type: String, required: true, trim: true, maxlength: 80 },
    recipient: { type: String, required: true, trim: true, maxlength: 120 },
    awardAmount: { type: Number, required: true, min: 0, max: 1_000_000_000_000 },
    paidAmount: { type: Number, required: true, min: 0, max: 1_000_000_000_000, default: 0 },
    status: {
      type: String,
      enum: ["Assessment", "Approved", "Partially paid", "Paid"],
      default: "Assessment",
      required: true,
    },
  },
  { timestamps: true },
);
compensationSchema.index({ state: 1, district: 1, reference: 1 }, { unique: true });
compensationSchema.pre("validate", function () {
  if (this.paidAmount > this.awardAmount) {
    this.invalidate("paidAmount", "Amount paid cannot exceed the compensation award.");
  }
  if (this.status === "Paid" && this.paidAmount !== this.awardAmount) {
    this.invalidate("status", "A compensation award can be marked paid only when the full amount is paid.");
  }
  if (this.status === "Partially paid" && (this.paidAmount <= 0 || this.paidAmount >= this.awardAmount)) {
    this.invalidate("status", "A partially paid award must have a positive balance remaining.");
  }
});
const rehabilitationSchema = new Schema<RehabilitationData>(
  {
    ...locationFields,
    reference: { type: String, required: true, trim: true, maxlength: 40 },
    project: { type: String, required: true, trim: true, maxlength: 160 },
    familyName: { type: String, required: true, trim: true, maxlength: 120 },
    affectedMembers: { type: Number, required: true, min: 1, max: 1000 },
    entitlement: { type: String, required: true, trim: true, maxlength: 160 },
    status: {
      type: String,
      enum: ["Verification", "Eligible", "Support in progress", "Completed"],
      default: "Verification",
      required: true,
    },
  },
  { timestamps: true },
);
rehabilitationSchema.index({ state: 1, district: 1, reference: 1 }, { unique: true });

export const LandParcel = model<LandParcelData>("LandParcel", landParcelSchema);
export const Compensation = model<CompensationData>("Compensation", compensationSchema);
export const RehabilitationCase = model<RehabilitationData>("RehabilitationCase", rehabilitationSchema);
