import { beforeEach, describe, expect, it, vi } from "vitest";
import { onboardingStep, STEP_NUMBER, STEP_TOTAL } from "@/lib/onboarding/step";

const redirect = vi.fn((to: string) => { throw new Error(`REDIRECT:${to}`); });
const giveConsent = vi.fn();
const addLearner = vi.fn();
vi.mock("next/navigation", () => ({ redirect: (to: string) => redirect(to) }));
vi.mock("@/app/parent/actions", () => ({ giveConsent: (...a: unknown[]) => giveConsent(...a), addLearner: (...a: unknown[]) => addLearner(...a) }));

describe("set-up step is derived from saved data, never stored", () => {
  it("no permission for the current wording: consent comes first, even if a child already exists", () => {
    expect(onboardingStep({ consented: false, learners: 0 })).toBe("consent");
    expect(onboardingStep({ consented: false, learners: 2 })).toBe("consent");
  });
  it("permission but no child: add a child", () => expect(onboardingStep({ consented: true, learners: 0 })).toBe("child"));
  it("account, permission and a child: set-up is done", () => {
    expect(onboardingStep({ consented: true, learners: 1 })).toBe("done");
    expect(onboardingStep({ consented: true, learners: 4 })).toBe("done");
  });
  it("the step labels count from the account (step 1) to the card (step 4)", () => {
    expect(STEP_NUMBER).toEqual({ consent: 2, child: 3 });
    expect(STEP_TOTAL).toBe(4);
  });
});

describe("set-up actions reuse the checked parent actions and only then move on", () => {
  beforeEach(() => { redirect.mockClear(); giveConsent.mockReset(); addLearner.mockReset(); });

  it("consent: a refusal stays on the screen with the message; success goes back to /start", async () => {
    const { agreeAndContinue } = await import("@/app/start/actions");
    giveConsent.mockResolvedValueOnce({ ok: false, message: "Tick the box" });
    expect(await agreeAndContinue(null, new FormData())).toEqual({ ok: false, message: "Tick the box" });
    expect(redirect).not.toHaveBeenCalled();
    giveConsent.mockResolvedValueOnce({ ok: true, message: "Thanks" });
    await expect(agreeAndContinue(null, new FormData())).rejects.toThrow("REDIRECT:/start");
  });

  it("add child: the tutor field is always leo, whatever the browser sends (the child picks per session); failure stays put", async () => {
    const { addChildAndContinue } = await import("@/app/start/actions");
    const fd = new FormData();
    fd.set("nickname", "Maya"); fd.set("grade", "3"); fd.set("preferred_teacher", "evil");
    addLearner.mockResolvedValueOnce({ ok: false, message: "Enter a nickname" });
    expect(await addChildAndContinue(null, fd)).toEqual({ ok: false, message: "Enter a nickname" });
    expect(addLearner.mock.calls[0][1].get("preferred_teacher")).toBe("leo");
    expect(redirect).not.toHaveBeenCalled();
    addLearner.mockResolvedValueOnce({ ok: true, message: "Added." });
    await expect(addChildAndContinue(null, fd)).rejects.toThrow("REDIRECT:/start");
  });

  it("the redirect target is fixed, never taken from the form", async () => {
    const { agreeAndContinue } = await import("@/app/start/actions");
    giveConsent.mockResolvedValueOnce({ ok: true, message: "Thanks" });
    const fd = new FormData(); fd.set("next", "https://evil.example"); fd.set("redirect", "//evil.example");
    await expect(agreeAndContinue(null, fd)).rejects.toThrow("REDIRECT:/start");
  });
});
