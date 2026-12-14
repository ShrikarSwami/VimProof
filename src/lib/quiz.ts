// Lead-magnet quiz. Audience pick + 19 questions per branch = 20 taps.
// Copy: institution voice (DESIGN_LANGUAGE.md section 6). Short, declarative, tap-first.
import type { Audience } from "./types";

export type QuizQuestion = {
  id: string;
  q: string; // headline, rendered in caps
  sub?: string; // italic serif helper line
  kind: "single" | "multi";
  options: string[];
};

export const AUDIENCES: { id: Audience; label: string; line: string }[] = [
  { id: "owner", label: "I own a business", line: "Home service. Lighting. Anything with trucks." },
  { id: "seller", label: "I sell. I want in on AI.", line: "Take sales money into something you own." },
  { id: "learner", label: "I'm learning sales", line: "Zero to first real check." },
];

const owner: QuizQuestion[] = [
  { id: "niche", q: "What's the business?", kind: "single", options: ["Pressure washing", "Window cleaning", "Permanent lighting", "Lawn / landscaping", "House / commercial cleaning", "Roofing / exterior", "Pool service", "Other home service"] },
  { id: "years", q: "How long in business?", kind: "single", options: ["Under 1 year", "1–3 years", "3–5 years", "5+ years"] },
  { id: "revenue", q: "Monthly revenue?", sub: "Ballpark is fine.", kind: "single", options: ["Under $10k", "$10k–25k", "$25k–50k", "$50k–100k", "$100k+"] },
  { id: "team", q: "Team size?", kind: "single", options: ["Just me", "2–5", "6–15", "16+"] },
  { id: "jobs", q: "Jobs per week?", kind: "single", options: ["Under 10", "10–25", "25–50", "50+"] },
  { id: "ticket", q: "Average job size?", kind: "single", options: ["Under $200", "$200–500", "$500–1,500", "$1,500+"] },
  { id: "sources", q: "Where do leads come from?", sub: "Tap all that apply.", kind: "multi", options: ["Referrals", "Google / GBP", "Facebook / IG ads", "Door hangers / knocking", "Thumbtack / Angi", "Nextdoor", "Not sure"] },
  { id: "leads", q: "Leads per month?", kind: "single", options: ["Under 20", "20–50", "50–150", "150+", "No idea"] },
  { id: "speed", q: "New lead comes in. How fast do you reply?", kind: "single", options: ["Under 5 minutes", "Within the hour", "Same day", "Next day or later", "Depends who's free"] },
  { id: "missed", q: "Calls you miss in a week?", kind: "single", options: ["0", "1–5", "6–15", "15+", "No idea"] },
  { id: "close", q: "Out of 10 quotes, how many close?", kind: "single", options: ["0–2", "3–4", "5–6", "7+", "No idea"] },
  { id: "followup", q: "A quote goes quiet. Then what?", kind: "single", options: ["We chase till they answer", "One text, then move on", "Nothing", "Depends on the day"] },
  { id: "stack", q: "What runs the business?", sub: "Tap all that apply.", kind: "multi", options: ["Pen and paper", "Spreadsheets", "Jobber", "Housecall Pro", "ServiceTitan", "GoHighLevel / a CRM", "Just my phone"] },
  { id: "admin", q: "Hours a week on admin?", sub: "Quotes, scheduling, invoices, texting back.", kind: "single", options: ["Under 5", "5–10", "10–20", "20+"] },
  { id: "repeat", q: "How many customers come back?", kind: "single", options: ["Most do", "Some", "Rarely", "We don't track it"] },
  { id: "reviews", q: "Google reviews?", kind: "single", options: ["Under 20", "20–50", "50–150", "150+", "Not on Google"] },
  { id: "bottleneck", q: "What's holding you back most?", kind: "single", options: ["Not enough leads", "Leads don't close", "Too slow to respond", "Drowning in admin", "Can't hire or keep people", "Prices too low"] },
  { id: "goal", q: "Six months from now, you want…", kind: "single", options: ["Double revenue", "My time back", "Off the tools, team runs it", "A higher-ticket service", "A business I could sell"] },
  { id: "budget", q: "If it paid for itself in 60 days, what would you put in monthly?", kind: "single", options: ["Under $300", "$300–750", "$750–1,500", "$1,500+"] },
];

