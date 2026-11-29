# Design laws for Gleeful (30 Nov 2026)

Short checklist for designer, tester and reviewer agents. Use with docs/UX_STATES.md. Written from well-known public UX laws (founder shared a reel listing them); our own wording and examples.

## The ones that matter most for a child's screen
1. **Cognitive load** – one thing to look at, one thing to do. A story beat shows one visual and one or two short sentences.
2. **Progressive disclosure** – show the next step only when it is needed. The story pauses and asks "want to know more?" instead of dumping everything.
3. **Recognition over recall** – the child picks from visible choices (Yes / Not now, answer chips); never makes them remember what was said three screens ago.
4. **Peak-end rule** – parents and kids remember the best moment and the ending. Every session ends on a win: a correct answer, a cheer, a one-line summary.
5. **Goal-gradient effect** – show progress toward the next step (tries used, beats left, skill progress) so finishing feels close.
6. **Tesler's law** – complexity that cannot be removed is carried by the app, not the parent. Detect what we can (time zone, currency, grade from profile); never ask for what we already know.
7. **Default effect** – the safest, best option is the default (sound off until a grown-up says yes, reduced motion respected, private by default).
8. **Aesthetic-usability effect** – polish buys patience, but never hides a broken state. Every error, empty and loading state is designed (UX_STATES.md).
9. **Von Restorff effect** – one thing on screen stands out: the primary action. Not three bright buttons.
10. **Law of proximity / common region** – things that belong together sit together in one card (question, mic, Ask; caption with its visual).
11. **Doherty threshold** – respond in under about 400 ms with something visible (pressed state, typing dots, the teacher reacting) even when the answer takes longer. Do not claim a latency we have not measured.
12. **Fitts's law** – big, close targets for small fingers: at least 44x44 px, primary action near the thumb on phones.

## Motion (from the founder's motion reel, 28 Nov)
- Entrances ease-out, 150 to 250 ms for popovers and cards; exits about 20% shorter.
- Stagger lists about 30 ms per item.
- Press feedback: scale 0.97.
- Pulse once on a correct answer; no bounce on everyday UI.
- One shared set of motion tokens; `prefers-reduced-motion` turns movement into fades or none.

## How to use
Every visible change names which laws it was checked against in its report, with a screenshot on desktop and 390x844.
