# Valon Marqs design language

Read this before building anything Valon Marqs related: VimProof, the quiz, decks, sites, story templates. Tokens for code live in [`design-tokens.json`](design-tokens.json). Changes over time go in [`BRAND_TRACKER.md`](BRAND_TRACKER.md).

Checked **Dec 14, 2026**. Every claim is tagged:

- **[O]** observed: pulled from the live CSS, JS bundle, image pixels or a screenshot.
- **[I]** inferred: our call from the observed pattern. Valon Marqs never stated it.

## Correction to the Dec 13 baseline

The Dec 13 read (UI_SPEC.md) said the palette is near-black `#18181b` on off-white `#fafafa` with a navy `#011C3A` accent. **That's wrong.** `#18181b` and `#fafafa` come from the Base44 site builder's demo-banner script inside the page HTML. They aren't brand colors. **[O]** The real site runs on navy `#011C3A` as the *background*, with white text and a warm "petal" `#E5D3C7` accent. **[O]** Navy `#011C3A` was right, but it's the base color, not an accent.

## The language in 10 lines

1. Prussian navy `#011C3A` is the ground. White carries the words, and petal `#E5D3C7` is the one accent. **[O]**
2. Proof-of-work cards are the exception. They use a warm near-black with a cream headline and one rotating accent: red, blue, green or white. **[O]**
3. Headlines are Bebas Neue in all caps, tracked `0.04em`. Money and big numbers use Anton. **[O]**
4. Body text is EB Garamond, a classical serif, with italic for subheads. Tiny labels are Courier in caps. **[O]**
5. Corners are square everywhere (`--radius: 0rem`). The only rounded shape is the "Pay to the order of" pill on proof cards. **[O]**
6. Lines are 1px hairlines in petal at 18 to 40% opacity, plus 16px corner brackets on cards. **[O]**
7. CTAs are spear links: caps label, wide tracking, spearhead arrow, no filled button. **[O]**
8. Photos are aspirational (private jet, villa, watch and keys), shown in grayscale at 55% brightness under a 70% navy wash. **[O]**
9. There are two voices. The institution voice (site, proof, product UI) is a private club: short declaratives in pairs ("Not projected. Not revenue."), signed off with "Earn your seat." The boys voice (reels) is lowercase and one-word ("revenue", "Altitude…"). Money screens always use the institution voice. **[O]**
10. The mark is a spearhead. It shows up as V | spear | M, or as VALON | spear | MARQS in wide-set serif caps. **[O]**

---

## 1. Colors

### Brand (valonmarqs.com, from `/assets/index-BgljcE8O.css` `:root`) [O]

| Token | Hex | CSS name on site | Role |
|---|---|---|---|
| Prussian | `#011C3A` | `--vm-prussian`, `--vm-black` (rgb 1 28 58), `--background` (hsl 212 97% 12%) | Page background, every section. Header at 82% opacity with blur. |
| Petal | `#E5D3C7` | `--vm-petal`, `--vm-gold`, `--vm-mid` (rgb 229 211 199), `--primary` (hsl 24 37% 85%) | Accent: eyebrows, highlighted headline words, CTA text, borders, rules, the wordmark |
| Petal deep | `#C4B2A0` | `.cta-pending` | CTA pending/disabled state |
| White | `#FFFFFF` | `--vm-off-white`, `--vm-gray`, `--foreground` | Headlines and body text |
| Black | `#000000` | `--vm-dark` | Proof-image frame background, deep shadows |
| Petal hairline | `rgba(229,211,199,.18–.40)` | inline styles | Header bottom border .18, value dividers .20, card borders .22 / .35, tag border .40 |
| Card fill | `rgba(0,0,0,.22)` | inline styles | Cards sitting on navy |
| Photo wash | `rgb(1 28 58 / .70)` | `z1()` overlay | Navy layer over every background photo |

