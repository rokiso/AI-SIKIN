import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { CsatSurveyModal } from "@/components/diagnostic/CsatSurveyModal";
import { csatActionSchema } from "@/lib/diagnostic/csat-types";
const reportId = "b17d507b-7692-466c-a05a-c8d2a437401a";
beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const success = () =>
  new Response(
    JSON.stringify({
      success: true,
      data: {
        surveyId: "8199d793-7303-4ded-bce2-a6d6dcc5b100",
        status: "COMPLETED",
        processedAt: new Date().toISOString(),
      },
    }),
  );
it("requires a rating, accepts optional 100-character feedback and no caller ownership override", () => {
  const base = {
    action: "SUBMIT",
    firstReportId: reportId,
    rating: 1,
    idempotencyKey: "unit-test-key",
  };
  expect(csatActionSchema.safeParse(base).success).toBe(true);
  for (const fields of [
    { rating: 0 },
    { rating: 5.1 },
    { rating: 6 },
    { feedbackComment: "가".repeat(101) },
    { userId: "foreign" },
  ])
    expect(csatActionSchema.safeParse({ ...base, ...fields }).success).toBe(false);
  expect(csatActionSchema.safeParse({ ...base, feedbackComment: "가".repeat(100) }).success).toBe(
    true,
  );
});
it("submits selected rating, preserves a stable retry key, prevents double submission and announces completion", async () => {
  const fetcher = vi
    .fn()
    .mockRejectedValueOnce(new Error("network"))
    .mockResolvedValueOnce(success());
  vi.stubGlobal("fetch", fetcher);
  const finish = vi.fn();
  render(<CsatSurveyModal firstReportId={reportId} finish={finish} />);
  const button = screen.getByRole("button", { name: "평가 제출하기" });
  expect(button.hasAttribute("disabled")).toBe(true);
  fireEvent.click(screen.getByRole("radio", { name: "4점" }));
  fireEvent.change(screen.getByLabelText("한 줄 의견 (선택)"), {
    target: { value: "보기 쉬워요" },
  });
  fireEvent.click(button);
  expect(await screen.findByRole("alert")).toHaveProperty(
    "textContent",
    expect.stringContaining("저장하지 못했어요"),
  );
  expect(finish).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "같은 선택 다시 시도" }));
  await waitFor(() => expect(finish).toHaveBeenCalledWith("소중한 의견 감사합니다!"));
  expect(fetcher.mock.calls[0][1].body).toBe(fetcher.mock.calls[1][1].body);
  expect(JSON.parse(fetcher.mock.calls[0][1].body)).toMatchObject({
    action: "SUBMIT",
    firstReportId: reportId,
    rating: 4,
    feedbackComment: "보기 쉬워요",
  });
});
it("waits for persistence when dismissing, sends the right action and restores focus after unmount", async () => {
  const opener = document.createElement("button");
  document.body.append(opener);
  opener.focus();
  let resolve: (value: Response) => void = () => undefined;
  const fetcher = vi.fn<typeof fetch>().mockImplementation(
    () =>
      new Promise<Response>((done) => {
        resolve = done;
      }),
  );
  vi.stubGlobal("fetch", fetcher);
  const finish = vi.fn(),
    view = render(<CsatSurveyModal firstReportId={reportId} finish={finish} />);
  fireEvent.click(screen.getByRole("button", { name: "다시 보지 않기" }));
  fireEvent.click(screen.getByRole("button", { name: "다시 보지 않기" }));
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(finish).not.toHaveBeenCalled();
  const body = fetcher.mock.calls[0]?.[1]?.body;
  if (typeof body !== "string") throw new Error("Expected JSON request body");
  expect(JSON.parse(body).action).toBe("DISMISS_PERMANENT");
  resolve(success());
  await waitFor(() => expect(finish).toHaveBeenCalledWith("이 설문을 다시 보여드리지 않을게요."));
  view.unmount();
  expect(document.activeElement).toBe(opener);
  opener.remove();
});
