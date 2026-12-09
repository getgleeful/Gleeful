/**
 * The one statement that counts a "thing we could not show" (table public.visual_gaps). Kept apart from the server code so
 * the database tests run exactly this text. A known label adds one to its count; a new label is added only while the list
 * is under GAP_MAX_LABELS, so nothing can grow it without limit. $1 = the label.
 */
export const GAP_MAX_LABELS = 5000;
export const GAP_UPSERT_SQL = `insert into public.visual_gaps (label)
select $1::text
where exists (select 1 from public.visual_gaps where label = $1::text)
   or (select count(*) from public.visual_gaps) < ${GAP_MAX_LABELS}
on conflict (label) do update set asks = public.visual_gaps.asks + 1, last_at = now()`;
export const GAP_TOP_SQL = `select label, asks, first_at, last_at from public.visual_gaps order by asks desc, last_at desc limit $1::int`;

/** The same, for "worlds to build next" (table public.world_gaps): a topic no world shows yet, named by the tutor. */
export const WORLD_GAP_UPSERT_SQL = GAP_UPSERT_SQL.replaceAll("visual_gaps", "world_gaps");
export const WORLD_GAP_TOP_SQL = GAP_TOP_SQL.replaceAll("visual_gaps", "world_gaps");
