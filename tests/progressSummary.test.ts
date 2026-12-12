import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { isLesson, minutesText, summarize, type ChildProgress } from "@/lib/progress/summary";
import { CONSENT_POINTS } from "@/lib/consent/text";

/** Founder, 12 Dec 2026: the parent area shows a child's actual progress, saved to the account. */
const now = new Date(2026, 11, 12, 15, 0, 0); // Sat 12 Dec 2026, local time
const at = (daysAgo: number, h = 10) => new Date(2026, 11, 12 - daysAgo, h, 0, 0).toISOString();
const data: ChildProgress = {
  sessions: [
    { id: "s3", started_at: at(0), active_seconds: 14 * 60, worlds_visited: ["classroom", "winter", "market"] },
    { id: "s2", started_at: at(0, 8), active_seconds: 20, worlds_visited: ["classroom"] },
    { id: "s1", started_at: at(2), active_seconds: 9 * 60 + 40, worlds_visited: ["classroom", "market", "not_a_world"] },
    { id: "s0", started_at: at(30), active_seconds: 600, worlds_visited: ["moon"] },
  ],
  attempts: [
    { skill: "science.space.moon", correct: true, hints_used: 1, context: "taught", created_at: at(30), session_id: "s0" },
    { skill: "science.space.moon", correct: true, hints_used: 0, context: "later_check", created_at: at(2), session_id: "s1" },
    { skill: "geography.biomes.desert", correct: false, hints_used: 1, context: "taught", created_at: at(2, 11), session_id: "s1" },
    { skill: "science.weather.snow", correct: true, hints_used: 0, context: "taught", created_at: at(0), session_id: "s3" },
  ],
  games: [
    { world: "market", kind: "quiz", score: 2, total: 3, created_at: at(0) },
    { world: "winter", kind: "match", score: 3, total: 3, created_at: at(2) },
  ],
};

describe("progress summary", () => {
  const s = summarize(data, now);
  it("minutes by day, this week only, on the viewer's calendar", () => {
    expect(s.days).toHaveLength(7);
    expect(s.days[6]).toMatchObject({ today: true, label: "Sat", minutes: 14 }); // 14 min + a 20-second visit
    expect(s.days[4].minutes).toBe(10);
    expect(s.weekMinutes).toBe(24);
    expect(s.weekLessons).toBe(2); // a 20-second page visit is not a lesson
    expect(s.daysActive).toBe(2);
    expect(s.allLessons).toBe(3);
    expect(s.allMinutes).toBe(34);
  });
  it("places in plain names, most visited first; unknown ids and the classroom are left out", () => {
    expect(s.places.map((p) => [p.title, p.visits])).toEqual([["Fair Share Market", 2], ["Snowy Town", 1], ["The Moon", 1]]);
  });
  it("topics in plain words with an honest stage, never a code", () => {
    const by = Object.fromEntries(s.topics.map((t) => [t.label, t.stage]));
    expect(by).toEqual({ "Deserts": 1, "Snow and snowflakes": 2, "The Moon": 3 });
    expect(s.topics[0].label).toBe("Deserts"); // what needs help comes first
    expect(JSON.stringify(s.topics.map((t) => [t.label, t.status, t.detail]))).not.toMatch(/[a-z]+\.[a-z]+\.[a-z]+/);
  });
  it("answers and games are counted, not estimated", () => {
    expect(s.answers).toEqual({ first: 2, hint: 1, notYet: 1, total: 4 });
    expect(s.games).toMatchObject({ played: 2, right: 5, asked: 6 });
    expect(s.games.recent[0]).toMatchObject({ what: "Quick quiz", where: "Fair Share Market", score: 2, total: 3 });
  });
  it("ideas: what to revisit first, then a place not visited yet", () => {
    expect(s.ideas).toHaveLength(3);
    expect(s.ideas[0]).toMatch(/Deserts/);
    expect(s.ideas[1]).toMatch(/Snow and snowflakes/);
    expect(s.ideas[2]).toMatch(/ocean/i);
  });
  it("odd rows never break the page", () => {
    const odd = summarize({
      sessions: [
        { id: "x", started_at: "not a date", active_seconds: Number.NaN, worlds_visited: null as unknown as string[] },
        { id: "y", started_at: at(0), active_seconds: "600" as unknown as number, worlds_visited: ["__proto__", "constructor", "winter"] },
        { id: "z", started_at: at(0), active_seconds: -5, worlds_visited: [] },
        { id: "w", started_at: at(0), active_seconds: 9e9, worlds_visited: [] },
      ],
      attempts: [{ skill: "__proto__", correct: true, hints_used: 0, context: "weird" as "taught", created_at: at(0), session_id: null }],
      games: [{ world: "__proto__", kind: "nope", score: 1, total: 0, created_at: at(0) }],
    }, now);
    expect(odd.days[6].minutes).toBe(10 + 1440);
    expect(odd.places.map((p) => p.title)).toEqual(["Snowy Town"]);
    expect(odd.games.recent[0]).toMatchObject({ what: "Quick game", where: "the classroom" });
    expect(odd.topics).toHaveLength(1);
  });
  it("nothing saved is an honest empty state", () => {
    const e = summarize({ sessions: [], attempts: [], games: [] }, now);
    expect(e.empty).toBe(true);
    expect(e.weekMinutes).toBe(0);
    expect(e.ideas.length).toBeGreaterThan(0);
  });
  it("helpers", () => {
    expect(isLesson({ active_seconds: 0 })).toBe(false);
    expect(isLesson({ active_seconds: 59 })).toBe(false);
    expect(isLesson({ active_seconds: 600 })).toBe(true);
    expect(minutesText(45)).toBe("45 min");
    expect(minutesText(80)).toBe("1 h 20 min");
    expect(minutesText(120)).toBe("2 h");
  });
});

describe("what is saved matches what parents are told", () => {
  it("the permission wording and the Privacy Notice name time, places, prepared questions and game scores", () => {
    const point = CONSENT_POINTS[1];
    for (const re of [/about how long it lasted/, /pretend places/, /prepared questions/, /quick-game scores/]) expect(point).toMatch(re);
    const privacy = fs.readFileSync("src/app/(marketing)/privacy/page.tsx", "utf8");
    for (const re of [/about how long it lasted/, /pretend places/, /quick-game scores/, /Never what the child typed or said/]) expect(privacy).toMatch(re);
  });
  it("the recorder saves ids, counts and times only: no free text columns", () => {
    const rec = fs.readFileSync("src/lib/progress/server/record.ts", "utf8");
    expect(rec).not.toMatch(/title|\.text\b|label/);
    const mig = fs.readFileSync("supabase/migrations/20261212050412_lesson_progress.sql", "utf8");
    expect(mig).not.toMatch(/\btitle\s+text|question\s+text/);
  });
});
