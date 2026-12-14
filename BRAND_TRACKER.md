# Valon Marqs brand tracker

A running log of what the brand looks like each time someone checks. Add a new entry at the top each time and leave old entries alone. If a check changes a fact, update [`DESIGN_LANGUAGE.md`](DESIGN_LANGUAGE.md) and [`design-tokens.json`](design-tokens.json) in the same commit.

How to check: open valonmarqs.com, `curl` the CSS named in the page `<head>` and diff its `:root` block, then look at @valonmarqs (profile counts, new posts, the "Receipts" highlight) and youtube.com/@VALONMARQS.

## Snapshot table

| Date | IG followers | IG posts | IG following | Highlights | YT subs | YT videos | Site CSS file | Site status line |
|---|---|---|---|---|---|---|---|---|
| 2026-12-14 | 234 | 7 | 4 | 1 ("Receipts") | 20 | 1 | `index-BgljcE8O.css` | "Currently not hiring" |
| 2026-12-13 | 232 | 7 | n/a | proof-style highlight seen | n/a | n/a | n/a | n/a |

---

## 2026-12-14 (Claude, for Shrikar)

**Sources:** valonmarqs.com (all 5 routes, CSS, JS bundle, manifest, images), instagram.com/valonmarqs (profile, 7 reels, Receipts highlight sampled), youtube.com/@VALONMARQS, tiktok.com/@valonmarqs, linkedin.com/company/valon-marqs. A second research pass pasted by Shrikar is merged and tagged [R] in DESIGN_LANGUAGE.md.

**What changed since Dec 13**
- IG followers went from 232 to 234. Posts stayed at 7.
- **Palette corrected.** The Dec 13 read of `#18181b`/`#fafafa` came from the Base44 builder's demo-banner script. The real tokens are navy `#011C3A` as the background, white text, and petal `#E5D3C7` as the accent (site `:root`).
- **Fonts found:** Bebas Neue (headings), Anton (impact numbers), EB Garamond (body, italic display), Courier New (micro labels).
- **Radius is 0.** Everything is square.
- The site is on Base44 and is now waitlist-only ("Currently not hiring. Get in line anyway.").
- **Proof format found:** a check-style 9:16 "PROOF OF WORK" card with one accent (red, blue, green or white). Four are on the site and the rest are in the Receipts highlight (items open at 27w, 23w and 22w ago, so it goes back to about June 2026).
- YouTube channel @VALONMARQS exists: 20 subs, 1 video "Launching Our Million Dollar Offer in Costa Rica" (25:08, ~1.2K views). It names a new offer, **LocalBoost**.
- TikTok @valonmarqs: empty, can't confirm it's theirs. LinkedIn: no company page at /company/valon-marqs.
- [R] Satellite IG handles @valon.marqs and @valonmarqs.clips (dormant), a Facebook page, and a Sep 7, 2026 editor job post (filmic, "no caption spam").

**New colors / fonts spotted**
- Petal `#E5D3C7`, petal deep `#C4B2A0` (site CSS).
- Proof accents (sampled, approximate): red `#E0544C`, blue `#3A6BD4`, green `#1A6B3A`, white `#EDEBE0`, card black `#171411`, cream `#F5F2EA`.
- IG highlight cover and YouTube thumbnail use a heavy italic or yellow condensed sans that isn't in the site system.

## Open questions for Kozu / Ryan

1. **Who holds which title?** A Dec 8 reel lower-third reportedly says "Matt Louis, CEO of Valon Marqs" [R], but our notes have Ryan as founder. Confirm before any name or title goes in a product, deck or roadmap CTA.
2. **Logo source files.** Can we get vector (SVG/AI) files for the wordmark and spearhead? We're using PNGs pulled from the site CDN.
3. **Proof card template.** Can we get the source file (Figma/PS/Canva) and the exact accent hexes? Does each rep get a fixed color, or does it rotate?
4. **Font licenses.** Bebas Neue, Anton and EB Garamond are Google Fonts (OFL). Are the proof cards and the highlight cover using the same families, or something paid?
5. **Brand guidelines.** Does a written guide or Figma library exist?
6. **VimProof name.** Is the "VM / VIM" pun OK externally?
7. **Story CTA destination.** Where should quiz roadmaps send people: a booking link, IG DM, or a text line? Who answers?
8. **Income claims.** For the "start your own AI agency" offer, has a lawyer reviewed proof-of-work posting against the FTC Business Opportunity Rule? (See QUESTIONS.md.)
9. **LocalBoost.** Is this the product name for the home-service CRM/AI system? Should quiz copy use it?
