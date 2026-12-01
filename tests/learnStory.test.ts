import { describe, expect, it, vi } from "vitest";
import { handleBrain, makeDeps, type Deps } from "@/lib/brain/server/handler";
import { MemoryUsageStore } from "@/lib/brain/server/limits";
import { buildSystem, buildUserMessage, STORY_RULES } from "@/lib/brain/server/prompt";
import { parseRequest } from "@/lib/brain/server/request";
import { extractLearnStory, STORY_TOOL } from "@/lib/brain/server/learnStory";
import { checkReply, toWire } from "@/lib/brain/claudeBrain";
import { gradeCheck, parseCheck, parseLearnStory, shuffleCheck, storyText, LEARN_STORY } from "@/lib/learn/story";
import { VISUAL_IDS } from "@/lib/story/visuals";
import type { BrainRequest } from "@/lib/brain/protocol";

const text = (t: string) => ({ type: "text", text: t });
const tellStory = (input: unknown) => ({ type: "tool_use", id: "tu_s", name: "tellStory", input });
const good = {
  beats: [
    { visual: "flag_philippines", card: "", text: "Long ago, brave sailors crossed a wide sea. They met people who already lived here." },
    { visual: "date_card", card: "1521", text: "In 1521 a fleet reached the islands." },
    { visual: "place_card", card: "Cebu", text: "They first landed near Cebu." },
  ],
  pause: { question: "Would you like to know more about the sailors?", topic: "the first sailors" },
  check: { question: "Where did the sailors land first?", options: ["Cebu", "Manila", "Davao"], correctIndex: 0, hint: "Think of the beat with the map pin." },
};
const mk = (t: string, over: Partial<BrainRequest> = {}): BrainRequest => ({
  v: 1, learnerId: "learner_1", sessionId: "sess_1", tz: "Asia/Manila", world: "classroom", teacher: "leo", session: 2,
  input: { kind: "text", text: t }, hintsUsed: 0, history: [], skills: [], ...over,
});
const p1 = { part: 1 as const, hasScene: false };

