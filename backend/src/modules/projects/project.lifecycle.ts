import { AppError } from "../../utils/AppError.js";
import { PROJECT_STAGES, type ProjectStage } from "./project.model.js";

export function assertNextProjectStage(current: ProjectStage, requested: ProjectStage): ProjectStage {
  const currentIndex = PROJECT_STAGES.indexOf(current);
  const requestedIndex = PROJECT_STAGES.indexOf(requested);
  if (requestedIndex !== currentIndex + 1) {
    throw new AppError(409, "INVALID_TRANSITION", "Projects must move forward one workflow stage at a time.");
  }
  return requested;
}
