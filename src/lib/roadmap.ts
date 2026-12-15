// Rules-based roadmap. Deterministic, always available, and the fallback when the LLM is off or fails.
// Output shape (Roadmap) is the same one the LLM fills, so the UI doesn't care who wrote it.
import type { Audience, Roadmap, RoadmapStep } from "./types";

type Answers = Record<string, string | string[]>;

const one = (a: Answers, k: string): string => {
  const v = a[k];
  return Array.isArray(v) ? (v[0] ?? "") : (v ?? "");
};
const many = (a: Answers, k: string): string[] => {
  const v = a[k];
  return Array.isArray(v) ? v : v ? [v] : [];
};
const lower = (s: string) => s.toLowerCase();
const money = (n: number) => "$" + Math.round(n).toLocaleString("en-US");
const roundTo = (n: number, step: number) => Math.round(n / step) * step;

// ---------- owner ----------

const MISSED: Record<string, number> = { "0": 0, "1–5": 3, "6–15": 10, "15+": 20, "No idea": 5 };
const CLOSE: Record<string, number> = { "0–2": 0.15, "3–4": 0.35, "5–6": 0.55, "7+": 0.75, "No idea": 0.3 };
const TICKET: Record<string, number> = { "Under $200": 150, "$200–500": 350, "$500–1,500": 900, "$1,500+": 2000 };
const LEADS: Record<string, number> = { "Under 20": 12, "20–50": 35, "50–150": 90, "150+": 180, "No idea": 30 };
const SLOW_LOSS: Record<string, number> = {
  "Under 5 minutes": 0,
  "Within the hour": 0.08,
  "Same day": 0.2,
  "Next day or later": 0.35,
  "Depends who's free": 0.25,
};
const ADMIN: Record<string, number> = { "Under 5": 3, "5–10": 7.5, "10–20": 15, "20+": 25 };

export function ownerNumbers(a: Answers) {
  const close = CLOSE[one(a, "close")] ?? 0.3;
  const ticket = TICKET[one(a, "ticket")] ?? 350;
  const leads = LEADS[one(a, "leads")] ?? 30;
  const missedJobs = (MISSED[one(a, "missed")] ?? 5) * 4.3 * close;
  const slowJobs = leads * (SLOW_LOSS[one(a, "speed")] ?? 0.2) * close;
  const fu = one(a, "followup");
  const quietJobs = fu === "Nothing" || fu === "One text, then move on" ? leads * (1 - close) * 0.1 : fu === "Depends on the day" ? leads * (1 - close) * 0.05 : 0;
  const leakMonthly = roundTo((missedJobs + slowJobs + quietJobs) * ticket, 50);
  const hoursBack = Math.round((ADMIN[one(a, "admin")] ?? 7.5) * 0.6);
  return { close, ticket, leads, leakMonthly, hoursBack };
}

