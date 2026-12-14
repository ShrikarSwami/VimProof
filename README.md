# VimProof

Proof-of-work videos for Valon Marqs salespeople, without the manual editing. Plus a lead-magnet quiz for the story link.

## Required reading before building anything Valon Marqs related

1. **[DESIGN_LANGUAGE.md](DESIGN_LANGUAGE.md)**: colors, type, layout, proof card anatomy, copy voice. Every claim is tagged observed or inferred.
2. **[design-tokens.json](design-tokens.json)**: the same system as machine-readable tokens. `src/app/globals.css` mirrors it. Change the tokens first.
3. **[BRAND_TRACKER.md](BRAND_TRACKER.md)**: dated snapshots of the brand, what changed, and open questions for Kozu/Ryan.

These override the palette in `UI_SPEC.md`, which was partly wrong (see the note at its top). Also read `QUESTIONS.md` (the tested question bank) and `REF_PROMPT.md` (the ref).

## What's in here

| Route | What it does |
|---|---|
| `/` | Home: two doors, post your proof or get your roadmap. |
| `/proof` | VimProof. Name + amount + timeframe, then one question from `QUESTIONS.md`, recorded as up to 4 short clips with one cue each, two ref follow-ups (if Claude is on) and a 10s hook. Captions, then a 9:16 story video with burned-in captions and the proof-of-work card as the end frame, rendered on the phone. Share sheet or download. Saves the structured transcript for the playbook. |
| `/quiz` | Lead magnet. Audience pick (business owner / seller moving into AI / learning sales), 19 tap questions per branch, the stage + big number as a teaser, then name + phone or email before the full roadmap. Every answer is saved as it's tapped, so drop-offs are still data. |
| `/admin` | Password-protected. Proof videos and leads, search, CSV/JSON export, and a playbook JSONL export (one line per answer, training-ready). |

Code map: `src/lib` (questions, quiz, roadmap rules, Claude, Whisper, store, auth, exports), `src/lib/client` (camera, recorder, audio, captions renderer, proof card), `src/app/api` (routes), `supabase/schema.sql`.

## Run it locally

```bash
npm install
```

```bash
npm run dev
```

Open http://localhost:3000. With no `.env.local`, everything runs on fallbacks: data goes to `.data/db.json`, the admin password is `vimproof`.

To add keys, `cp .env.example .env.local` and fill what you have.

Testing the camera on a real phone needs HTTPS (browsers block the camera on plain http, except localhost). Easiest path: deploy to Vercel and test the preview URL.

Checks:

```bash
npm run check
```

```bash
npm run build && npm run e2e
```

`check` runs types, lint and unit tests. `e2e` drives your installed Google Chrome (fake camera, phone viewport) through both funnels and verifies the records land in admin. It blanks every API key, so it tests the fallbacks and costs nothing.

## Deploy to Vercel

1. Push this repo to GitHub (done: `main`).
2. vercel.com → Add New → Project → import the repo. Framework: Next.js (auto). No build settings to change.
3. Settings → Environment Variables: add at least `ADMIN_PASSWORD`. Add the others below as you get them. Apply to Production and Preview.
4. Deploy. You get a free `*.vercel.app` URL. Send `/proof` to the team and put `/quiz` in the story link (add `?src=story-dec14` to track which story it came from).
5. **Before real data:** set up Supabase (below). Without it, Vercel keeps data in `/tmp`, which is wiped whenever the function goes cold. Admin shows a red warning while that's the case.

### Supabase (free tier)

1. supabase.com → New project.
2. SQL Editor → paste `supabase/schema.sql` → Run.
3. Project Settings → API: copy the Project URL into `SUPABASE_URL` and the `service_role` key into `SUPABASE_SERVICE_ROLE_KEY`. Redeploy.

## Env vars

| Var | Needed? | Where to get it | Without it |
|---|---|---|---|
| `ADMIN_PASSWORD` | Yes, in prod | Make one up | `/admin` locked in production. `vimproof` locally. |
| `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` | Yes, before real use | Supabase → Project Settings → API | Local JSON file. On Vercel: `/tmp`, lost on cold start. |
| `OPENAI_API_KEY` | Recommended | platform.openai.com → API keys (paid, per minute of audio) | Browser speech recognition on Android/desktop Chrome. Typed captions on iPhone. |
| `ANTHROPIC_API_KEY` | Optional | console.anthropic.com → API keys (paid) | No ref follow-ups or score. Quiz roadmap uses the rules engine. |
| `NEXT_PUBLIC_BOOKING_URL` | Optional | Your Calendly or similar | Roadmap CTA opens an Instagram DM to @valonmarqs. |
| `ANTHROPIC_MODEL`, `OPENAI_TRANSCRIBE_MODEL`, `DATA_DIR` | No | — | `claude-opus-5-5`, `whisper-1`, `./.data` |

Claude calls use structured outputs with server-side fallback enabled (`server-side-fallback-2026-07-01`, `fallbacks: "default"`): if the model declines a request, the API retries it on a fallback model in the same call.

## What falls back, honestly

- **Transcription.** Whisper with real word timestamps if `OPENAI_API_KEY` is set. Otherwise Chrome's built-in speech recognition, live while recording (Android/desktop only; it's off on iPhone because it can fight the recorder for the mic). Otherwise the rep types captions or skips them. Without Whisper, word timing is estimated by spreading words evenly over the clip, so the highlighted word drifts a bit.
- **Caption burn-in.** Done in the browser: the clips play through a canvas with captions drawn on, recorded with MediaRecorder. Real time, so a 60s story takes about 60s to render. No server video processing, no ffmpeg. If the phone can't do it, the rep gets the proof card PNG and the raw clip, and the answer still saves.
- **Video storage.** Videos are not uploaded. They stay on the phone and go out via the share sheet. Only the transcript, timings and metadata are stored. That keeps Vercel's request limits and storage costs out of the picture.
- **Database.** Supabase if set, otherwise a JSON file (see the env table).
- **The ref.** Only with `ANTHROPIC_API_KEY`. The rep sees the roast + one fix + retake. The score stays in admin, per `REF_PROMPT.md`.
- **Roadmap.** Rules engine always runs. With Claude on, it rewrites the copy around their exact answers but keeps the rules engine's numbers. If Claude fails, the rules version ships.

## Decisions made in v1 (were open questions)

- **Questions:** fixed bank from `QUESTIONS.md`. #1 for everyone first, then the best-scored question the rep hasn't done (remembered on their phone). Swap is allowed.
- **Money numbers:** typed by the rep. `QUESTIONS.md` says don't ask for it on camera.
- **Posting:** Web Share API (share sheet → Instagram → Story) where supported, download otherwise.
- **Caption style:** few words at a time, bold white condensed caps, live word in the card's accent color. Inferred from the brand's reels. No official template yet.
- **Playbook:** raw transcripts by segment, plus the ref's best line and play when Claude is on. Export: `/admin` → Playbook JSONL.
- **Auth:** open links for reps and quiz takers, password on admin only.

## Hosting

Free Vercel subdomain for now. Move to a real domain (vimproof.com looked available Dec 13, 2026) once Valon Marqs adopts it.

## Who's doing what

- Krish (KP) + Abhiram (Abhi): this repo.
- Shrikar: Kozu's Premiere plugin (separate project), concept + Valon Marqs side.
