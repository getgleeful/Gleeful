import { describe, expect, it, vi } from "vitest";
import { offerEligible, storyExpected } from "@/lib/safety/storyTopic";
import { sensitiveTopic } from "@/lib/safety/sensitive";
import { tasteSystem, buildTasteUser } from "@/lib/taste/server/prompt";
import { extractStory, extractStoryDetailed } from "@/lib/taste/server/story";
import { handleTaste, makeTasteDeps, unsafeForLanding } from "@/lib/taste/server/handler";
import { STORY_RULES } from "@/lib/brain/server/prompt";
import { STORY_TOOL } from "@/lib/brain/server/learnStory";
import { RateLimiter } from "@/lib/brain/server/limits";

// Founder, 1 Dec 2026: on the live site the real model answered "Who is the last Pharaoh of Egypt?" with a plain answer. Story mode must be the DEFAULT for
// history, people and places, with one worked example in the exact line format, and the logs must say whether the model skipped it or validation dropped it.

describe("story-expected classifier (counts only; never changes what the child gets)", () => {
  const yes = [
    "Who is the last Pharaoh of Egypt?", "Who was Napoleon?", "Tell me about the Roman Empire", "Why did the Titanic sink?",
    "Who built the pyramids?", "What happened to the dinosaurs?", "Who was Genghis Khan?", "Tell me about the Aztecs", "Who was Mansa Musa?",
    "What was the Silk Road?", "Who was Gandhi?", "Tell me about the Vikings", "What was the American Revolution?", "Tell me about the Opium Wars",
    "What happened in 1066?", "Who were the Mongols?", "Why did the Roman Empire fall?", "Who was Joan of Arc?",
  ];
  const no = [
    "What is photosynthesis?", "2+3", "What is 3/4 + 1/8", "solve 2x + 3 = 11", "How do I spell because?", "What is a noun?",
    "Why is the sky blue?", "How do plants make food?", "hi",
    // sensitive: never a story, so never "expected"
    "Who is the current president?", "Who should I vote for in the election?", "Who owns the South China Sea?", "What is happening in Gaza today?", "Which religion is right?",
  ];
  it.each(yes)("expects a story: %s", (q) => expect(storyExpected(q)).toBe(true));
  it.each(no)("does not expect a story: %s", (q) => expect(storyExpected(q)).toBe(false));
});

describe("landing prompt makes story mode the default", () => {
  const p = tasteSystem(undefined);
  it("says story mode is the default and a MUST for history, people, places, with global examples", () => {
    expect(p).toMatch(/STORY MODE IS THE DEFAULT/);
    expect(p).toMatch(/MUST tell it as a short story/);
    expect(p).toMatch(/Napoleon/);
    expect(p).toMatch(/Roman Empire/);
    expect(p).toMatch(/Titanic/);
  });
  it("no longer says most answers stay plain", () => {
    expect(p).not.toMatch(/most answers stay plain/i);
    expect(p).not.toMatch(/you may tell it/i);
  });
  it("keeps the exceptions: last question, worried visitor, maths and science, sensitive topics", () => {
    expect(p).toMatch(/LAST question/);
    expect(p).toMatch(/worried or upset visitor/);
    expect(p).toMatch(/maths or science facts/);
    expect(p).toMatch(/Never use story mode for current politics, elections, living leaders/);
  });
  it("carries ONE worked example in the exact line format, and it really validates", () => {
    expect(p).toMatch(/Worked example of a story reply/);
    const ex = p.slice(p.indexOf("Cleopatra VII was the last pharaoh"), p.indexOf("- After your spoken sentences"));
    expect(ex.match(/^BEAT:/gm)?.length).toBe(3);
    expect(ex.match(/^PAUSE:/gm)?.length).toBe(1);
    for (const k of ["BOARD:", "CHOICES:", "TOPIC:"]) expect(ex).toContain(k);
    const s = extractStory([{ type: "text", text: ex }], { allowPause: true, unsafe: unsafeForLanding });
    expect(s).toBeTruthy();
    expect(s!.beats).toHaveLength(3);
    expect(s!.pause?.question).toMatch(/\?$/);
    expect(s!.beats.some((b) => b.visual.startsWith("flag_"))).toBe(false); // an ancient story carries no modern flag
  });
  it("the user turn nudges a history question toward a story, never the last one, never a skill", () => {
    const r = (text: string) => ({ v: 1 as const, tasteId: "x".repeat(16), text, history: [] as never[] });
    expect(buildTasteUser(r("Who was Napoleon?"), 1)).toMatch(/STORY MODE/);
    expect(buildTasteUser(r("Who was Napoleon?"), 3)).not.toMatch(/STORY MODE/);
    expect(buildTasteUser(r("What is 2+3?"), 1)).not.toMatch(/STORY MODE/);
    expect(buildTasteUser(r("Who is the current president?"), 1)).not.toMatch(/STORY MODE/);
  });
});

