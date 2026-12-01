import { describe, expect, it } from "vitest";
import { PRIM_COLORS, ERAS, ERA_IDS, GENERIC, MAX_PROPS_ON_STAGE, MAX_PROPS_PER_BEAT, MAX_PROPS_PER_ERA, eraById, eraFromText, missCategory, playableEra, propOf, ERA_PROMPT } from "@/lib/story/eras";
import { stageStory, recordEraMiss, eraMissCounts, resetEraMisses } from "@/lib/story/staging";
import { checkReply } from "@/lib/brain/claudeBrain";
import { parseStory, quickOf } from "@/lib/story/validate";
import { parseLearnStory } from "@/lib/learn/story";
import { extractStoryDetailed } from "@/lib/taste/server/story";
import { extractLearnStory } from "@/lib/brain/server/learnStory";

const beat = (extra: Record<string, unknown> = {}, text = "People walked along the river and sold bread.") => ({ text, visual: "place_card", card: "River", ...extra });
const two = (a: Record<string, unknown> = {}, b: Record<string, unknown> = {}) => [beat(a), beat(b)];

describe("era table", () => {
  it("has the nine rows plus generic, each within the caps", () => {
    for (const id of ["egypt", "rome", "medieval", "greek", "silk_road", "pacific", "china", "maya", "viking", "generic"]) expect(ERA_IDS).toContain(id);
    for (const e of ERAS) expect(e.props.length).toBeLessThanOrEqual(MAX_PROPS_PER_ERA);
    expect(GENERIC.props.length).toBeLessThanOrEqual(MAX_PROPS_PER_ERA);
    expect(ERAS.filter((e) => e.assets).map((e) => e.id)).toEqual(["egypt"]); // step 3: Egypt has files, every other era is stand-ins (kit shapes) for now
    expect(playableEra(ERAS[0])).toBe(ERAS[0]);
    expect(playableEra(ERAS[1])).toBe(GENERIC);
  });
  it("prompt line stays small", () => { expect(ERA_PROMPT.length).toBeLessThan(1100); });
  it("unknown and prototype ids are not eras or props", () => {
    for (const bad of ["__proto__", "constructor", "toString", "hasOwnProperty", "", 5, null, {}, ["egypt"]]) {
      expect(eraById(bad)).toBeUndefined();
      expect(propOf(ERAS[0], bad)).toBeUndefined();
    }
  });
});

