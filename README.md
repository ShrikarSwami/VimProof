# VimProof

Proof-of-work videos for Valon Marqs salespeople, without the manual editing. Plus a lead-magnet quiz for the story link.

**Production: https://vim-proof.vercel.app** (Vercel project `vim-proof`). Every push to `main` deploys there, so run `npm run check` and `npm run build` before pushing.

**Database: Supabase, live since Dec 14, 2026** (project `vimproof`, free tier, us-west-2). Production reads and writes it; `/api/config` reports `"store":"supabase"`.

## Required reading before building anything Valon Marqs related

1. **[DESIGN_LANGUAGE.md](DESIGN_LANGUAGE.md)**: colors, type, layout, proof card anatomy, copy voice. Every claim is tagged observed or inferred.
2. **[design-tokens.json](design-tokens.json)**: the same system as machine-readable tokens. `src/app/globals.css` mirrors it. Change the tokens first.
3. **[BRAND_TRACKER.md](BRAND_TRACKER.md)**: dated snapshots of the brand, what changed, and open questions for Kozu/Ryan.

These override the palette in `UI_SPEC.md`, which was partly wrong (see the note at its top). Also read `QUESTIONS.md` (the question bank; see its Dec 14 update for the 5-question flow). `REF_PROMPT.md` is parked: the AI ref was cut, nothing in the app calls an LLM.

## What's in here

| Route | What it does |
|---|---|
| `/` | Home: two doors, post your proof or get your roadmap. |
| `/proof` | VimProof. Name + amount + timeframe (typed, demo only), then 6 short clips: an intro (15s cap) and 5 questions (45s cap each). Each rep gets a different 5 from a 24-question bank. The phone cuts it: PROOF OF WORK, CONGRATS {NAME} + the amount, the intro, then a title card before each answer, captions and slow push-ins on every clip, proof card at the end. Then one short per answer (under 60s) for stories. Share sheet or download. The 5 answers save as playbook data. Works on a laptop too: a "best on your phone" nudge with a QR code (skippable), the whole webcam frame with the 9:16 part that survives marked, and a one-time "keep your face inside the lines" warning. The render center-crops to 9:16. Each submission is tagged phone or laptop. |
| `/quiz` | Lead magnet. Audience pick (business owner / seller moving into AI / learning sales), 19 tap questions per branch, the stage + big number as a teaser, then name + phone or email before the full roadmap. Every answer is saved as it's tapped, so drop-offs are still data. |
| `/admin` | Password-protected. Proof submissions and leads, search, CSV/JSON export, and a playbook export as CSV or JSONL (one row per answer: rep, question, answer, seconds). |

Code map: `src/lib` (questions, quiz, roadmap rules, Whisper, store, auth, exports), `src/lib/client` (camera, recorder, audio, captions renderer, proof card), `src/app/api` (routes), `supabase/schema.sql`.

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

`check` runs types, lint and unit tests. `e2e` drives your installed Google Chrome (fake camera; phone viewport, plus one laptop run) through both funnels and verifies the records land in admin. It blanks every API key, so it tests the fallbacks and costs nothing.

Against production instead (the admin checks need `ADMIN_PASSWORD` set in Vercel to pass):

```bash
E2E_BASE_URL=https://vim-proof.vercel.app npx playwright test proof quiz
```

## Deploy to Vercel

Done: live at https://vim-proof.vercel.app, deploying from `main`.

1. Settings → Environment Variables: add the vars below in the order listed. Apply to Production and Preview, then redeploy (env changes only apply to new deployments).
2. Send `https://vim-proof.vercel.app/proof` to the team. Put `https://vim-proof.vercel.app/quiz?src=story-dec14` in the story link (change `src` per story to track which one brought them in).
5. **Before real data:** set up Supabase (below). Without it, Vercel keeps data in `/tmp`, which is wiped whenever the function goes cold. Admin shows a red warning while that's the case.

### Supabase (free tier)

Status: set up and connected in production. The steps below are for a fresh project or a rebuild.

1. supabase.com → New project.
2. SQL Editor → New query → paste all of `supabase/schema.sql` → Run. Safe to run again later: it only adds what's missing.
3. Copy two values into Vercel:
   - `SUPABASE_URL`: the Project URL, `https://<project-ref>.supabase.co` (Project Settings → Data API, or the Connect button).
   - `SUPABASE_SERVICE_ROLE_KEY`: Project Settings → API Keys. Use the legacy `service_role` key (Legacy API keys tab) if your project has one, otherwise a secret key (`sb_secret_...`). Never the anon or publishable key: RLS blocks those by design.
