# VimProof

Proof-of-work videos for Valon Marqs salespeople, without the manual editing.

## What we're building

Valon Marqs posts "proof of works" on their story: screenshots and clips showing how much money their salespeople made. Right now that's manual. VimProof turns it into a system, HireVue-style:

1. A salesperson opens the site on their phone and gets a question prompt.
2. They input their info and record a video answer.
3. The video gets automatically edited and captioned.
4. They post the finished clip to their story.
5. The transcript gets saved as training data for the sales playbook, so what top sellers say becomes teachable.

## Who's doing what

- Krish (KP) + Abhiram (Abhi): this repo. Basic backend first, phone-first web flow.
- Shrikar: Kozu's Premiere plugin (separate project), concept + Valon Marqs side.

## Hosting

Free Vercel subdomain for now so we can send a link around and test on phones. Move to a real domain (vimproof.com looked available Dec 13, 2026) once Valon Marqs adopts it.

## UI

See `UI_SPEC.md`. Inspiration: valonmarqs.com and @valonmarqs on Instagram, especially their story highlights.

## Open questions

- Who writes the questions: fixed bank or per-campaign?
- Money numbers: typed in by the salesperson, or pulled from a dashboard/CRM screenshot?
- Story posting: download + manual post, or share sheet?
- Caption style: whose template?
- Playbook: raw transcripts stored, or summarized into tactics?
- Auth: per-salesperson link, login, or open?
