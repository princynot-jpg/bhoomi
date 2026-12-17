import { Types } from "mongoose";
import { describe, expect, it } from "vitest";
import { Project } from "../src/modules/projects/project.model.js";
import { assertNextProjectStage } from "../src/modules/projects/project.lifecycle.js";

describe("project model and lifecycle", () => {
  const projectInput = {
    reference: "LA-2026-001",
    title: "NH-130 widening",
    district: "Surguja",
    state: "Chhattisgarh",
    agency: "NHAI",
    projectType: "Highway",
    estimatedAreaHectares: 12.5,
    createdBy: new Types.ObjectId(),
    updatedBy: new Types.ObjectId(),
  };

  it("starts projects at proposal stage and records append-only activity", async () => {
    const project = new Project({
      ...projectInput,
      activity: [{
        action: "created",
        toStage: "Project Proposal",
        actorId: projectInput.createdBy,
        actorName: "Example Officer",
        occurredAt: new Date(),
      }],
    });

    expect(project.stage).toBe("Project Proposal");
    expect(project.activity).toHaveLength(1);
    await expect(project.validate()).resolves.toBeUndefined();
  });

  it("rejects invalid stages and non-positive estimated areas", async () => {
    const project = new Project({ ...projectInput, estimatedAreaHectares: 0 });
    project.set("stage", "Not a stage");
    await expect(project.validate()).rejects.toMatchObject({
      errors: {
        stage: expect.anything(),
        estimatedAreaHectares: expect.anything(),
      },
    });

  });

  it("only allows projects to advance to the next lifecycle stage", () => {
    expect(assertNextProjectStage("Project Proposal", "Verification")).toBe("Verification");
    expect(assertNextProjectStage("Verification", "Approval")).toBe("Approval");
    expect(() => assertNextProjectStage("Project Proposal", "Approval"))
      .toThrow(expect.objectContaining({ statusCode: 409, code: "INVALID_TRANSITION" }));
    expect(() => assertNextProjectStage("Verification", "Project Proposal"))
      .toThrow(expect.objectContaining({ statusCode: 409, code: "INVALID_TRANSITION" }));
    expect(() => assertNextProjectStage("Final Status", "Final Status"))
      .toThrow(expect.objectContaining({ statusCode: 409, code: "INVALID_TRANSITION" }));
  });
});
