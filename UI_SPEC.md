# VimProof UI spec

> **Correction, Dec 14, 2026:** the palette and type below came from a first look and were partly wrong. `#18181b` / `#fafafa` are the Base44 builder's demo banner, not Valon Marqs. The real system is navy `#011C3A` background, petal `#E5D3C7` accent, Bebas Neue / Anton / EB Garamond, square corners. **`DESIGN_LANGUAGE.md` and `design-tokens.json` win over this file.**

Sources checked Dec 13, 2026: valonmarqs.com, @valonmarqs Instagram (232 followers, 7 posts, story highlight with proof-style images Oct-Dec 2026).

## Brand read

- Valon Marqs is a Miami, mentorship-driven sales org. Line: "We develop sales talent and deploy it across a growing portfolio of opportunities." CTA everywhere: "Earn your seat."
- Site palette is near-black `#18181b` on off-white `#fafafa`, with a deep navy `#011C3A` accent. Minimal, lots of whitespace, no clutter.
- Instagram voice is short and cocky: "ITS INEVITABLE", "NEVER GOING TO FAIL", "All hustle", "revenue", "Building…", "Altitude…". One or two words, caps when it matters.
- Content is lifestyle + proof: villas, ocean, team working, money screenshots in story highlights. Young, high-energy, proof-driven.

## Design direction for VimProof

- Phone-first, story-native: design every screen at 9:16 thinking, even though it's a website. The output is a story clip, the UI should feel like one.
- Colors: background `#0a0a0b` or `#18181b`, text `#fafafa`, navy `#011C3A` for accents/gradients. Dark mode only, matches story viewing.
- Type: big, bold, condensed-feeling headlines, caps for prompts and numbers. Money figures huge, that's the point of proof of work.
- Copy tone: two words beats a sentence. "Earn your seat." energy. No corporate filler, no "Welcome to VimProof!" screens.
- One action per screen: prompt -> record -> review -> post. Big tap targets, thumb-reachable, works one-handed in a parking lot between doors.
- Recording screen: question pinned at top in caps, face guide overlay, timer, one giant record button.
- Review screen: captioned clip preview full-bleed, caption style baked in (bold white text, word-by-word highlight), retake / post buttons.
- Proof card: name, amount, date, Valon Marqs mark. Screenshot-clean, because it will be screenshotted.

## Screens (v1)

1. Landing: VM mark, "Earn your seat." style headline, start button.
2. Info input: name, amount made, timeframe. Minimal fields.
3. Prompt + record: question, camera, timer.
4. Processing: auto-edit + captions, short wait state with brand copy.
5. Review + post: preview, download/share to story, done state.

## Don'ts

- No light-mode corporate dashboard look.
- No long forms. If it takes more than a minute, salespeople won't do it.
- No generic SaaS purple gradients. Black, white, navy.
