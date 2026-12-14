// Proof-of-work video questions. Source of truth: QUESTIONS.md.
// The call-notes draft bank was cut after testing (see QUESTIONS.md "Cut from the call notes").
// Order = ref score, best first. #1 is the default for everybody.

export type Clip = { cue: string; nudge: string };

export type ProofQuestion = {
  id: string;
  text: string;
  note: string;
  score: number; // ref score out of 14 from the simulated test
  clips: [Clip, Clip, Clip, Clip];
};

export const SUBLINE = "Win or lose. Skip their name.";
export const HOOK_PROMPT = "In one sentence, tell me the wildest part of that story.";
export const CLIP_TARGET_SEC = 30;
export const NUDGE_UNDER_SEC = 20;
export const HOOK_MAX_SEC = 10;
export const STORY_MAX_SEC = 60; // Instagram plays up to 60s as one story clip

export const QUESTIONS: ProofQuestion[] = [
  {
    id: "almost-died",
    text: "Tell me about the last deal that almost died on you.",
    note: "Use this first, for everybody.",
    score: 12.3,
    clips: [
      { cue: "Set the scene. Who were you talking to?", nudge: "What was happening right before it went bad?" },
      { cue: "What did they say that almost killed it? Use their words.", nudge: "What went through your head?" },
      { cue: "Play the talk back to the end. You said, they said.", nudge: "What did they say after that?" },
      { cue: "What do you say now when you hear that?", nudge: "Say it to me like I'm them." },
    ],
  },
  {
    id: "lost-own-mistake",
    text: "Tell me about a deal you lost by your own mistake.",
    note: "Best for the playbook.",
    score: 12.0,
    clips: [
      { cue: "Who was it, and how close were you?", nudge: "What made you think you had it?" },
      { cue: "Take me to the minute it went wrong.", nudge: "What did they say or do right then?" },
      { cue: "Same spot again. Say what you'd say now.", nudge: "What do you do right after you say it?" },
      { cue: "Has that spot come up again? What happened?", nudge: "What did that person say?" },
    ],
  },
  {
    id: "hardest-lesson",
    text: "A new guy starts tomorrow. Teach him your hardest lesson.",
    note: "Best for training and recruiting.",
    score: 11.0,
    clips: [
      { cue: "Tell me about one time you got it wrong.", nudge: "Who was it with?" },
      { cue: "Tell me about one time you got it right.", nudge: "Who was that?" },
      { cue: "Show me. Do both sides, you and the owner.", nudge: "Keep going. What does the owner say?" },
      { cue: "What will he mess up first?", nudge: "How does he fix it?" },
    ],
  },
  {
    id: "think-about-it",
    text: "Tell me about one person who said “let me think about it.”",
    note: "The objection everybody hears.",
    score: 10.5,
    clips: [
      { cue: "Pick one person. Who was it?", nudge: "What had you just told them?" },
      { cue: "What was really bothering them?", nudge: "What did they say that gave it away?" },
      { cue: "Play the talk back. You said, they said.", nudge: "What did they say after that?" },
      { cue: "How did it end, yes or no?", nudge: "Which line would you use again?" },
    ],
  },
  {
    id: "bad-day",
    text: "Tell me about a bad day that changed how you sell.",
    note: "The human one.",
    score: 10.3,
    clips: [
      { cue: "Start that morning. What was supposed to happen?", nudge: "Where were you?" },
      { cue: "Take me to the worst minute of it.", nudge: "What did you see or hear?" },
      { cue: "What did you change because of it?", nudge: "Show me. Say it or do it now." },
      { cue: "Tell me about one time the change worked.", nudge: "What happened?" },
    ],
  },
  {
    id: "went-quiet",
    text: "Tell me about somebody who went quiet on you.",
    note: "Pulls real follow-up messages.",
    score: 10.0,
    clips: [
      { cue: "Who was it, and how was it going before they went quiet?", nudge: "What was the last thing you remember them saying?" },
      { cue: "What did you try that got nothing?", nudge: "Read me one, word for word." },
      { cue: "What got the closest to a reply? Read it out.", nudge: "What did they write or say back?" },
      { cue: "What would you send the next one?", nudge: "Why that?" },
    ],
  },
  {
    id: "drowning-owner",
    text: "Tell me about an owner who was drowning when you met them.",
    note: "Get the customer's OK before posting.",
    score: 9.3,
    clips: [
      { cue: "Who was it, and what was eating up their day?", nudge: "What did they tell you about it?" },
      { cue: "What did they tell you was going wrong?", nudge: "How did they say it?" },
      { cue: "Play your talk back. You said, they said.", nudge: "What did they say after that?" },
      { cue: "What have they told you since?", nudge: "If it's early, what did they say they wanted?" },
    ],
  },
  {
    id: "cold-then-listened",
    text: "Tell me about a stranger who started cold, then listened.",
    note: "Spare. Good for openers.",
    score: 7.7,
    clips: [
      { cue: "Pick one person. Who was it?", nudge: "Door or phone? What were they doing?" },
      { cue: "What was the first thing you said? Exact words.", nudge: "What did they say back?" },
      { cue: "What happened right before they warmed up?", nudge: "What did you say just before that?" },
      { cue: "How did it end?", nudge: "What would you do the same next time?" },
    ],
  },
];

export function getQuestion(id: string): ProofQuestion | undefined {
  return QUESTIONS.find((q) => q.id === id);
}

/** First session gets #1. After that, the best-scored question this rep hasn't done yet. */
export function pickQuestion(doneIds: string[], skipIds: string[] = []): ProofQuestion {
  const avoid = new Set([...doneIds, ...skipIds]);
  const fresh = QUESTIONS.find((q) => !avoid.has(q.id));
  if (fresh) return fresh;
  const notSkipped = QUESTIONS.find((q) => !skipIds.includes(q.id));
  return notSkipped ?? QUESTIONS[0];
}
