import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { StoryStep, VoiceEvents, VoiceProvider, SessionInfo } from "@/lib/voice/provider";
import type { Brain, BrainInput, Segment } from "@/lib/brain/types";
import { parseLearnStory, type LearnStory } from "@/lib/learn/story";

const RAW = {
  beats: [
    { visual: "flag_philippines", text: "Long ago, brave sailors crossed a wide sea." },
    { visual: "date_card", card: "1521", text: "In 1521 a fleet reached the islands." },
    { visual: "place_card", card: "Cebu", text: "They first landed near Cebu." },
  ],
  pause: { question: "Would you like to know more about the sailors?", topic: "the first sailors" },
  check: { question: "Where did the sailors land first?", options: ["Cebu", "Manila", "Davao"], correctIndex: 0, hint: "Think of the map pin." },
};
const STORY = parseLearnStory(RAW, { part: 1, hasScene: false })!;
const STORY2 = parseLearnStory({ beats: RAW.beats.slice(0, 2), check: RAW.check }, { part: 2, hasScene: false })!;

class Fake implements VoiceProvider {
  static last: Fake;
  readonly mode = "demo" as const;
  micAvailable = true;
  calls: string[] = [];
  events: BrainInput[] = [];
  local: Segment[][] = [];
  attempts: unknown[] = [];
  constructor(public ev: VoiceEvents, public info: SessionInfo) { Fake.last = this; }
  async connect() { this.ev.onStatus("connecting"); this.ev.onStatus("connected"); }
  disconnect() { this.calls.push("disconnect"); this.ev.onStatus("disconnected"); }
  sendText(t: string) { this.calls.push(`text:${t}`); }
  sendEvent(i: BrainInput) { this.events.push(i); this.calls.push(`event:${i.kind}`); }
  interrupt() { this.calls.push("interrupt"); }
  greet() {}
  listenOnce() {}
  cancelListening() {}
  setMicEnabled() {}
  getOutputLevel() { return 0; }
  getInputLevel() { return 0; }
  submitToolResult() {}
  played: { story: LearnStory; part: number }[] = [];
  playStory(story: LearnStory, part: 1 | 2) { this.played.push({ story, part }); }
  speakLocal(s: Segment[]) { this.local.push(s); }
  /** Part 1 as the provider sends it now: the answer is spoken, then the chooser (no beats yet). */
  choose(id: string, st: LearnStory) {
    this.ev.onResponseCreated(id);
    this.ev.onAudioStart(id, performance.now());
    this.ev.onStoryStep?.(id, { kind: "choose", story: st, part: 1 });
    this.ev.onAudioStop(id);
  }
  recordAttempt(a: unknown) { this.attempts.push(a); }
  /** One whole story reply: created, audio, every beat, end, stop. `upTo` plays only the first n beats (for interrupts). */
  story(id: string, st: LearnStory, part: 1 | 2 = 1, o: { upTo?: number; stop?: boolean } = {}) {
    this.ev.onResponseCreated(id);
    this.ev.onAudioStart(id, performance.now());
    const n = o.upTo ?? st.beats.length;
    for (let i = 0; i < n; i++) this.ev.onStoryStep?.(id, { kind: "beat", idx: i, count: st.beats.length, beat: st.beats[i], part, story: st });
    if (n === st.beats.length) this.ev.onStoryStep?.(id, { kind: "end", story: st, part } as StoryStep);
    if (o.stop !== false && n === st.beats.length) this.ev.onAudioStop(id);
  }
  plain(id: string) { this.ev.onResponseCreated(id); this.ev.onAudioStart(id, performance.now()); this.ev.onAudioStop(id); }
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
  p.plain("greeting");
  return { session, s: () => useSession.getState(), p };
}
beforeEach(() => { store.clear(); vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("story flow in the controller (state machine)", () => {
  it("beats show one at a time with their own visual and progress", async () => {
    const { session, s, p } = await load();
    session.sendText("who was magellan");
    p.story("r1", STORY, 1, { upTo: 1 });
    expect(s().learn).toMatchObject({ phase: "beat", idx: 0, count: 3, part: 1 });
    expect(s().learn!.beat!.visual).toBe("flag_philippines");
    p.ev.onStoryStep!("r1", { kind: "beat", idx: 1, count: 3, beat: STORY.beats[1], part: 1, story: STORY });
    expect(s().learn).toMatchObject({ phase: "beat", idx: 1 });
    expect(s().learn!.beat!.card).toBe("1521");
  });
  it("after the last beat of part 1 the pause card appears (picture kept), and nothing is sent yet", async () => {
    const { session, s, p } = await load();
    session.sendText("who was magellan");
    p.story("r1", STORY);
    expect(s().learn).toMatchObject({ phase: "pause", part: 1, idx: 2 });
    expect(s().learn!.pause!.topic).toBe("the first sailors");
    expect(p.events).toHaveLength(0);
  });
  it("Yes sends one 'more' turn, shows waiting, and a double tap is a no-op", async () => {
    const { session, s, p } = await load();
    session.sendText("who was magellan");
    p.story("r1", STORY);
    session.storyMore();
    session.storyMore();
    expect(p.events).toEqual([{ kind: "more", topic: "the first sailors" }]);
    expect(s().learn!.phase).toBe("waiting");
    expect(s().conv.state).toBe("thinking");
  });
  it("part 2 plays its beats and ends on the check (no second pause)", async () => {
    const { session, s, p } = await load();
    session.sendText("who was magellan");
    p.story("r1", STORY);
    session.storyMore();
    p.story("r2", STORY2, 2);
    expect(s().learn).toMatchObject({ phase: "check", part: 2 });
    expect(s().learn!.pause).toBeNull();
    expect(s().learn!.check!.options).toHaveLength(3);
  });
  it("Yes that comes back without a story (script answered / plain reply) puts the pause back with a kind note; Yes works again", async () => {
    const { session, s, p } = await load();
    session.sendText("who was magellan");
    p.story("r1", STORY);
    session.storyMore();
    p.plain("r2");
    expect(s().learn).toMatchObject({ phase: "pause", failed: true });
    session.storyMore();
    expect(p.events).toHaveLength(2);
    p.story("r3", STORY2, 2);
    expect(s().learn).toMatchObject({ phase: "check", failed: false });
  });
  it("a failed request (error) also puts the pause back", async () => {
    const { session, s, p } = await load();
    session.sendText("q");
    p.story("r1", STORY);
    session.storyMore();
    p.ev.onResponseCreated("r2");
    p.ev.onResponseFailed("r2", "x");
    expect(s().learn).toMatchObject({ phase: "pause", failed: true });
  });
  it("Not now with a check goes to the check and says a kind line; without a check it ends and invites a new question", async () => {
    const { session, s, p } = await load();
    session.sendText("q");
    p.story("r1", STORY);
    session.storyNotNow();
    expect(s().learn!.phase).toBe("check");
    expect(p.local).toHaveLength(1);
    expect(p.local[0][0].say).toMatch(/That's okay/);
    expect(p.events).toHaveLength(0); // no model call: nothing counted
    const noCheck = { ...STORY, check: undefined } as LearnStory;
    session.sendText("another");
    p.story("r3", noCheck);
    session.storyNotNow();
    expect(s().learn).toBeNull();
    expect(p.local).toHaveLength(2);
  });
  it("Not now only works at the pause", async () => {
    const { session, s, p } = await load();
    session.sendText("q");
    p.story("r1", STORY, 1, { upTo: 2 });
    session.storyNotNow();
    expect(s().learn!.phase).toBe("beat");
    expect(p.local).toHaveLength(0);
  });
  it("Stop or a new question during the story drops the card; a late step from the old reply is ignored", async () => {
    const { session, s, p } = await load();
    session.sendText("q");
    p.story("r1", STORY, 1, { upTo: 1 });
    session.interrupt();
    expect(s().learn).toBeNull();
    p.ev.onStoryStep!("r1", { kind: "beat", idx: 1, count: 3, beat: STORY.beats[1], part: 1, story: STORY });
    p.ev.onStoryStep!("r1", { kind: "end", story: STORY, part: 1 });
    expect(s().learn).toBeNull();
    session.sendText("q2");
    p.story("r4", STORY);
    expect(s().learn!.phase).toBe("pause");
    session.sendText("something else");
    expect(s().learn).toBeNull(); // typing a new question at the pause ends it
    p.ev.onStoryStep!("r4", { kind: "end", story: STORY, part: 1 }); // a late end from the old reply
    expect(s().learn).toBeNull();
  });
  it("interrupt while waiting for part 2: the late part never shows", async () => {
    const { session, s, p } = await load();
    session.sendText("q");
    p.story("r1", STORY);
    session.storyMore();
    session.interrupt();
    expect(s().learn).toBeNull();
    p.story("r2", STORY2, 2);
    expect(s().learn).toBeNull();
  });
  it("the strand guard does not nudge over a pause card", async () => {
    const { session, s, p } = await load();
    session.sendText("q");
    p.story("r1", STORY);
    session.interrupt(); // starts the guard
    session.sendText("q2");
    p.story("r5", STORY);
    vi.advanceTimersByTime(5000);
    expect(p.events.filter((e) => e.kind === "resume")).toHaveLength(0);
    expect(s().learn!.phase).toBe("pause");
  });
  it("ending the lesson clears the card", async () => {
    const { session, s, p } = await load();
    session.sendText("q");
    p.story("r1", STORY);
    session.stop();
    expect(s().learn).toBeNull();
  });
});

describe("local line while the last beat is still speaking", () => {
  it("is queued and spoken when the reply ends; a new turn drops it", async () => {
    const { session, s, p } = await load();
    session.sendText("q");
    p.story("r1", STORY, 1, { stop: false }); // pause card is up, last sentence still speaking
    expect(s().conv.state).toBe("speaking");
    session.storyNotNow();
    expect(p.local).toHaveLength(0);
    p.ev.onAudioStop("r1");
    expect(p.local).toHaveLength(1);
    expect(p.local[0][0].say).toMatch(/That's okay/);
    session.sendText("q2");
    p.story("r2", STORY, 1, { stop: false });
    session.storyNotNow();
    session.sendText("q3"); // new turn before the line could play
    p.plain("r3");
    expect(p.local).toHaveLength(1);
  });
});

describe("the chooser (full story or quick version) before any beat", () => {
  it("shows the chooser, waits (no auto-advance, no model call), full plays the whole story", async () => {
    const { session, s, p } = await load();
    session.sendText("who was magellan");
    p.choose("r1", STORY);
    expect(s().learn).toMatchObject({ phase: "choose", part: 1, sober: false });
    vi.advanceTimersByTime(120_000);
    expect(s().learn!.phase).toBe("choose");
    expect(p.played).toHaveLength(0);
    expect(p.events).toHaveLength(0);
    session.storyChoose("full");
    expect(p.played).toHaveLength(1);
    expect(p.played[0].story.beats).toHaveLength(3);
    expect(p.played[0].story.pause).toBeDefined();
    expect(s().learn).toBeNull();
    session.storyChoose("full"); // a double tap is a no-op
    expect(p.played).toHaveLength(1);
  });
  it("quick plays beat 1 only with no pause; the check stays only when beat 1 holds its answer", async () => {
    const { session, p } = await load();
    session.sendText("q");
    const fits = parseLearnStory({ ...RAW, beats: [{ visual: "place_card", card: "Cebu", text: "They first landed near Cebu." }, RAW.beats[1]], check: { question: "Where?", options: ["Cebu", "Manila"], correctIndex: 0 } }, { part: 1, hasScene: false })!;
    p.choose("r1", fits);
    session.storyChoose("quick");
    expect(p.played[0].story.beats).toHaveLength(1);
    expect(p.played[0].story.pause).toBeUndefined();
    expect(p.played[0].story.check?.options[p.played[0].story.check!.correctIndex]).toBe("Cebu");
    session.sendText("q2");
    p.choose("r2", STORY); // STORY's check answer (Cebu) is in beat 3 only
    session.storyChoose("quick");
    expect(p.played[1].story.beats).toHaveLength(1);
    expect(p.played[1].story.check).toBeUndefined();
  });
  it("only works at the chooser, only when idle; a new question or Stop drops the chooser; a late choose step is ignored", async () => {
    const { session, s, p } = await load();
    session.storyChoose("full");
    expect(p.played).toHaveLength(0);
    session.sendText("q");
    p.ev.onResponseCreated("r1"); p.ev.onAudioStart("r1", 0);
    p.ev.onStoryStep!("r1", { kind: "choose", story: STORY, part: 1 });
    session.storyChoose("full"); // still speaking
    expect(p.played).toHaveLength(0);
    p.ev.onAudioStop("r1");
    session.interrupt();
    session.sendText("q2");
    expect(s().learn).toBeNull();
    p.ev.onStoryStep!("r1", { kind: "choose", story: STORY, part: 1 });
    expect(s().learn).toBeNull();
  });
  it("serious history: sober flag reaches the card state and the check feedback is calm", async () => {
    const { session, s, p } = await load();
    session.sendText("q");
    const sober = parseLearnStory({ beats: [{ visual: "title_card", card: "Remembering", text: "The Holocaust was a time when millions of people were harmed." }, { visual: "date_card", card: "1945", text: "We remember it so it never happens again." }], check: { question: "Why do we remember it?", options: ["So it never happens again", "For fun"], correctIndex: 0 } }, { part: 1, hasScene: false })!;
    p.choose("r1", sober);
    expect(s().learn!.sober).toBe(true);
    session.storyChoose("quick");
    p.story("r2", { ...sober, beats: [sober.beats[0]], pause: undefined }, 1);
    const right = sober.check!.correctIndex;
    session.storyAnswer(right);
    expect(s().learn!.result!.say).toBe("That's right.");
    expect(p.local.at(-1)![0].actions).toBeUndefined();
  });
});

describe("the check is graded by code and recorded as counts only", () => {
  const toCheck = async () => {
    const t = await load();
    t.session.sendText("q");
    t.p.story("r1", STORY);
    t.session.storyNotNow();
    return t;
  };
  it("a right answer: result, thumbs up, one attempt with ids only", async () => {
    const { session, s, p } = await toCheck();
    const right = STORY.check!.correctIndex;
    session.storyAnswer(right);
    expect(s().learn!.result).toMatchObject({ correct: true });
    expect(p.attempts).toEqual([{ skill: "story.recall", questionId: "story_check", answerId: `opt_${right}`, correct: true, hintsUsed: 0, context: "taught" }]);
    expect(JSON.stringify(p.attempts)).not.toMatch(/Cebu|sailors|Manila/);
    expect(p.local.at(-1)![0].actions![0].args).toEqual({ gesture: "thumbs_up" });
  });
  it("a wrong answer: hint, the right answer shown, nod, recorded as incorrect", async () => {
    const { session, s, p } = await toCheck();
    const wrong = (STORY.check!.correctIndex + 1) % 3;
    session.storyAnswer(wrong);
    const r = s().learn!.result!;
    expect(r.correct).toBe(false);
    expect(r.say).toMatch(/Not quite/);
    expect(r.say).toContain("Think of the map pin.");
    expect(r.say).toContain(`The answer is ${STORY.check!.options[STORY.check!.correctIndex]}.`);
    expect(p.attempts[0]).toMatchObject({ correct: false });
    expect(p.local.at(-1)![0].actions![0].args).toEqual({ gesture: "nod" });
  });
  it("one try only: a second tap and hostile indexes are ignored", async () => {
    const { session, s, p } = await toCheck();
    session.storyAnswer(1);
    const first = s().learn!.result;
    session.storyAnswer(0);
    session.storyAnswer(2);
    expect(s().learn!.result).toBe(first);
    expect(p.attempts).toHaveLength(1);
    const t2 = await toCheck();
    for (const bad of [-1, 3, 1.5, NaN, "0" as never, undefined as never]) t2.session.storyAnswer(bad);
    expect(t2.s().learn!.result).toBeNull();
    expect(t2.p.attempts).toHaveLength(0);
  });
  it("no answer is possible outside the check phase", async () => {
    const { session, s, p } = await load();
    session.sendText("q");
    p.story("r1", STORY);
    session.storyAnswer(0);
    expect(s().learn!.result).toBeNull();
    expect(p.attempts).toHaveLength(0);
  });
  it("part 2's check is the one shown after Yes, not part 1's", async () => {
    const { session, s, p } = await load();
    session.sendText("q");
    p.story("r1", STORY);
    session.storyMore();
    p.story("r2", { ...STORY2, check: { question: "A different question?", options: ["a1", "b1"], correctIndex: 1 } }, 2);
    expect(s().learn!.check!.question).toBe("A different question?");
  });
});

describe("ScriptedProvider plays a story through the normal speaking path", () => {
  it("answer sentence, then one step per beat, then the end, before the audio stops; interrupt stops the rest", async () => {
    vi.resetModules();
    vi.stubGlobal("localStorage", { getItem: () => null, setItem() {}, removeItem() {} });
    const { ScriptedProvider } = await import("@/lib/voice/scriptedProvider");
    const order: string[] = [];
    const ev: VoiceEvents = {
      onStatus() {}, onUserSpeechStart() {}, onUserSpeechStop() {}, onUserTranscript() {}, onResponseCreated: () => order.push("created"),
      onAudioStart: () => order.push("start"), onAudioStop: () => order.push("stop"), onResponseFailed: () => order.push("failed"),
      onAssistantTranscript: (_i, d) => order.push(`say:${d.slice(0, 12)}`), onToolCall: (_i, _c, n) => order.push(`tool:${n}`),
      onStoryStep: (_i, st) => order.push(st.kind === "beat" ? `beat${st.idx}` : st.kind), onUsage() {}, onError() {},
    };
    const brain: Brain = { kind: "model", respond: () => ({ segments: [{ say: "Magellan sailed here." }], story: STORY }) };
    const store2 = { startSession: async () => ({ version: 1, learnerId: "x", teacher: null, sessions: 1, attempts: [] }), recordAttempt: async () => {} } as never;
    const p = new ScriptedProvider(ev, { teacher: "leo", world: () => "classroom" }, brain, store2);
    p.sendText("who was magellan");
    await vi.advanceTimersByTimeAsync(120_000);
    // part 1: the answer, then the chooser; nothing else plays until the child chooses
    expect(order).toEqual(["created", "start", "say:Magellan sai", "choose", "stop"]);
    order.length = 0;
    p.playStory(STORY, 1);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(order).toEqual(["created", "start", "beat0", "say:Long ago, br", "beat1", "say:In 1521 a fl", "beat2", "say:They first l", "end", "stop"]);
    // interrupt in the middle: no later beat and no end
    order.length = 0;
    p.sendText("again");
    await vi.advanceTimersByTimeAsync(3000);
    p.interrupt();
    const seen = order.length;
    await vi.advanceTimersByTimeAsync(120_000);
    expect(order.length).toBe(seen);
    expect(order).not.toContain("end");
  });
});
