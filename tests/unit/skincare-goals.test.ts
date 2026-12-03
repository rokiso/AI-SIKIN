import { afterEach, describe, expect, it } from "vitest";
import { goalInputSchema, goalsSchema, goalMutationSchema } from "@/lib/goals/types";
import { goalsTrialKey, readGoalTrial, writeGoalTrial } from "@/lib/goals/client";
const goal = {
  id: "00000000-0000-4000-8000-000000000001",
  title: "세안 후 당김 살펴보기",
  status: "ACTIVE" as const,
  reviewOn: "2020-01-01",
  note: "양과 세안 방법부터 살펴보기",
};
afterEach(() => sessionStorage.clear());
describe("user-defined goals without achievement judgments", () => {
  it("allows a past reflection date without changing state or adding evaluation fields", () => {
    expect(goalsSchema.parse([goal])).toEqual([goal]);
    expect(goalInputSchema.safeParse({ ...goal, id: undefined }).success).toBe(false);
    expect(goalsSchema.parse([])).toEqual([]);
    expect(
      goalInputSchema.parse({ title: "작은 습관", reviewOn: null, status: "PAUSED", note: "" })
        .status,
    ).toBe("PAUSED");
  });
  it("caps all statuses together at three, rejects duplicate identifiers and score fields", () => {
    expect(goalsSchema.safeParse([goal, goal]).success).toBe(false);
    const goals = Array.from({ length: 4 }, (_, index) => ({
      ...goal,
      id: `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
    }));
    expect(goalsSchema.safeParse(goals).success).toBe(false);
    expect(goalsSchema.safeParse([{ ...goal, score: 100 }]).success).toBe(false);
    expect(goalsSchema.safeParse([{ ...goal, status: "FAILED" }]).success).toBe(false);
    expect(goalsSchema.safeParse([{ ...goal, reviewOn: "2026-02-30" }]).success).toBe(false);
    expect(goalsSchema.safeParse([{ ...goal, title: " " }]).success).toBe(false);
  });
  it("keeps trial data in the current tab and does not accept account selectors as goals", () => {
    writeGoalTrial([goal]);
    expect(readGoalTrial()).toEqual([goal]);
    expect(localStorage.getItem(goalsTrialKey)).toBeNull();
    sessionStorage.setItem(goalsTrialKey, "bad-json");
    expect(() => readGoalTrial()).toThrow();
    expect(
      goalMutationSchema.safeParse({
        type: "save",
        expectedAccountId: "mine",
        revision: 0,
        goals: [goal],
        userId: "other",
      }).success,
    ).toBe(false);
  });
});