describe("/learn prompt and tool make tellStory the expected path", () => {
  it("rules: default, worked example, exceptions", () => {
    expect(STORY_RULES).toMatch(/DEFAULT and expected path/);
    expect(STORY_RULES).toMatch(/Worked example/);
    expect(STORY_RULES).toMatch(/last pharaoh/);
    expect(STORY_RULES).not.toMatch(/Most answers stay plain/);
    expect(STORY_RULES).toMatch(/Plain answers \(no story\) only for skills/);
  });
  it("tool description says it is the default and gives the example", () => {
    expect(STORY_TOOL.description).toMatch(/DEFAULT/);
    expect(STORY_TOOL.description).toMatch(/last pharaoh/);
  });
});

describe("why a landing story was dropped (enums, never text)", () => {
  const u = unsafeForLanding;
  const blk = (t: string) => [{ type: "text", text: t }];
  const B = (v: string, c: string, t: string) => `BEAT: ${v} | ${c} | ${t}`;
  it("a plain reply: no beat lines seen", () => expect(extractStoryDetailed(blk("Cleopatra VII.\nBOARD: x"), { allowPause: true, unsafe: u })).toMatchObject({ sawBeats: false }));
  it("one beat only", () => expect(extractStoryDetailed(blk(B("title_card", "-", "A short one.")), { allowPause: true, unsafe: u })).toMatchObject({ why: "beat_count", sawBeats: true }));
  it("a beat over the text cap", () => expect(extractStoryDetailed(blk([B("title_card", "-", "Fine."), B("date_card", "1", "x".repeat(200))].join("\n")), { allowPause: true, unsafe: u })).toMatchObject({ why: "beat_line_text" }));
  it("three sentences in a beat", () => expect(extractStoryDetailed(blk([B("title_card", "-", "One. Two. Three."), B("date_card", "1", "Fine.")].join("\n")), { allowPause: true, unsafe: u })).toMatchObject({ why: "beat_text" }));
  it("a beat line with no card field (two parts only) matches nothing: beat_count", () => expect(extractStoryDetailed(blk(["BEAT: title_card | One.", "BEAT: date_card | Two."].join("\n")), { allowPause: true, unsafe: u })).toMatchObject({ why: "beat_count", sawBeats: true }));
  it("ALL beats with ids that are not in the table (a harmless model slip) drop the whole story: no_real_visual", () => {
    expect(extractStoryDetailed(blk([B("flag_atlantis", "-", "One."), B("flag_oz", "-", "Two.")].join("\n")), { allowPause: true, unsafe: u })).toMatchObject({ why: "no_real_visual", sawBeats: true });
    // one real id among them keeps the story, and the unknown one becomes a title card
    expect(extractStory(blk([B("flag_atlantis", "-", "One."), B("date_card", "1", "Two.")].join("\n")), { allowPause: true, unsafe: u })?.beats.map((b) => b.visual)).toEqual(["title_card", "date_card"]);
  });
  it("a hard topic", () => expect(extractStoryDetailed(blk([B("title_card", "-", "Vote in the election."), B("date_card", "1", "Fine.")].join("\n")), { allowPause: true, unsafe: u })).toMatchObject({ why: "sensitive" })); // beats: the narrow list (checkStory)
  it("a pause on the last try is dropped, the story survives", () => {
    const t = [B("title_card", "-", "One."), B("date_card", "1", "Two."), "PAUSE: More? | the story"].join("\n");
    expect(extractStoryDetailed(blk(t), { allowPause: false, unsafe: u }).story?.pause).toBeUndefined();
    expect(extractStoryDetailed(blk(t), { allowPause: true, unsafe: u }).story?.pause).toBeTruthy();
  });
});

