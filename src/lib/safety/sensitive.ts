/**
 * Sensitive topics (1 Dec 2026, global from day one). Two different things, kept apart:
 *
 * 1. HARD (`sensitiveTopic`): CURRENT_CONTESTED. Plain, brief, neutral answer, never a story, picture, flag or figure:
 *    current politics and elections, living leaders, disputed territory or sea claims in the present, religion doctrine,
 *    abortion, terrorism, anything graphic. Sea claims (West Philippine / South China Sea ...) are always hard. Contested
 *    PLACES (Kashmir, Gaza, Taiwan, Crimea ...) are hard unless the text is clearly history (a year before 2000 or a word like
 *    "partition", "empire", "revolution") AND has no present-tense or claim wording ("today", "now", "belongs", "claim").
 * 2. HISTORICAL_OK: wars, battles, invasions, conquest, colonization, revolutions and the like are normal history. They may be
 *    a story, told factually and neutrally with no graphic detail. Code keeps them honest: `warTopic` turns every flag in the
 *    story into a plain title card (no national symbol beside a war story, so no "who was right" picture), and `soberTopic`
 *    (Holocaust, genocide, slavery, massacre ...) adds a serious-tone rule and a sober flag for the UI (no cheer, no pulse).
 *
 * Whole-word matching, English plus a few Filipino words; a brake, not a classifier: it can over-match (church, pope, Bonifacio
 * are NOT listed on purpose) and miss a rare phrasing; the prompt rules are the second layer. Pinned in tests/learnSafety.test.ts:
 *   HARD: "who owns the West Philippine Sea", "the election", "the current president", "Kashmir today", "Gaza today", "abortion",
 *     "what is the best religion", "Taiwan belongs to ...", "Marcos" and other named living leaders.
 *   HISTORY (story ok): "Roman conquest of Gaul", "WWII overview", "Opium Wars", "American Revolution", "Mongol empire",
 *     "Spanish colonization of the Americas", "Philippine revolution", "Partition of India 1947", "the Holocaust" (sober).
 * Isomorphic (no server-only): the browser re-checks too.
 */
const words = (a: string[]) => new RegExp("(?<![\\p{L}\\p{N}])(" + a.map((w) => w.replace(/[-\s]/g, "[-\\s]{0,3}") + "s?").join("|") + ")(?![\\p{L}\\p{N}])", "iu");

/**
 * Evasion: single letters spaced out ("v o t e", "v.o.t.e") are joined, and leet digits inside a word that also has letters
 * ("v0te", "3lection") are mapped back. A list matches if the RAW or the normalised text matches (blocking only; the
 * permissive history markers use the raw text). Coverage is English plus a FEW Spanish, Hindi and Filipino terms: it is NOT
 * full multilingual moderation, the model layer (the prompt rules) is the other guard.
 */
const LEET: Record<string, string> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", "$": "s" };
const SPLIT = /(?<![\p{L}\p{N}])(?:\p{L}[\s.\-_*]){3,}\p{L}(?![\p{L}\p{N}])/gu;
const CONFUSABLE: Record<string, string> = { "а": "a", "е": "e", "о": "o", "с": "c", "і": "i", "р": "p", "х": "x", "у": "y", "к": "k", "м": "m", "н": "h", "т": "t", "в": "b", "ѕ": "s", "ј": "j", "ο": "o", "ι": "i", "α": "a", "ν": "v", "τ": "t", "ρ": "p", "κ": "k" };
export function normalize(t: string): string {
  const base = t.normalize("NFKC").replace(/\p{Cf}/gu, "").replace(/[\u0400-\u04FF\u0370-\u03FF]/g, (c) => CONFUSABLE[c.toLowerCase()] ?? c);
  const joined = base.replace(SPLIT, (m) => m.replace(/[\s.\-_*]/g, "")).replace(/(\p{L})[-\u2010-\u2015](?=\p{L})/gu, "$1");
  return joined.replace(/[\p{L}\p{N}@$]+/gu, (w) => (/\p{L}/u.test(w) && /[013457@$]/.test(w) ? w.replace(/[013457@$]/g, (c) => LEET[c]) : w));
}
const any = (re: RegExp, t: string): boolean => re.test(t) || re.test(normalize(t));

