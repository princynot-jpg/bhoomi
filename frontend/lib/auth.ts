"use client";

import { useSyncExternalStore } from "react";
import { getApiBaseUrl } from "@/lib/api";

let accessToken: string | null = null;
let currentUser: AuthUser | null = null;
let sessionRestore: Promise<AuthUser | null> | null = null;
const authListeners = new Set<() => void>();

export type AuthUser = {
  id: string;
  name: string;
  email: string;
  role: string;
  verificationStatus: "pending" | "verified" | "rejected";
  mfaEnabled: boolean;
  agency?: string;
  position?: string;
  state?: string;
  district?: string;
  avatarDataUrl?: string | null;
};

export type PendingVerificationUser = {
  id: string;
  name: string;
  email: string;
  agency?: string;
  position?: string;
  state?: string;
  district?: string;
  role: string;
  verificationStatus: "pending" | "verified" | "rejected";
  createdAt: string;
};

export type AssistantMessage = {
  role: "user" | "assistant";
  content: string;
};

export type ProjectNotification = {
  id: string;
  reference: string;
  projectTitle: string;
  action: "created" | "stage_changed";
  stage: string;
  actorName: string;
  occurredAt: string;
  isRead: boolean;
};

function notifyAuthListeners() {
  authListeners.forEach((listener) => listener());
}

function setSession(user: AuthUser, token: string) {
  accessToken = token;
  currentUser = user;
  notifyAuthListeners();
}

export function subscribeToAuth(listener: () => void) {
  authListeners.add(listener);
  return () => {
    authListeners.delete(listener);
  };
}

export function useCurrentUser() {
  return useSyncExternalStore(
    subscribeToAuth,
    () => currentUser,
    () => null,
  );
}

export function restoreSession(): Promise<AuthUser | null> {
  if (!sessionRestore) {
    sessionRestore = (async () => {
      const response = await fetch(`${getApiBaseUrl()}/api/v1/auth/refresh`, {
        method: "POST",
        credentials: "include",
      });

      if (response.status === 401) return null;

      const result = (await response.json()) as {
        success?: boolean;
        data?: { accessToken: string; user: AuthUser };
        error?: { message?: string };
      };
      if (!response.ok || !result.data?.accessToken || !result.data.user) {
        throw new Error(result.error?.message ?? "Unable to restore your account session.");
      }

      setSession(result.data.user, result.data.accessToken);
      return result.data.user;
    })().catch((error: unknown) => {
      sessionRestore = null;
      throw error;
    });
  }

  return sessionRestore;
}

async function readSessionResponse(response: Response, fallbackMessage: string) {
  const result = (await response.json()) as {
    success?: boolean;
    data?: { accessToken: string; user: AuthUser };
    error?: { message?: string };
  };

  if (!response.ok || !result.data?.accessToken || !result.data.user) {
    throw new Error(result.error?.message ?? fallbackMessage);
  }

  setSession(result.data.user, result.data.accessToken);
  return result.data.user;
}

export async function signIn(email: string, password: string, mfaCode?: string) {
  const response = await fetch(`${getApiBaseUrl()}/api/v1/auth/login`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, ...(mfaCode ? { mfaCode } : {}) }),
  });

  return readSessionResponse(response, "Unable to sign in. Please try again.");
}

