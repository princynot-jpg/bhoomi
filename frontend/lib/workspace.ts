import { getAccessToken } from "@/lib/auth";
import { getApiBaseUrl } from "@/lib/api";

export type WorkspaceParcelGeometry = {
  type: "Polygon" | "MultiPolygon";
  coordinates: number[][][] | number[][][][];
};

export type WorkspaceRecord = {
  _id: string;
  reference: string;
  project: string;
  district: string;
  state: string;
  status: string;
  updatedAt: string;
  ownerName?: string;
  houseNumber?: string;
  surveyNumber?: string;
  areaHectares?: number;
  areaHectaresSpatial?: number;
  geometry?: WorkspaceParcelGeometry;
  [field: string]: string | number | number[] | WorkspaceParcelGeometry | undefined;
};

export const projectStages = [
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

export type ProjectStage = (typeof projectStages)[number];

export type WorkspaceProject = {
  _id: string;
  reference: string;
  title: string;
  district: string;
  state: string;
  agency: string;
  projectType: string;
  estimatedAreaHectares: number;
  description?: string;
  stage: ProjectStage;
  activity: Array<{
    action: "created" | "stage_changed";
    fromStage?: ProjectStage;
    toStage: ProjectStage;
    note?: string;
    actorName: string;
    occurredAt: string;
  }>;
  createdAt: string;
  updatedAt: string;
};

export type CreateProjectInput = {
  reference: string;
  title: string;
  district: string;
  state: string;
  agency: string;
  projectType: string;
  estimatedAreaHectares: number;
  description?: string;
};

export type ProjectSummary = {
  totalProjects: number;
  estimatedAreaHectares: number;
  byStage: Array<{
    stage: ProjectStage;
    count: number;
    estimatedAreaHectares: number;
  }>;
};

async function workspaceRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getAccessToken();
  if (!token) throw new Error("Sign in to access workspace records.");

  const response = await fetch(`${getApiBaseUrl()}/api/v1/workspace/${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });
  const result = (await response.json()) as {
    success?: boolean;
    data?: T;
    error?: { message?: string };
  };

  if (!response.ok || !result.success || !result.data) {
    throw new Error(result.error?.message ?? "Unable to load workspace records.");
  }
  return result.data;
}

async function projectsRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getAccessToken();
  if (!token) throw new Error("Sign in to access workspace projects.");

  const response = await fetch(`${getApiBaseUrl()}/api/v1/projects${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });
  const result = (await response.json()) as {
    success?: boolean;
    data?: T;
    error?: { message?: string };
  };
  if (!response.ok || !result.success || !result.data) {
    throw new Error(result.error?.message ?? "Unable to load workspace projects.");
  }
  return result.data;
}

export async function listProjects() {
  const result = await projectsRequest<{ projects: WorkspaceProject[] }>("/");
  return result.projects;
}

export async function getProjectSummary() {
  return projectsRequest<ProjectSummary>("/summary");
}

export async function createProject(input: CreateProjectInput) {
  const result = await projectsRequest<{ project: WorkspaceProject }>("/", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return result.project;
}

export async function updateProjectStage(
  id: string,
  stage: ProjectStage,
  note?: string,
) {
  const result = await projectsRequest<{ project: WorkspaceProject }>(`/${encodeURIComponent(id)}/stage`, {
    method: "PATCH",
    body: JSON.stringify({ stage, ...(note ? { note } : {}) }),
  });
  return result.project;
}

export async function listWorkspaceRecords(path: string) {
  const result = await workspaceRequest<{ records: WorkspaceRecord[] }>(path);
  return result.records;
}

export async function createWorkspaceRecord(
  path: string,
  record: Record<string, string | number | WorkspaceParcelGeometry>,
) {
  const result = await workspaceRequest<{ record: WorkspaceRecord }>(path, {
    method: "POST",
    body: JSON.stringify(record),
  });
  return result.record;
}

export async function updateWorkspaceRecordStatus(path: string, id: string, status: string) {
  const result = await workspaceRequest<{ record: WorkspaceRecord }>(`${path}/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
  return result.record;
}
