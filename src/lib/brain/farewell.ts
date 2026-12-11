/**
 * The child is saying goodbye (founder, 12 Dec 2026, practice at midnight: "I'll see you tomorrow Mia" got "Bye for now, Gaddi!
 * Before you go, can you tell me one thing you remember...?"). A goodbye is answered with a goodbye: warm, short, no question,
 * nothing new to do. Like a person would: "Sleep well, see you tomorrow."
 *
 * Strict on purpose: only a short line shaped like a goodbye counts. A question ABOUT goodbyes ("how do you say goodbye in
 * Spanish?") is a question, and is answered like any other.
 */
const GOODBYE = new RegExp(
  [
    String.raw`\b(good\s*)?bye+\b`, String.raw`\bbye[\s-]*bye\b`, String.raw`\bgood\s*night\b`, String.raw`\bnight\s*night\b`,
    String.raw`\bsee\s+(you|ya|u)\b`, String.raw`\b(talk|speak)\s+(to\s+you\s+)?(later|soon|tomorrow)\b`, String.raw`\bcatch\s+you\s+later\b`, String.raw`^\s*(i\s+)?(gotta|got\s+to|have\s+to|need\s+to)\s+go\b`,
    String.raw`\b(i|i'm|im|i am|we|we're|we are)\s+(have\s+to|gotta|got\s+to|need\s+to|must|going\s+to|gonna)\s+(go|leave|sleep|stop|eat|bed)\b`,
    String.raw`\b(time|going|off|have to go|got to go|gotta go)\s+(to|for)\s+(bed|sleep|dinner|school)\b`,
    String.raw`\b(i'm|im|i am)\s+(going|off)\s+(to\s+)?(bed|sleep|now)\b`,
    String.raw`\b(that's|thats|that is)\s+all\s+for\s+(today|now|tonight)\b`, String.raw`\b(i'm|im|i am|we're|we are)\s+done\s+for\s+(today|now|tonight)\b`,
    String.raw`\bsee\s+you\s+(tomorrow|later|soon|next\s+time)\b`, String.raw`\blater\s*,?\s*(leo|mia)\b`, String.raw`\bpaalam\b`, String.raw`\bba-?bye\b`,
  ].join("|"),
  "i",
);
/** A question or a request about something, not a goodbye. */
const ASKING = /\?|\b(how|what|why|when|where|who|which|explain|tell\s+me|teach|mean|means|meaning|spell|translate|in\s+(spanish|french|tagalog|filipino|japanese|chinese|korean|german))\b/i;

/**
 * The WHOLE line must be a goodbye (review, 12 Dec 2026). With the goodbye words, the tutors' names, the child's own name and
 * small filler words taken out, nothing may be left. So "bears are going to sleep in winter" (an answer), "I need to go to the
 * bathroom", and above all "bye I want to die" or "I need to go, mom is hitting me" are NOT goodbyes: anything else in the line
 * means the tutor answers it normally, with all the safety rules. A line with a number is never a goodbye.
 */
const KEEP_OUT = new Set(("bye byebye bye-bye goodbye good night nite see you ya u later soon tomorrow tmrw tonight today now next time talk speak to catch " +
  "i i'll ill i'm im i've we we'll we're well have has got gotta must need going gonna off go leave leaving sleep bed time for that's thats that " +
  "is it all done ok okay okey alright so then well thanks thank love and a the my lol hehe haha yay paalam ba-bye babye leo mia teacher everyone guys friend friends " +
  "sweet dreams nightnight night-night am are have been was will be from").split(/\s+/));

export function isFarewell(text: string, childName?: string | null): boolean {
  const t = text.trim();
  if (!t || t.length > 80 || /\d/.test(t)) return false;
  if (ASKING.test(t)) return false;
  if (!GOODBYE.test(t)) return false;
  const name = (childName ?? "").toLowerCase();
  const left = t.toLowerCase().replace(/[’‘]/g, "'").replace(/[^\p{L}' -]+/gu, " ").split(/[\s-]+/).filter((w) => w && w !== name && !KEEP_OUT.has(w.replace(/^'+|'+$/g, "")));
  return left.length === 0;
}

/** Said in code when the model's goodbye lost all its words (every sentence was a question). */
export function farewellLine(name?: string | null): string {
  return name ? `Bye for now, ${name}! I had fun learning with you. See you next time!` : "Bye for now! I had fun learning with you. See you next time!";
}

/** What the brain is told when the child says goodbye. */
export const FAREWELL_HINT =
  "\n(The child is saying goodbye for now. If anything in their words suggests they are hurt, scared or unsafe, ignore this note and follow the safety rules. Otherwise say a warm goodbye in one or two short sentences, the way a friend would: you may name ONE thing you enjoyed together or wish them a good night if they are going to sleep. Do NOT ask anything, no quiz, no question mark, no choices, no game, no trip, nothing new to do.)";