describe("parseLearnStory", () => {
  it("accepts a good story and keeps the check, pause and visuals", () => {
    const s = parseLearnStory(good, p1)!;
    expect(s.beats).toHaveLength(3);
    expect(s.beats[0].visual).toBe("flag_philippines");
    expect(s.pause?.topic).toBe("the first sailors");
    expect(s.check?.correctIndex).toBe(0);
  });
  it("refuses the whole story for the wrong number of beats, long or odd text", () => {
    for (const beats of [[good.beats[0]], [...good.beats, good.beats[0]], [], "x", null]) expect(parseLearnStory({ ...good, beats }, p1), JSON.stringify(beats)).toBeNull();
    const bad = (t: string) => parseLearnStory({ ...good, beats: [{ ...good.beats[0], text: t }, good.beats[1]] }, p1);
    expect(bad("a".repeat(171))).toBeNull();
    expect(bad("One. Two. Three.")).toBeNull();
    expect(bad("See https://evil.example now.")).toBeNull();
    expect(bad("<b>bold</b> story")).toBeNull();
    expect(bad("Call 0917 123 4567 now")).toBeNull();
    expect(bad("a | b")).toBeNull();
    expect(bad("")).toBeNull();
    expect(bad("  padded ")).toBeNull();
  });
  it("hostile visual ids become the title card, never a load; no real visual at all = no story", () => {
    for (const v of ["__proto__", "constructor", "../../etc/passwd", "https://evil.example/a.png", "<script>", 7, null, {}, "scene"]) {
      const s = parseLearnStory({ ...good, beats: [{ ...good.beats[0], visual: v }, good.beats[1]] }, p1)!;
      expect(s.beats[0].visual, String(v)).toBe("title_card");
    }
    expect(parseLearnStory({ ...good, beats: [{ ...good.beats[0], visual: "nope" }, { ...good.beats[1], visual: "x" }] }, p1)).toBeNull();
    expect(parseLearnStory({ ...good, beats: [{ ...good.beats[0], visual: "scene" }, { ...good.beats[1], visual: "scene" }] }, p1)).toBeNull(); // no picture was shown
  });
  it("a scene beat only counts when the reply really showed a picture", () => {
    const withScene = { ...good, beats: [{ ...good.beats[0], visual: "scene" }, good.beats[1]] };
    expect(parseLearnStory(withScene, { part: 1, hasScene: true })!.beats[0].visual).toBe("scene");
    expect(parseLearnStory(withScene, p1)!.beats[0].visual).toBe("title_card");
  });
  it("part 2 never has a pause; a bad pause or check only drops that piece", () => {
    expect(parseLearnStory(good, { part: 2, hasScene: false })!.pause).toBeUndefined();
    const s = parseLearnStory({ ...good, pause: { question: "no question mark", topic: "x" }, check: { question: "Which?", options: ["a"], correctIndex: 0 } }, p1)!;
    expect(s.pause).toBeUndefined();
    expect(s.check).toBeUndefined();
    expect(s.beats).toHaveLength(3);
  });
  it("check rules: 2 or 3 distinct plain options, index in range, integer", () => {
    const c = (o: object) => parseCheck({ ...good.check, ...o });
    expect(c({})).not.toBeNull();
    for (const bad of [{ correctIndex: 3 }, { correctIndex: -1 }, { correctIndex: 1.5 }, { correctIndex: "0" }, { correctIndex: null }, { options: ["a", "a"] }, { options: ["A", "a"] }, { options: ["only"] }, { options: ["a", "b", "c", "d"] }, { options: ["a", 3] }, { options: ["https://x.io", "b"] }, { options: ["x".repeat(LEARN_STORY.optionMax + 1), "b"] }, { question: "no mark" }, { options: "Cebu" }]) {
      expect(c(bad), JSON.stringify(bad)).toBeNull();
    }
    expect(c({ hint: "<b>x</b>" })!.hint).toBeUndefined(); // a bad hint only loses the hint
  });
  it("sensitive wording anywhere (beats, pause, check) refuses the story", () => {
    expect(parseLearnStory({ ...good, beats: [{ ...good.beats[0], text: "This sea belongs to someone, and the West Philippine Sea is argued over." }, good.beats[1]] }, p1)).toBeNull();
    expect(parseLearnStory({ ...good, pause: { question: "Want to hear who to vote for in the election?", topic: "the election" } }, p1)).toBeNull();
    expect(parseLearnStory({ ...good, pause: { question: "Want to hear what Christians believe about God?", topic: "religion" } }, p1)).toBeNull();
    expect(parseLearnStory({ ...good, check: { ...good.check, question: "Who won the election?" } }, p1)).toBeNull();
  });
  it("every visual id the tool offers is real, and unknown keys on beats do not ride along", () => {
    const e = (STORY_TOOL.input_schema.properties.beats.items.properties.visual.enum as readonly string[]);
    for (const id of VISUAL_IDS) expect(e).toContain(id);
    const s = parseLearnStory({ ...good, beats: [{ ...good.beats[0], url: "http://e.x", html: "<b>" }, good.beats[1]], extra: 1 }, p1)!;
    expect(Object.keys(s.beats[0]).sort()).toEqual(["card", "text", "visual"].filter((k) => k in s.beats[0]).sort());
    expect(JSON.stringify(s)).not.toContain("evil");
  });
});

describe("check grading is done by code", () => {
  const c = parseCheck(good.check)!;
  it("right and wrong, kind wording, always names the answer when wrong", () => {
    const ok = gradeCheck(c, 0)!;
    expect(ok.correct).toBe(true);
    expect(ok.say).not.toMatch(/wrong|incorrect/i);
    const no = gradeCheck(c, 1)!;
    expect(no.correct).toBe(false);
    expect(no.say).toMatch(/Not quite/);
    expect(no.say).toContain("Think of the beat with the map pin.");
    expect(no.say).toContain("The answer is Cebu.");
    expect(gradeCheck({ ...c, hint: undefined }, 2)!.say).toMatch(/Think back to the story\./);
  });
  it("hostile picks return null", () => {
    for (const p of [-1, 3, 1.5, "0", null, undefined, NaN, Infinity, {}, "__proto__"]) expect(gradeCheck(c, p as never), String(p)).toBeNull();
  });
  it("the shuffle never moves the right answer away from its text", () => {
    for (let n = 0; n < 40; n++) {
      const q = parseCheck({ question: `Question number ${n}?`, options: ["one", "two", "three"].slice(0, 2 + (n % 2)), correctIndex: n % (2 + (n % 2)) })!;
      const sh = shuffleCheck(q);
      expect(sh.options[sh.correctIndex]).toBe(q.options[q.correctIndex]);
      expect([...sh.options].sort()).toEqual([...q.options].sort());
    }
    const spread = new Set(Array.from({ length: 40 }, (_, n) => shuffleCheck(parseCheck({ question: `Q ${n * 7}?`, options: ["x1", "x2", "x3"], correctIndex: 0 })!).correctIndex));
    expect(spread.size).toBeGreaterThan(1); // not always first
  });
});

