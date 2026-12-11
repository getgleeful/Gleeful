import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { VoiceEvents, VoiceProvider, SessionInfo } from "@/lib/voice/provider";
import { capPolicy, capText, breakText } from "@/lib/session/cap";

/** Founder, 11 Dec 2026: the 15-minute hard stop cut a family's good lesson. Families are not cut at 15. */
class Fake implements VoiceProvider {
  static last: Fake;
  readonly mode = "demo" as const;
  micAvailable = true;
  calls: string[] = [];
  constructor(public ev: VoiceEvents, public info: SessionInfo) { Fake.last = this; }
  async connect() { this.ev.onStatus("connecting"); this.ev.onStatus("connected"); }
  disconnect() { this.calls.push("disconnect"); this.ev.onStatus("disconnected"); }
  sendText(t: string) { this.calls.push(`text:${t}`); }
  sendEvent() {}
  interrupt() {}
  greet() {}
  listenOnce() {}
  cancelListening() {}
  setMicEnabled() {}
  getOutputLevel() { return 0; }
  getInputLevel() { return 0; }
  submitToolResult() {}
}

let familyNow = false;
async function load(family: boolean, late = false) {
  familyNow = family && !late;
  vi.resetModules();
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} });
  vi.stubGlobal("navigator", { userAgent: "test" });
  vi.doMock("@/lib/brain/reach", async (orig) => ({ ...(await orig<object>()), probeState: () => ({ configured: true, testerRequired: false, signedIn: familyNow, consented: familyNow, entitled: true }) }));
  const { session } = await import("@/lib/session/controller");
  const { useSession } = await import("@/lib/session/store");
  session.setProviderFactory((ev, info) => new Fake(ev, info));
  session.chooseTeacher("leo");
  await session.start();
  return { session, s: () => useSession.getState(), p: Fake.last };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.doUnmock("@/lib/brain/reach"); });

describe("session cap policy", () => {
  it("visitors keep the short cap; families get a break and a long cap", () => {
    expect(capPolicy({ signedIn: false, consented: false })).toMatchObject({ capMin: 15, breakMin: null, family: false });
    expect(capPolicy({ signedIn: true, consented: false })).toMatchObject({ capMin: 15, family: false });
    expect(capPolicy({ signedIn: true, consented: true })).toMatchObject({ capMin: 120, breakMin: 45, family: true });
    expect(capText(capPolicy({ signedIn: false, consented: false }))).toMatch(/15-minute/);
    expect(breakText(45)).toMatch(/keep going/i);
  });

  it("a family lesson is still running at 16 minutes and shows a break note at 45", async () => {
    const { s } = await load(true);
    vi.advanceTimersByTime(16 * 60_000);
    expect(s().status).toBe("connected");
    expect(s().banner).toBeNull();
    vi.advanceTimersByTime(29 * 60_000);
    expect(s().status).toBe("connected");
    expect(s().banner?.text).toMatch(/45 minutes/);
  });

  it("a visitor lesson ends at 15 minutes, but never mid-sentence", async () => {
    const { s, p } = await load(false);
    vi.advanceTimersByTime(15 * 60_000 - 1000);
    p.ev.onResponseCreated("r");
    p.ev.onAudioStart("r", 0);
    vi.advanceTimersByTime(3000);
    expect(s().status).toBe("connected"); // still talking: waits
    p.ev.onAudioStop("r");
    vi.advanceTimersByTime(600);
    expect(s().status).toBe("disconnected");
    expect(s().banner?.text).toMatch(/15-minute/);
  });

  it("a family whose account check answered after Start still gets the family limit (tester, 12 Dec)", async () => {
    const { s } = await load(true, true);
    familyNow = true; // the check answers a moment later
    vi.advanceTimersByTime(16 * 60_000);
    expect(s().status).toBe("connected");
    vi.advanceTimersByTime(30 * 60_000);
    expect(s().banner?.text).toMatch(/45 minutes/);
  });
  it("a stuck line cannot hold the lesson open forever", async () => {
    const { s, p } = await load(false);
    vi.advanceTimersByTime(15 * 60_000 - 1000);
    p.ev.onResponseCreated("r");
    p.ev.onAudioStart("r", 0);
    vi.advanceTimersByTime(25_000);
    expect(s().status).toBe("disconnected");
  });
});
