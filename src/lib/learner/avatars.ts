/**
 * Profile pictures a child can pick (founder, 11 Dec 2026: "kids can choose their avatars"). A FIXED list of our own pictures:
 * the small cut-outs of our own 3D models that the show table already ships (public/assets/kit/<id>.webp; licence rows in
 * ASSET_LICENSES.md). No uploads, no photos, no free text: the database stores one id from this list or nothing.
 * Keep the list in step with supabase/migrations/20261211014936_learner_avatar.sql (tests/avatars.test.ts fails if not).
 * Client-safe.
 */
export const AVATARS = [
  { id: "lion", label: "Lion" }, { id: "bear", label: "Bear" }, { id: "monkey", label: "Monkey" }, { id: "penguin", label: "Penguin" },
  { id: "owl", label: "Owl" }, { id: "rabbit", label: "Rabbit" }, { id: "dog", label: "Dog" }, { id: "cat", label: "Cat" },
  { id: "elephant", label: "Elephant" }, { id: "giraffe", label: "Giraffe" }, { id: "octopus", label: "Octopus" }, { id: "bee", label: "Bee" },
  { id: "ladybug", label: "Ladybug" }, { id: "macaw", label: "Parrot" }, { id: "clownfish", label: "Clownfish" }, { id: "astronaut", label: "Astronaut" },
] as const;
export type AvatarId = (typeof AVATARS)[number]["id"];
const IDS: readonly string[] = AVATARS.map((a) => a.id);
export const isAvatarId = (v: unknown): v is AvatarId => typeof v === "string" && IDS.includes(v);
export const avatarSrc = (id: AvatarId) => `/assets/kit/${id}.webp`;
export const avatarLabel = (id: AvatarId) => AVATARS.find((a) => a.id === id)!.label;