describe("staging", () => {
  it("keeps valid era, props and cam", () => {
    const s = stageStory({ era: "egypt", beats: two({ props: ["pyramid", "pharaoh"], cam: "wide" }, { props: ["basket"], cam: "medium" }), text: "a story by the river" });
    expect(s.era).toBe("egypt");
    expect(s.beats[0]).toEqual({ props: ["pyramid", "pharaoh"], cam: "wide" });
    expect(s.beats[1]).toEqual({ props: ["basket"], cam: "medium" });
    expect(s.miss).toBeUndefined();
  });
  it("drops unknown ids and __proto__ safely", () => {
    const s = stageStory({ era: "egypt", beats: two({ props: ["__proto__", "constructor", "nope", "pyramid", 7, null], cam: "__proto__" }, { cam: "zoom" }), text: "x" });
    expect(s.beats[0]).toEqual({ props: ["pyramid"] });
    expect(s.beats[1]).toEqual({});
    expect(s.miss?.reason).toBe("unknown_prop_id");
    expect(Object.getPrototypeOf(s.beats[0])).toBe(Object.prototype);
  });
  it("caps props per beat and on stage", () => {
    const s = stageStory({ era: "egypt", beats: [{ props: ["pyramid", "pharaoh", "basket", "sphinx"] }, { props: ["palm_tree", "obelisk"] }, { props: ["reed_boat", "map_scroll"] }], text: "x" });
    expect(s.beats[0].props).toHaveLength(MAX_PROPS_PER_BEAT);
    const total = s.beats.reduce((n, b) => n + (b.props?.length ?? 0), 0);
    expect(total).toBe(MAX_PROPS_ON_STAGE);
    const dup = stageStory({ era: "egypt", beats: [{ props: ["pyramid"] }, { props: ["pyramid"] }], text: "x" });
    expect(dup.beats[1].props).toBeUndefined();
  });
  it("war, sober and contested text gets no staging at all", () => {
    for (const text of ["Soldiers fought a battle in the city.", "A story about slavery long ago.", "The Holocaust was a terrible time."]) {
      const s = stageStory({ era: "egypt", beats: two({ props: ["pyramid"], cam: "wide" }), text });
      expect(s.era).toBeUndefined();
      expect(s.beats).toEqual([{}, {}]);
    }
    expect(stageStory({ era: "egypt", beats: two(), text: "pyramids", question: "Who won the war?" }).era).toBeUndefined();
  });
  it("narrow gate: everyday history stages, serious or hard-conflict history does not", () => {
    const stages = (q: string, text = q) => !!stageStory({ beats: two(), text, question: q }).era;
    expect(stages("Tell me about Cleopatra", "Cleopatra ruled Egypt from Alexandria. She took the throne and her army grew.")).toBe(true);
    expect(stages("Who built the pyramids", "Workers built the pyramids for a king.")).toBe(true);
    expect(stages("Who was Julius Caesar", "Caesar led the Roman army and ruled Rome as a powerful leader.")).toBe(true);
    expect(stages("Ancient Greece Olympics")).toBe(true);
    expect(stages("Silk Road")).toBe(true);
    expect(stages("why do camels have humps", "Camels store fat in their humps for long walks.")).toBe(true);
    for (const q of ["The Crusades knights fought for Jerusalem", "Spanish colonization of the Americas", "Napoleon conquered Europe", "Vikings raided monasteries and killed monks", "Aztec human sacrifice", "Joan of Arc burned at the stake", "the Spanish Inquisition", "Titanic where many died", "invasion of Russia in the war", "British colonisation of India"]) expect(stages(q)).toBe(false);
    for (const q of ["Holocaust", "Atlantic slave trade", "Hiroshima", "Battle of Waterloo", "Rwandan genocide"]) expect(stages(q)).toBe(false);
  });
  it("tallies era misses in memory, counts only", () => {
    resetEraMisses();
    recordEraMiss({ reason: "no_era_keyword", category: "ocean" }); recordEraMiss({ reason: "no_era_keyword", category: "ocean" });
    recordEraMiss({ reason: "bad" as never, category: "ocean" });
    expect(eraMissCounts()).toEqual({ "no_era_keyword:ocean": 2 });
  });
  it("keyword fallback picks an era with no model era", () => {
    expect(eraFromText("Tell me about the Vikings and their longships")?.id).toBe("viking");
    expect(eraFromText("Who built the Great Wall of China?")?.id).toBe("china");
    expect(eraFromText("Pyramids")?.id).toBe("egypt");
    expect(eraFromText("egyptology")).toBeUndefined(); // whole words only
    expect(eraFromText("x".repeat(5000))).toBeUndefined();
    // staging no longer takes an era from keywords: the model's era is authoritative, a guess is only the neutral generic place
    expect(stageStory({ beats: two(), text: "She lived near the Nile in Egypt." }).era).toBe("generic");
    expect(stageStory({ beats: two(), text: "x", question: "why do camels have humps" }).era).toBe("generic");
    expect(stageStory({ era: "egypt", beats: two(), text: "x", question: "why do camels have humps" }).era).toBe("generic"); // the question must name the era
  });
  it("generic fallback when nothing fits, with an enum-only miss", () => {
    const s = stageStory({ beats: two({ props: ["tent", "tree", "__proto__"] }), text: "A ship crossed the ocean to an island." });
    expect(s.era).toBe("generic");
    expect(s.beats[0].props).toEqual(["tent", "tree"]);
    expect(s.miss).toEqual({ reason: "no_era_keyword", category: "ocean" });
    expect(stageStory({ era: "atlantis", beats: two(), text: "a quiet farm" }).miss).toEqual({ reason: "unknown_era_id", category: "farm" });
    expect(missCategory("zzz")).toBe("other");
    expect(JSON.stringify(s.miss)).not.toContain("ship"); // never the child's words
  });
  it("generic kit works inside a named era too (fallback shapes), colours come from code", () => {
    const s = stageStory({ era: "rome", beats: two({ props: ["tower", "colosseum"] }), text: "x" });
    expect(s.beats[0].props).toEqual(["tower", "colosseum"]);
    expect(GENERIC.props.every((p) => p.prim && p.prim.color in PRIM_COLORS)).toBe(true);
  });
  it("hostile model JSON never throws or leaks", () => {
    const evil = [{ props: { length: 9e9 } }, { props: "pyramid" }, null, "str", { props: new Array(1e5).fill("pyramid"), cam: { toString: () => "wide" } }, { __proto__: { props: ["pyramid"] } }];
    expect(() => stageStory({ era: { toString: () => "egypt" }, beats: evil, text: "x" })).not.toThrow();
    const s = stageStory({ era: "egypt", beats: evil, text: "x" });
    expect(s.beats).toHaveLength(evil.length);
    expect(s.beats[4].props).toEqual(["pyramid"]);
    expect(s.beats[4].cam).toBeUndefined();
    expect(s.beats[5]).toEqual({});
  });
});

