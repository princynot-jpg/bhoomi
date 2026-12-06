import { describe, expect, it } from "vitest";
import { User } from "../src/modules/users/user.model.js";

describe("user verification model", () => {
  it("keeps existing users verified by default", async () => {
    const user = new User({
      name: "Existing User",
      email: "existing@example.gov.in",
    });

    expect(user.verificationStatus).toBe("verified");
    expect(user.isActive).toBe(true);
    await expect(user.validate()).resolves.toBeUndefined();
  });

  it("supports new registrations as inactive pending accounts", async () => {
    const user = new User({
      name: "New User",
      email: "new@example.gov.in",
      verificationStatus: "pending",
      isActive: false,
    });

    expect(user.verificationStatus).toBe("pending");
    expect(user.isActive).toBe(false);
    expect(user.verificationReviewedAt).toBeNull();
    await expect(user.validate()).resolves.toBeUndefined();
  });
});