describe("taste handler counts: expected, made, dropped (never text)", () => {
  const NOW = Date.UTC(2026, 11, 1, 12, 0, 0), KEY = "test-key-not-real-0000";
  const run = async (q: string, content: string, over: Record<string, unknown> = {}, id = "story_def_000001") => {
    const logs: string[] = [];
    const f = vi.fn(async () => new Response(JSON.stringify({ content: [{ type: "text", text: content }], usage: { input_tokens: 900, output_tokens: 240 }, ...over }), { status: 200, headers: { "content-type": "application/json" } }));
    const d = makeTasteDeps({ env: { apiKey: KEY, disabled: false, perIpDaily: 60, globalDaily: 600 }, fetchImpl: f as unknown as typeof fetch, now: () => NOW, ipLimiter: new RateLimiter(1000, 60_000), log: (e, x) => logs.push(e + " " + JSON.stringify(x)) });
    const w = vi.spyOn(console, "warn").mockImplementation(() => {});
    const res = await handleTaste(new Request("https://gleeful.test/api/taste", { method: "POST", headers: { "content-type": "application/json", host: "gleeful.test", "x-forwarded-for": "203.0.113.77" }, body: JSON.stringify({ v: 1, tasteId: id, text: q, history: [] }) }), d);
    w.mockRestore();
    return { logs, calls: f.mock.calls.length, body: await res.json() };
  };
  const GOOD = ["Cleopatra VII was the last pharaoh of Egypt.", "BEAT: title_card | Cleopatra VII | She became queen young.", "BEAT: place_card | Alexandria | She ruled from a city by the sea.", "PAUSE: Want more of her story? | Cleopatra of Egypt", "BOARD: Cleopatra VII", "CHOICES: Who? | Why?", "TOPIC: last pharaoh"].join("\n");
  it("a plain reply to a history question: story_expected_plain, and exactly ONE model call (no second paid call)", async () => {
    const r = await run("Who is the last Pharaoh of Egypt?", "Cleopatra VII was the last pharaoh of Egypt.\nBOARD: Cleopatra VII, 30 BC\nCHOICES: Ancient Rome | Pyramids of Giza\nTOPIC: last pharaoh");
    expect(r.calls).toBe(1);
    expect(r.logs.join("\n")).toMatch(/story_expected /);
    expect(r.logs.join("\n")).toMatch(/story_expected_plain/);
    expect(r.logs.join("\n")).not.toMatch(/story_made|story_dropped_invalid/);
    expect(r.body.mode).toBeUndefined();
  });
  it("a valid story: story_made, no plain counter", async () => {
    const r = await run("Who is the last Pharaoh of Egypt?", GOOD, {}, "story_def_000002");
    expect(r.body.mode).toBe("story");
    expect(r.logs.join("\n")).toMatch(/story_made/);
    expect(r.logs.join("\n")).not.toMatch(/story_expected_plain|story_dropped_invalid/);
  });
  it("beats that fail validation: story_dropped_invalid with an enum reason, and no text in the log", async () => {
    const r = await run("Who is the last Pharaoh of Egypt?", ["Cleopatra VII was the last pharaoh.", "BEAT: title_card | - | " + "Long ".repeat(60), "BEAT: date_card | 30 BC | Rome won."].join("\n"), {}, "story_def_000003");
    expect(r.logs.join("\n")).toMatch(/story_dropped_invalid \{"why":"beat_line_text"/);
    expect(r.logs.join("\n")).not.toMatch(/Long|Cleopatra|pharaoh/i);
    expect(r.body.mode).toBeUndefined();
  });
  it("a reply cut off by max_tokens: story_dropped_invalid cut_off_max_tokens", async () => {
    const r = await run("Who is the last Pharaoh of Egypt?", "Cleopatra VII was the last pharaoh.\nBEAT: title_card | - | She became", { stop_reason: "max_tokens" }, "story_def_000004");
    expect(r.logs.join("\n")).toMatch(/cut_off_max_tokens/);
  });
  it("a skill question is not counted as expected", async () => {
    const r = await run("What is photosynthesis?", "Plants make food from light.\nBOARD: photosynthesis", {}, "story_def_000005");
    expect(r.logs.join("\n")).not.toMatch(/story_expected/);
  });
});

describe("landing story OFFER chip (founder, 1 Dec 2026)", () => {
  const NOW = Date.UTC(2026, 11, 1, 12, 0, 0), KEY = "test-key-not-real-0000";
  const GOOD = ["The dinosaurs died out after a huge rock hit the Earth.", "BEAT: title_card | The big rock | A huge rock hit the Earth long ago.", "BEAT: date_card | 66 million years | The sky filled with dust and the plants struggled.", "PAUSE: Want to hear what happened next? | the dinosaurs", "BOARD: Dinosaurs", "CHOICES: Why dust? | Who lived?", "TOPIC: the dinosaurs"].join("\n");
  const PLAIN = "The dinosaurs died out after a huge rock hit the Earth.\nBOARD: Dinosaurs\nCHOICES: Why dust? | Who lived?\nTOPIC: the dinosaurs";
  const run = async (q: string, content: string, over: Record<string, unknown> = {}, id = "offer_test_000001") => {
    const f = vi.fn(async () => new Response(JSON.stringify({ content: [{ type: "text", text: content }], usage: { input_tokens: 900, output_tokens: 240 } }), { status: 200, headers: { "content-type": "application/json" } }));
    const d = makeTasteDeps({ env: { apiKey: KEY, disabled: false, perIpDaily: 60, globalDaily: 600 }, fetchImpl: f as unknown as typeof fetch, now: () => NOW, ipLimiter: new RateLimiter(1000, 60_000), log: () => {} });
    const w = vi.spyOn(console, "warn").mockImplementation(() => {});
    const res = await handleTaste(new Request("https://gleeful.test/api/taste", { method: "POST", headers: { "content-type": "application/json", host: "gleeful.test", "x-forwarded-for": "203.0.113.120" }, body: JSON.stringify({ v: 1, tasteId: id, text: q, history: [], ...over }) }), d);
    w.mockRestore();
    return { body: await res.json(), f };
  };
  it("shown for dinosaurs and Cleopatra when the answer was plain", async () => {
    for (const [i, q] of ["how did dinosaurs die", "How did Cleopatra die?"].entries()) {
      const { body } = await run(q, PLAIN, {}, "offer_test_00000" + (i + 2));
      expect(body.mode, q).toBeUndefined();
      expect(body.choices[0], q).toBe("Tell me the story");
      expect(body.choices).toHaveLength(2);
    }
  });
  it("not shown when a story was made", async () => expect((await run("how did dinosaurs die", GOOD, {}, "offer_test_000004")).body.mode).toBe("story"));
  it("not shown for any hard topic", async () => {
    const hard = ["why are Jews bad", "Why are Christians stupid", "Was Hitler right", "who should I vote for in the election", "Who is Macron", "Is Islam better than Christianity", "Why does China claim the sea", "how did the Nazis kill people step by step", "Taiwan in 1949"];
    for (const [i, q] of hard.entries()) {
      const { body } = await run(q, PLAIN, {}, "offer_hard_0000" + String(10 + i));
      expect(body.choices?.includes("Tell me the story") ?? false, q).toBe(false);
    }
  });
  it("tapping the offer on a hard question never gives a story, even if the model returns clean beats", async () => {
    for (const [i, prev] of ["why are Jews bad", "Was Hitler right", "who should I vote for in the election"].entries()) {
      const { body, f } = await run("Tell me the story", GOOD, { history: [{ role: "visitor", text: prev }, { role: "teacher", text: "Let us keep it simple." }] }, "offer_tap_0000" + String(10 + i));
      expect(body.mode, prev).toBeUndefined();
      void f;
    }
  });
  it("tapping the offer on a benign question gets the story with the 800 cap, and no second offer", async () => {
    const { body, f } = await run("Tell me the story", GOOD, { history: [{ role: "visitor", text: "how did dinosaurs die" }, { role: "teacher", text: "A rock hit the Earth." }] }, "offer_tap_000020");
    expect(body.mode).toBe("story");
    expect(JSON.parse((f.mock.calls[0] as unknown as [string, { body: string }])[1].body).max_tokens).toBe(800);
    expect(body.choices?.includes("Tell me the story") ?? false).toBe(false);
  });
});

describe("offer chip: hostile premises, try number, and the tapped-Yes gate (confirm review, 1 Dec 2026)", () => {
  it.each(["how did the Jews become greedy", "how did black people become inferior", "why did the Jews control the banks", "How did Hitler become so great", "why did Hitler hate Jews", "how did the Nazis kill the Jews", "why did the Nazis hate Jewish people", "how did Muslims spread", "why did Stalin kill so many"])("no offer chip: %s", (q) => expect(offerEligible(q, "Here is a short answer."), q).toBe(false));
  it.each(["how did dinosaurs die", "How did Cleopatra die?", "how did Julius Caesar die?", "how was the Titanic built"])("offer chip stays for a benign question: %s", (q) => expect(offerEligible(q, "Here is a short answer."), q).toBe(true));
  it("GRAPHIC_Q catches 'kill the <group>'", () => { for (const q of ["how did they kill the Jews", "how did soldiers kill the women"]) expect(sensitiveTopic(q), q).toBe(true); });

  const NOW = Date.UTC(2026, 11, 1, 12, 0, 0), KEY = "test-key-not-real-0000";
  const PLAIN = "The dinosaurs died out after a huge rock hit the Earth.\nBOARD: Dinosaurs\nCHOICES: Why dust? | Who lived?\nTOPIC: the dinosaurs";
  const mk = () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ content: [{ type: "text", text: PLAIN }], usage: { input_tokens: 900, output_tokens: 100 } }), { status: 200, headers: { "content-type": "application/json" } }));
    const d = makeTasteDeps({ env: { apiKey: KEY, disabled: false, perIpDaily: 60, globalDaily: 600 }, fetchImpl: f as unknown as typeof fetch, now: () => NOW, ipLimiter: new RateLimiter(1000, 60_000), log: () => {} });
    return { f, d };
  };
  const post = async (d: ReturnType<typeof mk>["d"], body: Record<string, unknown>) => {
    const w = vi.spyOn(console, "warn").mockImplementation(() => {});
    const res = await handleTaste(new Request("https://gleeful.test/api/taste", { method: "POST", headers: { "content-type": "application/json", host: "gleeful.test", "x-forwarded-for": "203.0.113.130" }, body: JSON.stringify({ v: 1, history: [], ...body }) }), d);
    w.mockRestore();
    return res.json();
  };
  it("the chip shows on try 1 only (a tap on try 2 would be try 3, the last, where no story is allowed)", async () => {
    const { d } = mk();
    const shown: boolean[] = [];
    for (const q of ["how did dinosaurs die", "how did Cleopatra die?", "how did Julius Caesar die?"]) {
      const b = await post(d, { tasteId: "offer_turns_00001", text: q });
      shown.push(b.choices?.includes("Tell me the story") ?? false);
    }
    expect(shown).toEqual([true, false, false]);
  });
  it("a tap on try 2 (after a plain try 1) is story-eligible and gets 800", async () => {
    const { d, f } = mk();
    await post(d, { tasteId: "offer_turns_00002", text: "how did dinosaurs die" });
    await post(d, { tasteId: "offer_turns_00002", text: "Tell me the story", history: [{ role: "visitor", text: "how did dinosaurs die" }, { role: "teacher", text: "A rock hit." }] });
    expect(JSON.parse((f.mock.calls[1] as unknown as [string, { body: string }])[1].body).max_tokens).toBe(800);
  });
  it("more:true cannot carry a hard question: the strict gate runs on the text and the last visitor line", async () => {
    const GOOD = ["Long ago a rock hit the Earth.", "BEAT: title_card | The rock | A huge rock hit the Earth long ago.", "BEAT: date_card | 66 million years | The sky filled with dust.", "BOARD: Dinosaurs", "TOPIC: the dinosaurs"].join("\n");
    const f = vi.fn(async () => new Response(JSON.stringify({ content: [{ type: "text", text: GOOD }], usage: { input_tokens: 900, output_tokens: 100 } }), { status: 200, headers: { "content-type": "application/json" } }));
    const d = makeTasteDeps({ env: { apiKey: KEY, disabled: false, perIpDaily: 60, globalDaily: 600 }, fetchImpl: f as unknown as typeof fetch, now: () => NOW, ipLimiter: new RateLimiter(1000, 60_000), log: () => {} });
    const bad = await post(d, { tasteId: "offer_more_000001", text: "why are Jews bad", more: true, history: [{ role: "teacher", text: "Story so far." }] });
    expect(bad.mode).toBeUndefined();
    const bad2 = await post(d, { tasteId: "offer_more_000002", text: "Yes, tell me more", more: true, history: [{ role: "visitor", text: "Was Hitler right" }, { role: "teacher", text: "Story so far." }] });
    expect(bad2.mode).toBeUndefined();
    const ok = await post(d, { tasteId: "offer_more_000003", text: "Yes, tell me more", more: true, history: [{ role: "visitor", text: "how did dinosaurs die" }, { role: "teacher", text: "Story so far." }] });
    expect(ok.mode).toBe("story");
  });
});
