/**
 * Validated semantic actions. The brain (scripted now, a model later) can only
 * request these prepared operations, with ids that the CURRENT world declares.
 * Nothing model-written is executed as code; no remote URLs are accepted.
 */
import { DIAGRAM_ICONS, parseWidget, WIDGET_KINDS, type WidgetSpec } from "@/lib/widgets/spec";
import { FIGURES } from "@/lib/assets/figures";
import { frameToArgs, parseFrame, propIds, figureIds, SETTING_IDS, MAX_PROPS, PLACEMENTS, VIEWS, type StoryFrame } from "@/lib/scene/frame";
import { isWorldId, WORLD_IDS, type CommandContext, type WorldId } from "@/lib/worlds/registry";
import { gapLabel, KIT_LIMITS, KIT_MOVES, parseKit, type KitSpec } from "@/lib/kit/spec";
import { kitThingById } from "@/lib/kit/things";
import { GAME_KINDS, GAME_LIMITS, parseGame, type GameSpec } from "@/lib/game/spec";
import { isWeatherKind, WEATHER_KINDS, weatherAllowed, type WeatherKind } from "@/lib/weather/spec";

export const GESTURES = ["wave", "nod", "thumbs_up", "shrug", "think", "open_hands", "cheer", "laugh"] as const;
export type Gesture = (typeof GESTURES)[number];
/**
 * The gestures a MODEL may pick (tool enum, taste prompt, parsing of model output). "laugh" is left out on purpose: a model could
 * laugh right after a child's wrong answer (review, 6 Dec 2026). Scripted code may still use it. Adding a gesture here is a change
 * to what the model is told: tests/commands.test.ts pins this list.
 */
export const MODEL_GESTURES = GESTURES.filter((g) => g !== "laugh") as readonly Gesture[];
/** Said wherever the model sees the gesture list. */
export const GESTURE_RULE = "cheer only right after the child gets something right";

/** Whole-body acting. An id only: the animator owns the motion; the brain never sends coordinates, code or URLs. */
export const ACTIONS = ["run", "jump", "hop", "eat", "sit", "swim", "climb", "clap"] as const;
export type Action = (typeof ACTIONS)[number];

export interface Choice { id: string; label: string }

export type SceneCommand =
  | { name: "gesture"; gesture: Gesture }
  | { name: "act"; action: Action }
  | { name: "pointAt"; target: string }
  | { name: "moveTeacherTo"; spot: string }
  | { name: "writeOnBoard"; text: string }
  | { name: "openWorld"; world: WorldId }
  | { name: "offerChoices"; choices: Choice[] }
  | { name: "askQuestion"; questionId: string }
  | { name: "inviteTap"; target: string }
  | { name: "showWidget"; spec: WidgetSpec }
  | { name: "hideWidget" }
  | { name: "showScene"; frame: StoryFrame }
  | { name: "hideScene" }
  | { name: "showThings"; kit: KitSpec }
  | { name: "hideThings" }
  | { name: "setWeather"; weather: WeatherKind | "clear" }
  | { name: "playGame"; game: GameSpec }
  | { name: "endGame" }
  | { name: "wishWorld"; topic: string };

export type ParseResult = { ok: true; command: SceneCommand } | { ok: false; error: string };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const oneOf = <T extends string>(list: readonly T[], v: unknown): v is T =>
  typeof v === "string" && (list as readonly string[]).includes(v);

/** Plain text only: control, invisible and bidi characters removed, cut by code point. */
export function cleanText(v: unknown, max: number): string | null {
  if (typeof v !== "string") return null;
  const cleaned = v.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, " ").replace(/\s+/g, " ").trim();
  const text = Array.from(cleaned).slice(0, max).join("").trim();
  return text || null;
}