function ownerRoadmap(a: Answers): Roadmap {
  const n = ownerNumbers(a);
  const niche = one(a, "niche") || "home service";
  const nicheL = lower(niche);
  const bottleneck = one(a, "bottleneck");
  const goal = one(a, "goal");
  const speed = one(a, "speed");
  const stack = many(a, "stack");
  const sources = many(a, "sources");
  const reviews = one(a, "reviews");
  // The stat has to match the stage: time for admin/hiring problems, money for everything else.
  const timeFirst = bottleneck === "Drowning in admin" || bottleneck === "Can't hire or keep people" || (!bottleneck && goal === "My time back");

  const stat =
    timeFirst || n.leakMonthly < 300
      ? { value: `${n.hoursBack} HRS`, label: "a week back if the admin runs itself" }
      : { value: `~${money(n.leakMonthly)}/MO`, label: "estimated from your answers: walking out the door before anyone quotes it" };

  let stage = "LEAKING LEADS";
  let diagnosis = "";
  let steps: RoadmapStep[] = [];

  switch (bottleneck) {
    case "Not enough leads":
      stage = "UNDERFED";
      diagnosis = `You think it's a lead problem. ${sources.length ? `You're leaning on ${sources.map(lower).join(", ")}` : "Leads come from whoever finds you"}${reviews ? `, and ${reviews === "Not on Google" ? "you're not on Google at all" : `${lower(reviews)} Google reviews caps how often you show up`}` : ""}. Your past customers are the cheapest leads you'll ever get, and nobody's asking them.`;
      steps = [
        { when: "01 · This week", title: "Text every past customer", detail: `One message to everyone you've done a job for: a seasonal offer plus a review ask. ${one(a, "repeat") === "We don't track it" ? "Start tracking who comes back." : ""}`.trim() },
        { when: "02 · Next 30 days", title: "Review engine on autopilot", detail: "Every finished job gets an automatic review request by text. More reviews means more Google calls, and you don't pay for them." },
        { when: "03 · By day 90", title: "One paid channel, tracked", detail: `Run one Meta campaign for ${nicheL} in your zip codes, with every lead answered by AI in under a minute.` },
      ];
      break;
    case "Leads don't close":
      stage = "QUOTES DIE QUIET";
      diagnosis = `${Math.round(n.close * 10)} in 10 quotes close. The rest don't say no, they just stop answering, and you ${one(a, "followup") === "We chase till they answer" ? "chase by hand when you remember" : lower(one(a, "followup")) || "let them go"}. At ${money(n.ticket)} a job, every quote that goes quiet is real money.`;
      steps = [
        { when: "01 · This week", title: "Same-day quote, every time", detail: "Quotes go out before you leave the driveway. A fast quote reaches them while they still care." },
        { when: "02 · Next 30 days", title: "5-touch follow-up, automatic", detail: "Day 1, 2, 4, 7, 14: texts and a call reminder fire on their own until they book or say no." },
        { when: "03 · By day 90", title: "Track the close rate weekly", detail: "Close rate goes on the dashboard. If it drops, you know which step broke." },
      ];
      break;
    case "Too slow to respond":
      stage = "TOO SLOW";
      diagnosis = `Your reply time is “${lower(speed) || "slow"}.” In ${nicheL}, the first company to text back often gets the job. You're losing jobs to whoever answered faster, not to whoever's better.`;
      steps = [
        { when: "01 · This week", title: "Missed-call text back", detail: "Every missed call gets an instant text: “On a job, what do you need done?” The lead stays warm while you work." },
        { when: "02 · Next 30 days", title: "AI answers in 60 seconds", detail: "Conversational AI qualifies the lead, gets photos and the address, and books the estimate on your calendar." },
        { when: "03 · By day 90", title: "You only see booked jobs", detail: "Your phone shows booked estimates, not 40 unread texts." },
      ];
      break;
    case "Drowning in admin":
      stage = "OWNER IS THE CRM";
      diagnosis = `You're spending ${lower(one(a, "admin")) || "too many"} hours a week on admin${stack.length ? `, running it on ${stack.map(lower).join(" + ")}` : ""}. Every hour you spend texting back is an hour you're not on a job or selling one.`;
      steps = [
        { when: "01 · This week", title: "Write down every repeat task", detail: "Quotes, confirmations, reminders, invoices, review asks. If you've done it twice, a system should do it from now on." },
        { when: "02 · Next 30 days", title: "One system, not five apps", detail: "Leads, scheduling, reminders and invoices in one CRM. Customers book themselves." },
        { when: "03 · By day 90", title: `${n.hoursBack} hours back, every week`, detail: "Spend it on the one thing only you can do: selling bigger jobs." },
      ];
      break;
    case "Can't hire or keep people":
      stage = "SYSTEMS BEFORE PEOPLE";
      diagnosis = `New hires quit when the job is chaos. Right now the business runs on ${stack.length ? stack.map(lower).join(" + ") : "your memory"}, so every new guy needs you to tell him what to do next.`;
      steps = [
        { when: "01 · This week", title: "Booking runs without you", detail: "Online booking and automatic confirmations, so the schedule doesn't depend on your phone." },
        { when: "02 · Next 30 days", title: "Job checklists in the app", detail: "Each job type gets a checklist and before/after photo steps. New hires learn the job faster." },
        { when: "03 · By day 90", title: "Pay on the scoreboard", detail: "Crew sees jobs done and reviews earned. Good guys stay where they can see the score." },
      ];
      break;
    case "Prices too low":
      stage = "UNDERPRICED";
      diagnosis = `You're averaging ${one(a, "ticket") ? lower(one(a, "ticket")) : "a small ticket"} a job. Same truck, same labor: the money is in a higher-ticket service and in looking like the premium option.`;
      steps = [
        { when: "01 · This week", title: "Raise one price", detail: "Pick your most-booked service and raise it 15%. Watch the close rate for two weeks." },
        { when: "02 · Next 30 days", title: "Add a premium add-on", detail: nicheL.includes("lighting") ? "Package install plus maintenance plans so every job pays twice." : "Permanent lighting is the same labor at a much bigger ticket. Quote it on every exterior job." },
        { when: "03 · By day 90", title: "Look like the premium option", detail: "Fast replies, clean quotes, 50+ reviews. People pay more when you look like the safe pick." },
      ];
      break;
    default:
      diagnosis = `You're leaking about ${money(n.leakMonthly)} a month between missed calls, slow replies and quotes nobody chases.`;
      steps = [
        { when: "01 · This week", title: "Plug missed calls", detail: "Instant text back on every missed call." },
        { when: "02 · Next 30 days", title: "Automate follow-up", detail: "Every quote gets 5 touches without you." },
        { when: "03 · By day 90", title: "Run it on numbers", detail: "Close rate, reply time and reviews on one screen." },
      ];
  }

  const headline =
    stat.value.includes("HRS") ? `${n.hoursBack} hours a week. Back.` : `${money(n.leakMonthly)} a month. Leaking.`;

  return {
    audience: "owner",
    stage,
    stat,
    headline,
    diagnosis,
    steps,
    cta: {
      label: "Book 15 minutes",
      message: `We'll put this on your ${nicheL} business live and show you what plugs the leak first. No pitch deck.`,
    },
    generatedBy: "rules",
  };
}