const seller: QuizQuestion[] = [
  { id: "sell_now", q: "What do you sell now?", kind: "single", options: ["Door to door", "Phones / inside sales", "B2B / SaaS", "Cars / retail", "Real estate / insurance", "Not selling right now"] },
  { id: "tenure", q: "How long have you been selling?", kind: "single", options: ["Under 1 year", "1–3 years", "3–5 years", "5+ years"] },
  { id: "income", q: "What do you make a month?", kind: "single", options: ["Under $3k", "$3k–7k", "$7k–15k", "$15k+"] },
  { id: "best_month", q: "Best month ever?", kind: "single", options: ["Under $5k", "$5k–15k", "$15k–30k", "$30k+"] },
  { id: "close_rate", q: "Close rate on a sit or a call?", kind: "single", options: ["Under 10%", "10–25%", "25–40%", "40%+", "Don't track it"] },
  { id: "niche", q: "What industry do you know inside out?", sub: "Pick the one you could talk shop in.", kind: "single", options: ["Home services", "Solar / roofing", "Real estate", "Auto", "Health / fitness", "Restaurants / local", "None yet"] },
  { id: "why_ai", q: "Why AI?", kind: "single", options: ["Higher ticket", "Stop trading hours", "Build something I own", "Everyone's on it and I'm late"] },
  { id: "ai_level", q: "Where are you with AI?", kind: "single", options: ["Never touched it", "ChatGPT for fun", "Built a bot or automation", "Already selling AI services"] },
  { id: "tech", q: "Tech comfort?", kind: "single", options: ["I avoid it", "I can follow a tutorial", "I can set up a CRM", "I build things"] },
  { id: "hours", q: "Hours a week you can put in?", kind: "single", options: ["Under 5", "5–10", "10–20", "Full time"] },
  { id: "capital", q: "Cash you can put in to start?", kind: "single", options: ["Under $500", "$500–2k", "$2k–5k", "$5k+"] },
  { id: "retainer", q: "Ever closed a monthly retainer?", kind: "single", options: ["Yes, a lot", "A few", "Never"] },
  { id: "outreach", q: "Cold outreach?", kind: "single", options: ["Love it", "Fine with it", "Hate it"] },
  { id: "leads_now", q: "Where do your leads come from now?", kind: "single", options: ["Company hands them out", "I knock or cold call", "Referrals", "Social media", "I don't have any"] },
  { id: "contacts", q: "Business owners in that industry you could call tomorrow?", kind: "single", options: ["0", "1–10", "10–50", "50+"] },
  { id: "blocker", q: "Biggest thing in the way?", kind: "single", options: ["Don't know what to sell", "Don't know how to build it", "No leads, no audience", "No time", "Scared to leave my job"] },
  { id: "price", q: "First AI deal. What would you charge?", kind: "single", options: ["No idea", "Under $500/mo", "$500–1,500/mo", "$1,500+/mo"] },
  { id: "goal", q: "Six months from now?", kind: "single", options: ["First 3 clients", "Replace my income", "$10k/mo agency", "Learn it, then decide"] },
  { id: "team", q: "Team behind you, or solo?", kind: "single", options: ["Team and mentorship", "Solo with a playbook", "Not sure"] },
];

const learner: QuizQuestion[] = [
  { id: "stage", q: "Where are you at?", kind: "single", options: ["Haven't sold yet", "Under 3 months in", "3–12 months in", "Over a year, but stuck"] },
  { id: "now", q: "What are you doing right now?", kind: "single", options: ["In school", "Working a job", "Selling part-time", "Selling full time"] },
  { id: "product", q: "What are you selling?", kind: "single", options: ["Nothing yet", "Door to door", "Phones", "Retail", "Something else"] },
  { id: "income", q: "What do you make a month?", kind: "single", options: ["$0", "Under $2k", "$2k–5k", "$5k+"] },
  { id: "target", q: "A year from now, you want to make…", kind: "single", options: ["$5k/mo", "$10k/mo", "$20k/mo", "$50k+/mo"] },
  { id: "volume", q: "Doors or dials a day?", kind: "single", options: ["0", "Under 30", "30–80", "80+"] },
  { id: "hardest", q: "Hardest part?", kind: "single", options: ["Starting the conversation", "Getting past no", "Asking for the money", "Staying consistent", "Rejection all day"] },
  { id: "objection", q: "They say “I need to think about it.” You…", kind: "single", options: ["Say OK and leave", "Push, and it gets weird", "Ask what's holding them back", "Never got that far"] },
  { id: "mentor", q: "Do you have a mentor?", kind: "single", options: ["Yes, one who closes", "Kind of", "No"] },
  { id: "hours", q: "Hours a week on sales?", kind: "single", options: ["Under 10", "10–25", "25–40", "40+"] },
  { id: "learn", q: "How do you learn?", kind: "single", options: ["YouTube / TikTok", "Books", "Role-play with someone", "Just reps"] },
  { id: "travel", q: "Would you relocate for a summer?", kind: "single", options: ["Yes", "Maybe", "No"] },
  { id: "why", q: "Biggest why?", kind: "single", options: ["Money", "Freedom", "Prove people wrong", "Family", "Build a business"] },
  { id: "rejection", q: "Rejection does what to you?", kind: "single", options: ["Rolls off me", "Bugs me for a day", "Makes me want to quit"] },
  { id: "roleplay", q: "Record yourself or role-play?", kind: "single", options: ["Every day", "Sometimes", "Never"] },
  { id: "numbers", q: "Do you track your numbers?", kind: "single", options: ["Every day", "Sometimes", "Never"] },
  { id: "sacrifice", q: "What would you give up for six months?", kind: "single", options: ["Weekends", "Going out", "A comfortable job", "Nothing"] },
  { id: "goal", q: "Six months from now?", kind: "single", options: ["First $5k month", "Top of my team", "Leading a team", "Starting my own thing"] },
  { id: "team", q: "Sell alongside a team in Miami?", kind: "single", options: ["Yes, put me on", "Tell me more", "Not right now"] },
];

export const QUIZ: Record<Audience, QuizQuestion[]> = { owner, seller, learner };

export const TOTAL_STEPS = 20; // audience pick + 19

export function isAudience(x: unknown): x is Audience {
  return x === "owner" || x === "seller" || x === "learner";
}

/** Drop unknown question ids / options so stored lead data stays clean. */
export function sanitizeAnswers(audience: Audience, raw: unknown): Record<string, string | string[]> {
  const out: Record<string, string | string[]> = {};
  if (!raw || typeof raw !== "object") return out;
  for (const q of QUIZ[audience]) {
    const v = (raw as Record<string, unknown>)[q.id];
    if (q.kind === "single" && typeof v === "string" && q.options.includes(v)) out[q.id] = v;
    if (q.kind === "multi" && Array.isArray(v)) {
      const picks = v.filter((x): x is string => typeof x === "string" && q.options.includes(x));
      if (picks.length) out[q.id] = picks;
    }
  }
  return out;
}
