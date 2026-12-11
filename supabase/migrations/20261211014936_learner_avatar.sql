-- =============================================================================
-- Gleeful: learner avatar (a profile picture picked from a fixed list)
-- =============================================================================
--
-- Founder, 11 Dec 2026: family profiles on /learn ("Who's learning today?"), and
-- "kids can choose their avatars ... on the account so they can use their profiles
-- any device".
--
--   avatar : null (no picture: the profile shows the first letter of the name) or
--            ONE id from a FIXED list of our own pictures. Never free text, never
--            an upload, never a URL. Keep the list in step with
--            src/lib/learner/avatars.ts (tests/avatars.test.ts fails if not).
--
--   * Additive (default null): existing rows stay valid.
--   * RLS stays on; the existing owner-only policies cover the new column.
--   * The column-scoped UPDATE grant is extended by exactly this one column, so a
--     parent still cannot rewrite ids, ownership or timestamps.
--   * No function in the check (no SECURITY DEFINER).
--
-- Safe to run twice.
-- =============================================================================

alter table public.learners add column if not exists avatar text;

alter table public.learners drop constraint if exists learners_avatar_check;
alter table public.learners add constraint learners_avatar_check check (
  avatar is null or avatar in (
    'lion','bear','monkey','penguin','owl','rabbit','dog','cat',
    'elephant','giraffe','octopus','bee','ladybug','macaw','clownfish','astronaut'
  )
);

comment on column public.learners.avatar is 'Optional profile picture: one id from a fixed list of our own pictures, chosen in the lesson. Never free text or an upload.';

grant update (avatar) on table public.learners to authenticated;