// ---------- seller ----------

const PRICE: Record<string, number> = { "No idea": 750, "Under $500/mo": 400, "$500–1,500/mo": 1000, "$1,500+/mo": 1800 };
const OFFER: Record<string, string> = {
  "Home services": "AI text-back + booking for home service companies",
  "Solar / roofing": "AI lead follow-up for solar and roofing installers",
  "Real estate": "AI lead qualifier for real estate teams",
  Auto: "AI follow-up for dealerships and detailers",
  "Health / fitness": "AI booking and reactivation for gyms and studios",
  "Restaurants / local": "AI reviews + reactivation for local businesses",
  "None yet": "AI text-back + booking for home service companies",
};

function sellerRoadmap(a: Answers): Roadmap {
  const price = PRICE[one(a, "price")] ?? 750;
  const niche = one(a, "niche") || "None yet";
  const offer = OFFER[niche] ?? OFFER["None yet"];
  const three = price * 3;
  const blocker = one(a, "blocker");
  const contacts = one(a, "contacts");
  const tenure = one(a, "tenure");
  const nicheLine = niche === "None yet" ? "home services, the furthest from AI and the easiest to win" : lower(niche);

  const diagnosisByBlocker: Record<string, string> = {
    "Don't know what to sell": `You don't need a new skill, you need one offer. Pick ${nicheLine} and sell one thing: ${offer}. Owners don't buy AI, they buy jobs they stopped losing.`,
    "Don't know how to build it": `The build is the easy part. The offer, ${offer}, runs on tools that already exist. What's rare is a closer who can explain it to an owner in two minutes, and ${tenure ? `with ${lower(tenure)} of selling` : "as a closer"}, that's you.`,
    "No leads, no audience": `You don't need an audience. You need ${contacts === "0" || !contacts ? "ten owners in one industry" : `the ${contacts} owners you can already call`}. Door-to-door instincts work on storefronts too.`,
    "No time": `Under 10 hours a week is enough for the first client if all of it goes to selling. Build nothing until someone has said yes.`,
    "Scared to leave my job": `Don't leave yet. Land three retainers at ${money(price)}/mo first. That's ${money(three)} a month before you hand in notice.`,
  };

  return {
    audience: "seller",
    stage: one(a, "ai_level") === "Already selling AI services" ? "SCALE THE OFFER" : "CLOSER, NO VEHICLE",
    stat: { value: `${money(three)}/MO`, label: `if you sign 3 clients at ${money(price)}. A target, not a promise.` },
    headline: "Your skill is the scarce part.",
    diagnosis: diagnosisByBlocker[blocker] ?? `Pick ${nicheLine}, sell ${offer}, and close three retainers before you build anything else.`,
    steps: [
      { when: "01 · This week", title: "One industry. One offer.", detail: `${offer}. Write the two-minute pitch and say it out loud ten times.` },
      { when: "02 · Next 30 days", title: "Ten owner conversations", detail: contacts && contacts !== "0" ? `Start with the ${contacts} owners you already know. Ask about missed calls, not AI.` : "Walk into ten businesses in that industry. Ask how many calls they missed last week." },
      { when: "03 · By day 90", title: "Three retainers, then systems", detail: `Close three at ${money(price)}/mo, deliver with templates, and document every step so the fourth is easier.` },
    ],
    cta: { label: "Earn your seat", message: "Book a call. We'll tell you straight whether you're ready, and what to sell first." },
    generatedBy: "rules",
  };
}