4. Redeploy. `/admin` should show `DB: supabase` in green.
5. After pulling a newer `supabase/schema.sql`, rerun it the same way. It only adds missing columns and tables, and the app keeps saving in the meantime.

The **database password** (set when the project was created) is not used by the app. VimProof only talks to Supabase over HTTPS with the URL and the service role key. You only need the password to connect a Postgres client directly. If you lose it, reset it under Project Settings → Database → Reset database password. Never commit it, or any key, to this repo.

Smoke test against prod (writes one proof and one lead named `Zztest ...`, cleanup SQL in the spec file):

```bash
E2E_BASE_URL=https://vim-proof.vercel.app npx playwright test prod-smoke
```

## Env vars

| Var | Needed? | Where to get it | Without it |
|---|---|---|---|
| `ADMIN_PASSWORD` | Yes, in prod | Make one up (long; it also signs the admin cookie) | `/admin` locked in production. `vimproof` locally. |
| `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` | Yes, before real use | Supabase, see above | Local JSON file. On Vercel: `/tmp`, lost on cold start. |
| `OPENAI_API_KEY` | Recommended | platform.openai.com → API keys (paid, per minute of audio) | Browser speech recognition on Android/desktop Chrome. Typed captions on iPhone. |
| `NEXT_PUBLIC_BOOKING_URL` | Optional | Your Calendly or similar | Roadmap CTA opens an Instagram DM to @valonmarqs. |
| `OPENAI_TRANSCRIBE_MODEL` | No | — | `whisper-1` |
| `DATA_DIR` | Never on Vercel | — | Local file DB folder, `./.data` |

No Anthropic key. Nothing in the app calls an LLM.

## What falls back, honestly

- **Transcription.** Whisper with real word timestamps if `OPENAI_API_KEY` is set. Otherwise Chrome's built-in speech recognition, live while recording (Android/desktop only; it's off on iPhone because it can fight the recorder for the mic). Otherwise the rep types captions or skips them. Without Whisper, word timing is estimated by spreading words evenly over the clip, so the highlighted word drifts a bit.
- **Caption burn-in.** Done in the browser: the clips play through a canvas with captions drawn on, recorded with MediaRecorder. Real time, so the full cut (about 2 minutes with 5 answers) takes about 2 minutes to render, and each short about as long as it runs. No server video processing, no ffmpeg. If the phone can't do it, the rep gets the proof card PNG and the raw clips, and the answers still save.
- **Video storage.** Videos are not uploaded. They stay on the phone and go out via the share sheet. Only the transcript, timings and metadata are stored. That keeps Vercel's request limits and storage costs out of the picture.
- **Database.** Supabase if set, otherwise a JSON file (see the env table).
- **Stats.** The rep types the amount and timeframe. Demo only: in the real version they come from payouts and the step goes away. Stored as `stats_source: typed` so real data can replace it.
- **Roadmap.** Rules engine only.

## Decisions made in v1 (were open questions)

- **Questions:** 24 in the bank: 8 tested in Dec 2026, 16 new and untested. Each rep gets 2 tested + 3 new, shuffled by their name, so reps rarely match. Questions they already answered go to the back. Swap is allowed before recording.
- **Money numbers:** typed by the rep. `QUESTIONS.md` says don't ask for it on camera.
- **Posting:** Web Share API (share sheet → Instagram → Story) where supported, download otherwise.
- **Caption style:** few words at a time, bold white condensed caps, live word in the card's accent color. Inferred from the brand's reels. No official template yet.
- **Motion:** a slow 5% push-in on every clip plus a small punch when a number or $ is on screen. Cards fade in. `DESIGN_LANGUAGE.md` says no zooms; Shrikar picked subtle push-ins anyway.
- **Length:** the full cut runs past Instagram's 60s story limit. Post it to Reels; post the one-answer shorts to stories.
- **Playbook:** the 5 answers as rows (rep, position, question id + text, tested or not, answer, seconds). The intro is left out. Export: `/admin` → Playbook CSV or JSONL. With Supabase on, the same rows land in the `answers` table.
- **Auth:** open links for reps and quiz takers, password on admin only.

## Hosting

Free Vercel subdomain for now. Move to a real domain (vimproof.com looked available Dec 13, 2026) once Valon Marqs adopts it.

## Who's doing what

- Krish (KP) + Abhiram (Abhi): this repo.
- Shrikar: Kozu's Premiere plugin (separate project), concept + Valon Marqs side.
