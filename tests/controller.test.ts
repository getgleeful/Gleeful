import { KIT_DEMO_MS } from "@/lib/session/controller";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { VoiceEvents, VoiceProvider, SessionInfo } from "@/lib/voice/provider";
import type { BrainInput } from "@/lib/brain/types";

/** Fake provider: records what the controller asks for; the test drives its events. */
class Fake implements VoiceProvider {
  static last: Fake;
  readonly mode = "demo" as const;
  micAvailable = true;
  calls: string[] = [];
  events: BrainInput[] = [];
  results: string[] = [];
  constructor(public ev: VoiceEvents, public info: SessionInfo) { Fake.last = this; }
  async connect() { this.ev.onStatus("connecting"); this.ev.onStatus("connected"); }
  disconnect() { this.calls.push("disconnect"); this.ev.onStatus("disconnected"); }
  sendText(t: string) { this.calls.push(`text:${t}`); }
  sendEvent(i: BrainInput) { this.events.push(i); this.calls.push(`event:${i.kind}`); }
  interrupt() { this.calls.push("interrupt"); }
  greet() { this.calls.push("greet"); }
  listenOnce() { this.calls.push("listen"); }
  cancelListening() { this.calls.push("cancelListen"); }
  setMicEnabled() {}
  getOutputLevel() { return 0; }
  getInputLevel() { return 0; }
  submitToolResult(_id: string, out: string) { this.results.push(out); }
  /** Play one whole reply: created → audio → tool calls → stop. */
  reply(id: string, tools: [string, object][] = [], stop = true) {
    this.ev.onResponseCreated(id);
    this.ev.onAudioStart(id, performance.now());
    tools.forEach(([n, a], i) => this.ev.onToolCall(id, `${id}_${i}`, n, JSON.stringify(a)));
    if (stop) this.ev.onAudioStop(id);
  }
}

const store = new Map<string, string>();
async function load() {
  vi.resetModules();
  vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
  vi.stubGlobal("navigator", { userAgent: "test" });
  const { session } = await import("@/lib/session/controller");
  const { useSession } = await import("@/lib/session/store");
  session.setProviderFactory((ev, info) => new Fake(ev, info));
  session.chooseTeacher("leo");
  await session.start();
  const p = Fake.last;
  p.reply("greeting");
  return { session, s: () => useSession.getState(), p };
}