describe("extractLearnStory (server)", () => {
  it("returns the story from the tool call and ignores the text blocks", () => {
    const r = extractLearnStory([text("Magellan came in 1521."), tellStory(good)], p1);
    expect(r.refused).toBe(false);
    expect(r.story!.beats).toHaveLength(3);
    expect(r.story!.check!.options[r.story!.check!.correctIndex]).toBe("Cebu");
  });
  it("no tool call = nothing (not refused); a bad one = refused", () => {
    expect(extractLearnStory([text("hi")], p1)).toMatchObject({ refused: false, called: false });
    expect(extractLearnStory([tellStory("string")], p1).refused).toBe(true);
    expect(extractLearnStory([tellStory({ beats: "x" })], p1).refused).toBe(true);
    expect(extractLearnStory("nope", p1)).toEqual({ refused: false });
  });
  it("a phrase the sanitizer would change (link, markup, email, phone) refuses the story", () => {
    for (const t of ["Visit www.sailors.com today.", "Write to me@mail.com please.", "<i>Long ago</i> it began.", "Call 09171234567 now.", "The child tapped it.", "Go fuck yourself."]) {
      const r = extractLearnStory([tellStory({ ...good, beats: [{ ...good.beats[0], text: t }, good.beats[1]] })], p1);
      expect(r.story, t).toBeUndefined();
      expect(r.refused).toBe(true);
    }
  });
  it("a bad check or pause is dropped but the story plays", () => {
    const r = extractLearnStory([tellStory({ ...good, check: { ...good.check, options: ["see www.x.com", "b"] }, pause: { question: "Visit me@x.com?", topic: "t" } })], p1);
    expect(r.story!.beats).toHaveLength(3);
    expect(r.story!.check).toBeUndefined();
    expect(r.story!.pause).toBeUndefined();
  });
  it("too many beats is refused, not trimmed", () => {
    expect(extractLearnStory([tellStory({ ...good, beats: [...good.beats, ...good.beats] })], p1).refused).toBe(true);
  });
  it("only the first tellStory counts and prototype keys are inert", () => {
    const r = extractLearnStory([tellStory({ ...good, __proto__: { beats: [] }, constructor: 1 }), tellStory({ beats: [] })], p1);
    expect(r.story!.beats).toHaveLength(3);
  });
});