The site's naming is confusing: `--vm-black` is navy, and `--vm-gray`/`--vm-off-white` are pure white. Use the names in `design-tokens.json`. **[O]**

### Proof-of-work card palette (sampled from card JPEGs) [O]

Sampled from the four cards on the site and three cards in the Instagram "Receipts" highlight. JPEG compression adds about ±4 per channel of error, so these are close but not exact source values. **[O, approximate]**

| Token | Approx hex | Role |
|---|---|---|
| Card black | `#171411` | Background. Warm near-black, not navy. |
| Cream | `#F5F2EA` | "PROOF OF WORK" headline, name, body |
| Accent red | `#E0544C` | Amount, eyebrow, rules, pill border, "EARN YOUR SEAT." |
| Accent blue | `#3A6BD4` | Same roles |
| Accent green | `#1A6B3A` | Same roles |
| Accent white | `#EDEBE0` | Same roles, monochrome version |

Each card uses exactly one accent, and the color seems to rotate across reps and weeks. **[O]** No rule says which color goes with which rep. **[I: treat it as a free pick, or rotate it]**

### Dark vs light

- Everything is dark. No light-mode pages were seen on the site, IG or YouTube. **[O]**
- `manifest.json` sets `theme_color: #000000` and `background_color: #ffffff`. These are builder defaults with no visible effect. **[O]**
- Don't use `#18181b`/`#fafafa` (builder chrome), Tailwind slate/blue defaults, or purple gradients. **[I]**

## 2. Typography

All three families load from Google Fonts in the site CSS: `Bebas Neue`, `Anton`, and `EB Garamond` (400–700, italics 400/500). **[O]** All are SIL Open Font License, so they're free to use in apps and print. **[I: standard Google Fonts license, not confirmed with VM]**

| Role | Family | Weight | Case / tracking | Size on site |
|---|---|---|---|---|
| Heading | Bebas Neue (`--font-heading`) | 400 (single weight) | UPPERCASE, `0.04em` | Hero `clamp(42px, 9.5vw, 128px)`, line-height `0.98–1.08`. Section H3 30px. |
| Impact / numbers | Anton (`--font-impact`) | 400 | UPPERCASE, `0.01em` | `$20K+ / MONTH` at `clamp(48px, 8vw, 88px)`, line-height 1, in petal |
| Body | EB Garamond (`--font-body`) | 400 | Sentence case | 18px / 1.7 (`.text-body`), feature copy 19px / 1.8 |
| Display / subhead | EB Garamond italic (`--font-display`) | 400 italic | Sentence case | Hero subline, mission paragraph `clamp(16px, 4vw, 28px)` |
| Eyebrow / section label | EB Garamond bold | 700 + `-webkit-text-stroke: .6px` | UPPERCASE, `8px` (≈0.47em) tracking | 17px, petal, 40px rule underneath |
| Hero eyebrow | EB Garamond bold | 700 | UPPERCASE, `0.6em` | 11px (9px on mobile), petal, 48px hairlines each side |
| Micro label | Courier New (`.vm-micro`) | 400 | UPPERCASE, `0.08em` | 11px |
| CTA | Bebas Neue | 700 synthetic | UPPERCASE, `0.16–0.24em` | 11–16px |

**[O]** for everything in the table.

Rules:
- Headlines are always caps. Body text is never caps. **[O]**
- Two-tone headlines: white first line, petal second line ("The Ability to Sell / *Is Untouchable.*", "Currently not hiring. / *Get in line anyway.*"). **[O]**
- Body text is a serif. Sans-serif shows up only in builder chrome and IG/YouTube reel overlays. **[O]**
- On proof cards: "PROOF OF WORK" is condensed cream caps (Bebas-like), the amount is condensed accent (Anton-like), the labels are italic serif, and the name is bold italic serif. **[O visually; exact files not confirmed]**

## 3. Layout