beforeEach(() => { store.clear(); vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("session controller", () => {
  it("needs a chosen teacher before starting", async () => {
    vi.resetModules();
    const { session } = await import("@/lib/session/controller");
    const { useSession } = await import("@/lib/session/store");
    session.setProviderFactory((ev, info) => new Fake(ev, info));
    await session.start();
    expect(useSession.getState().status).toBe("disconnected");
  });

  it("greeting plays from idle and is not a measured turn", async () => {
    const { s, p } = await load();
    expect(p.calls).toContain("greet");
    expect(s().conv.state).toBe("idle");
    expect(s().results).toHaveLength(0);
  });

  it("validated tool calls update choices, invites, questions; invalid ones are rejected", async () => {
    const { session, s, p } = await load();
    session.sendText("hi");
    p.reply("r1", [["offerChoices", { choices: [{ id: "mars", label: "Mars" }] }], ["pointAt", { target: "rock_1" }]], false);
    expect(s().choices).toEqual([{ id: "mars", label: "Mars" }]);
    expect(s().rejectedCommands).toBe(1); // rock_1 is not in the classroom
    expect(p.results.at(-1)).toMatch(/target must be one of/);
  });

  it("openWorld starts a trip; arrival switches world and asks the teacher to speak", async () => {
    const { session, s, p } = await load();
    session.sendText("mars");
    p.reply("r1", [["openWorld", { world: "mars" }]], false);
    expect(s().transit).toMatchObject({ from: "classroom", to: "mars", style: "space_flight" });
    // Mid-flight, while still talking: cruise is queued, not spoken over the teacher.
    session.transitEvent("cruise");
    expect(p.events).toHaveLength(0);
    p.ev.onAudioStop("r1");
    expect(p.events.map((e) => e.kind)).toEqual(["transit_cruise"]);
    p.reply("c1");
    session.transitEvent("arrived");
    expect(s().world).toBe("mars");
    expect(s().transit).toBeNull();
    expect(p.events.at(-1)).toEqual({ kind: "world_ready", world: "mars" });
    // The arrival reply (teacher-initiated, from idle) is accepted and spoken.
    p.ev.onResponseCreated("a1");
    p.ev.onAudioStart("a1", 0);
    expect(s().conv.state).toBe("speaking");
  });

  it("going home from a planet is a return flight, not a blank fade, and lands in class", async () => {
    const { session, s, p } = await load();
    session.sendText("mars");
    p.reply("r1", [["openWorld", { world: "mars" }]], false);
    session.transitEvent("arrived");
    p.ev.onAudioStop("r1");
    p.reply("a1");
    session.sendText("back to class");
    p.reply("r2", [["openWorld", { world: "classroom" }]], false);
    expect(s().transit).toMatchObject({ from: "mars", to: "classroom", style: "space_return" });
    // No mid-flight line on the way home (the outbound cruise line is about the planet ahead).
    session.transitEvent("cruise");
    p.ev.onAudioStop("r2");
    expect(p.events.map((e) => e.kind)).not.toContain("transit_cruise");
    session.transitEvent("arrived");
    expect(s().world).toBe("classroom");
    expect(s().transit).toBeNull();
  });

  it("a stale cruise line is dropped once we have landed", async () => {
    const { session, s, p } = await load();
    session.sendText("mars");
    p.reply("r1", [["openWorld", { world: "mars" }]], false);
    session.transitEvent("cruise");
    session.transitEvent("arrived");
    p.ev.onAudioStop("r1");
    expect(p.events.map((e) => e.kind)).toEqual(["world_ready"]);
    expect(s().world).toBe("mars");
  });

  it("tap only works on interactive objects of the current world, and opens inspection", async () => {
    const { session, s, p } = await load();
    session.tap("rock_1"); // not in the classroom
    expect(p.events).toHaveLength(0);
    // Go to Mars
    session.sendText("mars");
    p.reply("r1", [["openWorld", { world: "mars" }]]);
    session.transitEvent("arrived");
    p.reply("a1", [["inviteTap", { target: "rock_1" }]]);
    expect(s().invite).toBe("rock_1");
    session.tap("rock_1");
    expect(s().inspecting).toBe("rock_1");
    expect(s().invite).toBeNull();
    expect(p.events.at(-1)).toEqual({ kind: "tap", target: "rock_1" });
    expect(s().conv.state).toBe("thinking");
  });

  it("a spoken question puts the inspected object back (the teacher never walks off holding the rock)", async () => {
    const { session, s, p } = await load();
    session.sendText("mars");
    p.reply("r1", [["openWorld", { world: "mars" }]]);
    session.transitEvent("arrived");
    p.reply("a1", [["inviteTap", { target: "rock_1" }]]);
    session.tap("rock_1");
    expect(s().inspecting).toBe("rock_1");
    p.ev.onUserTranscript("can we see the volcano");
    expect(s().inspecting).toBeNull();
  });

  it("answers go through only for the open question and its real options", async () => {
    const { session, s, p } = await load();
    session.sendText("mars");
    p.reply("r1", [["openWorld", { world: "mars" }]]);
    session.transitEvent("arrived");
    p.reply("a1", [["askQuestion", { questionId: "q_red" }]]);
    expect(s().question).toEqual({ id: "q_red", world: "mars" });
    session.answer("not_an_option");
    expect(p.events.filter((e) => e.kind === "answer")).toHaveLength(0);
    session.answer("rust");
    expect(p.events.at(-1)).toEqual({ kind: "answer", questionId: "q_red", optionId: "rust" });
    expect(s().question).toBeNull();
  });

  it("a choice from the old turn cannot be used after the child moves on", async () => {
    const { session, s, p } = await load();
    session.sendText("hi");
    p.reply("r1", [["offerChoices", { choices: [{ id: "mars", label: "Mars" }] }]]);
    session.sendText("something else"); // new turn clears old choices
    expect(s().choices).toEqual([]);
    session.choose("mars");
    expect(p.events.filter((e) => e.kind === "choice")).toHaveLength(0);
  });

  it("interrupt mid-reply: old tool calls are dropped and never change the scene", async () => {
    const { session, s, p } = await load();
    session.sendText("hi");
    p.ev.onResponseCreated("r1");
    p.ev.onAudioStart("r1", 0);
    session.interrupt();
    expect(s().conv.state).toBe("idle");
    p.ev.onToolCall("r1", "c", "openWorld", JSON.stringify({ world: "mars" }));
    expect(s().transit).toBeNull();
    expect(s().staleDropped).toBeGreaterThan(0);
  });

  it("tap-to-talk while the teacher speaks interrupts him, then listens", async () => {
    const { session, s, p } = await load();
    session.sendText("hi");
    p.ev.onResponseCreated("r1");
    p.ev.onAudioStart("r1", 0);
    session.talk();
    expect(p.calls.slice(-2)).toEqual(["interrupt", "listen"]);
    expect(s().conv.state).toBe("idle");
    p.ev.onUserSpeechStart(1);
    expect(s().listening).toBe(true);
    p.ev.onUserSpeechStop(2, 1.5);
    expect(s().conv.state).toBe("thinking");
  });

  it("mic denied or nothing heard: back to idle with a helpful message", async () => {
    const { s, p } = await load();
    p.ev.onUserSpeechStart(1);
    p.ev.onListenFailed?.("denied");
    expect(s().conv.state).toBe("idle");
    expect(s().micAvailable).toBe(false);
    expect(s().banner?.text).toMatch(/blocked/);
  });

  it("End clears trip state; Start again begins fresh in the classroom", async () => {
    const { session, s, p } = await load();
    session.sendText("mars");
    p.reply("r1", [["openWorld", { world: "mars" }]]);
    session.transitEvent("arrived");
    session.stop();
    expect(s().status).toBe("disconnected");
    await session.start();
    expect(s().world).toBe("classroom");
    expect(s().transit).toBeNull();
  });

  it("timeout fails the turn and silences any late reply", async () => {
    const { session, s, p } = await load();
    session.sendText("hi");
    vi.advanceTimersByTime(12500);
    expect(s().conv.state).toBe("idle");
    expect(s().results.at(-1)?.outcome).toBe("failed");
    expect(p.calls).toContain("interrupt");
    p.ev.onResponseCreated("late");
    expect(p.calls.filter((c) => c === "interrupt").length).toBeGreaterThanOrEqual(2);
  });

  it("reviewer H1: an interrupt never releases a queued line straight over the child", async () => {
    const { session, p } = await load();
    session.sendText("mars");
    p.reply("r1", [["openWorld", { world: "mars" }]], false); // still speaking
    session.transitEvent("arrived"); // queued behind the speech
    session.talk(); // child taps the mic: interrupt + listen
    expect(p.events.filter((e) => e.kind === "world_ready")).toHaveLength(0);
    p.ev.onUserSpeechStart(1);
    vi.advanceTimersByTime(2000);
    expect(p.events.filter((e) => e.kind === "world_ready")).toHaveLength(0); // still the child's turn
  });

  it("reviewer H1: tap-to-talk silences a line that is about to start even when the state says idle", async () => {
    const { session, p } = await load();
    const before = p.calls.filter((c) => c === "interrupt").length;
    session.talk();
    expect(p.calls.filter((c) => c === "interrupt").length).toBe(before + 1);
    expect(p.calls.at(-1)).toBe("listen");
  });

  it("reviewer H2: a queued arrival is delivered when the child's listen ends with silence", async () => {
    const { session, p } = await load();
    session.sendText("mars");
    p.reply("r1", [["openWorld", { world: "mars" }]]);
    p.ev.onUserSpeechStart(1); // listening
    session.transitEvent("arrived");
    p.ev.onListenFailed?.("no-speech");
    expect(p.events.at(-1)).toEqual({ kind: "world_ready", world: "mars" });
  });

  it("reviewer H3: a trip lands even if the 3D scene never reports arrival (no WebGL)", async () => {
    const { session, s, p } = await load();
    session.sendText("mars");
    p.reply("r1", [["openWorld", { world: "mars" }]]);
    expect(s().transit).not.toBeNull();
    vi.advanceTimersByTime(11000);
    expect(s().transit).toBeNull();
    expect(s().world).toBe("mars");
    expect(p.events.at(-1)).toEqual({ kind: "world_ready", world: "mars" });
  });

  it("reviewer M1: tapping the mic again cancels listening and returns to idle", async () => {
    const { session, s, p } = await load();
    session.talk();
    p.ev.onUserSpeechStart(1);
    expect(s().conv.state).toBe("listening");
    session.talk();
    expect(s().conv.state).toBe("idle");
    expect(p.calls).toContain("cancelListen");
  });
  it("tester R4-2: a failed mic tap puts the unanswered choices back", async () => {
    const { session, s, p } = await load();
    session.sendText("hi");
    p.reply("r1", [["offerChoices", { choices: [{ id: "mars", label: "Go to Mars" }, { id: "red", label: "Why red?" }] }]]);
    expect(s().choices).toHaveLength(2);
    session.talk();
    p.ev.onUserSpeechStart(1);
    p.ev.onListenFailed?.("no-speech");
    vi.advanceTimersByTime(2000);
    expect(s().choices.map((c) => c.id)).toEqual(["mars", "red"]);
    expect(p.events.some((e) => e.kind === "resume")).toBe(false); // silent, no extra speech
  });

  it("tester R4-3: Stop during the arrival line never strands the child", async () => {
    const { session, s, p } = await load();
    session.sendText("mars");
    p.reply("r1", [["offerChoices", { choices: [{ id: "x", label: "Old classroom choice" }] }], ["openWorld", { world: "mars" }]]);
    session.transitEvent("arrived");
    expect(s().world).toBe("mars");
    p.ev.onResponseCreated("a1");
    p.ev.onAudioStart("a1", 0);
    session.interrupt(); // Stop before the arrival's choices appear
    vi.advanceTimersByTime(2000);
    expect(p.events.at(-1)).not.toEqual({ kind: "resume" }); // Stop means quiet: no nudge 1.6 s later (practice, 10 Dec 2026)
    vi.advanceTimersByTime(7000);
    // No Mars prompt yet: after the quiet, ask for a short nudge rather than reviving classroom choices.
    expect(p.events.at(-1)).toEqual({ kind: "resume" });
    expect(s().choices.find((c) => c.id === "x")).toBeUndefined();
  });

  it("the stranded-guard stays quiet when the child is already doing something", async () => {
    const { session, s, p } = await load();
    session.sendText("hi");
    p.reply("r1", [["offerChoices", { choices: [{ id: "mars", label: "Go to Mars" }] }]], false);
    session.interrupt();
    session.sendText("what is mars"); // child typed straight away
    vi.advanceTimersByTime(2000);
    expect(p.events.some((e) => e.kind === "resume")).toBe(false);
    expect(s().choices).toHaveLength(0);
  });
});

describe("act commands at the controller", () => {
  const acts = (s: () => { directives: { command: { name: string } }[] }) => s().directives.filter((d) => d.command.name === "act");
  it("a valid act for the current turn is queued for the animator", async () => {
    const { session, s, p } = await load();
    session.sendText("hi");
    p.reply("r1", [["act", { action: "jump" }]], false);
    expect(acts(s)).toHaveLength(1);
    expect(s().rejectedCommands).toBe(0);
  });
  it("a stale-turn act is dropped, never queued", async () => {
    const { session, s, p } = await load();
    session.sendText("hi");
    p.ev.onResponseCreated("r1");
    p.ev.onAudioStart("r1", 0);
    session.interrupt();
    p.ev.onToolCall("r1", "c", "act", JSON.stringify({ action: "jump" }));
    expect(acts(s)).toHaveLength(0);
    expect(s().staleDropped).toBeGreaterThan(0);
  });
  it("swim on Mars (and any id the world does not allow) is rejected, never queued", async () => {
    const { session, s, p } = await load();
    const { useSession } = await import("@/lib/session/store");
    useSession.setState({ world: "mars" });
    session.sendText("hi");
    p.reply("r1", [["act", { action: "swim" }], ["act", { action: "eat" }], ["act", { action: "__proto__" }]], false);
    expect(acts(s)).toHaveLength(0);
    expect(s().rejectedCommands).toBe(3);
    p.reply("r2", [["act", { action: "jump" }]], false);
    expect(acts(s)).toHaveLength(1);
  });
});


describe("the show table (count, share, sort)", () => {
  const SORT = { move: "sort", bins: ["Living", "Nonliving"], items: [{ thing: "frog", bin: 0 }, { thing: "rock", bin: 1 }] };
  it("opens on a validated command, replaces other aids and buttons, and a bad one is refused", async () => {
    const { session, s, p } = await load();
    session.sendText("hi");
    p.reply("r1", [["offerChoices", { choices: [{ id: "a", label: "A" }] }], ["showThings", { move: "count", thing: "apples", count: 3 }]]);
    expect(s().kit?.spec).toMatchObject({ move: "count", n: 3 });
    expect(s().choices).toEqual([]); expect(s().widget).toBeNull();
    session.sendText("more");
    p.reply("r2", [["showThings", { move: "count", thing: "<b>", count: 3 }]]);
    expect(s().rejectedCommands).toBe(1);
    expect(s().kit?.spec).toMatchObject({ n: 3 }); // the good table is still there
    session.sendText("ok");
    p.reply("r3", [["hideThings", {}]]);
    expect(s().kit).toBeNull();
  });
  it("count: taps stop at the last thing, and the tutor gets the child's number and the right one from code", async () => {
    const { session, s, p } = await load();
    session.sendText("hi");
    p.reply("r1", [["showThings", { move: "count", thing: "apples", count: 3 }]]);
    for (let i = 0; i < 5; i++) session.kitTap();
    expect(s().kit?.counted).toBe(3);
    session.kitTell();
    expect(p.events.at(-1)).toEqual({ kind: "kit", move: "count", thing: "apples", value: 3, expect: 3 });
  });
  it("share: deals whole rounds only, and reports each and left over", async () => {
    const { session, s, p } = await load();
    session.sendText("hi");
    p.reply("r1", [["showThings", { move: "share", thing: "apples", count: 7, groups: 3 }]]);
    for (let i = 0; i < 5; i++) session.kitDeal();
    expect(s().kit?.dealt).toBe(2);
    session.kitTell();
    expect(p.events.at(-1)).toEqual({ kind: "kit", move: "share", thing: "apples", value: 2, expect: 2, groups: 3, left: 1 });
  });
  it("sort: a wrong group bounces back and counts a try; the tutor hears only when every thing is in its group", async () => {
    const { session, s, p } = await load();
    session.sendText("hi");
    p.reply("r1", [["showThings", SORT]]);
    session.kitPlace(1);
    expect(s().kit).toMatchObject({ placed: [-1, -1], tries: 1 });
    session.kitTell();
    expect(p.events.filter((e) => e.kind === "kit")).toEqual([]);
    session.kitPlace(0); session.kitPlace(1);
    expect(s().kit?.placed).toEqual([0, 1]);
    vi.advanceTimersByTime(1000);
    expect(p.events.at(-1)).toEqual({ kind: "kit", move: "sort", thing: "frog", value: 2, expect: 2, tries: 1, bins: ["Living", "Nonliving"] });
  });
  it("a trip clears the table, and a table that went before the last thing landed sends nothing", async () => {
    const { session, s, p } = await load();
    session.sendText("hi");
    p.reply("r1", [["showThings", SORT]]);
    session.kitPlace(0); session.kitPlace(1); // all sorted: the tell is due in 900 ms
    session.closeKit();
    vi.advanceTimersByTime(2000);
    expect(p.events.filter((e) => e.kind === "kit")).toEqual([]);
    session.sendText("again");
    p.reply("r2", [["showThings", SORT]]);
    expect(s().kit).not.toBeNull();
    session.sendText("go");
    p.reply("r3", [["openWorld", { world: "mars" }]], false);
    expect(s().kit).toBeNull();
  });
  it("one teaching aid at a time: a picture or a widget replaces the table", async () => {
    const { session, s, p } = await load();
    session.sendText("hi");
    p.reply("r1", [["showThings", SORT]]);
    session.sendText("more");
    p.reply("r2", [["showWidget", { widget: "fraction_bars", bars: [{ parts: 4, shaded: 0 }, { parts: 2, shaded: 1 }], target_num: 1, target_den: 2 }]]);
    expect(s().rejectedCommands).toBe(0);
    expect(s().widget).not.toBeNull(); expect(s().kit).toBeNull();
  });
  it("fast clicks on Tell are one turn, a finished sort is told once, and wrong tries stop at what the server accepts", async () => {
    const { session, p } = await load();
    session.sendText("hi");
    p.reply("r1", [["showThings", { move: "count", thing: "apples", count: 3 }]]);
    session.kitTap();
    for (let i = 0; i < 30; i++) session.kitTell();
    expect(p.events.filter((e) => e.kind === "kit")).toHaveLength(1);
    p.reply("a0"); // the tutor answered and finished: telling the same number again is still not a new turn
    for (let i = 0; i < 5; i++) session.kitTell();
    expect(p.events.filter((e) => e.kind === "kit")).toHaveLength(1);
    session.kitTap(); session.kitTell(); // a new count is
    expect(p.events.filter((e) => e.kind === "kit")).toHaveLength(2);
    p.reply("a1", [["showThings", SORT]]);
    for (let i = 0; i < 150; i++) session.kitPlace(1);
    session.kitPlace(0); session.kitPlace(1);
    vi.advanceTimersByTime(1000);
    p.reply("a2");
    for (let i = 0; i < 5; i++) session.kitTell();
    const sorts = p.events.filter((e) => e.kind === "kit" && e.move === "sort");
    expect(sorts).toHaveLength(1);
    expect(sorts[0]).toMatchObject({ tries: 99 });
  });
  it("I do, you do: the tutor walks to the show spot and does the first one, unless the child already started", async () => {
    const { session, s, p } = await load();
    session.sendText("hi");
    p.reply("r1", [["showThings", { move: "share", thing: "apples", count: 12, groups: 3 }]]);
    expect(s().directives.at(-1)?.command).toEqual({ name: "moveTeacherTo", spot: "show_spot" });
    vi.advanceTimersByTime(KIT_DEMO_MS + 10);
    expect(s().kit).toMatchObject({ dealt: 1, demo: true });
    session.sendText("again");
    p.reply("r2", [["showThings", SORT]]);
    vi.advanceTimersByTime(KIT_DEMO_MS + 10);
    expect(s().kit).toMatchObject({ placed: [0, -1], demo: true }); // the first thing, in its right group (from the tutor's own table)
    session.sendText("more");
    p.reply("r3", [["showThings", { move: "count", thing: "apples", count: 5 }]]);
    session.kitTap(); session.kitTap();
    vi.advanceTimersByTime(KIT_DEMO_MS + 10);
    expect(s().kit).toMatchObject({ counted: 2 }); expect(s().kit?.demo).toBeFalsy();
  });
  it("the tutor never does the whole task: no demo when there is only one step", async () => {
    const { session, s, p } = await load();
    session.sendText("hi");
    p.reply("r1", [["showThings", { move: "count", thing: "apples", count: 1 }]]);
    vi.advanceTimersByTime(KIT_DEMO_MS + 10);
    expect(s().kit).toMatchObject({ counted: 0 }); expect(s().kit?.demo).toBeFalsy();
    session.sendText("again");
    p.reply("r2", [["showThings", { move: "share", thing: "apples", count: 5, groups: 3 }]]);
    vi.advanceTimersByTime(KIT_DEMO_MS + 10);
    expect(s().kit).toMatchObject({ dealt: 0 }); expect(s().kit?.demo).toBeFalsy();
  });
  it("the table is cleared when the lesson leaves the classroom or ends", async () => {
    const { session, s, p } = await load();
    session.sendText("hi");
    p.reply("r1", [["showThings", SORT]]);
    session.stop();
    expect(s().kit).toBeNull();
  });
});

describe("pretend weather", () => {
  /** Weather only happens outdoors (11 Dec 2026): walk to the garden first. */
  const outside = (session: { sendText(t: string): void; transitEvent(e: "arrived"): void }, p: Fake) => {
    session.sendText("let's go outside");
    p.reply("go", [["openWorld", { world: "garden" }]]);
    session.transitEvent("arrived");
    p.reply("arrived");
  };
  it("no weather indoors: the classroom refuses it", async () => {
    const { session, s, p } = await load();
    session.sendText("what is rain like?");
    p.reply("r1", [["setWeather", { weather: "rain" }]]);
    expect(s().weather).toBeNull();
    expect(s().rejectedCommands).toBe(1);
  });
  it("it stays a little longer while the tutor is still talking, but never past the cap", async () => {
    const { WEATHER_AUTO_CLEAR_MS, WEATHER_MAX_MS } = await import("@/lib/weather/spec");
    const { session, s, p } = await load();
    outside(session, p);
    session.sendText("rain?");
    p.reply("r1", [["setWeather", { weather: "rain" }]], false); // still speaking
    vi.advanceTimersByTime(WEATHER_AUTO_CLEAR_MS + 2000);
    expect(s().weather?.kind).toBe("rain");
    vi.advanceTimersByTime(WEATHER_MAX_MS - WEATHER_AUTO_CLEAR_MS);
    expect(s().weather).toBeNull();
  });
  it("setWeather turns it on, a newer one replaces it and restarts the clock, it switches itself off, and the child can close it", async () => {
    const { WEATHER_AUTO_CLEAR_MS } = await import("@/lib/weather/spec");
    const { session, s, p } = await load();
    outside(session, p);
    session.sendText("what is snow like?");
    p.reply("r1", [["setWeather", { weather: "snow" }]]);
    expect(s().weather?.kind).toBe("snow");
    vi.advanceTimersByTime(WEATHER_AUTO_CLEAR_MS - 1000);
    session.sendText("and rain?");
    p.reply("r2", [["setWeather", { weather: "rain" }]]);
    vi.advanceTimersByTime(WEATHER_AUTO_CLEAR_MS - 1000);
    expect(s().weather?.kind).toBe("rain"); // the first timer must not clear the newer weather
    vi.advanceTimersByTime(1500);
    expect(s().weather).toBeNull();
    session.sendText("again");
    p.reply("r3", [["setWeather", { weather: "fog" }]]);
    expect(s().weather?.kind).toBe("fog");
    session.closeWeather();
    expect(s().weather).toBeNull();
  });
  it("clear switches it off, an invalid kind changes nothing, and travelling ends it", async () => {
    const { session, s, p } = await load();
    outside(session, p);
    session.sendText("storm");
    p.reply("r1", [["setWeather", { weather: "storm" }]]);
    expect(s().weather?.kind).toBe("storm");
    session.sendText("tornado");
    p.reply("r2", [["setWeather", { weather: "tornado" }]]);
    expect(s().weather?.kind).toBe("storm");
    session.sendText("wind");
    p.reply("r3", [["setWeather", { weather: "clear" }]]);
    expect(s().weather).toBeNull();
    session.sendText("again");
    p.reply("r4", [["setWeather", { weather: "rain" }]]);
    session.sendText("go to mars");
    p.reply("r5", [["openWorld", { world: "mars" }]]);
    expect(s().weather).toBeNull();
  });
  it("what the child closed stays closed for the next replies, but another kind is fine", async () => {
    const { session, s, p } = await load();
    outside(session, p);
    session.sendText("storm");
    p.reply("r1", [["setWeather", { weather: "storm" }]]);
    session.closeWeather();
    expect(s().weather).toBeNull();
    session.sendText("tell me more");
    p.reply("r2", [["setWeather", { weather: "storm" }]]);
    expect(s().weather).toBeNull(); // the tutor cannot put it straight back
    session.sendText("what about snow");
    p.reply("r3", [["setWeather", { weather: "snow" }]]);
    expect(s().weather?.kind).toBe("snow");
    session.sendText("a storm again please");
    p.reply("r4", [["setWeather", { weather: "storm" }]]);
    p.reply("r5", [["setWeather", { weather: "storm" }]]);
    session.sendText("and again");
    p.reply("r6", [["setWeather", { weather: "storm" }]]);
    expect(s().weather?.kind).toBe("storm"); // a few turns later, the child asking again is honoured
  });
  it("a story picture ends the weather instead of hiding it with the clock still running", async () => {
    const { session, s, p } = await load();
    outside(session, p);
    session.sendText("rain");
    p.reply("r1", [["setWeather", { weather: "rain" }]]);
    session.sendText("story");
    p.reply("r2", [["showScene", { setting: "seaside", era: "Long ago", props: [], figure: "magellan" }]]);
    expect(s().weather).toBeNull();
  });
});


describe("quick games", () => {
  const QUIZ = { game: "quiz", title: "Plants", questions: [{ q: "What do plants drink?", options: ["Water", "Sand"], answer: 0 }, { q: "Where do roots grow?", options: ["Sky", "Soil"], answer: 1 }] };
  const MATCH = { game: "match", title: "Homes", pairs: [{ a: "Bird", b: "Nest" }, { a: "Bee", b: "Hive" }, { a: "Fish", b: "Pond" }] };
  it("the app runs the game and tells the tutor the score once, as one turn", async () => {
    const { session, s, p } = await load();
    session.sendText("let's play");
    p.reply("r1", [["offerChoices", { choices: [{ id: "a", label: "A" }] }], ["playGame", QUIZ]]);
    expect(s().game?.spec.kind).toBe("quiz");
    expect(s().choices).toEqual([]); // the game takes the floor
    session.gamePick(1); // wrong: try again, no turn sent
    expect(s().game?.play.wrong).toEqual([1]);
    session.gamePick(0);
    expect(s().game?.play.solved).toBe(true);
    vi.advanceTimersByTime(1200);
    expect(s().game?.play.round).toBe(1);
    session.gamePick(1);
    vi.advanceTimersByTime(1200);
    expect(s().game?.play.done).toBe(true);
    expect(p.events.filter((e) => e.kind === "game")).toEqual([]);
    vi.advanceTimersByTime(1000);
    expect(p.events.filter((e) => e.kind === "game")).toEqual([{ kind: "game", game: "quiz", title: "Plants", score: 1, total: 2, tries: 1 }]);
    session.gameTell(); session.gameTell();
    vi.advanceTimersByTime(20_000);
    expect(p.events.filter((e) => e.kind === "game").length).toBe(1); // never twice
    p.reply("r2");
    session.sendText("what next?");
    expect(s().game).toBeNull(); // the finished game leaves when the child moves on
  });
  it("a game the child closed does not come straight back", async () => {
    const { session, s, p } = await load();
    session.sendText("play");
    p.reply("r1", [["playGame", QUIZ]]);
    session.closeGame();
    session.sendText("hmm");
    p.reply("r2", [["playGame", QUIZ]]);
    expect(s().game).toBeNull();
    session.sendText("a"); p.reply("r3");
    session.sendText("b"); p.reply("r4");
    session.sendText("ok let's play");
    p.reply("r5", [["playGame", QUIZ]]);
    expect(s().game).not.toBeNull();
  });
  it("waits for the tutor to stop talking before it reports", async () => {
    const { session, s, p } = await load();
    session.sendText("play");
    p.reply("r1", [["playGame", MATCH]], false); // still speaking
    for (const i of [0, 1, 2]) { session.gameHold(i); session.gameJoin(i); }
    expect(s().game?.play.done).toBe(true);
    vi.advanceTimersByTime(3000);
    expect(p.events.filter((e) => e.kind === "game").length).toBe(0);
    p.ev.onAudioStop("r1");
    vi.advanceTimersByTime(2000);
    expect(p.events.filter((e) => e.kind === "game")).toEqual([{ kind: "game", game: "match", title: "Homes", score: 3, total: 3, tries: 0 }]);
  });
  it("an invalid game is rejected; closing or travelling clears it; another aid replaces it", async () => {
    const { session, s, p } = await load();
    session.sendText("play");
    p.reply("r1", [["playGame", { game: "quiz", questions: [] }]]);
    expect(s().game).toBeNull();
    expect(s().rejectedCommands).toBe(1);
    session.sendText("play");
    p.reply("r2", [["playGame", QUIZ]]);
    session.sendText("show");
    p.reply("r4", [["showWidget", { widget: "number_line", min: 0, max: 10, step: 1 }]]);
    expect(s().game).toBeNull(); expect(s().widget).not.toBeNull();
    session.sendText("play");
    p.reply("r5", [["playGame", QUIZ]]);
    expect(s().widget).toBeNull();
    session.sendText("go");
    p.reply("r6", [["openWorld", { world: "mars" }]]);
    expect(s().game).toBeNull();
  });
});

describe("practice 10 Dec 2026: the mic and Stop felt clunky", () => {
  it("Stop means quiet: the tutor does not start talking again right after it, only one gentle nudge much later", async () => {
    const { STOP_QUIET_MS } = await import("@/lib/session/controller");
    const { session, p } = await load();
    session.sendText("tell me about rust");
    p.reply("r1", [], false); // speaking, nothing on screen to tap
    session.interrupt();
    vi.advanceTimersByTime(STOP_QUIET_MS - 500);
    expect(p.events.filter((e) => e.kind === "resume").length).toBe(0);
    vi.advanceTimersByTime(1000);
    expect(p.events.filter((e) => e.kind === "resume").length).toBe(1);
  });
  it("Stop still puts unanswered buttons back at once, silently", async () => {
    const { session, s, p } = await load();
    session.sendText("hi");
    p.reply("r1", [["offerChoices", { choices: [{ id: "a", label: "Rust" }, { id: "b", label: "Paint" }] }]], false);
    session.interrupt();
    vi.advanceTimersByTime(2000);
    expect(s().choices.map((c) => c.id)).toEqual(["a", "b"]);
    expect(p.events.filter((e) => e.kind === "resume").length).toBe(0);
  });
  it("a second mic tap right after 'done talking' does not start a new recording or cut the answer off", async () => {
    const { session, p } = await load();
    (p as unknown as { stopListening: () => void }).stopListening = () => { p.calls.push("stopListen"); };
    session.talk();
    p.ev.onUserSpeechStart(0);
    session.talk(); // done talking
    p.ev.onUserSpeechStop(1, 1);
    const before = p.calls.filter((c) => c === "listen").length;
    session.talk(); // the double tap
    expect(p.calls.filter((c) => c === "listen").length).toBe(before);
    expect(p.calls.filter((c) => c === "interrupt").length).toBe(1); // only the one from the first tap
    vi.advanceTimersByTime(2000);
    session.talk(); // later, a real new tap works
    expect(p.calls.filter((c) => c === "listen").length).toBe(before + 1);
  });
});
