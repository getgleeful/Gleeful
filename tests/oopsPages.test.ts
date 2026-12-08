/** The 404 and error pages are the on-brand Leo screen, never the framework's bare default (Kiko, 8 Dec 2026). */
import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";

describe("on-brand 404 and error pages", () => {
  it("both pages exist and use the shared Leo screen with one clear way out", () => {
    const nf = readFileSync("src/app/not-found.tsx", "utf8");
    const er = readFileSync("src/app/error.tsx", "utf8");
    expect(nf).toMatch(/<Oops /); expect(nf).toMatch(/href="\/"/); expect(nf).toMatch(/index: false/);
    expect(er.startsWith('"use client";')).toBe(true); expect(er).toMatch(/<Oops /); expect(er).toMatch(/reset\(\)/);
    expect(er).not.toMatch(/error\.(message|stack)/); // never show a family the raw error
  });
  it("Leo's picture files are real", () => {
    const m = readFileSync("src/components/app/Oops.tsx", "utf8");
    const base = /const LEO = "([^"]+)"/.exec(m)?.[1];
    expect(base).toBeTruthy();
    for (const f of ["-300.avif", "-600.avif", "-300.webp", "-600.webp"]) expect(existsSync(`public${base}${f}`), f).toBe(true);
  });
});