export function parseSceneCommand(name: unknown, args: unknown, ctx: CommandContext): ParseResult {
  if (typeof name !== "string") return { ok: false, error: "command name must be a string" };
  if (!isObj(args)) return { ok: false, error: "arguments must be an object" };
  const list = (l: string[]) => (l.length ? l.join(", ") : "none here");
  switch (name) {
    case "gesture":
      return oneOf(MODEL_GESTURES, args.gesture)
        ? { ok: true, command: { name, gesture: args.gesture } }
        : { ok: false, error: `gesture must be one of ${MODEL_GESTURES.join(", ")}` };
    case "act":
      return oneOf(ACTIONS, args.action) && ctx.actions.includes(args.action)
        ? { ok: true, command: { name, action: args.action } }
        : { ok: false, error: `actions here: ${list(ctx.actions)}` };
    case "pointAt":
      return oneOf(ctx.targets, args.target)
        ? { ok: true, command: { name, target: args.target } }
        : { ok: false, error: `target must be one of: ${list(ctx.targets)}` };
    case "inviteTap":
      return oneOf(ctx.interactive, args.target)
        ? { ok: true, command: { name, target: args.target } }
        : { ok: false, error: `tappable objects here: ${list(ctx.interactive)}` };
    case "moveTeacherTo":
      return oneOf(ctx.spots, args.spot)
        ? { ok: true, command: { name, spot: args.spot } }
        : { ok: false, error: `spot must be one of: ${list(ctx.spots)}` };
    case "askQuestion":
      return oneOf(ctx.questions, args.questionId)
        ? { ok: true, command: { name, questionId: args.questionId } }
        : { ok: false, error: `questions here: ${list(ctx.questions)}` };
    case "writeOnBoard": {
      if (ctx.world !== "classroom") return { ok: false, error: "there is no board here" };
      const text = cleanText(args.text, 60);
      return text ? { ok: true, command: { name, text } } : { ok: false, error: "text must be a non-empty string" };
    }
    case "openWorld": {
      if (ctx.world === "transit") return { ok: false, error: "already travelling" };
      if (!isWorldId(args.world)) return { ok: false, error: "unknown world" };
      if (args.world === ctx.world) return { ok: false, error: "already there" };
      return { ok: true, command: { name, world: args.world } };
    }
    case "offerChoices": {
      if (!Array.isArray(args.choices) || args.choices.length < 1 || args.choices.length > 4)
        return { ok: false, error: "choices must be 1 to 4 items" };
      const choices: Choice[] = [];
      for (const c of args.choices) {
        if (!isObj(c)) return { ok: false, error: "each choice must be an object" };
        const id = cleanText(c.id, 32), label = cleanText(c.label, 48);
        if (!id || !label || !/^[a-z0-9_]+$/.test(id)) return { ok: false, error: "choice needs an id (a-z0-9_) and a label" };
        choices.push({ id, label });
      }
      return { ok: true, command: { name, choices } };
    }
    case "showWidget": {
      if (ctx.world === "transit") return { ok: false, error: "no widgets while travelling" };
      const w = parseWidget(args, (id) => !!kitThingById(id)); // diagram pictures: built-in icons or our own kit pictures
      return w.ok ? { ok: true, command: { name, spec: w.spec } } : { ok: false, error: w.error };
    }
    case "hideWidget":
      return { ok: true, command: { name } };
    case "showScene": {
      if (ctx.world === "transit") return { ok: false, error: "no scene while travelling" };
      const f = parseFrame(args);
      return f.ok ? { ok: true, command: { name, frame: f.frame } } : { ok: false, error: f.error };
    }
    case "hideScene":
      return { ok: true, command: { name } };
    case "showThings": {
      if (!ctx.station) return { ok: false, error: "there is no show spot here" };
      const k = parseKit(args);
      return k.ok ? { ok: true, command: { name, kit: k.spec } } : { ok: false, error: k.error };
    }
    case "hideThings":
      return { ok: true, command: { name } };
    case "setWeather": {
      if (args.weather === "clear") return { ok: true, command: { name, weather: "clear" } };
      if (!isWeatherKind(args.weather)) return { ok: false, error: `weather must be one of ${WEATHER_KINDS.join(", ")} or clear` };
      const allowed = weatherAllowed(ctx.world);
      return allowed.includes(args.weather) ? { ok: true, command: { name, weather: args.weather } } : { ok: false, error: `weather here: ${list([...allowed])}` };
    }
    case "playGame": {
      if (ctx.world === "transit") return { ok: false, error: "no games while travelling" };
      const g = parseGame(args);
      return g.ok ? { ok: true, command: { name, game: g.spec } } : { ok: false, error: g.error };
    }
    case "endGame":
      return { ok: true, command: { name } };
    case "wishWorld": {
      if (ctx.world === "transit") return { ok: false, error: "not while travelling" };
      const topic = gapLabel(typeof args.topic === "string" ? args.topic : "");
      return topic ? { ok: true, command: { name, topic } } : { ok: false, error: "topic: 1 to 3 short plain words" };
    }
    default:
      return { ok: false, error: `unknown command ${name.slice(0, 40)}` };
  }
}

