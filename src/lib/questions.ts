// Proof-of-work question bank. Every rep answers 5, one clip each, after an intro clip.
// Source: QUESTIONS.md. The first 8 were tested (ref score out of 14). The rest were added Dec 14, 2026
// in the same style and are UNTESTED: one real event, past tense, no win required, no dollars on camera.

export type ProofQuestion = {
  id: string;
  text: string; // pinned on top in caps, and the title card in the edit
  cue: string; // small line under it: what to actually say
  nudge: string; // shown once if the answer runs short
  tested: boolean;
  score?: number; // ref score /14 from the simulated test (tested only)
};

export const SUBLINE = "Win or lose. Skip their name.";

export const INTRO = {
  text: "Introduce yourself.",
  cue: "Your name, and how long you've been at Valon Marqs.",
  example: "Hey, I'm Shrikar Swami. I've been at Valon Marqs for 2 days.",
};

export const QUESTIONS_PER_REP = 5;
export const INTRO_CAP_SEC = 15;
export const ANSWER_TARGET_SEC = 25;
export const ANSWER_CAP_SEC = 45; // keeps a single-answer short under Instagram's 60s story clip
export const NUDGE_UNDER_SEC = 8;
export const STORY_MAX_SEC = 60;

export const QUESTIONS: ProofQuestion[] = [
  // ---- tested (QUESTIONS.md #1-8) ----
  { id: "almost-died", tested: true, score: 12.3, text: "Tell me about the last deal that almost died on you.", cue: "What did they say that almost killed it? Use their words.", nudge: "What did you say back?" },
  { id: "lost-own-mistake", tested: true, score: 12.0, text: "Tell me about a deal you lost by your own mistake.", cue: "Take me to the minute it went wrong.", nudge: "Same spot again. What would you say now?" },
  { id: "hardest-lesson", tested: true, score: 11.0, text: "A new guy starts tomorrow. Teach him your hardest lesson.", cue: "Tell me about one time you got it wrong.", nudge: "What will he mess up first?" },
  { id: "think-about-it", tested: true, score: 10.5, text: "Tell me about one person who said “let me think about it.”", cue: "Play the talk back. You said, they said.", nudge: "What was really bothering them?" },
  { id: "bad-day", tested: true, score: 10.3, text: "Tell me about a bad day that changed how you sell.", cue: "Take me to the worst minute of it.", nudge: "What did you change because of it?" },
  { id: "went-quiet", tested: true, score: 10.0, text: "Tell me about somebody who went quiet on you.", cue: "What got the closest to a reply? Read it out.", nudge: "What would you send the next one?" },
  { id: "drowning-owner", tested: true, score: 9.3, text: "Tell me about an owner who was drowning when you met them.", cue: "What did they tell you was going wrong?", nudge: "How did they say it?" },
  { id: "cold-then-listened", tested: true, score: 7.7, text: "Tell me about a stranger who started cold, then listened.", cue: "What was the first thing you said? Exact words.", nudge: "What happened right before they warmed up?" },

  // ---- added Dec 14, 2026, untested ----
  { id: "almost-skipped", tested: false, text: "Tell me about the last door you almost didn't knock.", cue: "What made you knock it anyway?", nudge: "What did they say when they opened?" },
  { id: "customer-tested-you", tested: false, text: "Tell me about a time a customer tested you.", cue: "What did they say? Use their words.", nudge: "What did you say back?" },
  { id: "no-to-yes", tested: false, text: "Tell me about the moment a no turned into a yes.", cue: "What changed it? You said, they said.", nudge: "What was the exact line?" },
  { id: "already-have-a-guy", tested: false, text: "Tell me about someone who said they already had a guy.", cue: "What did you say next?", nudge: "What did they say back?" },
  { id: "price-pushback", tested: false, text: "Tell me about a price objection that almost got you.", cue: "What did they say about the price? Their words.", nudge: "What did you say right after?" },
  { id: "hung-up", tested: false, text: "Tell me about a time you got hung up on or shut down, then got another shot.", cue: "What did you do right after?", nudge: "What did they say the second time?" },
  { id: "first-real-talk", tested: false, text: "Tell me about your first real conversation here.", cue: "Who was it, and what did they say?", nudge: "What did you say that you wouldn't say now?" },
  { id: "teammate-saved-it", tested: false, text: "Tell me about a time a teammate saved your deal.", cue: "What did they say or do that you didn't?", nudge: "What did you steal from them?" },
  { id: "one-more-door", tested: false, text: "Tell me about the time you tried one more when you were done for the day.", cue: "What made you try one more?", nudge: "What did they say?" },
  { id: "changed-your-pitch", tested: false, text: "Tell me about a customer who changed your pitch.", cue: "What did they say that made you change it?", nudge: "Say the new line like I'm them." },
  { id: "toughest-owner", tested: false, text: "Tell me about the toughest owner you sat down with.", cue: "What did they push back on? Use their words.", nudge: "What did you say back?" },
  { id: "got-quiet", tested: false, text: "Tell me about a time you asked for the money and it got quiet.", cue: "What did you say, and who talked first?", nudge: "What did they say?" },
  { id: "replayed-that-night", tested: false, text: "Tell me about a talk you replayed in your head that night.", cue: "Which moment? What did they say?", nudge: "What would you say now?" },
  { id: "referral-from-a-no", tested: false, text: "Tell me about someone who said no but sent you somebody.", cue: "How did that happen? You said, they said.", nudge: "What did you ask them?" },
  { id: "slowed-down", tested: false, text: "Tell me about a time you had to slow down to keep a deal alive.", cue: "What did you notice, and what did you do?", nudge: "What did they say after?" },
  { id: "partner-walked-in", tested: false, text: "Tell me about a deal where the spouse or partner walked in.", cue: "What did they say when they came in?", nudge: "How did you bring them in?" },
];

export function getQuestion(id: string): ProofQuestion | undefined {
  return QUESTIONS.find((q) => q.id === id);
}

// ---- picking 5 per rep ----

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function rng(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(list: T[], rand: () => number): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * The rep's 5: 2 tested + 3 new, a tested one first (strongest opener).
 * Seeded by name so different reps get different sets and the same rep gets the same set on reload.
 * Questions this rep already answered (`done`) go to the back of the line.
 */
export function pickSet(name: string, done: string[] = []): ProofQuestion[] {
  const rand = rng(hash(name.trim().toLowerCase() || "rep"));
  const fresh = (q: ProofQuestion) => !done.includes(q.id);
  const order = (pool: ProofQuestion[]) => {
    const s = shuffle(pool, rand);
    return [...s.filter(fresh), ...s.filter((q) => !fresh(q))];
  };
  const tested = order(QUESTIONS.filter((q) => q.tested));
  const untested = order(QUESTIONS.filter((q) => !q.tested));
  const rest = shuffle([tested[1], ...untested.slice(0, 3)], rand);
  return [tested[0], ...rest];
}

/** Swap one question for the next one this rep hasn't seen, from the same pool (tested/untested). */
export function swapQuestion(set: ProofQuestion[], index: number, done: string[] = []): ProofQuestion[] {
  const cur = set[index];
  const used = new Set(set.map((q) => q.id));
  const pool = QUESTIONS.filter((q) => q.tested === cur.tested && !used.has(q.id));
  const next = pool.find((q) => !done.includes(q.id)) ?? pool[0] ?? QUESTIONS.find((q) => !used.has(q.id));
  if (!next) return set;
  return set.map((q, i) => (i === index ? next : q));
}
