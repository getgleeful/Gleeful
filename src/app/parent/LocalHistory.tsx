"use client";
import { useEffect, useState } from "react";
import { skillStatus, skillLabel, type LearnerProfile } from "@/lib/learner/profile";
import { learnerStore } from "@/lib/learner/store";
import { LOOKS } from "@/lib/teacher/rig";

const KIND: Record<string, string> = { not_seen: "Not started", learning: "Still learning", needs_check: "Needs a check on another day", independent: "Did it on their own in a later session" };
const CONTEXT: Record<string, string> = { taught: "during the lesson", recheck: "no-hint check, same session", later_check: "no-hint check, later session" };

/**
 * Lesson history kept on THIS device. Honest summary from recorded evidence only.
 * (Until lessons write to the parent's account, this is where the history lives.)
 */
export default function LocalHistory({ standalone }: { standalone: boolean }) {
  const [p, setP] = useState<LearnerProfile | null>(null);
  useEffect(() => { void learnerStore.load().then(setP); }, []);
  if (!p) return null;
  const skills = Array.from(new Set(p.attempts.map((a) => a.skill)));
  const Wrap = standalone ? "main" : "section";
  return (
    <Wrap className={standalone ? "parent" : "parent-history"}>
      {standalone && <a href="/learn">← Back to the classroom</a>}
      {standalone ? <h1>Parent view</h1> : <h2>Lesson history on this device</h2>}
      <p className="fine">{standalone ? "Saved in this browser only. These lessons follow a script; they are not the live AI tutor." : "Saved in this browser only, so it shows on this device and not on your other ones."}</p>
      {!skills.length ? (
        <p className="pa-empty">{standalone ? "No answers recorded yet." : "No lessons on this device yet. After your child's first lesson, you will see here what they answered and where they needed a hint."}</p>
      ) : (
        <>
          <p>Lessons started: <b>{p.sessions}</b>{p.teacher ? <> · Tutor: <b>{LOOKS[p.teacher].name}</b></> : null}</p>
          {standalone ? <h2>What we have seen</h2> : <h3>What we have seen</h3>}
        </>
      )}
      {skills.map((skill) => {
        const st = skillStatus(p.attempts, skill);
        return (
          <section key={skill} className="skill">
            <h3>{skillLabel(skill)}</h3>
            <p><b>{KIND[st.kind]}</b>{"detail" in st ? ` — ${st.detail}` : ""}</p>
            <ul>
              {p.attempts.filter((a) => a.skill === skill).map((a, i) => (
                <li key={i}>{new Date(a.at).toLocaleString()} · {CONTEXT[a.context] ?? a.context} · {a.correct ? "correct" : "not correct"}{a.hintsUsed ? ` · ${a.hintsUsed} hint${a.hintsUsed > 1 ? "s" : ""}` : ""}</li>
              ))}
            </ul>
          </section>
        );
      })}
      <p className="fine">We record answers and hints, not audio. One correct answer with help is not counted as mastery. Only a no-hint check in a later session counts as doing it on their own.</p>
      {(skills.length > 0 || p.sessions > 0) && <button className="danger" onClick={() => { if (confirm("Delete all learning history on this device?")) { void learnerStore.deleteAll().then(() => learnerStore.load()).then(setP); } }}>Delete history</button>}
    </Wrap>
  );
}