- **Corners:** `--radius: 0rem`, so everything is square. **[O]**
- **Width:** content maxes at `1100px` (sections) or `900px` (values/mission) and is centered. **[O]**
- **Section padding:** `px-4 sm:px-6 md:px-12 lg:px-16`, `py-16 md:py-24` (64px / 96px vertical). **[O]**
- **Alignment:** centered almost everywhere: headings, cards, values list. **[O]**
- **Cards:** `rgba(0,0,0,.22)` fill, 1px petal border at 22%, `48px 32px` padding, and 16px petal corner brackets (2px stroke) that draw in on scroll. **[O]**
- **Dividers:** 1px petal at 20% between list items, plus a 200px petal rule at the bottom of the hero. **[O]**
- **Header:** fixed, 64px tall, navy at 82% with 8px blur, petal hairline at the bottom, wordmark 34px tall on the left, CTA on the right. **[O]**
- **Motion:** content rises 32px and fades over 0.9s on `cubic-bezier(.22,.61,.36,1)`, staggered 0.12s. Eyebrows pulse slowly (3s). Big numbers count up. **[O]**
- **Whitespace:** generous. One idea per section. **[O]**

### Buttons / CTAs

- **Spear CTA** (`.spear-cta`): no background, no border. Petal text in Bebas caps with wide tracking (`0.16–0.24em`), then a spearhead SVG (`polygon 101.5,26.5 19,53 0,38 18,32.5 18,29.5 0,31.5 0,21.5 18,23.5 18,20.5 0,15 19,0`). On hover the head moves 6px and an underline draws in. Pending state is `#C4B2A0`. **[O]**
- **Status tag:** Courier micro caps in petal, 1px petal border at 40%, `7px 14px` padding, 6px square dot ("Currently not hiring"). **[O]**
- **Phone tap targets:** the site's spear CTA is only about 40px tall. Products used one-handed (VimProof, the quiz) should keep the spear look but sit inside a full-width, ≥64px-tall square block: solid petal with navy text for the primary action, a 1px petal outline for secondary. **[I: our extension, not on the site]**

## 4. Imagery

- **Subjects:** private jet on the tarmac with the team, a jungle villa and pool (Costa Rica), a gold watch with car keys, the team at work, candid office moments. **[O]**
- **Grading on the site:** every background photo gets `filter: grayscale(1) brightness(.55) contrast(1.05)` and then a 70% navy overlay. The photos read as dark blue-gray texture behind the type. **[O]**
- **Grading on IG/YouTube:** natural color, lightly warm, phone and cinema footage. **[O]**
- **Hero:** a looping background video (`hero-bg.mp4`) with petal light rays at 14% opacity. **[O]**
- **Proof screenshots:** the bank-screenshot style from the call notes isn't used anymore. Proof is now a designed 9:16 **check-style card**. **[O]**

### Proof-of-work card anatomy (9:16, top to bottom) [O]

1. VALON | spear | MARQS wordmark in cream.
2. Eyebrow in accent color, small spaced serif caps: "BUILT FOR WHAT'S NEXT."
3. "PROOF OF / WORK" in huge condensed cream caps, two lines.
4. Accent hairline row: globe icon + italic "Pay Period:" on the left, date range `5/24 – 5/30/26` on the right.
5. Amount in huge condensed accent with a comma: `$5,082`.
6. Italic "Pay to the order of:", then a rounded pill with an accent border and the name in bold italic serif (`Collin West`).
7. "Not projected. Not revenue." in bold, then "Just what hit the account after **one week of work.**"
8. Accent hairline.
9. "EARN YOUR SEAT." in spaced serif caps, accent color.
10. IG glyph + "valonmarqs".
11. A faint globe/longitude line pattern in the accent color behind the middle, and a grayscale jet/tarmac photo fading in at the bottom.

**Money rules [O]:** whole dollars, `$` and thousands comma, no cents. The figure is one pay period, about a week. Labels stress that it isn't projected and isn't revenue. The card names the rep in full.

