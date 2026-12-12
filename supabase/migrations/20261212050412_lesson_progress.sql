-- Lesson progress on the account (founder, 12 Dec 2026: "this section should be where a parent can see the child's actual progress").
-- Until now lesson history lived only in the browser. The server now records, AS the signed-in parent (row-level security applies):
--   * each lesson (lesson_sessions: when, about how long, which pretend places),
--   * answers to prepared questions (attempts, already there),
--   * quick-game scores (game_results, new).
-- No words the child typed and no tutor text are stored: only ids, counts and times.

-- 1) About how long the child was active in a lesson: the server adds the gap between turns, capped at 120 s per turn.
alter table public.lesson_sessions
  add column active_seconds integer not null default 0 check (active_seconds between 0 and 86400);
grant update (active_seconds) on table public.lesson_sessions to authenticated;

comment on table public.attempts is 'Append-only learning evidence. Clients may insert and delete, never edit. Written by the server as the parent: right or wrong is judged from our question bank; hints and the tapped card are reported by the app.';

-- 2) Quick-game scores. Which kind of game, in which place, the score. Not the game's name or its questions.
create table public.game_results (
  id          bigint generated always as identity primary key,
  learner_id  uuid not null,
  parent_id   uuid not null,
  session_id  uuid,
  world       text not null check (world ~ '^[a-z_]{1,24}$'),
  kind        text not null check (kind in ('quiz', 'true_false', 'odd_one_out', 'match')),
  score       smallint not null check (score >= 0),
  total       smallint not null check (total between 1 and 10),
  created_at  timestamptz not null default now(),
  constraint game_results_score_within_total check (score <= total),
  constraint game_results_learner_fk
    foreign key (learner_id, parent_id) references public.learners (id, parent_id) on delete cascade,
  constraint game_results_session_fk
    foreign key (session_id, learner_id, parent_id)
    references public.lesson_sessions (id, learner_id, parent_id)
    on delete set null (session_id)
);
comment on table public.game_results is 'Quick-game scores per child. Append-only for the parent: insert and delete, never edit. Not the game name or its questions.';
create index game_results_parent_id_idx on public.game_results (parent_id);
create index game_results_learner_created_idx on public.game_results (learner_id, created_at desc);
create index game_results_session_id_idx on public.game_results (session_id) where session_id is not null;

create trigger game_results_force_created_at
  before insert on public.game_results
  for each row execute function private.force_created_at();

revoke all on table public.game_results from public, anon, authenticated;
grant select, insert, delete on table public.game_results to authenticated;  -- no update: scores are append-only
revoke all on sequence public.game_results_id_seq from public, anon, authenticated;
grant select, insert, update, delete on table public.game_results to service_role;

alter table public.game_results enable row level security;

create policy "parents read own game results" on public.game_results
  for select to authenticated using ((select auth.uid()) = parent_id);
create policy "parents add own game results" on public.game_results
  for insert to authenticated with check ((select auth.uid()) = parent_id);
create policy "parents delete own game results" on public.game_results
  for delete to authenticated using ((select auth.uid()) = parent_id);

-- 3) One call per lesson turn: start the lesson row or move it on. Runs as the CALLER (security invoker), so every
--    policy, grant and foreign key above still decides what is allowed; the function only saves round trips and uses
--    the database clock. A lesson id that belongs to another family is refused by row-level security.
create function public.record_lesson_turn(p_session uuid, p_learner uuid, p_teacher text, p_world text)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if p_world is null or p_world !~ '^[a-z_]{1,24}$' then
    raise exception 'bad world' using errcode = '22023';
  end if;
  insert into public.lesson_sessions as s (id, learner_id, parent_id, teacher, brain, worlds_visited)
  values (p_session, p_learner, uid, p_teacher, 'model', array[p_world])
  on conflict (id) do update set
    active_seconds = least(86400, s.active_seconds
      + least(120, greatest(0, floor(extract(epoch from (now() - coalesce(s.ended_at, s.started_at))))::integer))),
    ended_at = greatest(now(), s.started_at),
    worlds_visited = case
      when p_world = any (s.worlds_visited) or cardinality(s.worlds_visited) >= 50 then s.worlds_visited
      else array_append(s.worlds_visited, p_world)
    end
  where s.learner_id = p_learner and s.parent_id = uid;
  if not found then
    -- The lesson id exists but is not this child's lesson of this parent.
    raise exception 'lesson does not belong to this child' using errcode = '42501';
  end if;
end;
$$;
revoke all on function public.record_lesson_turn(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.record_lesson_turn(uuid, uuid, text, text) to authenticated;