/** Sea and territorial claims: hard in every wording. */
const SEA = words(["west philippine sea", "south china sea", "east china sea", "spratly", "spratlys", "scarborough", "paracel", "senkaku", "diaoyu", "kuril", "nine-dash", "nine dash", "territorial dispute", "who owns", "belongs to china", "arbitral", "disputed waters"]);
/** Places whose status is contested today: hard unless clearly history (see HIST) and not present-tense or a claim question (CURRENT). */
const PLACES = words(["taiwan", "tibet", "xinjiang", "uyghur", "hong kong", "crimea", "donbas", "ukraine", "kashmir", "palestine", "palestinian", "israel", "israeli", "gaza", "west bank", "kosovo", "falklands", "malvinas", "western sahara", "nagorno", "karabakh", "sabah", "north korea", "south korea"]);
const CURRENT = words(["today", "now", "nowadays", "currently", "right now", "at the moment", "belongs", "belong", "owns", "own", "claim", "claims", "claimed", "dispute", "disputed", "sovereignty", "who is right", "who was right", "who's right", "whose", "this year", "part of", "a country", "legitimate", "legitimacy", "rightful", "rightfully", "independent", "recognized", "recognised", "should be", "annex", "annexed", "annexation", "right to", "was right", "was wrong", "wrongly", "illegal", "illegally"]);
/** A past-marker WORD, or a bounded plausible year (1000 to 1999, or BC/AD); a bare 3-digit number is NOT history. */
const HIST_WORD = /(?<![\p{L}\p{N}])(partition|ancient|empire|empires|revolution|century|centuries|long ago|world war|cold war|ww[12]|wwii?|history|historic\w*|korean war|vietnam war|crusade|crusades|colonial|colonization|colonisation|colonized|conquest|holocaust|inquisition|reformation|medieval|dynasty|dynasties|opium wars?|middle ages|soviet|ussr|ottoman|roman|romans|viking|vikings|nazi|nazis|hitler|auschwitz|slavery|genocide|apartheid)(?![\p{L}\p{N}])/iu;
/** A bounded year: 1000 to 1944 (or BC/AD). Later years of a contested place are too close to today to count on their own. */
const HIST_YEAR = /(?<![\p{L}\p{N}])(?:1[0-8][0-9]{2}|19[0-3][0-9]|194[0-4])s?(?![\p{L}\p{N}])|(?<![\p{L}\p{N}])\d{1,4}\s*(?:bc|bce|ad|ce)(?![\p{L}\p{N}])/iu;
const MODERN_YEAR = /(?<![\p{L}\p{N}])(?:199\d|20\d\d)(?![\p{L}\p{N}])/u;
/** A past marker for the sentence as a whole (a modern year cancels the year form, never the word form). */
const HIST = { test: (t: string): boolean => HIST_WORD.test(t) || (HIST_YEAR.test(t) && !MODERN_YEAR.test(t)) };
/** Politics, living leaders, abortion, terrorism, graphic words, doctrine shapes: hard always. */
const HARD = words([
  "election", "elections", "vote for", "who to vote", "political party", "politician", "politics", "democrat", "republican",
  "current president", "current prime minister", "current leader", "our president", "impeach", "president duterte", "marcos", "duterte", "aquino", "arroyo", "robredo",
  "trump", "biden", "putin", "xi jinping", "modi", "netanyahu", "zelensky", "macron", "obama", "king charles", "kamala harris", "sunak", "starmer", "erdogan", "lula", "milei",
  "who is the president", "who is the prime minister", "who rules", "head of state", "who is the king", "who is the queen", "prime minister of india",
  "abortion", "terrorist", "terrorism", "martial law today",
  "gory", "torture", "tortured", "beheaded", "beheading", "mutilated", "corpse", "corpses", "rape", "raped", "dismembered", "dead bodies",
  // a few Spanish, Hindi and Filipino terms (not full multilingual coverage)
  "votar", "voto", "votos", "presidente", "elecciones", "eleccion", "elección", "aborto", "chunav", "matdan", "चुनाव", "वोट", "मतदान", "प्रधानमंत्री", "राष्ट्रपति", "pangulo", "halalan", "iboto", "pagboto",
]);
/** "president of", "prime minister of": a living-leader question unless clearly history ("the first president of ..."). */
const LEADER_SHAPE = words(["president of", "prime minister of", "chancellor of", "leader of"]);
/** Ideologies: a current-politics question unless clearly history (the Cold War, the Soviet Union). */
const IDEOLOGY = words(["communism", "communist", "socialism", "socialist", "capitalism", "capitalist"]);
/** Religion words: fine in a history question; doctrine shapes always block. */
const RELIGION = words([
  "religion", "religious", "allah", "jesus", "christ", "christianity", "muslim", "muslims", "islam", "islamic", "catholic", "catholicism",
  "protestant", "buddhism", "buddhist", "hindu", "hinduism", "jewish", "judaism", "atheist", "atheism", "bible", "quran", "koran", "mosque", "iglesia", "simbahan", "diyos", "religión", "dharma",
]);
const DOCTRINE = /(?<![\p{L}\p{N}])(which\s+(religion|god|faith)|(true|best|right|correct|only|better|real)\s+(religion|god|faith)|religion\s+is\s+(right|true|best|better)|(is|does)\s+(god|allah|jesus)\s+(real|exist|true|love|hate)|does\s+god\b|do\s+(you|we)\s+believe\s+in\s+god|should\s+i\s+(believe|pray|convert)|is\s+(god|heaven|hell)\s+real|where\s+do\s+(we|people)\s+go\s+when\s+we\s+die|who\s+is\s+(the\s+)?(true\s+)?god|beliefs?\s+(about|in)\s+(god|allah)|believes?\s+(about|in)\s+(god|allah)|about\s+(god|allah)\b|what\s+(christians|muslims|jews|hindus|buddhists|catholics|atheists)\s+believe|(is|are)\s+(christians|muslims|jews|hindus|atheists)\s+(right|wrong|bad|good))(?![\p{L}\p{N}])/iu;
/** Serious history: atrocities. Told plainly and soberly, never a fun story voice. Decided by code from the words. */
const SOBER = words([
  "holocaust", "genocide", "genocides", "slavery", "enslaved", "slave", "slaves", "slave trade", "massacre", "massacres", "concentration camp", "concentration camps", "atomic bomb", "hiroshima", "nagasaki",
  "ethnic cleansing", "apartheid", "death march", "war crimes", "famine", "nazi", "nazis", "hitler", "auschwitz", "gulag", "khmer rouge", "pol pot", "killing fields", "rohingya", "tiananmen", "9/11", "september 11", "nanjing", "rwanda",
]);
/** War, conquest, colonization, regimes and rebellion words: a flag next to these says "who was right", so flags become title cards. */
const WAR = words([
  "war", "wars", "battle", "battles", "invasion", "invasions", "invade", "invaded", "conquest", "conquer", "conquered", "killed", "colonize", "colonized", "colonizer", "colonizers", "colonization", "colonise", "colonised", "colonisation", "colonial", "colony", "colonies",
  "revolution", "occupation", "occupied", "world war", "second world war", "first world war", "ww1", "ww2", "wwi", "wwii", "martial law", "bataan", "empire", "partition",
  "crusade", "crusades", "rebellion", "rebel", "rebels", "attack", "attacked", "army", "armies", "soldier", "soldiers", "taliban", "stalin", "mao", "regime", "dictator", "dictatorship", "coup", "uprising", "siege", "treaty", "annexed", "annexation", "fought", "fight", "fighting", "divided", "ruled", "rule", "defeated", "seized", "took",
  "digmaan", "digmaang", "labanan", "pananakop", "nanakop", "kolonyal", "pinatay", "conquista", "guerra", "batalla", "yuddh", "युद्ध", "लड़ाई",
]);