// ---------- learner ----------

const VOLUME_TARGET: Record<string, number> = { "0": 50, "Under 30": 60, "30–80": 100, "80+": 120 };

function learnerRoadmap(a: Answers): Roadmap {
  const volume = one(a, "volume");
  const target = VOLUME_TARGET[volume] ?? 60;
  const hardest = one(a, "hardest");
  const objection = one(a, "objection");

  const fix: Record<string, string> = {
    "Starting the conversation": "Your opener is a script you haven't rehearsed enough. Twenty reps out loud before you knock the first door.",
    "Getting past no": "The first no is usually a reflex, not a decision. Learn the two questions that turn it into a conversation.",
    "Asking for the money": "You go soft at the close. Ask for the money the same way every time, then stop talking.",
    "Staying consistent": "You're running on motivation. Run on a number instead: same doors, same hours, every day.",
    "Rejection all day": "Rejection hurts when every door feels personal. Track your numbers and every no becomes part of the math to a yes.",
  };
  const objectionFix =
    objection === "Say OK and leave"
      ? " And when they say “I need to think about it”, you leave. That's where the money is."
      : objection === "Push, and it gets weird"
        ? " And when they stall, you push. Ask what's really stopping them instead."
        : "";

  return {
    audience: "learner",
    stage: one(a, "stage") === "Over a year, but stuck" ? "STUCK, NOT DONE" : "BUILDING REPS",
    stat: { value: `${target} / DAY`, label: `doors or dials. You're at ${volume ? lower(volume) : "zero"}.` },
    headline: "Reps decide it. Talent doesn't.",
    diagnosis: (fix[hardest] ?? "You need more reps with someone who closes watching.") + objectionFix,
    steps: [
      { when: "01 · This week", title: `${target} a day, tracked`, detail: "Doors knocked, conversations, pitches, closes. Write them down every night." },
      { when: "02 · Next 30 days", title: "Role-play with a closer", detail: one(a, "mentor") === "Yes, one who closes" ? "Use your mentor: three role-plays a week on the exact spot you lose people." : "Find someone who closes and role-play the moment you lose people, three times a week." },
      { when: "03 · By day 90", title: one(a, "goal") === "Leading a team" ? "Lead by example first" : "First real check", detail: "Same number every day for 90 days. Results come from inputs, not motivation." },
    ],
    cta: {
      label: one(a, "team") === "Not right now" ? "Follow the journey" : "Get in line",
      message: "Summer seats fill from the waitlist. When one opens, the waitlist hears first.",
    },
    generatedBy: "rules",
  };
}

export function rulesRoadmap(audience: Audience, answers: Answers): Roadmap {
  if (audience === "owner") return ownerRoadmap(answers);
  if (audience === "seller") return sellerRoadmap(answers);
  return learnerRoadmap(answers);
}

/** Teaser shown before contact capture: the stage and stat are free, the plan is behind the form. */
export function teaser(r: Roadmap) {
  return { stage: r.stage, stat: r.stat, headline: r.headline };
}