export function parseToolCall(name: string, rawArgs: string, ctx: CommandContext): ParseResult {
  let args: unknown;
  try {
    args = JSON.parse(rawArgs || "{}");
  } catch {
    return { ok: false, error: "arguments are not valid JSON" };
  }
  return parseSceneCommand(name, args, ctx);
}

/** JSON-schema tool definitions for a model brain, generated for the current world. */
export function toolsFor(ctx: CommandContext) {
  const tool = (name: string, description: string, properties: object, required: string[]) => ({
    name, description, input_schema: { type: "object", properties, required },
  });
  const tools = [
    tool("gesture", `Make a body gesture that fits what you are saying (${GESTURE_RULE}).`, { gesture: { type: "string", enum: [...MODEL_GESTURES] } }, ["gesture"]),
    tool("offerChoices", "Show the child 1-4 tappable reply options.", { choices: { type: "array", items: { type: "object", properties: { id: { type: "string" }, label: { type: "string" } }, required: ["id", "label"] } } }, ["choices"]),
  ];
  if (ctx.actions.length) tools.push(tool("act", "Act something out with your whole body, like a pretend demonstration (one action at a time, never two in a reply). Say the key facts in words too.", { action: { type: "string", enum: ctx.actions } }, ["action"]));
  if (ctx.targets.length) tools.push(tool("pointAt", "Turn and point at an object in this world.", { target: { type: "string", enum: ctx.targets } }, ["target"]));
  if (ctx.spots.length) tools.push(tool("moveTeacherTo", "Walk to a spot in this world.", { spot: { type: "string", enum: ctx.spots } }, ["spot"]));
  if (ctx.interactive.length) tools.push(tool("inviteTap", "Highlight an object and invite the child to tap and inspect it.", { target: { type: "string", enum: ctx.interactive } }, ["target"]));
  if (ctx.questions.length) tools.push(tool("askQuestion", "Ask a prepared, checkable question.", { questionId: { type: "string", enum: ctx.questions } }, ["questionId"]));
  if (ctx.world === "classroom") tools.push(tool("writeOnBoard", "Write a short phrase (max 60 chars) on the board.", { text: { type: "string" } }, ["text"]));
  if (ctx.world !== "transit") {
    tools.push(tool("showWidget",
      "Show a teaching aid on screen: a number line (child taps a tick), fraction bars (child shades parts of the FIRST bar; later bars are fixed references) or a coordinate graph (display only: a window, up to 6 labelled points and up to 2 lines y = m x + b; use it for the Cartesian plane, plotting and linear equations). Use it for number, fraction and decimal ideas instead of describing them. It can also show a picture explanation (widget diagram, display only): 2 to 6 pictures with short labels joined as a chain (steps, a food chain), a cycle (a life cycle, the water cycle) or a loop (an electric circuit: battery, wire, bulb back to the battery); `gap` breaks one link with a red cross and `off` greys a part out (a bulb that does not light). Whenever an answer needs a real explanation of how something works or happens in order, show a diagram WHILE you explain, then ask about it. Give `target` (number line) or `target_num`/`target_den` (fraction bars) only when you want the child to find or build that value; the app then tells you whether the child matched it.",
      {
        widget: { type: "string", enum: [...WIDGET_KINDS] },
        min: { type: "number" }, max: { type: "number" }, step: { type: "number", description: "tick spacing; (max - min) must be 1 to 24 whole steps" },
        format: { type: "string", enum: ["integer", "decimal", "fraction"] },
        denominator: { type: "integer", description: "for format fraction: 2 to 12" },
        marks: { type: "array", items: { type: "number" }, description: "up to 6 fixed labelled dots" },
        target: { type: "number", description: "number line: the value for the child to tap (must sit on a tick)" },
        bars: { type: "array", items: { type: "object", properties: { parts: { type: "integer" }, shaded: { type: "integer" } }, required: ["parts"] }, description: "1 to 4 bars; up to 12 parts each" },
        target_num: { type: "integer" }, target_den: { type: "integer" },
        xmin: { type: "integer" }, xmax: { type: "integer" }, ymin: { type: "integer" }, ymax: { type: "integer" },
        points: { type: "array", items: { type: "object", properties: { x: { type: "number" }, y: { type: "number" }, label: { type: "string" } }, required: ["x", "y"] }, description: "graph: up to 6 points inside the window" },
        lines: { type: "array", items: { type: "object", properties: { m: { type: "number" }, b: { type: "number" } }, required: ["m", "b"] }, description: "graph: up to 2 lines y = m x + b" },
        layout: { type: "string", enum: ["chain", "cycle", "loop"], description: "diagram: how the parts join" },
        title: { type: "string", description: "diagram: a short title (max 40 chars)" },
        parts: { type: "array", items: { type: "object", properties: { icon: { type: "string", description: `one of: ${Object.keys(DIAGRAM_ICONS).join(", ")}; or a show-table picture id such as chrysalis, sprout, seed, water_drop, rain_cloud, flame, ice (they stand on the table in 3D)` }, label: { type: "string", description: "max 18 chars" }, off: { type: "boolean" } }, required: ["icon", "label"] }, description: "diagram: 2 to 6 parts in order" },
        gap: { type: "integer", description: "diagram: the link to show broken, counted from 0 (link k joins part k to part k+1)" },
      }, ["widget"]));
    tools.push(tool("hideWidget", "Take the teaching aid off the screen.", {}, []));
  }
  if (ctx.world !== "transit") {
    const figs = figureIds();
    tools.push(tool("showScene",
      "Show a small pretend picture (a diorama) of a place or time for a story about people, events or places, e.g. Napoleon's France. Choose a setting, a short era caption, up to " + MAX_PROPS + " props from the list, and, when the story is about a person on the list, that figure. A figure is a pretend 3D character (or a name card for some people); say who they were in words too. You may choose where the figure stands (placement) and how close the camera is (view): use closeup for a detail of a face, outfit or tool, full to see the whole person. Do not use it for skills like algebra. Never invent ids.",
      {
        setting: { type: "string", enum: [...SETTING_IDS] },
        era: { type: "string", description: "short caption, e.g. 'France, about 1805'" },
        props: { type: "array", items: { type: "string", enum: propIds() }, maxItems: MAX_PROPS },
        ...(figs.length ? { figure: { type: "string", enum: figs, description: "Who the story is about. " + FIGURES.map((f) => f.id + (f.tier === "card" ? " (name card only, no picture)" : f.tier === "portrait" ? " (credited portrait)" : " (3D character)")).join(", ") }, placement: { type: "string", enum: [...PLACEMENTS], description: "Only moves a 3D character; no effect on a name card." }, view: { type: "string", enum: [...VIEWS], description: "closeup only zooms a 3D character; no effect on a name card." } } : {}),
      }, ["setting", "era"]));
    tools.push(tool("hideScene", "Take the pretend picture off the screen.", {}, []));
  }
  if (weatherAllowed(ctx.world).length) {
    tools.push(tool("setWeather",
      `Make it pretend-${weatherAllowed(ctx.world).join(" / ")} around you so the child can SEE the idea (only when the lesson is about weather, seasons, the water cycle or a place's climate, or the child asks what a storm, snow, heat or wind is like). One kind at a time; it switches itself off after about a minute and a half and when you travel (the child can also close it; leave it off then), and "clear" switches it off now. It is a pretend picture, never a live forecast, and never use it for a real disaster the child is worried about.`,
      { weather: { type: "string", enum: [...weatherAllowed(ctx.world), "clear"] } }, ["weather"]));
  }
  if (ctx.station) {
    tools.push(tool("showThings",
      "Put real things on the show spot in front of you (the classroom table, the market counter, the rover tray on Mars) so the child can SEE and DO the idea (visual learning). You walk over and do the first one to show how; the child does the rest. Three moves. count: N of one thing, the child taps each to count. share: N of one thing dealt into equal groups, one each per tap (division, fair shares, remainders). sort: 2 to " + KIT_LIMITS.sortItems + " different things, each belonging to one of 2 or 3 named groups (living / nonliving, heavy / light, noun / verb...); the app knows the right group from your bin numbers and never shows them. Name things in plain everyday words (apple, dog, rock, toy car): a thing we have no picture of is shown as a name card (sort) or plain counters (count, share), so any topic works. The app reports what the child did and whether it was right.",
      {
        move: { type: "string", enum: [...KIT_MOVES] },
        thing: { type: "string", description: "count and share: what the things are, one or two everyday words, e.g. apples, stickers" },
        count: { type: "integer", description: `count: 1 to ${KIT_LIMITS.count}. share: 2 to ${KIT_LIMITS.share}. Use the child's own numbers when they brought a problem.` },
        groups: { type: "integer", description: `share: how many equal groups, 2 to ${KIT_LIMITS.groups}` },
        group_name: { type: "string", description: "share: what the groups are, one word, e.g. friends, baskets, plates" },
        bins: { type: "array", items: { type: "string" }, description: "sort: 2 or 3 short group names, e.g. [\"Living\", \"Nonliving\"]" },
        items: { type: "array", items: { type: "object", properties: { thing: { type: "string" }, bin: { type: "integer", description: "which bin this thing belongs to: 0 is the first bin" } }, required: ["thing", "bin"] }, description: "sort: the things to sort, each a different everyday word" },
      }, ["move"]));
    tools.push(tool("hideThings", "Clear the show table.", {}, []));
  }
  if (ctx.world !== "transit") {
    tools.push(tool("playGame",
      "Start a QUICK GAME on screen that the child plays by tapping, after you have taught an idea and want them to practise or check it (about once every few minutes, never two in a row, never as the first thing on a new topic). You only supply the content; the app runs the game, marks every answer from what you give here and tells you the score at the end. quiz: 2 to 4 questions, each with 2 to 4 short answers and the position of the right one. true_false: 3 to 5 short statements, each marked true or false (mix them). odd_one_out: 2 to 4 rounds of 3 or 4 things where exactly one does not belong. match: 3 or 4 pairs to join (word and meaning, sum and answer, animal and home). Only things you have just taught or the child can work out; double-check every answer is really right and that exactly one option is right. Short plain words, no emoji. Say ONE short sentence to start it (\"Quick game time!\") and do not read the questions aloud or give answers away. Do not also offer choices or another teaching aid in the same reply.",
      {
        game: { type: "string", enum: [...GAME_KINDS] },
        title: { type: "string", description: `what the game is about, max ${GAME_LIMITS.title} characters, e.g. "Living or not?"` },
        questions: { type: "array", items: { type: "object", properties: { q: { type: "string", description: `max ${GAME_LIMITS.question} characters; odd_one_out may leave it out` }, options: { type: "array", items: { type: "string" }, description: `short answers, max ${GAME_LIMITS.option} characters each, all different` }, answer: { type: "integer", description: "position of the right option (odd_one_out: the one that does not belong); 0 is the first" } }, required: ["options", "answer"] }, description: "quiz and odd_one_out" },
        statements: { type: "array", items: { type: "object", properties: { text: { type: "string" }, true: { type: "boolean" } }, required: ["text", "true"] }, description: "true_false" },
        pairs: { type: "array", items: { type: "object", properties: { a: { type: "string" }, b: { type: "string" } }, required: ["a", "b"] }, description: `match: 3 or 4 pairs, max ${GAME_LIMITS.pair} characters each side` },
      }, ["game"]));
    tools.push(tool("endGame", "Take the quick game off the screen.", {}, []));
  }
  if (ctx.world !== "transit") tools.push(tool("wishWorld",
    "Nothing appears on screen. Call it in the same reply as your answer when the child asks about a learning topic that NONE of the worlds shows (see openWorld), with the topic in 1 to 3 plain words (volcanoes, farm animals, human heart). It tells our team which world to build next. Never for worries, people's private lives or sensitive topics.",
    { topic: { type: "string", description: "1 to 3 plain lower-case words, e.g. volcanoes" } }, ["topic"]));
  if (ctx.world !== "transit") tools.push(tool("openWorld", "Travel to a prepared world.", { world: { type: "string", enum: WORLD_IDS.filter((w) => w !== ctx.world) } }, ["world"]));
  return tools;
}