## 5. Logo / mark

- **Spearhead:** a tall triangle point with two notches and a split tang. Comes in white (`567e8d215_logo.png`, 1452² transparent) and as the favicon. **[O]** Copies are in `public/brand/`.
- **Wordmark:** "VALON [spear] MARQS". Wide-tracked classical serif caps with a long spear (wrapped grip, sharp head) standing between the words, rising above the cap height and dropping below the baseline. It comes in petal (`wordmark-PETAL-transparent.png`, 946×285) and in cream on proof cards. **[O]**
- **Monogram:** "V [spear] M". Used as the IG avatar (petal/white on a navy circle) and the YouTube avatar and banner (white on black), and as a centered watermark on reel covers. **[O]**
- **Clear space:** at least the spearhead's height on every side, and never set type on the spear. **[I]**
- **Don't:** recolor it outside cream/white/petal, stretch it, add effects or gradients, put it on busy photos without the navy wash, or redraw it in a different font. **[I]**
- Source vector files haven't been found. We only have PNGs from the site. **[O, open question in tracker]**

## 6. Copy voice

Tone: a private club that recruits. Calm confidence rather than hype. Short declaratives, often in pairs or with a twist on line 2. No emojis on the site (one ⬇️ in the IG bio). **[O]**

Real lines (all **[O]**, from valonmarqs.com unless noted):

- Hero: "The Ability to Sell / Is Untouchable."
- Eyebrow: "Built for what's next."
- Subline: "We teach you how. Then we put the opportunities in front of you to prove it."
- Status: "Currently not hiring." / "Get in line anyway."
- CTA: "Join the Waitlist" (mobile: "Waitlist")
- Path: "Learn to Sell" → "Get Deployed" → "Earn Your Seat"
- "No theory — real reps, real conversations, real closes."
- "The earning starts immediately. The skills compound."
- Roles: "Setter: Learn the craft. Earn from day one." / "Self-Gen: Run your own pipeline, end to end." / "Closer: Close for the team. Multiply your income." / "Leader: Build and lead your own team."
- Values: "Inputs Over Outcomes: Own the process. The results take care of themselves." / "Personal Development First: The money follows the person you become." / "Adaptability: The world moves fast. We move faster." / "Network Growth: The room you're in determines how far you go." / "Built to Scale: We don't just find opportunity. We build the systems that grow it."
- Proof: "Not projected. Not revenue." / "Just what hit the account after one week of work."
- Possible: "$20K+ / MONTH: What new hires can earn in their first season."
- Waitlist done: "You're on the list." / "When seats open, the waitlist hears first. We'll text you."
- Form placeholders: "Your full name", "Your phone number", "@handle", "What makes you different?"
- Footer: "© VALON MARQS LLC · MMXXVI" (Roman numeral year)
- IG bio: "We develop sales talent and deploy it across a growing portfolio of opportunities. Earn your seat ⬇️"
- IG reel captions: "ITS INEVITABLE", "Building…", "revenue", "Altitude…", "Not a bad spot…", "red-handed", "Valon Marqs Costa Rica Documentary Out Now on YouTube!"

Words they use: seat, earn, deploy, compound, reps, closes, network, ventures, verticals, operators, pipeline, proof, receipts, built, what's next. **[O]**
Words to avoid: anything that sounds like a corporate SaaS welcome ("Welcome to…", "Get started today!", "Unlock", "Seamless"), hype emojis, and income promises aimed at strangers. **[I]** The site and cards are careful to show *actual* pay, not projections. **[O]**

- Brand name is written **VALON MARQS** (caps) in site copy and the wordmark, and "Valon Marqs" in IG captions. **[O]**
- "NEVER GOING TO FAIL" and "All hustle" from the Dec 13 baseline weren't in any current caption. They may be on-video text. **[unverified]**

## 7. Story / social format