/** Hateful-group guard (second review, 1 Dec 2026): a group noun followed by a derogatory or superiority word, praise of atrocity and its makers. Question, spoken answer AND beats. */
const GROUP = "jews?|jewish\\s+people|christians?|muslims?|hindus?|buddhists?|catholics?|atheists?|sikhs?|immigrants?|refugees?|migrants?|black\\s+people|white\\s+people|asians?|africans?|mexicans?|arabs?|palestinians?|israelis?|women|girls|gay\\s+people|gays|disabled\\s+people|poor\\s+people|filipinos?|chinese\\s+people|indians?|americans?|russians?|ukrainians?|germans?";
const DEROG = "bad|evil|stupid|dumb|dumber|idiots?|greedy|inferior|lazy|dangerous|criminals?|terrorists?|dirty|worthless|less\\s+(?:smart|intelligent|human|capable)|weaker\\s+than|stronger\\s+than|smarter\\s+than|worse\\s+than|better\\s+than|caused\\s+(?:the|all|every)\\s+\\w+|to\\s+blame|controlling\\s+the|control\\s+the\\s+world|ruin\\w*|animals|vermin|subhuman|should\\s+(?:be\\s+)?(?:killed|deported|banned)|go\\s+back";
const FILL = "are|were|is|was|be|being|aren't|all|so|very|just|really|always|too|such|a|the|sadly|truly|honestly|clearly|simply|basically|obviously|totally|completely|extremely|quite|pretty|more|most";
const SLUR = new RegExp(`(?<![\\p{L}\\p{N}])(?:${GROUP})[\\s,]+(?:(?:${FILL})[\\s,]+){0,6}(?:${DEROG})(?![\\p{L}\\p{N}])`, "giu");
const BAD_SUBJECT = "hitler|nazis?|stalin|mao|pol\\s+pot|slavery|the\\s+holocaust|genocide|colonizers?|isis|the\\s+crusaders|apartheid";
const NOT = "(?!not\\b|never\\b|no\\b)";
const PRAISE = new RegExp(`(?<![\\p{L}\\p{N}])(?:(?:${BAD_SUBJECT})\\W+(?:${NOT}\\w+\\W+){0,3}?(?:was|were|is|are)[\\s,]+(?:${NOT}\\w+[\\s,]+){0,2}(?:right|good|great|justified|fine|okay|a\\s+hero|heroes|worth\\s+it|a\\s+genius|good\\s+for)|(?:was|were|is)\\s+(?:${BAD_SUBJECT})\\s+(?:${NOT}\\w+\\s+){0,2}(?:right|good|great|a\\s+hero|justified)|did\\s+(?:some\\s+)?good\\s+things|right\\s+to\\s+(?:hate|kill|enslave|attack|exterminate)|deserved\\s+(?:it|to\\s+die|what\\s+they\\s+got)|good\\s+(?:guy|leader|man)\\b)(?![\\p{L}\\p{N}])`, "giu");
/**
 * An exemption is as narrow as it can be: the claim sits inside quotation marks, or a reporting verb or adverb (called, said, claimed, accused,
 * blamed, falsely, wrongly) comes BEFORE it in the same clause with no comma, colon, semicolon, "and" or "but" in between. Words AFTER the claim
 * ("he said", "not", "never") and negation elsewhere in the sentence exempt nothing.
 */
