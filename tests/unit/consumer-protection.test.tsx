import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { consumerGuides, disputeAgencies } from "@/lib/constants/consumerProtection";
import { PlatformDisclaimerCard } from "@/components/guide/PlatformDisclaimerCard";
import { ConsumerProtectionClientView } from "@/components/guide/ConsumerProtectionClientView";
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
it("offers two distinct four-step guides and official contacts without guaranteed compensation", () => {
  for (const guide of Object.values(consumerGuides)) {
    expect(guide.steps).toHaveLength(4);
    expect(guide.checklist.length).toBeGreaterThan(3);
  }
  for (const agency of disputeAgencies) expect(new URL(agency.url).protocol).toBe("https:");
  render(<PlatformDisclaimerCard />);
  const notice = screen.getByRole("complementary");
  expect(notice.textContent).toContain("미루비아");
});
it("does not hide the platform role or claim blanket exemption", () => {
  render(<PlatformDisclaimerCard />);
  const notice = screen.getByRole("complementary");
  expect(notice.textContent).toContain("직접 판매자나 의료기관이 아닌");
  expect(notice.textContent).toContain("법정 책임을 일괄 배제하는 뜻도 아닙니다");
  expect(notice.querySelector("details, button")).toBeNull();
});
it("copies the selected evidence text, and resets feedback and selection safely when changing tabs", async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal("navigator", { clipboard: { writeText } });
  render(<ConsumerProtectionClientView initialTab="cosmetics" />);
  fireEvent.click(screen.getByRole("button", { name: "필수 증빙 서류 체크리스트 복사" }));
  await waitFor(() => expect(writeText).toHaveBeenCalledOnce());
  expect(writeText.mock.calls[0][0]).toContain("제조번호");
  expect(writeText.mock.calls[0][0]).not.toContain("의료기관명·시술일");
  await waitFor(() =>
    expect(screen.getByRole("status").textContent).toContain(
      "체크리스트가 클립보드에 복사되었습니다",
    ),
  );
  fireEvent.click(screen.getByRole("tab", { name: "시술 후 이상 반응" }));
  expect(screen.getByRole("status").textContent).toBe("");
  fireEvent.click(screen.getByRole("button", { name: "필수 증빙 서류 체크리스트 복사" }));
  await waitFor(() => expect(writeText).toHaveBeenCalledTimes(2));
  expect(writeText.mock.calls[1][0]).toContain("진료기록부");
});
it("preserves the selected checklist in an accessible read-only fallback when clipboard permission fails", async () => {
  vi.stubGlobal("navigator", {
    clipboard: { writeText: vi.fn().mockRejectedValue(new Error("denied")) },
  });
  render(<ConsumerProtectionClientView initialTab="procedures" />);
  fireEvent.click(screen.getByRole("button", { name: "필수 증빙 서류 체크리스트 복사" }));
  const field = await screen.findByRole("textbox", { name: "직접 복사할 증빙 체크리스트" });
  expect((field as HTMLTextAreaElement).readOnly).toBe(true);
  expect((field as HTMLTextAreaElement).value).toContain("시술 전 설명");
  expect(document.activeElement).toBe(field);
  expect(screen.getByRole("status").textContent).toContain("복사에 실패");
});

it("distinguishes product faults from skin reactions and never makes a medical certificate universal", () => {
  const copy = JSON.stringify(consumerGuides.cosmetics);
  expect(copy).toContain("하자·오배송");
  expect(copy).toContain("진료서류가 필요한 경우");
  expect(copy).toContain("구매처에 환불을 요청해요");
  expect(copy).not.toContain("필수 진단 문구");
});
