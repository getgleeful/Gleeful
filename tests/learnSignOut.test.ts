import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { OnboardingView } from "@/components/Hud";

/** Kiko, 10 Dec 2026: "inside /learn I can't find a way how to sign out". */
describe("sign out from /learn", () => {
  it("a signed-in parent sees a POST sign-out form on the start screen", () => {
    const h = renderToStaticMarkup(createElement(OnboardingView, { ai: true, child: { id: "c1", name: "Gaddi" } as never, kids: [] }));
    expect(h).toMatch(/<form[^>]*action="\/auth\/sign-out"[^>]*method="post"/);
    expect(h).toMatch(/data-testid="learn-signout"[^>]*>Sign out</);
  });
  it("a visitor with no account sees no sign-out", () => {
    const h = renderToStaticMarkup(createElement(OnboardingView, { ai: false }));
    expect(h).not.toMatch(/sign-out|Sign out/);
  });
});
