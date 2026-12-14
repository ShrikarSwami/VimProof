# Valon Marqs call notes for KP + Abhi

From Shrikar's call with the Valon Marqs guys (via Kozu), Dec 13, 2026. This is the context behind VimProof and the Vercel app. Read README.md + UI_SPEC.md first, this fills in the why.

## Who they actually are

- Sales org first, AI second. Pipeline of ~50 guys from door-to-door sales, funneled into a Miami office where they close warm leads (Meta ads) and cold-call businesses into signed clients. 5+ years of door-to-door behind it.
- Current product: CRM + marketing system for home service businesses, mostly pressure washing and window cleaning. Digitizes the business, nurtures every lead, runs scheduling/appointments, conversational AI included. Lower ticket: a few hundred to ~$1,500/month retainer.
- Why home services: furthest gap from AI automation, least likely to digitize themselves, so there's time to learn and build something real.
- Higher-ticket avenues they're spinning up:
  1. Same system tweaked for permanent light installation companies (same labor, ~4x revenue), partner with a big lighting dealer, maybe fund/partner home service businesses into lighting.
  2. Info / business opportunity: teach salesmen to start their own AI implementation agency in a niche they already know (did plumbing -> target plumbers).
  3. One-pager coming from them on ~3 avenues to raise ticket. Not received yet.

## The lead magnet idea (this is the questions part)

Kozu is pumping content, audience is building. They want story CTAs that convert eyeballs into a pool they can sell into:

- A Valon Marqs AI quiz: answer ~20 questions, get a personalized scaling / next-step roadmap based on where you are in your journey.
- Three audiences: business owners; sales guys wanting to take sales money into AI; people just learning sales.
- The end of the quiz has to tell them something that makes them reach out. Custom solution to their current problem, not generic advice.
- Every answer is data. "You get so much information from someone when they answer all that shit." Store everything, it's a lead pool, not just a quiz.
- Training data they plan to feed it: transcripts of their top sales leader talking to camera (~1 hour on developing young guys into salesmen/leaders) + a couple hours of them talking about implementing AI into businesses. Needs both sides to give valuable answers.
- Shrikar already built the same pattern at Stevens (10-question roadmap matching students to professors/research), so this is a known shape for us.

## How this connects to VimProof

Same engine, two funnels:
- VimProof: salesperson records proof-of-work video -> captioned story clip -> transcript becomes sales playbook training data.
- Lead magnet: prospect answers 20 questions -> roadmap -> answers become lead data.
Both are "ask questions, capture answers, turn answers into an asset." Build the question flow so it can serve both.

## Draft question bank (proof-of-work prompts, pick/rotate)

Money proof:
- How much did you make this week, and what closed it?
- Biggest deal you closed recently, walk me through it.
- What did you make your first month vs now?

Process:
- What do you say in the first 30 seconds at the door / on the call?
- How do you handle "I need to think about it"?
- What's your follow-up routine when a lead goes cold?

Mindset / recruiting:
- Why sales, why Valon Marqs?
- What would you tell a guy still knocking doors making half of this?
- What does "earn your seat" mean to you?

Lead magnet quiz needs its own 20: current role, revenue range, niche, lead source, biggest bottleneck, team size, tech stack, hours/week on admin, close rate, goal in 6 months, etc. End screen = roadmap + CTA to book/reach out.

## Their philosophy (build like this)

- Solution-oriented, not product-oriented. If you can't explain it simply, they won't buy it. Nobody cares about the model, they care "how do I use this to get my problem done."
- Money is time. It either makes them money or saves them time, that's the pitch, that's the UI copy.
- Parameters on data. They collect sales data + home service data and want structure on it so decisions get easy. Our job: clean inputs, structured outputs, even when users enter stuff messily.
- Clients optimize the product: client has a problem, we fix it, system updates. Ship small, iterate from real use.
- Low barrier entry. 20 questions won't break their fingers. If it feels like homework, conversion dies.

## UI notes beyond UI_SPEC.md

- Story CTA is the entry point, so landing page has ~2 seconds to hook. One headline, one button.
- Progress bar on questions, one question per screen, big tap targets.
- Roadmap result screen should be screenshot-worthy, same proof-card energy as VimProof.
- Capture contact info before showing full roadmap (that's the lead), not after.
