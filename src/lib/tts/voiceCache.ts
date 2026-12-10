import "server-only";
import { createHash } from "node:crypto";

/**
 * Store and replay (founder, 11 Dec 2026: "Are we able to do that? Store and replay? Like cache?"). The tutor says many lines again
 * and again ("Here we go!", "What do you think?", the prepared lesson). The first time a line is spoken its audio is kept here, in
 * the memory of this server instance; the next time the SAME voice is asked for the SAME words, the kept audio is replayed and
 * ElevenLabs is not called (so nothing is paid).
 *
 * Deliberately small and private:
 *  - memory only: nothing is written to a database or a file, and it is gone when the instance stops (so the saving is real but
 *    partial: a durable store would save more, and needs its own privacy decision because a line can contain a child's first name);
 *  - the key is a hash of voice + model + rate + exact words; the words themselves are never kept or logged;
 *  - only complete, successfully streamed lines are kept; bounded in bytes and entries, least recently used goes first.
 */
export interface VoiceCache {
  get(key: string): Uint8Array | null;
  put(key: string, audio: Uint8Array): void;
  readonly bytes: number;
  readonly size: number;
}
export const VOICE_CACHE_LIMITS = { maxBytes: 48 * 1024 * 1024, maxEntries: 400, maxLineBytes: 1024 * 1024, maxLineChars: 200 } as const;

export function voiceCacheKey(voiceId: string, model: string, rate: number, text: string): string {
  return createHash("sha256").update(`${voiceId}\n${model}\n${rate}\n${text}`).digest("hex");
}

export function makeVoiceCache(limits: { maxBytes: number; maxEntries: number; maxLineBytes: number } = VOICE_CACHE_LIMITS): VoiceCache {
  const map = new Map<string, Uint8Array>(); // insertion order = least recently used first
  let bytes = 0;
  return {
    get(key) {
      const hit = map.get(key);
      if (!hit) return null;
      map.delete(key); map.set(key, hit);
      return hit;
    },
    put(key, audio) {
      if (!audio.byteLength || audio.byteLength > limits.maxLineBytes) return;
      const old = map.get(key);
      if (old) { bytes -= old.byteLength; map.delete(key); }
      map.set(key, audio); bytes += audio.byteLength;
      while (bytes > limits.maxBytes || map.size > limits.maxEntries) {
        const first = map.keys().next().value as string | undefined;
        if (first === undefined) break;
        bytes -= map.get(first)!.byteLength; map.delete(first);
      }
    },
    get bytes() { return bytes; },
    get size() { return map.size; },
  };
}
