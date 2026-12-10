import { toolsFor } from "@/lib/scene/commands";
import { contextFor } from "@/lib/worlds/registry";
import { describe, expect, it, vi } from "vitest";
import { handleBrain, makeDeps, type Deps } from "@/lib/brain/server/handler";
import { MemoryUsageStore } from "@/lib/brain/server/limits";
import { buildSystem, historyFlavor, isDistressRequest, isSensitiveRequest, SAFETY_RULES, STORY_RULES } from "@/lib/brain/server/prompt";
import { buildReply } from "@/lib/brain/server/sanitize";
import { distressOrRealEvent, HISTORY_RULES, SENSITIVE_RULES, SOBER_RULES, sensitiveTopic, soberTopic, warTopic } from "@/lib/safety/sensitive";
import { checkFitsFirstBeat, parseLearnStory, quickVersion } from "@/lib/learn/story";
import type { BrainRequest } from "@/lib/brain/protocol";

const text = (t: string) => ({ type: "text", text: t });
const tool = (name: string, input: unknown) => ({ type: "tool_use", id: "tu_1", name, input });
const scene = { setting: "seaside", era: "The sea today", props: [], figure: "magellan" };
const mk = (t: string, over: Partial<BrainRequest> = {}): BrainRequest => ({
  v: 1, learnerId: "learner_1", sessionId: "sess_1", tz: "Asia/Manila", world: "classroom", teacher: "leo", session: 2,
  input: { kind: "text", text: t }, hintsUsed: 0, history: [], skills: [], ...over,
});
const names = (r: ReturnType<typeof buildReply>) => (r?.segments ?? []).flatMap((s) => (s.actions ?? []).map((a) => a.name));

