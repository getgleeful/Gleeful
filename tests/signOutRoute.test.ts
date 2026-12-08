/**
 * The Sign out buttons are plain form POSTs. The site sends Referrer-Policy: no-referrer, so the browser labels them
 * "Origin: null" (Fetch spec) next to Sec-Fetch-Site: same-origin. A 403 here left a parent on a blank page (8 Dec 2026).
 */
import { describe, expect, it } from "vitest";
import { POST } from "@/app/auth/sign-out/route";

const call = (h: Record<string, string>) => POST(new Request("https://gleeful.test/auth/sign-out", { method: "POST", headers: { host: "gleeful.test", ...h } }));

describe("POST /auth/sign-out", () => {
  it("a form POST from our own page (Origin null + same-origin) signs out and goes home", async () => {
    const res = await call({ origin: "null", "sec-fetch-site": "same-origin" });
    expect(res.status).toBe(303);
    expect(new URL(res.headers.get("location") ?? "").pathname).toBe("/");
  });
  it("a request from another site is refused", async () => {
    expect((await call({ origin: "https://evil.example", "sec-fetch-site": "cross-site" })).status).toBe(403);
    expect((await call({ origin: "null", "sec-fetch-site": "cross-site" })).status).toBe(403);
    expect((await call({ origin: "null" })).status).toBe(403);
  });
  it("a script on our own page (real Origin) still works", async () => {
    expect((await call({ origin: "https://gleeful.test", "sec-fetch-site": "same-origin" })).status).toBe(303);
  });
});
