import { describe, expect, it } from "vitest";
import { deleteInputSchema, selectionSchema } from "@/lib/privacy/types";
import { privateImageUrlSchema } from "@/lib/privacy/image-types";
describe("explicit photo deletion contracts", () => {
  it("requires scope, account and confirmation, never accepts client object keys", () => {
    const base = {
      type: "delete",
      expectedAccountId: "mine",
      target: { kind: "SNAPSHOT", id: "mine" },
      scope: "PHOTO_ONLY",
      confirmationToken: "a".repeat(64),
      confirmedScope: true,
    };
    expect(deleteInputSchema.safeParse(base).success).toBe(true);
    expect(deleteInputSchema.safeParse({ ...base, confirmedScope: false }).success).toBe(false);
    expect(deleteInputSchema.safeParse({ ...base, s3Key: "other" }).success).toBe(false);
    expect(deleteInputSchema.safeParse({ ...base, scope: "ALL_ACCOUNT" }).success).toBe(false);
    expect(selectionSchema.safeParse({ ...base.target, userId: "other" }).success).toBe(false);
  });
  it("accepts a blocked image or an authorized relative image path while rejecting arbitrary relative routes", () => {
    expect(privateImageUrlSchema.parse(null)).toBeNull();
    expect(
      privateImageUrlSchema.safeParse(
        "/api/v1/privacy/photos/00000000-0000-4000-8000-000000000001/image",
      ).success,
    ).toBe(true);
    expect(privateImageUrlSchema.safeParse("/admin").success).toBe(false);
  });
});
