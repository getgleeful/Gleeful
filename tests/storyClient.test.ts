import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { HISTORY_CAP, storyDigest } from "@/components/landing/storyHistory";
import { moreFailCopy } from "@/components/landing/storyCopy";

describe("story history digest (part 2 must see every beat inside the server's per-line cap)", () => {
  const long = (n: number, w: string) => Array.from({ length: n }, () => w).join(" ");
  it("keeps every beat when the beats alone exceed the cap", () => {
    const beats = [long(30, "alpha"), long(30, "bravo"), long(30, "charlie")];
    const d = storyDigest(long(40, "answer"), beats);
    expect(d.length).toBeLessThanOrEqual(HISTORY_CAP);
    for (const w of ["alpha", "bravo", "charlie"]) expect(d).toContain(w);
  });
  it("a short story fits whole, beats first, then the answer", () => {
    const d = storyDigest("The king sent ships.", ["Spain wanted lands.", "They reached an island.", "They landed."]);
    expect(d).toBe("Told so far: Spain wanted lands. They reached an island. They landed. Answer: The king sent ships.");
  });
  it("short beats give their room to a long one (the long one is cut, the short ones are whole)", () => {
    const d = storyDigest("A.", ["One.", long(80, "longword"), "Three."]);
    expect(d.length).toBeLessThanOrEqual(HISTORY_CAP);
    expect(d).toContain("One.");
    expect(d).toContain("Three.");
    expect(d).toContain("…");
  });
  it("no beats: just the answer, capped", () => {
    expect(storyDigest(long(100, "x"), []).length).toBeLessThanOrEqual(HISTORY_CAP);
  });
  it("is used for the story history line in the page", () => {
    const src = fs.readFileSync("src/components/landing/ClassroomHero.tsx", "utf8");
    expect(src).toMatch(/storyDigest\(reply, st\.beats\.map/);
  });
});

describe("story client fixes (reviewer round on bcac513)", () => {
  const src = fs.readFileSync("src/components/landing/ClassroomHero.tsx", "utf8");
  it("re-sends the tutor's place AFTER every new-turn dispatch (a new turn drops queued walks)", () => {
    // send(), more(): tasteAsked then keepPlace; hush(true): tasteStop then keepPlace; mic: listening then keepPlace
    expect(src).toMatch(/session\.tasteAsked\(\);[^\n]*\n\s*keepPlace\(\)/);
    expect(src.match(/session\.tasteAsked\(\);[^\n]*\n\s*keepPlace\(\)/g)!.length).toBe(2);
    expect(src).toMatch(/session\.tasteStop\(\); keepPlace\(\);/);
    expect(src).toMatch(/session\.tasteListening\(true\);\n\s*keepPlace\(\);/);
  });
  it("while waiting for Yes there is a visible Not now, and a client-side timeout with a calm note", () => {
    expect(src).toMatch(/data-testid="story-no-wait"/);
    expect(src).toMatch(/MORE_TIMEOUT_MS \* timeScale/);
    expect(moreFailCopy("slow", "Leo")).toMatch(/taking too long.*on us, not you.*Yes.*Not now/);
  });
  it("focus after Yes / Not now goes to the card, never to the aria-live caption", () => {
    expect(src).not.toMatch(/aria-live="polite" aria-atomic="true" tabIndex/);
    expect(src).toMatch(/function focusCard\(\) \{ if \(alive\.current\) cardRef\.current\?\.focus/);
  });
});