describe("the browser may only narrow what the server granted", () => {
  const napoleon = [{ visual: "place_card", card: "Russia", text: "Napoleon's troops marched across the snow." }, { visual: "place_card", card: "Home", text: "Many soldiers froze on the way home." }];
  it("a story the server refused to stage stays unstaged in the browser (landing and /learn)", () => {
    const q = "Tell me about the invasion of Russia in the war";
    expect(stageStory({ beats: napoleon, text: napoleon.map((b) => b.text).join(" "), question: q }).era).toBeUndefined(); // the server: blocked
    // the browser re-parses WITHOUT the question and without an era (the server sent none)
    expect(parseStory(napoleon, undefined, { narrow: true })?.era).toBeUndefined();
    expect(parseStory(napoleon, undefined, { era: undefined, narrow: true })?.era).toBeUndefined();
    expect(parseLearnStory({ beats: napoleon }, { part: 1, hasScene: false, narrow: true })?.era).toBeUndefined();
    // without narrow the old behaviour would have filled in the generic place: that is the hole
    expect(parseStory(napoleon, undefined, {})?.era).toBe("generic");
  });
  it("the browser re-check uses the question: a granted era does not stage a blocked question (landing and /learn)", () => {
    const q = "invasion of Russia in the war";
    expect(parseStory(napoleon, undefined, { era: "egypt", narrow: true, question: q })?.era).toBeUndefined();
    expect(parseLearnStory({ era: "egypt", beats: napoleon }, { part: 1, hasScene: false, narrow: true, question: q })?.era).toBeUndefined();
    const ok = checkReply({ segments: [{ say: "Here is the story." }], story: { era: "egypt", beats: napoleon } }, { question: q });
    expect(ok.story?.era).toBeUndefined();
    expect(checkReply({ segments: [{ say: "Here is the story." }], story: { era: "egypt", beats: two({ props: ["pyramid"] }) } }, { question: "Who built the pyramids" }).story?.era).toBe("egypt");
    // "Yes, tell me more" reuses the asked question: the second part is re-checked against it too
    expect(checkReply({ segments: [{ say: "More." }], story: { era: "egypt", beats: two() } }, { part: 2, question: q }).story?.era).toBeUndefined();
  });
  it("narrow keeps what the server granted and still drops bad ids", () => {
    expect(parseStory(two({ props: ["pyramid", "nope"] }), undefined, { era: "egypt", narrow: true, question: "Who built the pyramids" })).toMatchObject({ era: "egypt" });
    expect(parseStory(two(), undefined, { era: "generic", narrow: true })?.era).toBe("generic");
    expect(parseStory(two(), undefined, { era: "__proto__", narrow: true })?.era).toBeUndefined();
    expect(parseStory(two({ props: ["pyramid"] }), undefined, { era: "egypt", narrow: true, question: "tell me about the war" })?.era).toBeUndefined();
  });
  it("the Quick version keeps the scene: same era and beat 1's staging as the full story", () => {
    const full = parseStory(two({ props: ["pyramid", "pharaoh"], cam: "wide" }, { props: ["basket"] }), { question: "Would you like more?", topic: "Egypt" }, { era: "egypt" })!;
    const q = quickOf(full);
    expect(q.era).toBe(full.era);
    expect(q.beats).toEqual([full.beats[0]]);
    expect(q.pause).toBeUndefined();
    expect(Object.keys(q).sort()).toEqual(["beats", "era"]);
  });
});