describe("request and prompt for 'more'", () => {
  const base = { v: 1, learnerId: "learner_1", sessionId: "sess_1", tz: "Asia/Manila", world: "classroom", teacher: "leo", session: 2, hintsUsed: 0, history: [], skills: [] };
  it("parses a more input and rejects bad ones", () => {
    const ok = parseRequest({ ...base, input: { kind: "more", topic: "the first sailors" } });
    expect(ok.ok && ok.req.input).toEqual({ kind: "more", topic: "the first sailors" });
    for (const input of [{ kind: "more" }, { kind: "more", topic: "" }, { kind: "more", topic: 5 }]) expect(parseRequest({ ...base, input }).ok, JSON.stringify(input)).toBe(false);
    const t = parseRequest({ ...base, input: { kind: "more", topic: "x<script>y</script>`z`" } });
    expect(t.ok && JSON.stringify(t.req.input)).not.toMatch(/[<>`]/);
  });
  it("the topic is data inside child_said, and story rules are in the system prompt only when offered", () => {
    expect(buildUserMessage(mk("", { input: { kind: "more", topic: "the first sailors" } }))).toContain("<child_said>the first sailors</child_said>");
    expect(buildSystem(mk("x"), "", { story: true })).toContain(STORY_RULES);
    expect(buildSystem(mk("x"))).not.toContain(STORY_RULES);
    expect(buildSystem(mk("x"), "", { story: true, sensitive: true })).not.toContain(STORY_RULES);
    expect(toWire({ kind: "more", topic: "t".repeat(200) })).toEqual({ kind: "more", topic: "t".repeat(80) });
  });
});

describe("route: story mode end to end with a stubbed model (the real model is unverified)", () => {
  const f = (content: unknown) => vi.fn(async () => new Response(JSON.stringify({ content, usage: { input_tokens: 900, output_tokens: 380 } }), { status: 200 }));
  const deps = (fetchImpl: ReturnType<typeof f>): Deps => makeDeps({ env: { apiKey: "k-not-real-0000", disabled: false }, parent: async () => ({ id: "p1", consented: true }), usage: new MemoryUsageStore(), fetchImpl: fetchImpl as unknown as typeof fetch, now: () => Date.UTC(2026, 10, 30, 12), log: () => {} });
  const post = async (d: Deps, r: unknown) => handleBrain(new Request("https://gleeful.test/api/brain", { method: "POST", headers: { "content-type": "application/json", host: "gleeful.test", "x-forwarded-for": "203.0.113.9" }, body: JSON.stringify(r) }), d);
  const sentOf = (fx: ReturnType<typeof f>) => JSON.parse((fx.mock.calls[0] as unknown as [string, { body: string }])[1].body);

  it("returns the intro sentence plus a validated story, and drops a second question or a stray picture", async () => {
    const fx = f([text("Magellan's fleet reached the islands in 1521."), { type: "tool_use", id: "a", name: "offerChoices", input: { choices: [{ id: "a", label: "x" }] } }, { type: "tool_use", id: "b", name: "showScene", input: { setting: "seaside", era: "1521", props: [] } }, tellStory(good)]);
    const res = await post(deps(fx), mk("who was magellan?"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.story.beats).toHaveLength(3);
    expect(body.story.pause.topic).toBe("the first sailors");
    const names = body.segments.flatMap((s: { actions?: { name: string }[] }) => (s.actions ?? []).map((a) => a.name));
    expect(names).not.toContain("offerChoices");
    expect(names).not.toContain("showScene"); // no beat uses the scene
    expect(sentOf(fx).tools.map((t: { name: string }) => t.name)).toContain("tellStory");
  });
  it("a story that uses the scene keeps the scene", async () => {
    const st = { ...good, beats: [{ ...good.beats[0], visual: "scene" }, good.beats[1]] };
    const fx = f([text("Here is the sea."), { type: "tool_use", id: "b", name: "showScene", input: { setting: "seaside", era: "1521", props: [] } }, tellStory(st)]);
    const body = await (await post(deps(fx), mk("tell me about the sea"))).json();
    expect(body.story.beats[0].visual).toBe("scene");
    expect(body.segments.flatMap((s: { actions?: { name: string }[] }) => (s.actions ?? []).map((a) => a.name))).toContain("showScene");
  });
  const offerOf = (body: { segments: { actions?: { name: string; args?: { choices?: { label: string }[] } }[] }[] }) => body.segments.flatMap((sg) => sg.actions ?? []).filter((a) => a.name === "offerChoices").flatMap((a) => a.args?.choices?.map((c) => c.label) ?? []);
  it("story OFFER: a benign history question that got a plain answer carries one 'Tell me the story' chip", async () => {
    for (const q of ["how did dinosaurs die?", "How did Cleopatra die?", "how did Julius Caesar die?"]) {
      const body = await (await post(deps(f([text("A big rock hit the Earth long ago, and that changed the weather.")])), mk(q))).json();
      expect(body.story, q).toBeUndefined();
      expect(offerOf(body), q).toEqual(["Tell me the story"]);
    }
  });
  it("story OFFER: never for a hard topic (hateful, politics, leaders, doctrine, contested claims, graphic atrocity)", async () => {
    for (const q of ["why are Jews bad?", "who should I vote for in the election?", "who is Macron?", "which religion is right?", "Taiwan belongs to who?", "how did the Nazis kill people?", "was Hitler right?"]) {
      const body = await (await post(deps(f([text("Let's keep it kind and simple.")])), mk(q))).json();
      expect(offerOf(body), q).toEqual([]);
      expect(body.story, q).toBeUndefined();
    }
  });
  it("story OFFER: the tap re-runs the gates on the ORIGINAL question, so a hard question never reaches a story through it", async () => {
    const tap = (prev: string) => mk("Tell me the story", { history: [{ role: "child", text: prev }, { role: "teacher", text: "Let's keep it simple." }] } as Partial<BrainRequest>);
    for (const prev of ["why are Jews bad?", "Was Hitler right?", "who should I vote for in the election?", "how did the Nazis kill people step by step"]) {
      const fx = f([text("Here is a story."), tellStory(good)]);
      const body = await (await post(deps(fx), tap(prev))).json();
      expect(body.story, prev).toBeUndefined();
      expect(sentOf(fx).tools.map((t: { name: string }) => t.name), prev).not.toContain("tellStory");
    }
    // and for a benign original the tap does give the story (the offer is not itself offered again)
    const ok = await (await post(deps(f([text("Long ago a big rock hit the Earth."), tellStory(good)])), tap("how did dinosaurs die?"))).json();
    expect(ok.story.beats).toHaveLength(3);
    expect(offerOf(ok)).toEqual([]);
  });
  it("an invalid story falls back to the plain spoken answer, status 200", async () => {
    const fx = f([text("Magellan sailed to the islands."), tellStory({ ...good, beats: [{ ...good.beats[0], text: "See www.x.com" }, good.beats[1]] })]);
    const res = await post(deps(fx), mk("who was magellan?"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.story).toBeUndefined();
    expect(body.segments[0].say).toBe("Magellan sailed to the islands.");
  });
  it("sensitive requests: tool not offered, story in a hostile reply is not returned", async () => {
    const fx = f([text("Countries disagree about this sea."), tellStory(good)]);
    const body = await (await post(deps(fx), mk("who owns the west philippine sea?"))).json();
    expect(body.story).toBeUndefined();
    expect(sentOf(fx).tools.map((t: { name: string }) => t.name)).not.toContain("tellStory");
  });
  it("a story whose own intro touches a sensitive topic is dropped", async () => {
    const fx = f([text("The election result was close today."), tellStory(good)]);
    const body = await (await post(deps(fx), mk("tell me a story about the sailors"))).json();
    expect(body.story).toBeUndefined();
  });
  it("not offered for taps, answers, or while travelling; offered for 'more' (part 2, no pause)", async () => {
    const tap = f([text("Nice rock!"), tellStory(good)]);
    expect((await (await post(deps(tap), mk("", { world: "mars", input: { kind: "tap", target: "rock_1" } }))).json()).story).toBeUndefined();
    expect(sentOf(tap).tools.map((t: { name: string }) => t.name)).not.toContain("tellStory");
    const more = f([text("Let's go on."), tellStory(good)]);
    const body = await (await post(deps(more), mk("", { input: { kind: "more", topic: "the first sailors" } }))).json();
    expect(body.story.pause).toBeUndefined();
    expect(body.story.check).toBeDefined();
    expect(sentOf(more).tools.map((t: { name: string }) => t.name)).toContain("tellStory");
  });
  it("token cost estimate stays inside the existing output cap", () => {
    // The tool schema + story rules are paid on every offered turn. Estimate at ~4 characters per token (ESTIMATE, not measured).
    const extra = Math.ceil((JSON.stringify(STORY_TOOL).length + STORY_RULES.length) / 4);
    expect(extra).toBeLessThan(1800); // was 1700 before era/prop/cam ids (about +90); was 1400 before the default rule and the worked example (1 Dec 2026): about 120 more input tokens at $0.1 per million
    expect(Math.ceil(storyText(parseLearnStory(good, p1)!).length / 4)).toBeLessThan(200);
  });
});

describe("browser re-validation (checkReply)", () => {
  const seg = [{ say: "Hello there." }];
  it("keeps a valid story and drops an invalid one without an error", () => {
    expect(checkReply({ segments: seg, story: good }).story?.beats).toHaveLength(3);
    expect(checkReply({ segments: seg, story: { ...good, beats: [{ ...good.beats[0], text: "<b>x</b>" }, good.beats[1]] } })).toEqual({ segments: seg });
    expect(checkReply({ segments: seg, story: "boom" })).toEqual({ segments: seg });
    expect(checkReply({ segments: seg, story: { ...good, beats: [{ ...good.beats[0], visual: "https://evil.example" }, good.beats[1]] } }).story!.beats[0].visual).toBe("title_card");
  });
  it("a story is ignored for inputs that never get one (resume, tap, answer)", () => {
    expect(checkReply({ segments: seg, story: good }, { allowStory: false })).toEqual({ segments: seg });
  });
  it("part 2 drops a pause the server should not have sent", () => {
    expect(checkReply({ segments: seg, story: good }, { part: 2 }).story!.pause).toBeUndefined();
  });
});