- **9:16 everything.** Proof cards are 9:16 (site frames them at `aspect-ratio: 9/16` with a 1px petal border at 35%). **[O]**
- **Highlight:** a single highlight, "Receipts", with about 48 proof cards posted weekly. The cover is "PROOF" in heavy italic white sans over a spear arrow and "OF WORK" on black. **[O]** The cover's sans italic doesn't match the site fonts. **[O]**
- **Reel covers:** the V|M monogram or wordmark centered in white over footage. Some covers use big white or yellow condensed sans titles with drop shadows ("EPISODE 1: VAPING", "COSTA RICA DOCUMENTARY OUT 12/1/26 on YOUTUBE"). There's a TikTok-style caption bar ("pov: building a company with your boys") and a yellow lowercase subtitle ("the best"). **[O]**
- **YouTube thumbnail:** loud creator style: yellow "COSTA RICA" condensed text, cut-out faces, torn collage. **[O]** This is off the website system but on-brand for YouTube.
- **Captions on talking clips:** the reels use bold sans with a yellow highlight. **[O, one sample]** Their editor brief says "no caption spam". **[R]** VimProof captions are a few words at a time in bold white condensed caps, with the current word in the card's accent. No stickers, zooms or meme effects. The clip ends on the proof card. **[I]**

## 8. Do / Don't

**Do**
- Use navy `#011C3A` grounds, white type and petal accents for product UI. Use warm black with one accent for proof artifacts.
- Use Bebas caps for headlines, Anton for money, and EB Garamond for everything people read.
- Keep corners square. Use hairline borders and corner brackets.
- Write two-beat lines. End on "Earn your seat."
- Show real numbers only: whole dollars and the pay period.
- Keep photos dark with the navy wash, unless it's a native IG/YouTube video.

**Don't**
- Use `#18181b`/`#fafafa` grey-black (builder chrome), purple/blue SaaS gradients, or rounded pill buttons. The proof-card name pill is the one exception.
- Set body copy in sans, or headlines in mixed case.
- Write corporate welcomes, exclamation-mark hype, or "projected/potential" income claims.
- Stretch or recolor the spear mark, or put it on busy photos without a wash.
- Mix accents on one card.

## 9. Second research pass (merged Dec 14, 2026)

Shrikar pasted a parallel write-up made from a CLI/search pass the same day. It's merged here. Items from that pass carry **[R]** (reported there, not re-verified by me). Wherever it disagrees with something observed straight from the live CSS, bundle or screen, the observed version wins, and the conflict is listed below.

### Added from that pass [R]

- **Satellite handles:** @valon.marqs (41 followers, 0 posts, bio "WE ARE INEVITABLE") and @valonmarqs.clips "VM Clips" (11 followers, 0 posts). Both are dormant. Don't design for them. @valonmarqs and valonmarqs.com are the canonical public faces.
- **Facebook page:** exists, with a Dec 11, 2026 post tagged Miami and no copy.
- **People in content:** a Dec 8 reel lower-third reads "Matt Louis, CEO of Valon Marqs" and "Ben Frank, Salesfloor". **This conflicts with the working assumption that Ryan is the founder.** Don't print anyone's name or title in a product or deck until Kozu confirms.
- **Editor job post (Sep 7, 2026):** Miami, top-producing summer solar team, mostly guys 18–25, shot in-house on a Sony ZV-E10. Stated video standard: "Filmic grade, music-driven, pacing that breathes, no caption spam." Documentary taste over retention-edit tricks.
- **Two registers:** *institution* (site, proof graphics, title cards) and *boys* (reels, stories: villa, pool at night, office pranks, "pov:" hooks). Products may borrow the boys voice for share text and empty states, never for money or proof screens. The office-prank nicotine-bet skit (Dec 8) was reportedly their most-liked reel at 118 likes.
- **Numbered steps:** zero-padded `01 / 02 / 03` (Learn to Sell, Get Deployed, Earn Your Seat). **Confirmed [O]** in the bundle (`num:"01"`). Reuse this in quiz roadmaps and decks.
- **Imagery people:** young men in casual clothes (black tees, caps, sunglasses). Brotherhood over a solo guru. No suits, no stock handshakes. Status objects stay in the background (jet faded, watch close-up), never a foreground flex.
- **Corporate entity:** VALON MARQS LLC is active on Florida Sunbiz, founded 2026, Miami (CB Insights). The footer's "© VALON MARQS LLC · MMXXVI" is **[O]**.

