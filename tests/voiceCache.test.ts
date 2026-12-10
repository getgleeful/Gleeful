import { describe, expect, it, vi } from "vitest";
import { readEnv } from "@/lib/brain/server/config";
import { handleVoice, makeElevenDeps, readElevenEnv } from "@/lib/tts/elevenHandler";
import { makeVoiceCache, voiceCacheKey } from "@/lib/tts/voiceCache";
import { eventForServerCounter } from "@/lib/events/codes";

vi.mock("server-only", () => ({}));

const pcm = (bytes = [1, 0, 2, 0]) => new Response(new Uint8Array(bytes), { status: 200 });
const post = (text = "Here we go!", teacher = "leo", ip = "1.1.1.1") =>
  new Request("http://localhost/api/voice", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": ip }, body: JSON.stringify({ text, teacher }) });
const make = (f: typeof fetch, extra: Record<string, string> = {}) =>
  makeElevenDeps({ env: readElevenEnv({ ELEVENLABS_API_KEY: "k", ELEVEN_PUBLIC: "on", ...extra }), brainEnv: readEnv({}), fetchImpl: f, parent: async () => ({ id: "p1", consented: true }) as never });
const bytes = async (r: Response) => [...new Uint8Array(await r.arrayBuffer())];

describe("store and replay: the voice cache", () => {
  it("the same voice saying the same words again is replayed: ElevenLabs is called once and nothing more is charged", async () => {
    const f = vi.fn(async () => pcm());
    const d = make(f as unknown as typeof fetch);
    const a = await handleVoice(post(), d);
    expect(await bytes(a)).toEqual([1, 0, 2, 0]);
    const spent = d.spent.chars;
    const b = await handleVoice(post(), d);
    expect(b.status).toBe(200);
    expect(b.headers.get("x-gleeful-voice-cache")).toBeNull(); // nothing tells a visitor that a line was spoken before
    expect(await bytes(b)).toEqual([1, 0, 2, 0]);
    expect(f).toHaveBeenCalledTimes(1);
    expect(d.spent.chars).toBe(spent);
  });
  it("other words, the other tutor or another model are not the same line", async () => {
    const f = vi.fn(async () => pcm());
    const d = make(f as unknown as typeof fetch);
    for (const r of [post(), post("Here we go."), post("Here we go!", "mia")]) await (await handleVoice(r, d)).arrayBuffer();
    expect(f).toHaveBeenCalledTimes(3);
    expect(voiceCacheKey("v", "m1", 24000, "x")).not.toBe(voiceCacheKey("v", "m2", 24000, "x"));
    expect(voiceCacheKey("v", "m", 24000, "x")).toMatch(/^[0-9a-f]{64}$/); // a hash, never the words
  });
  it("a failed, refused or cut-off line is never kept", async () => {
    const bad = vi.fn(async () => new Response("no", { status: 500 }));
    const d = make(bad as unknown as typeof fetch);
    expect((await handleVoice(post(), d)).status).toBe(502);
    expect(d.cache.size).toBe(0);
    const broken = vi.fn(async () => new Response(new ReadableStream<Uint8Array>({ start(c) { c.enqueue(new Uint8Array([1, 0])); c.error(new Error("cut")); } }), { status: 200 }));
    const d2 = make(broken as unknown as typeof fetch);
    await (await handleVoice(post(), d2)).arrayBuffer().catch(() => {});
    expect(d2.cache.size).toBe(0);
    const odd = vi.fn(async () => pcm([1, 0, 2])); // half a sample: not whole audio
    const d3 = make(odd as unknown as typeof fetch);
    await (await handleVoice(post(), d3)).arrayBuffer();
    expect(d3.cache.size).toBe(0);
  });
  it("the gate still applies to a replay: no way in, no audio", async () => {
    const f = vi.fn(async () => pcm());
    const d = make(f as unknown as typeof fetch);
    await (await handleVoice(post(), d)).arrayBuffer();
    const closed = makeElevenDeps({ env: readElevenEnv({ ELEVENLABS_API_KEY: "k", ELEVEN_PUBLIC: "on" }), brainEnv: readEnv({}), fetchImpl: f as unknown as typeof fetch, cache: d.cache });
    expect((await handleVoice(post(), closed)).status).toBe(403);
  });
  it("a replay is served even when the family's daily bucket is full (it costs nothing), a new line is not", async () => {
    const f = vi.fn(async () => pcm());
    const d = make(f as unknown as typeof fetch, { ELEVEN_PARENT_CHARS: "100" });
    const first = await handleVoice(post(), d); // 11 chars
    expect(first.status).toBe(200); await first.arrayBuffer();
    expect((await handleVoice(post("x".repeat(95)), d)).status).toBe(429);
    expect((await handleVoice(post(), d)).status).toBe(200);
    expect(f).toHaveBeenCalledTimes(1);
  });
  it("is bounded: least recently used lines go first, an oversized line is refused", () => {
    const c = makeVoiceCache({ maxBytes: 10, maxEntries: 3, maxLineBytes: 6 });
    c.put("a", new Uint8Array(4)); c.put("b", new Uint8Array(4));
    expect(c.get("a")).not.toBeNull(); // a is now the most recent
    c.put("c", new Uint8Array(4)); // 12 bytes > 10: b goes
    expect(c.get("b")).toBeNull(); expect(c.get("a")).not.toBeNull(); expect(c.get("c")).not.toBeNull();
    c.put("big", new Uint8Array(7));
    expect(c.get("big")).toBeNull();
    expect(c.bytes).toBeLessThanOrEqual(10);
    c.put("a", new Uint8Array(2));
    expect(c.bytes).toBe(6);
  });
  it("cache counters are not stored as voice errors", () => {
    expect(eventForServerCounter("voice", "cache_hit")).toBeNull();
    expect(eventForServerCounter("voice", "cache_store")).toBeNull();
    expect(eventForServerCounter("voice", "upstream_error")).toBe("voice_error");
  });
});