async function mfaRequest<T>(path: string, body?: Record<string, string>) {
  if (!accessToken) throw new Error("Sign in to manage authenticator MFA.");
  const response = await fetch(`${getApiBaseUrl()}/api/v1/users/me/mfa/${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const result = (await response.json()) as {
    success?: boolean;
    data?: T;
    error?: { message?: string };
  };
  if (!response.ok || !result.success || !result.data) {
    throw new Error(result.error?.message ?? "Unable to update authenticator MFA.");
  }
  return result.data;
}

export async function beginMfaSetup() {
  return mfaRequest<{ secret: string; otpauthUri: string }>("setup");
}

export async function enableMfa(code: string) {
  const result = await mfaRequest<{ mfaEnabled: boolean }>("enable", { code });
  if (currentUser) {
    currentUser = { ...currentUser, mfaEnabled: result.mfaEnabled };
    notifyAuthListeners();
  }
}

export async function disableMfa(code: string) {
  const result = await mfaRequest<{ mfaEnabled: boolean }>("disable", { code });
  if (currentUser) {
    currentUser = { ...currentUser, mfaEnabled: result.mfaEnabled };
    notifyAuthListeners();
  }
}

export type RegistrationInput = {
  name: string;
  email: string;
  password: string;
  position: string;
  state: string;
  district: string;
};

export type ProfileInput = {
  name: string;
  position: string;
  state: string;
  district: string;
  avatarDataUrl: string | null;
};

export async function updateProfile(input: ProfileInput) {
  if (!accessToken) throw new Error("Sign in to edit your profile.");

  const response = await fetch(`${getApiBaseUrl()}/api/v1/users/me`, {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(input),
  });
  const result = (await response.json()) as {
    success?: boolean;
    data?: { user: AuthUser };
    error?: { message?: string };
  };

  if (!response.ok || !result.data?.user) {
    throw new Error(result.error?.message ?? "Unable to update your profile. Please try again.");
  }

  currentUser = result.data.user;
  notifyAuthListeners();
  return currentUser;
}

export async function signUp(input: RegistrationInput) {
  let response: Response;
  try {
    response = await fetch(`${getApiBaseUrl()}/api/v1/auth/register`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
  } catch (cause) {
    if (cause instanceof TypeError) {
      throw new Error(
        "Cannot reach the account service. Check that the API is running, its address is reachable from this phone, and its CORS settings allow this website.",
      );
    }
    throw cause;
  }

  const result = (await response.json()) as {
    success?: boolean;
    data?: { user: AuthUser };
    error?: { message?: string };
  };
  if (!response.ok || !result.success || !result.data?.user) {
    throw new Error(result.error?.message ?? "Unable to create your account. Please try again.");
  }
  return result.data.user;
}

async function usersRequest<T>(path: string, init?: RequestInit): Promise<T> {
  if (!accessToken) throw new Error("Sign in with an administrator account to review registrations.");

  const response = await fetch(`${getApiBaseUrl()}/api/v1/users/${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });
  const result = (await response.json()) as {
    success?: boolean;
    data?: T;
    error?: { message?: string };
  };
  if (!response.ok || !result.success || result.data === undefined) {
    throw new Error(result.error?.message ?? "Unable to review account verification.");
  }
  return result.data;
}

export async function listPendingVerificationUsers() {
  const result = await usersRequest<{ users: PendingVerificationUser[] }>("pending-verification");
  return result.users;
}

export async function reviewPendingVerificationUser(
  id: string,
  decision: "verified" | "rejected",
) {
  const result = await usersRequest<{ user: Pick<AuthUser, "id" | "name" | "email" | "verificationStatus"> }>(
    `${encodeURIComponent(id)}/verification`,
    {
      method: "PATCH",
      body: JSON.stringify({ decision }),
    },
  );
  return result.user;
}

export async function listProjectNotifications() {
  if (!accessToken) throw new Error("Sign in to view project notifications.");
  const response = await fetch(`${getApiBaseUrl()}/api/v1/notifications`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const result = (await response.json()) as {
    success?: boolean;
    data?: { notifications: ProjectNotification[]; unreadCount: number };
    error?: { message?: string };
  };
  if (!response.ok || !result.success || !result.data) {
    throw new Error(result.error?.message ?? "Unable to load project notifications.");
  }
  return result.data;
}

export async function markProjectNotificationsRead() {
  if (!accessToken) throw new Error("Sign in to update project notifications.");
  const response = await fetch(`${getApiBaseUrl()}/api/v1/notifications/read`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const result = (await response.json()) as {
    success?: boolean;
    error?: { message?: string };
  };
  if (!response.ok || !result.success) {
    throw new Error(result.error?.message ?? "Unable to mark notifications as read.");
  }
}

export async function signOut() {
  const response = await fetch(`${getApiBaseUrl()}/api/v1/auth/logout`, {
    method: "POST",
    credentials: "include",
  });
  const result = (await response.json()) as {
    success?: boolean;
    error?: { message?: string };
  };

  if (!response.ok || !result.success) {
    throw new Error(result.error?.message ?? "Unable to sign out. Please try again.");
  }

  accessToken = null;
  currentUser = null;
  sessionRestore = Promise.resolve(null);
  notifyAuthListeners();
}

export async function sendAssistantMessage(messages: AssistantMessage[]) {
  if (!accessToken) throw new Error("Sign in to use the Bhoomi Setu assistant.");

  const response = await fetch(`${getApiBaseUrl()}/api/v1/assistant/chat`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ messages }),
  });
  const result = (await response.json()) as {
    success?: boolean;
    data?: { reply: string };
    error?: { message?: string };
  };
  if (!response.ok || !result.success || !result.data?.reply) {
    throw new Error(result.error?.message ?? "Unable to get a response from the assistant.");
  }
  return result.data.reply;
}

export function getAccessToken() {
  return accessToken;
}
