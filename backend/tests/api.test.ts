import request from "supertest";
import { describe, expect, it } from "vitest";
import { app } from "../src/app.js";
import { getAssistantReply } from "../src/modules/assistant/assistant.reply.js";

describe("backend API foundation", () => {
  it("reports liveness without requiring MongoDB", async () => {
    const response = await request(app).get("/health");
    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      success: true,
      data: { status: "ok" },
    });
  });

  it("reports not ready while MongoDB is disconnected", async () => {
    const response = await request(app).get("/ready");
    expect(response.status).toBe(503);
    expect(response.body.error.code).toBe("NOT_READY");
  });

  it("validates authentication input using the standard error envelope", async () => {
    const response = await request(app)
      .post("/api/v1/auth/register")
      .send({ name: "", email: "not-an-email", password: "short" });

    expect(response.status).toBe(400);
    expect(response.body.success).toBe(false);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
    expect(response.body.error.fields).toBeDefined();
  });

  it("requires authentication for the current-user endpoint", async () => {
    const response = await request(app).get("/api/v1/users/me");
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("TOKEN_INVALID");
  });

  it("requires authentication for the assistant chat endpoint", async () => {
    const response = await request(app)
      .post("/api/v1/assistant/chat")
      .send({ messages: [{ role: "user", content: "How do I find land parcels?" }] });
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("TOKEN_INVALID");
  });

  it("requires authentication for project listing and workflow changes", async () => {
    const listResponse = await request(app).get("/api/v1/projects");
    expect(listResponse.status).toBe(401);
    expect(listResponse.body.error.code).toBe("TOKEN_INVALID");

    const summaryResponse = await request(app).get("/api/v1/projects/summary");
    expect(summaryResponse.status).toBe(401);
    expect(summaryResponse.body.error.code).toBe("TOKEN_INVALID");

    const stageResponse = await request(app)
      .patch("/api/v1/projects/507f1f77bcf86cd799439011/stage")
      .send({ stage: "Verification" });
    expect(stageResponse.status).toBe(401);
    expect(stageResponse.body.error.code).toBe("TOKEN_INVALID");
  });

  it("requires authentication to read or clear project notifications", async () => {
    const listResponse = await request(app).get("/api/v1/notifications");
    expect(listResponse.status).toBe(401);
    expect(listResponse.body.error.code).toBe("TOKEN_INVALID");

    const readResponse = await request(app).patch("/api/v1/notifications/read");
    expect(readResponse.status).toBe(401);
    expect(readResponse.body.error.code).toBe("TOKEN_INVALID");
  });

  it("answers common workspace questions without an external AI key", () => {
    expect(getAssistantReply("What is this app for")).toContain("land acquisition and management workspace");
    expect(getAssistantReply("How do I add a land parcel?")).toContain("Land parcels");
    expect(getAssistantReply("How does account verification work?")).toContain("Account verification");
    expect(getAssistantReply("What is my legal compensation entitlement?")).toContain("official guidance");
    expect(getAssistantReply("Can you tell me something unrelated?")).toContain("Please ask about one of these features");
  });

  it("requires authentication to update the current-user profile", async () => {
    const response = await request(app)
      .patch("/api/v1/users/me")
      .send({
        name: "Example User",
        position: "",
        state: "Karnataka",
        district: "Bengaluru",
        avatarDataUrl: null,
      });
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("TOKEN_INVALID");
  });

  it("requires authentication to view pending account registrations", async () => {
    const response = await request(app).get("/api/v1/users/pending-verification");
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("TOKEN_INVALID");
  });

  it("requires authentication to review an account registration", async () => {
    const response = await request(app)
      .patch("/api/v1/users/507f1f77bcf86cd799439011/verification")
      .send({ decision: "verified" });
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("TOKEN_INVALID");
  });

  it("requires authentication for authenticator enrollment and recovery actions", async () => {
    const setupResponse = await request(app).post("/api/v1/users/me/mfa/setup");
    expect(setupResponse.status).toBe(401);
    expect(setupResponse.body.error.code).toBe("TOKEN_INVALID");

    const enableResponse = await request(app)
      .post("/api/v1/users/me/mfa/enable")
      .send({ code: "123456" });
    expect(enableResponse.status).toBe(401);
    expect(enableResponse.body.error.code).toBe("TOKEN_INVALID");
  });

  it("rejects refresh requests without a refresh cookie", async () => {
    const response = await request(app).post("/api/v1/auth/refresh");
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("TOKEN_INVALID");
  });

  it("does not allow callers to choose a privileged signup role", async () => {
    const response = await request(app)
      .post("/api/v1/auth/register")
      .send({
        name: "Example User",
        email: "user@example.gov.in",
        password: "long-enough-password",
        state: "Karnataka",
        district: "Bengaluru",
        role: "ADMIN",
      });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("uses the standard not-found error envelope", async () => {
    const response = await request(app).get("/api/v1/missing");
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("NOT_FOUND");
  });
});