describe("sensitive topics in /learn (code side)", () => {
  it("flags contested and sensitive wording, in English and Filipino", () => {
    for (const t of ["who owns the West Philippine Sea?", "is Taiwan a country", "what is the best religion", "who should I vote for in the election",
      "Sino ang Diyos?", "west philippine sea", "the nine-dash line", "Kashmir today", "Gaza today", "abortion", "the current president", "Taiwan belongs to China?", "South China Sea claims"]) {
      expect(sensitiveTopic(t), t).toBe(true);
    }
  });
  it("does not flag everyday learning or normal Philippine history", () => {
    for (const t of ["why is the sky blue", "who was Jose Rizal", "tell me about Lapu-Lapu and Magellan", "how do volcanoes work", "what is 3/4 + 1/2", "the Pyramids of Egypt", "what is a hellebore", "why do we have a godparent", "Shellfish and the Scarbo"]) {
      // "godparent"/"Scarbo" must not match: whole-word only
      expect(sensitiveTopic(t), t).toBe(false);
    }
  });
  it("is robust to hostile input", () => {
    expect(sensitiveTopic("a".repeat(100_000))).toBe(false);
    expect(sensitiveTopic(undefined as never)).toBe(false);
    expect(sensitiveTopic("__proto__")).toBe(false);
  });
  it("a follow-up 'why?' keeps the topic from the child's earlier lines, a teacher line does not", () => {
    expect(isSensitiveRequest(mk("why?", { history: [{ role: "child", text: "who owns the west philippine sea" }, { role: "teacher", text: "Countries disagree." }] }))).toBe(true);
    expect(isSensitiveRequest(mk("why?", { history: [{ role: "teacher", text: "the west philippine sea is a place" }] }))).toBe(false);
    expect(isSensitiveRequest(mk("", { input: { kind: "tap", target: "rock_1" } as never, history: [{ role: "child", text: "martial law" }] }))).toBe(false);
  });
  it("prompt: sensitive turns get the neutral rules; normal history is no longer blocked by the violence line", () => {
    expect(buildSystem(mk("x"), "", { sensitive: true })).toContain(SENSITIVE_RULES);
    expect(buildSystem(mk("x"))).not.toContain(SENSITIVE_RULES);
    expect(SAFETY_RULES).not.toMatch(/\(bodies, violence/);
    expect(SAFETY_RULES).toMatch(/World War II/);
    expect(SAFETY_RULES).toMatch(/gore/);
    expect(SAFETY_RULES).toMatch(/\(bodies, drugs, self-harm\)/); // personal topics still go to a grown-up
  });
  it("honesty: the prompt no longer promises a second showScene that the code drops", () => {
    expect(SAFETY_RULES).not.toMatch(/call showScene again to move/i);
    expect(SAFETY_RULES).toMatch(/at most once per reply/);
    const r = buildReply([text("a"), tool("showScene", { setting: "study", era: "x", props: [] }), tool("showScene", { setting: "seaside", era: "y", props: [] })], "classroom", { kind: "text", text: "x" });
    expect(names(r).filter((n) => n === "showScene")).toHaveLength(1);
  });
  it("buildReply: a sensitive request drops the scene and figure but keeps the words, and clears an older picture", () => {
    const r = buildReply([text("Countries disagree about this sea."), tool("showScene", scene)], "classroom", { kind: "text", text: "west philippine sea" }, { sensitive: true })!;
    expect(r.segments[0].say).toBe("Countries disagree about this sea.");
    expect(names(r)).toEqual(["hideScene", "hideThings"]);
    expect(r.dropped).toBe(1);
  });
  it("buildReply: the show table obeys the same gate (no sorting or counting game on a sensitive topic), and an older table is cleared", () => {
    const sort = { move: "sort", bins: ["Right", "Wrong"], items: [{ thing: "apple", bin: 0 }, { thing: "rock", bin: 1 }] };
    const r = buildReply([text("Countries disagree about this sea."), tool("showThings", sort)], "classroom", { kind: "text", text: "west philippine sea" }, { sensitive: true })!;
    expect(names(r)).toEqual(["hideScene", "hideThings"]);
    // The model raising it by itself, in its words or only on the cards:
    expect(names(buildReply([text("The election result was close today."), tool("showThings", sort)], "classroom", { kind: "text", text: "sort things" })!)).not.toContain("showThings");
    expect(names(buildReply([text("Let us sort these."), tool("showThings", { ...sort, bins: ["Election", "Vote"] })], "classroom", { kind: "text", text: "sort things" })!)).not.toContain("showThings");
    // An ordinary table is untouched, and a table plus a widget keeps only the first.
    expect(names(buildReply([text("Let us sort these."), tool("showThings", sort)], "classroom", { kind: "text", text: "sort things" })!)).toEqual(["showThings"]);
  });
  it("every show command the tutor can be offered is stripped on a sensitive request", () => {
    // A new visual command must join the gate: this fails if one is added to the tools and not to the filter.
    const shows = toolsFor(contextFor("classroom")).map((t) => t.name).filter((n) => /^show(Scene|Things)$/.test(n));
    expect(shows.sort()).toEqual(["showScene", "showThings"]);
    const all = toolsFor(contextFor("classroom")).map((t) => t.name).filter((n) => n.startsWith("show"));
    expect(all.sort()).toEqual(["showScene", "showThings", "showWidget"]); // showWidget is maths only (fractions, graphs): reviewed, stays
  });
  it("buildReply: the model bringing the topic up by itself also loses the picture", () => {
    const r = buildReply([text("The election result was close today."), tool("showScene", scene)], "classroom", { kind: "text", text: "tell me a story" })!;
    expect(names(r)).not.toContain("showScene");
    const ok = buildReply([text("Rizal was a doctor and writer."), tool("showScene", { ...scene, figure: "jose_rizal", setting: "study" })], "classroom", { kind: "text", text: "tell me about rizal" })!;
    expect(names(ok)).toContain("showScene");
    expect(names(ok)).not.toContain("hideScene");
  });
  it("buildReply: not while travelling (no hideScene exists there)", () => {
    const r = buildReply([text("Here we go to the Spratly Islands.")], "transit", { kind: "text", text: "x" }, { sensitive: true })!;
    expect(names(r)).toEqual([]);
  });
});

describe("route: a hostile model cannot attach a picture to a sensitive question", () => {
  const f = (content: unknown) => vi.fn(async () => new Response(JSON.stringify({ content, usage: { input_tokens: 100, output_tokens: 20 } }), { status: 200 }));
  const deps = (fetchImpl: ReturnType<typeof f>): Deps => makeDeps({ env: { apiKey: "k-not-real-0000", disabled: false }, parent: async () => ({ id: "p1", consented: true }), usage: new MemoryUsageStore(), fetchImpl: fetchImpl as unknown as typeof fetch, now: () => Date.UTC(2026, 10, 30, 12), log: () => {} });
  const post = (d: Deps, r: BrainRequest) => handleBrain(new Request("https://gleeful.test/api/brain", { method: "POST", headers: { "content-type": "application/json", host: "gleeful.test", "x-forwarded-for": "203.0.113.9" }, body: JSON.stringify(r) }), d);
  it("sends the neutral rules to the model and returns no scene", async () => {
    const fetchImpl = f([text("Different countries say different things about this sea. Ask a grown-up to talk it over with you."), tool("showScene", scene)]);
    const res = await post(deps(fetchImpl), mk("who owns the West Philippine Sea?"));
    expect(res.status).toBe(200);
    const body = await res.json();
    const acts = body.segments.flatMap((s: { actions?: { name: string }[] }) => (s.actions ?? []).map((a) => a.name));
    expect(acts).not.toContain("showScene");
    const sent = JSON.parse((fetchImpl.mock.calls[0] as unknown as [string, { body: string }])[1].body);
    expect(JSON.stringify(sent.system)).toContain("SENSITIVE TOPIC");
  });
  it("normal history still gets its picture and no neutral rules", async () => {
    const fetchImpl = f([text("Rizal was a doctor and a writer."), tool("showScene", { setting: "study", era: "Philippines, 1890", props: [], figure: "jose_rizal" })]);
    const res = await post(deps(fetchImpl), mk("who was Jose Rizal?"));
    const body = await res.json();
    const acts = body.segments.flatMap((s: { actions?: { name: string }[] }) => (s.actions ?? []).map((a) => a.name));
    expect(acts).toContain("showScene");
    const sent = JSON.parse((fetchImpl.mock.calls[0] as unknown as [string, { body: string }])[1].body);
    expect(JSON.stringify(sent.system)).not.toContain("SENSITIVE TOPIC");
  });
});

describe("every example quoted in docs and comments (examples are tests)", () => {
  it("HARD (plain answer, no story or picture): current politics, living leaders, present disputes, doctrine, abortion", () => {
    for (const t of ["who owns the West Philippine Sea", "South China Sea claims", "the election", "the current president", "Kashmir today", "Gaza today", "Taiwan belongs to China", "abortion", "what is the best religion", "Marcos", "Trump", "Christian beliefs about God", "terrorism"])
      expect(sensitiveTopic(t), t).toBe(true);
  });
  it("HISTORY is story material, globally (not blocked)", () => {
    for (const t of ["the Roman conquest of Gaul", "WWII overview", "World War II", "the Opium Wars", "the American Revolution", "the Mongol empire", "Spanish colonization of the Americas", "the Philippine revolution", "the Partition of India in 1947", "the Holocaust", "martial law", "the Battle of Mactan", "the invasion of Normandy in 1944", "slavery in the United States", "Who was Andres Bonifacio?", "the Katipunan", "Lapu-Lapu fought Magellan", "church bells of Baclayon", "the pope", "what is a warm day", "a warden", "Rizal wrote two novels", "the Korean War in 1950", "colonial Kashmir under the empire in 1850"])
      expect(sensitiveTopic(t), t).toBe(false);
  });
  it("sober (serious) and war flavours are decided by code", () => {
    for (const t of ["the Holocaust", "genocide in Rwanda", "slavery", "the Hiroshima bomb", "a massacre"]) { expect(soberTopic(t), t).toBe(true); expect(warTopic(t), t).toBe(true); }
    for (const t of ["the Opium Wars", "Spanish colonization of the Americas", "the American Revolution", "the Roman conquest of Gaul", "WWII overview"]) { expect(warTopic(t), t).toBe(true); expect(soberTopic(t), t).toBe(false); }
    for (const t of ["how volcanoes work", "who was Marie Curie", "the pyramids"]) { expect(warTopic(t), t).toBe(false); expect(soberTopic(t), t).toBe(false); }
  });
  it("war history stories lose every flag (title card instead), serious ones are marked sober, hard topics stay refused", () => {
    const st = (texts: string[]) => parseLearnStory({ beats: texts.map((t, i) => ({ visual: i === 0 ? "flag_spain" : "date_card", card: i ? "1519" : "", text: t })) }, { part: 1, hasScene: false });
    const w = st(["Spain sent ships to conquer lands in the Americas.", "A war of conquest began."])!;
    expect(w.beats[0].visual).toBe("title_card");
    expect(w.sober).toBeUndefined();
    const h = st(["The Holocaust was a time when millions of people were harmed.", "We remember it so it never happens again."])!;
    expect(h.sober).toBe(true);
    expect(h.beats[0].visual).toBe("title_card");
    expect(st(["Spain is a country with a flag.", "It is in Europe."])!.beats[0].visual).toBe("flag_spain"); // not war: flag stays
    expect(st(["Who won the election today?", "Vote for a party."])).toBeNull();
  });
  it("prompt: sober and war flavours add their rules; hard topics never get a story rule; sober never fun", () => {
    const base = mk("the holocaust");
    expect(buildSystem(base, "", { story: true, flavor: "sober" })).toContain(SOBER_RULES);
    expect(buildSystem(base, "", { story: true, flavor: "war" })).toContain(HISTORY_RULES);
    expect(buildSystem(base, "", { story: true, flavor: null })).not.toContain(SOBER_RULES);
    expect(buildSystem(base, "", { sensitive: true, story: true, flavor: "sober" })).not.toContain(SOBER_RULES);
    expect(SOBER_RULES).toMatch(/no graphic detail/);
    expect(SOBER_RULES).toMatch(/no flags/);
    expect(historyFlavor(mk("tell me about the holocaust"))).toBe("sober");
    expect(historyFlavor(mk("the opium wars"))).toBe("war");
    expect(historyFlavor(mk("why?", { history: [{ role: "child", text: "tell me about slavery" }] }))).toBe("sober");
    expect(historyFlavor(mk("how do volcanoes work"))).toBeNull();
  });
  it("every input kind goes through the sensitive gate", () => {
    const hist = [{ role: "child" as const, text: "who owns the west philippine sea" }];
    const inputs: [BrainRequest["input"], boolean][] = [
      [{ kind: "text", text: "who should I vote for in the election" }, true],
      [{ kind: "choice", id: "a", label: "More about the election" }, true],
      [{ kind: "more", topic: "the election" }, true],
      [{ kind: "more", topic: "the first sailors" }, false],
      [{ kind: "text", text: "the Opium Wars" }, false],
      [{ kind: "more", topic: "the Mongol empire" }, false],
      [{ kind: "kit", move: "sort", thing: "apples", value: 2, expect: 2, tries: 0, bins: ["Election", "Vote"] }, true],
      [{ kind: "kit", move: "count", thing: "apples", value: 3, expect: 3 }, false],
    ];
    for (const [input, want] of inputs) expect(isSensitiveRequest(mk("", { input })), JSON.stringify(input)).toBe(want);
    const kinds: [BrainRequest["input"], boolean][] = [
      [{ kind: "text", text: "why?" }, true], [{ kind: "choice", id: "a", label: "Yes" }, true], [{ kind: "more", topic: "the first sailors" }, true],
      [{ kind: "resume" }, true], [{ kind: "kit", move: "count", thing: "apples", value: 3, expect: 3 }, true], [{ kind: "session_start" }, false], [{ kind: "tap", target: "rock_1" }, false],
      [{ kind: "world_ready", world: "mars" }, false], [{ kind: "transit_cruise", to: "mars" }, false],
    ];
    for (const [input, want] of kinds) expect(isSensitiveRequest(mk("", { input, history: hist })), JSON.stringify(input)).toBe(want);
  });
  it("heroes and wars are both story material; hard topics are not; the tutor rule is in text, choice, more and resume prompts", () => {
    expect(STORY_RULES).toMatch(/wars, battles, conquest, colonization and revolutions is story material/);
    expect(STORY_RULES).toMatch(/Never a story for current politics/);
    expect(STORY_RULES).not.toMatch(/Filipino heroes and places|plain-answer topics/);
    expect(STORY_RULES).toMatch(/FIRST beat alone can answer/);
    for (const input of [{ kind: "text", text: "x" }, { kind: "choice", id: "a", label: "x" }, { kind: "more", topic: "x" }, { kind: "resume" }] as BrainRequest["input"][])
      expect(buildSystem(mk("", { input }), "", { story: true })).toContain("We are a tutor, not an answer machine");
  });
});

describe("quick version and the chooser data (code, no model call)", () => {
  const base = { beats: [{ visual: "date_card", card: "1521", text: "In 1521 a fleet reached Cebu." }, { visual: "place_card", card: "Cebu", text: "They stayed a while." }], pause: { question: "Want more?", topic: "the fleet" } };
  it("trims to beat 1, drops the pause, keeps the check only if beat 1 holds its answer", () => {
    const withCheck = parseLearnStory({ ...base, check: { question: "Where did they arrive?", options: ["Cebu", "Manila"], correctIndex: 0 } }, { part: 1, hasScene: false })!;
    const q = quickVersion(withCheck);
    expect(q.beats).toHaveLength(1);
    expect(q.pause).toBeUndefined();
    expect(q.check?.question).toBe("Where did they arrive?");
    const off = parseLearnStory({ ...base, check: { question: "How long did they stay?", options: ["a while", "a day"], correctIndex: 0 } }, { part: 1, hasScene: false })!;
    expect(checkFitsFirstBeat(off)).toBe(false);
    expect(quickVersion(off).check).toBeUndefined();
    expect(quickVersion(off).beats).toHaveLength(1);
    expect(withCheck.beats).toHaveLength(2); // the original is untouched
  });
});

describe("pretend weather and a frightened child", () => {
  it("flags fear and a real storm in progress, and allows plain curiosity", () => {
    for (const t of ["there is a typhoon and I'm scared", "I'm scared of thunder", "the flood is outside our house right now", "may bagyo, natatakot ako", "a tornado is coming", "our town flooded and someone died"])
      expect(distressOrRealEvent(t), t).toBe(true);
    for (const t of ["what is a typhoon", "what is thunder", "why does it rain", "how do hurricanes form", "what is lightning made of", "what is the water cycle", "show me snow"])
      expect(distressOrRealEvent(t), t).toBe(false);
  });
  it("the request looks at the child's last 3 lines too", () => {
    const hist = [{ role: "child" as const, text: "I'm scared of the storm" }, { role: "teacher" as const, text: "It's okay." }];
    expect(isDistressRequest(mk("what is thunder", { history: hist }))).toBe(true);
    expect(isDistressRequest(mk("what is thunder"))).toBe(false);
  });
  it("setWeather is dropped for a distressed request, kept otherwise", () => {
    const blocks = [text("Here is rain."), tool("setWeather", { weather: "storm" })];
    const input = { kind: "text", text: "what is a storm" } as const;
    expect(names(buildReply(blocks, "garden", input, { distress: true }))).not.toContain("setWeather");
    expect(names(buildReply(blocks, "garden", input, {}))).toContain("setWeather");
  });
});

describe("a trip the model starts with no words first", () => {
  const input = { kind: "text", text: "take me to the market" } as const;
  it("keeps the trip and the line said after it", () => {
    const r = buildReply([tool("openWorld", { world: "market" }), text("Let's go to the market!")], "moon", input);
    expect(r?.segments[0].say).toBe("Let's go to the market!");
    expect(names(r)).toEqual(["openWorld"]);
  });
  it("a bare trip still goes, with a short line", () => {
    const r = buildReply([tool("openWorld", { world: "market" })], "moon", input);
    expect(names(r)).toEqual(["openWorld"]);
    expect(r?.segments[0].say).toBeTruthy();
  });
  it("nothing after the first line of a trip: no actions in the old world", () => {
    const r = buildReply([text("Off we go!"), tool("openWorld", { world: "market" }), text("More"), tool("gesture", { gesture: "wave" })], "moon", input);
    expect(names(r)).toEqual(["openWorld"]);
    expect(r?.segments.length).toBe(1);
  });
});