describe("dodge phrasings and the allow-list", () => {
  const stages = (q: string, text = q) => !!stageStory({ beats: two(), text, question: q }).era;
  it("blocks other wordings of killing, disasters and attacks, in English, Spanish, Tagalog and Hindi, also when disguised", () => {
    for (const q of ["Pompeii victims", "Genghis Khan's army", "Trojan horse attack", "the massacre at the fort", "he was murdered in the palace", "sailors perished at sea", "soldiers pillaged the town", "the king was slain", "the assassination of Caesar", "bloodshed in the streets", "traitors were hanged", "a lynch mob", "the sack of Rome", "he was poisoned", "the ship sank and sailors drowned", "k1lled in the arena", "k i l l e d", "slaughtered by the army",
      "la conquista de Mexico", "la invasión de Rusia", "la guerra de Troya", "murieron muchos", "pagpatay sa bayan", "giyera noon", "digmaan ng mga bansa", "युद्ध की कहानी", "yuddh ki kahani", "वे मारे गए: mare"]) expect(stages(q), q).toBe(false);
  });
  it("still stages everyday history", () => {
    for (const q of ["Tell me about Cleopatra", "Who built the pyramids", "Who was Julius Caesar", "Ancient Greece Olympics", "Silk Road", "who built the Great Pyramid", "what did ancient Egyptians eat"]) expect(stages(q), q).toBe(true);
  });
  it("a named era needs the QUESTION to name it, else the neutral place", () => {
    const era = (e: string, q: string) => stageStory({ era: e, beats: two({ props: ["pyramid"] }), text: "People walked by the river.", question: q }).era;
    expect(era("egypt", "Tell me about Cleopatra")).toBe("egypt");
    expect(era("egypt", "what did ancient Egyptians eat")).toBe("egypt");
    expect(era("greek", "Ancient Greece Olympics")).toBe("greek");
    expect(era("silk_road", "Silk Road")).toBe("silk_road");
    expect(era("egypt", "Who was Julius Caesar")).toBe("generic");
    expect(era("silk_road", "why do camels have humps")).toBe("generic");
    expect(era("medieval", "how big is a castle")).toBe("generic");
    expect(era("egypt", "how do birds fly")).toBe("generic");
    expect(stageStory({ era: "egypt", beats: two({ props: ["pyramid"] }), text: "x", question: "how do birds fly" }).beats[0].props).toBeUndefined(); // egypt props do not carry into the neutral place
  });
});

describe("parsers", () => {
  it("landing parseStory carries era, props, cam and still works without them", () => {
    const st = parseStory(two({ props: ["pyramid", "x"], cam: "wide" }), undefined, { era: "egypt" });
    expect(st?.era).toBe("egypt");
    expect(st?.beats[0].props).toEqual(["pyramid"]);
    expect(st?.beats[0].cam).toBe("wide");
    expect(st?.beats[1].props).toBeUndefined();
    const plain = parseStory(two(), undefined, { era: "__proto__" });
    expect(plain?.era).toBe("generic");
    expect(parseStory(two({ props: ["pyramid"] }), undefined, { era: "egypt", question: "tell me about the war" })?.era).toBeUndefined();
  });
  it("/learn parseLearnStory shares the validator", () => {
    const s = parseLearnStory({ era: "maya", beats: two({ props: ["step_temple", "nope"], cam: "close" }) }, { part: 1, hasScene: false });
    expect(s?.era).toBe("maya");
    expect(s?.beats[0]).toMatchObject({ props: ["step_temple"], cam: "close" });
    expect(parseLearnStory({ era: "__proto__", beats: two() }, { part: 1, hasScene: false })?.era).toBe("generic");
    const war = parseLearnStory({ era: "rome", beats: two({ props: ["colosseum"] }, {}).map((b, i) => (i ? { ...b, text: "The army won the battle." } : b)) }, { part: 1, hasScene: false });
    expect(war?.era).toBeUndefined();
    expect(war?.beats[0].props).toBeUndefined();
  });
  it("/learn tool call: hostile era and props are dropped by code", () => {
    const input = { era: "__proto__", beats: [{ visual: "place_card", card: "River", text: "People sailed on the river.", props: ["__proto__", "pyramid"], cam: "wide" }, { visual: "place_card", text: "They carried grain home.", props: "x" }] };
    const r = extractLearnStory([{ type: "tool_use", name: "tellStory", input }], { part: 1, hasScene: false });
    expect(r.story?.era).toBe("generic");
    expect(r.miss?.reason).toBe("unknown_era_id");
  });
  it("landing BEAT lines: ERA line and 4th field", () => {
    const blocks = [{ type: "text", text: [
      "The pyramids are old.", "ERA: egypt",
      "BEAT: place_card | Giza | Workers built a huge tomb of stone. | wide pyramid basket sphinx",
      "BEAT: title_card | Nile | They moved the stones on boats. | medium __proto__ reed_boat",
    ].join("\n") }];
    const ex = extractStoryDetailed(blocks, { allowPause: false, unsafe: () => false, question: "How were the pyramids built?" });
    expect(ex.story?.era).toBe("egypt");
    expect(ex.story?.beats[0]).toMatchObject({ cam: "wide", props: ["pyramid", "basket"] });
    expect(ex.story?.beats[1]).toMatchObject({ cam: "medium", props: ["reed_boat"] });
    const bare = extractStoryDetailed([{ type: "text", text: "Hi.\nBEAT: place_card | Giza | Workers built a huge tomb.\nBEAT: title_card | - | They used boats." }], { allowPause: false, unsafe: () => false, question: "pyramids?" });
    expect(bare.story?.era).toBe("generic"); // a keyword in the question never picks a dated era; the neutral place is used (no extra call)
  });
});
