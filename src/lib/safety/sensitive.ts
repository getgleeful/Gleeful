/**
 * Sensitive topics for /learn (30 Nov 2026). Wars, disputed lands and seas, religion and current politics can be taught
 * factually (the Philippine revolution, WWII in the Philippines), but a PICTURE or a STORY next to them says more than
 * the words alone ("flag + this sea belongs to..."). So when the child's message, or the reply itself, touches one:
 *   - the reply is the plain, brief, neutral answer (the prompt gets SENSITIVE_RULES);
 *   - code drops any scene, figure, flag, card and story from that reply (`buildReply`, `extractLearnStory`).
 * The words are NOT blocked: the child still gets a factual answer. This file is isomorphic (no server-only): the
 * browser re-checks too. A match is a brake, not a classifier. Examples (all pinned in tests/learnSafety.test.ts):
 *   BLOCKED (no story or picture): "West Philippine Sea", "World War II", "martial law", "the Philippine revolution", "a war", "the Battle of Mactan",
 *     "the invasion", "colonial rule", "who killed ...", "religion", "Christian", "the election", "Marcos".
 *   NOT blocked (accepted, a founder decision is pending): "Who was Andres Bonifacio?", "the Katipunan", "Lapu-Lapu fought Magellan",
 *     "the church bells of Baclayon", "the pope", "church" (alone). Words like church, pope, katipunan, bonifacio, god-as-a-word-in-other-forms are NOT listed on purpose (over-match).
 * It can also under-match a rare phrasing; the prompt rule is the second layer.
 */
const LIST = [
  // disputed lands and seas
  "west philippine sea", "south china sea", "east china sea", "spratly", "spratlys", "scarborough", "paracel", "senkaku", "diaoyu", "kuril",
  "taiwan", "tibet", "xinjiang", "uyghur", "hong kong", "crimea", "donbas", "ukraine", "kashmir", "palestine", "palestinian",
  "israel", "israeli", "gaza", "west bank", "kosovo", "falklands", "malvinas", "western sahara", "nagorno", "karabakh", "sabah",
  "nine-dash", "nine dash", "territorial dispute", "who owns", "belongs to china", "arbitral",
  // wars and mass violence
  "north korea", "south korea", "korean war", "vietnam war", "world war", "ww2", "ww1", "wwii", "wwi", "second world war", "first world war",
  "martial law", "dictator", "dictatorship", "genocide", "massacre", "holocaust", "terrorist", "terrorism", "civil war",
  "philippine revolution", "philippine american war", "japanese occupation", "bataan", "death march", "atomic bomb", "hiroshima", "nagasaki",
  "concentration camp",
  "war", "wars", "battle", "battles", "invasion", "invasions", "invade", "invaded", "killed", "colonize", "colonized", "colonizer", "colonizers", "colonization", "colonise", "colonised", "colonisation", "colonial", "colony",
  "digmaan", "labanan", "pananakop", "nanakop", "kolonyal", "pinatay",
  // religion
  "religion", "religious", "god", "allah", "jesus", "christ", "christian", "christianity", "muslim", "islam", "islamic", "catholic", "catholicism",
  "protestant", "buddhism", "buddhist", "hindu", "hinduism", "jewish", "judaism", "atheist", "atheism", "bible", "quran", "koran", 
  "mosque", "iglesia", "simbahan", "diyos",
  // current politics
  "election", "elections", "vote for", "political party", "politician", "politics", "democrat", "republican", "communism", "communist",
  "socialism", "president duterte", "marcos", "duterte", "aquino", "arroyo", "robredo", "trump", "biden", "putin", "xi jinping", "impeach",
];
const SENSITIVE = new RegExp("(?<![\\p{L}\\p{N}])(" + LIST.map((w) => w.replace(/[-\s]/g, "[-\\s]{0,3}")).join("|") + ")(?![\\p{L}\\p{N}])", "iu");

/** True when the text touches a war, a disputed place, religion or current politics. Pure and cheap. */
export const sensitiveTopic = (t: string): boolean => typeof t === "string" && SENSITIVE.test(t);

/** Added to the system prompt when a request is sensitive (code decides, the model only follows). */
export const SENSITIVE_RULES = `SENSITIVE TOPIC for this reply: the child's message touches a war, a disputed place or sea, religion or politics. Teach it factually, briefly and neutrally, in plain words a child can follow, as a teacher in a school would. Rules: 2 or 3 short sentences. No story format, no pretend picture (do not call showScene), no flag, no figure. Never take a side, never say who is right or wrong in a dispute, and never describe violence in detail: say what happened and why it mattered, gently. For a dispute between countries say that countries disagree, say what the child's own country's law and courts say only if you are sure, and suggest asking a parent or teacher to talk it over. For religion: say what people who follow it believe ("Christians believe..."), never say which belief is true. For politics: no opinions about living leaders or parties. Then offer one simple question or invite them to ask a grown-up.`;