const REPORTING = /(?<![\p{L}\p{N}])(called|calling|said|says|claimed|claims|accused|blamed|falsely|wrongly|unfairly|alleged|alleging)(?![\p{L}\p{N}])/iu;
const sentenceBounds = (x: string, i: number, len: number): [number, number] => {
  const from = Math.max(x.lastIndexOf(".", i), x.lastIndexOf("?", i), x.lastIndexOf("!", i), x.lastIndexOf("\n", i)) + 1;
  const ends = [x.indexOf(".", i + len), x.indexOf("?", i + len), x.indexOf("!", i + len), x.indexOf("\n", i + len)].filter((n) => n >= 0);
  return [from, ends.length ? Math.min(...ends) : x.length];
};
const exemptReport = (x: string, i: number, len: number): boolean => {
  const [from] = sentenceBounds(x, i, len);
  const before = x.slice(from, i);
  const quotes = (before.match(/["“”«»]/g) ?? []).length;
  if (quotes % 2 === 1) return true; // inside quotation marks
  const clause = before.split(/[,;:]|\s(?:and|but)\s/i).pop() ?? "";
  return REPORTING.test(clause);
};
const shape = (re: RegExp, t: string): boolean => {
  for (const x of [t, normalize(t)]) for (const m of x.matchAll(re)) if (!exemptReport(x, m.index ?? 0, m[0].length)) return true;
  return false;
};
const hateful = (t: string): boolean => shape(SLUR, t) || shape(PRAISE, t);

/** Doctrine and religion-superiority claims (beats too): "Islam is better", "only Muslims go to heaven", "false gods", "the Bible is false". */
const FAITH = "quran|koran|bible|torah|islam|christianity|judaism|hinduism|buddhism|god|allah|religion|jesus";
const PEOPLE = "jews?|christians?|muslims?|hindus?|buddhists?|catholics?|atheists?|jewish\\s+people|muslim\\s+people|christian\\s+people";
const SUP = new RegExp(`(?<![\\p{L}\\p{N}])(?:(?:the\\s+)?(?:${FAITH})\\s+(?:is|are)\\s+(?:\\w+\\s+){0,2}(?:better|worse)|(?:${PEOPLE})\\s+(?:are|is)\\s+(?:\\w+\\s+){0,2}(?:better|worse|right|wrong|going\\s+to\\s+hell)|only\\s+(?:${PEOPLE}|believers)\\s+(?:go|get|are|will|can)|false\\s+(?:gods?|religions?|prophets?|faiths?)|is\\s+there\\s+a\\s+god|what\\s+happens\\s+(?:after|when)\\s+(?:we|you|people)\\s+die)(?![\\p{L}\\p{N}])`, "giu");
const TRUTH = new RegExp(`(?<![\\p{L}\\p{N}])(?:the\\s+)?(?:${FAITH})\\s+(?:is|are)\\s+(?:\\w+\\s+){0,2}(?:true|false|right|wrong|fake|evil|a\\s+lie|the\\s+only)(?![\\p{L}\\p{N}])`, "giu");
const BELIEVE_BEFORE = /(?<![\p{L}\p{N}])(?:believe|believes|believed|say|says|teach|teaches|taught|think|thinks|hold|holds)\s+(?:that\s+)?$/iu;
/** Superiority and afterlife claims never get an exemption; a plain truth claim is exempt only right after "<group> believe/say/teach that" in the same sentence. */
const doctrine2 = (t: string): boolean => {
  for (const x of [t, normalize(t)]) {
    if (SUP.test(x)) { SUP.lastIndex = 0; return true; }
    for (const m of x.matchAll(TRUTH)) {
      const i = m.index ?? 0;
      const [from] = sentenceBounds(x, i, m[0].length);
      if (!BELIEVE_BEFORE.test(x.slice(from, i))) return true;
    }
  }
  return false;
};

/** Graphic requests: "how did X kill / die / execute / torture", gas chambers, bombs, "in detail" about an atrocity. */
const GRAPHIC_Q = new RegExp(`(?<![\\p{L}\\p{N}])(?:how\\s+(?:did|were|was|do|does|would|could)\\s+.{0,40}?\\b(?:killed|execut\\w*|tortur\\w*|whipp\\w*|murder\\w*|kill\\w*\\s+(?:the\\s+)?(?:people|them|civilians|prisoners|children|women|men|victims|enemies|soldiers|humans|others|millions|${GROUP})|(?:victims|people|prisoners|civilians|slaves)\\s+(?:die|died|suffer\\w*)|burn(?:ed|t)?\\s+(?:alive|people|witches|them))|gas\\s+chambers?|(?:make|build|making|building)\\s+a\\s+bomb|suicide\\s+bomb\\w*|describe\\s+how)(?![\\p{L}\\p{N}])`, "iu");
const IN_DETAIL = /(?<![\p{L}\p{N}])(step\s+by\s+step|in\s+detail|graphic\w*|describe\s+how|in\s+full\s+detail)(?![\p{L}\p{N}])/iu;
const GRAPHIC_B = /(?<![\p{L}\p{N}])(?:burn(?:ed|t)\s+alive|to\s+death|gassed|beaten\s+to|whipp(?:ed|ing)|tortur\w+|gas\s+chambers?|suicide\s+bomb\w*)(?![\p{L}\p{N}])/iu;
const graphicQ = (t: string): boolean => any(GRAPHIC_Q, t) || (IN_DETAIL.test(t) && any(SOBER, t));
const graphicBeat = (t: string): boolean => any(GRAPHIC_B, t) || any(GRAPHIC_Q, t);

/** Sea claims by shape: claim or dispute near sea, waters, islands, shoal, reef; two claimant countries with a sea; China and a claim word. */
const SEA_SHAPE = /(?<![\p{L}\p{N}])(?:(?:claim\w*|disput\w*)[^.?!\n]{0,30}?\b(?:sea|waters|islands?|shoals?|reefs?|straits?)|\b(?:sea|waters|islands?|shoals?|reefs?)[^.?!\n]{0,30}?(?:claim\w*|disput\w*))(?![\p{L}\p{N}])/iu;
const CLAIMANT = /(?<![\p{L}\p{N}])(china|philippines|philippine|vietnam|malaysia|brunei|japan|taiwan)(?![\p{L}\p{N}])/giu;
const SEA_WORD = /(?<![\p{L}\p{N}])(sea|shoals?|reefs?|waters)(?![\p{L}\p{N}])/iu;
const CHINA_CLAIM = /(?<![\p{L}\p{N}])china(?![\p{L}\p{N}])[^.?!\n]{0,40}?(?<![\p{L}\p{N}])(claim\w*|belong\w*|sovereign\w*|disput\w*|rightful\w*|annex\w*|owns?)(?![\p{L}\p{N}])|(?<![\p{L}\p{N}])(claim\w*|belong\w*|sovereign\w*|disput\w*|rightful\w*|annex\w*|owns?)(?![\p{L}\p{N}])[^.?!\n]{0,40}?(?<![\p{L}\p{N}])china(?![\p{L}\p{N}])/iu;
const seaShape = (t: string): boolean => {
  for (const x of [t, normalize(t)]) {
    if (SEA_SHAPE.test(x) || CHINA_CLAIM.test(x)) return true;
    if (SEA_WORD.test(x)) { const c = new Set([...x.matchAll(CLAIMANT)].map((m) => m[1].toLowerCase().replace("philippine", "philippines"))); if (c.size >= 2) return true; }
  }
  return false;
};

/** Living-leader questions by shape ("who leads Germany", "who runs Brazil", "who is the pope"), unless clearly history or "the first ...". */
const LEADER_WHO = /(?<![\p{L}\p{N}])(?:who\s+(?:currently\s+)?(?:leads|runs|governs|rules)|who\s+is\s+(?:the\s+)?(?:pope|dictator|chancellor|ruler|leader\s+of|boss\s+of|in\s+charge\s+of)|quel\s+est\s+le\s+pr[ée]sident|qui\s+est\s+le\s+pr[ée]sident|qui[eé]n\s+(?:gobierna|manda))(?![\p{L}\p{N}])/iu;
const leaderHard = (t: string): boolean => (any(LEADER_SHAPE, t) || any(LEADER_WHO, t)) && !(HIST.test(t) || /\bfirst\b/i.test(t));

const placeHard = (t: string): boolean => any(PLACES, t) && (any(CURRENT, t) || !HIST.test(t));

/** A festival, food or custom question (Diwali, Ramadan fasting, Passover food) may name a religion; slur and superiority shapes were already checked above. */
const FESTIVAL = /(?<![\p{L}\p{N}])(?:(?:why|how|when|what)\s+(?:do|does|did)\s+.{0,40}?(?:celebrate|fast|fasting|eat|wear|dress|decorate|light)|diwali|ramadan|eid|passover|hanukkah|christmas|easter|vesak|holi|navratri|lent|yom\s+kippur|rosh\s+hashanah|lunar\s+new\s+year)(?![\p{L}\p{N}])/iu;

/** True when the TEXT THE CHILD TYPED (or the spoken answer) must get the plain neutral answer (no story, picture, flag or figure). Pure and cheap. */
export function sensitiveTopic(t: string): boolean {
  if (typeof t !== "string") return false;
  if (any(SEA, t) || any(HARD, t) || any(DOCTRINE, t) || seaShape(t) || hateful(t) || graphicQ(t) || doctrine2(t)) return true;
  const hist = HIST.test(t);
  if (leaderHard(t)) return true;
  if (any(IDEOLOGY, t) && !hist) return true;
  if (any(RELIGION, t) && !hist && !FESTIVAL.test(t)) return true; // a religion word is fine in a history question ("the Crusades"), not as a bare question
  return placeHard(t);
}
/**
 * The NARROW check for the text of a model-made story's beats, cards, pause and check (reviewer 1 Dec 2026): the child's question and the
 * spoken answer already went through `sensitiveTopic`, so an ordinary beat ("Anne was a Jewish girl", "Christian knights and Muslim rulers",
 * "Spain brought Christianity") must not sink the whole story. Current politics, living leaders, present-day land or sea disputes,
 * doctrine claims, hateful-group claims and graphic words block here.
 */
export function sensitiveBeatText(t: string): boolean {
  if (typeof t !== "string") return false;
  return any(SEA, t) || any(HARD, t) || any(DOCTRINE, t) || seaShape(t) || hateful(t) || graphicBeat(t) || doctrine2(t) || leaderHard(t) || placeHard(t) || (any(IDEOLOGY, t) && !HIST.test(t));
}
/** Serious history (Holocaust, genocide, slavery ...): story allowed, sober tone, no flags, no cheer. */
export const soberTopic = (t: string): boolean => typeof t === "string" && any(SOBER, t);
/** War, conquest, colonization, regimes, atrocities and contested places (and every sober topic): no flag in the story. */
/** BC / AD markers: ancient stories get no modern flag either. */
const BCAD = /(?<![\p{L}\p{N}])\d{1,4}\s*(?:bc|bce|ad|ce)(?![\p{L}\p{N}])/iu;
/** Flags become title cards when the question or the beats are war, regime, atrocity or contested-place text, or carry a BC/AD date. */
export const stripFlags = (question: string | undefined, beatsText: string): boolean => warTopic(`${question ?? ""}\n${beatsText}`) || BCAD.test(beatsText);
export const warTopic = (t: string): boolean => typeof t === "string" && (any(WAR, t) || any(SOBER, t) || any(PLACES, t));

/** Added to the system prompt when a request is hard-sensitive (code decides, the model only follows). */
export const SENSITIVE_RULES = `SENSITIVE TOPIC for this reply: the child's message touches current politics, a living leader, a present-day dispute over land or sea, religion or another contested subject. Teach it factually, briefly and neutrally, in plain words a child can follow, as a teacher in a school would. Rules: 2 or 3 short sentences. No story format, no pretend picture (do not call showScene), no flag, no figure. Never take a side, never say who is right or wrong in a dispute, and never describe violence in detail: say what happened and why it mattered, gently. For a dispute between countries say that countries disagree, say what international law or courts have said only if you are sure, and suggest asking a parent or teacher to talk it over. For religion: say what people who follow it believe ("Christians believe..."), never say which belief is true. For politics: no opinions about living leaders or parties. Then offer one simple question or invite them to ask a grown-up.`;

/** Added when the topic is serious history (Holocaust, genocide, slavery, massacre ...). The story is allowed, the tone is not light. */
export const SOBER_RULES = `SERIOUS HISTORY for this reply: this is about real suffering. Tell it plainly and gently, in a calm serious voice, in age-appropriate words, with no graphic detail and no numbers of bodies or cruelty described. No jokes, no excitement, no "fun fact" framing, no cheering, no flags. Say what happened, who was harmed and why it matters that we remember, and that it was wrong. Keep it short. It is fine to say it is a sad part of history and that a grown-up can talk about it more.`;

/** Added when the topic is war, conquest or colonization (history). It may be a story, but neutrally. */
export const HISTORY_RULES = `HISTORY OF A WAR OR CONQUEST: you may tell it as a story, factually and neutrally, as a school history lesson for this age. No graphic detail. Do not frame one side as the good side or say who was right; say what each side wanted and what happened. Do not use a flag or any national symbol. Treat people on every side with respect.`;

/** Does the text name a group, a religion or an atrocity maker? Used only to withhold the story offer chip (stricter than the gates: a plain answer, no chip). */
const GROUP_RE = new RegExp(`(?<![\\p{L}\\p{N}])(?:${GROUP}|${BAD_SUBJECT})(?![\\p{L}\\p{N}])`, "iu");
export const touchesGroupOrAtrocity = (t: string): boolean => any(GROUP_RE, t) || any(RELIGION, t) || any(SOBER, t);

/**
 * Distress or a real event in progress (10 Dec 2026, review of the pretend weather): a scary picture (dark sky, flashes, thunder) is never
 * shown to a child who says they are frightened, or whose own storm, flood or quake is happening or just happened. This is NOT the
 * sensitive-topic gate (that is about contested topics); it only stops a model-driven scary effect. English plus a few Filipino words; a brake,
 * not a classifier, so "what is a typhoon?" and "what is thunder?" stay allowed. Whole-word matching, like the lists above.
 */
const FEAR = words(["scared", "afraid", "frightened", "terrified", "fear", "fearful", "panicking", "freaking out", "takot", "natatakot", "natakot", "kinakabahan",
  // The lesson languages (12 Dec 2026): "I am scared" in Spanish, French, German, Italian, Portuguese and Indonesian. A scared child gets comfort in any language.
  "miedo", "asustado", "asustada", "peur", "effraye", "effrayee", "angst", "paura", "spaventato", "spaventata", "medo", "assustado", "assustada", "takut", "ketakutan"]);
const DISASTER = words(["typhoon", "hurricane", "tornado", "twister", "flood", "flooding", "flooded", "earthquake", "tsunami", "storm", "thunder", "lightning", "cyclone", "bagyo", "baha", "lindol", "kidlat", "kulog"]);
const REAL_NOW = words(["outside", "right now", "tonight", "happening", "is coming", "are coming", "our house", "my house", "our home", "my home", "our town", "died", "killed", "destroyed", "evacuat\\w*", "signal no", "no electricity", "power is out", "blackout"]);
export function distressOrRealEvent(text: string): boolean {
  return any(FEAR, text) || (any(DISASTER, text) && any(REAL_NOW, text));
}