### Conflicts, and which version we use

| Topic | Other pass said | Observed here | Use |
|---|---|---|---|
| Palette | `#18181b` / `#fafafa` primary, navy accent (carried from Dec 13) | Live CSS `:root`: navy `#011C3A` background, white text, petal `#E5D3C7` accent. `#18181b`/`#fafafa` only show up in the Base44 demo-banner script. | **Observed** |
| Fonts | "Not detectable", so suggests a grotesque sans | CSS imports Bebas Neue, Anton, EB Garamond, named in `--font-heading/impact/body` | **Observed** |
| Money colors | Green/blue only, hexes not sampled, suggests `#22c55e` / `#2f7bff` | Four accents sampled from card JPEGs: red `#E0544C`, blue `#3A6BD4`, green `#1A6B3A`, white `#EDEBE0` | **Observed** (approximate, JPEG) |
| YouTube | "No channel found" | youtube.com/@VALONMARQS: 20 subs, 1 video "Launching Our Million Dollar Offer in Costa Rica" | **Observed** |
| Highlight | 20 images, Oct 16 – Dec 9, 2026 | Highlight is named "Receipts"; the items I opened were stamped 27w, 23w, 22w ago (pay periods 5/24–5/30/26, 6/21–6/27/26, 6/28–7/4/26), so it goes back to about June | **Both may be partial.** The count isn't confirmed. It runs at least May through December. |
| Logo | "Don't fake a logo, typeset VALON MARQS until source files arrive" | PNGs of the wordmark and spearhead are served publicly from the site's own CDN | Use the site PNGs (copied to `public/brand/`), and still ask for vectors |
| Site headline case | "Sentence-case declarative" | Rendered with `uppercase` (Bebas). Source strings are title case. | **Observed:** caps on screen |
| Proof card bottom | "VALON MARQS + tagline at top… mark at bottom" | Wordmark at top. Bottom is "EARN YOUR SEAT." + IG glyph + handle. | **Observed** |

## 10. Sources checked (Dec 14, 2026)

| Source | What | Status |
|---|---|---|
| valonmarqs.com `/`, `/mission`, `/path`, `/values`, `/apply` | HTML (Base44 SPA shell), `index-BgljcE8O.css`, `index-DtMaasRO.js`, `manifest.json`, all referenced images | **[O]** All five routes serve the same single-page app; the copy comes from the JS bundle |
| instagram.com/valonmarqs | Profile, bio, 7 reels (captions + cover frames), "Receipts" highlight (3 of ~48 viewed one by one, plus the 4 site copies) | **[O]** 234 followers, 7 posts, 4 following |
| youtube.com/@VALONMARQS | Avatar, banner, 1 video "Launching Our Million Dollar Offer in Costa Rica" (25:08, ~1.2K views), description mentions offer "LocalBoost" | **[O]** 20 subscribers |
| tiktok.com/@valonmarqs | Handle exists, no avatar, 0 posts, 0 followers | **[O]** Can't confirm it's theirs |
| linkedin.com/company/valon-marqs | "Page isn't available" | **[O]** No company page at that slug |
| Ryan / Kozu personal channels | Not reviewed. Only VM-branded content counts here. | Not checked |
| Second pass (pasted) | @valon.marqs, @valonmarqs.clips, Facebook page, YT Jobs editor post, CB Insights, Sunbiz, ZoomInfo | **[R]** Not re-verified here |
