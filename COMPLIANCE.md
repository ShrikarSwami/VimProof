# Compliance checklist

Status as of Dec 15, 2026 (branch `krish/privacy-cookies`, on top of main's vertical-frame recorder). ✅ done in code · ⚠️ done with a caveat · ⬜ you need to do it (not code).
**Before launch:** have a lawyer read the four policy pages. These pages are written from what the code actually does, but they aren't legal advice.

| # | Item | Status | What / where |
|---|---|---|---|
| 1 | Privacy policy | ✅ | `/privacy`. Lists every field stored, the 3 processors (Vercel, Supabase, OpenAI), retention, rights, kids, security. |
| 2 | Terms of service | ✅ | `/terms`. Covers age, roadmap-isn't-advice, ownership of recordings, fair use, no warranty. |
| 3 | Refund policy | ✅ | `/refunds`. Nothing here is paid, so it says so, and points to the written agreement for paid services. |
| 4 | Cookie policy | ✅ | `/cookies`. Lists the 1 cookie and the 4 device-storage keys. No trackers. |
| 5 | Cookie banner | ✅ | Shown on the first screen (landing, quiz start). It's a notice, not Accept/Reject, because nothing optional is stored. If analytics are added, it must become a real opt-in first (see `StorageNotice.tsx`). |
| 6 | Form consents | ✅ | Quiz and proof each have an unticked box. The server refuses without it (422) and saves the exact wording, version and time with the record. The quiz wording covers texts and calls (TCPA: "consent isn't required to buy", "reply STOP"). |
| 7 | No unnecessary data | ✅ | Stopped storing the raw user agent: now only "phone" or "laptop". No IP, location or fingerprint is stored. Raw clips stay on the phone; only the finished video is uploaded, for the "Send to boss" link, and the consent box says so. ⚠️ Old records still hold user agents; the delete button clears a record. |
| 8 | Third-party SDKs | ✅ | Runtime: supabase-js (MIT, server), mediabunny (MPL-2.0, on-device video), uqr (MIT), vosk-browser (Apache-2.0, on-device speech), Next/React (MIT). No analytics, ad pixels or trackers. Fonts are bundled at build, so there are no Google calls at runtime. Outbound calls go only to Supabase and OpenAI, from the server. |
| 9 | Dark patterns | ✅ | The quiz start now says "Answers save as you go. At the end we ask where to send your roadmap." The consent box is never pre-ticked. The secondary CTA is an outlined button, not a hidden link. |
| 10 | Hidden fees | ✅ | None exist. `/refunds` says it's free. The budget question is a question, not a price. |
| 11 | Fake reviews | ✅ | There are no testimonials, ratings or review counts anywhere on the site. |
| 12 | Unsupported claims | ⚠️ | The roadmap $ figure now shows as "~$X/MO, estimated from your answers". The seller income figure reads "A target, not a promise". Absolute claims were softened ("usually" → "often"). **⬜ The landing line "Not projected… just what hit the account" sits next to amounts reps type themselves.** Either verify the amounts (payout data) or change the line. If proof clips sell the AI-agency offer, the FTC Business Opportunity Rule applies, so ask a lawyer. |
| 13 | Alt text | ✅ | Wordmark and proof card have alt text. The hero photo is decorative (`alt=""`). The QR code has an aria-label. |
| 14 | Color contrast | ✅ | All text now meets WCAG AA on navy: faint text raised from 30–45% to ≥ 50% white, placeholders to 3:1+, and the pulsing label never fades below readable. |
| 15 | Keyboard navigation | ✅ | Visible focus ring on everything (`:focus-visible`). All controls are real buttons and links. Pinch-zoom is re-enabled (WCAG 1.4.4). Tested: Enter starts the quiz. |
| 16 | Business details | ✅ | Every page has a footer with the legal name. Policy pages show Valon Marqs LLC, Florida LLC no. L26000198340 (Sunbiz, active), based in Miami, and the mailing address on file with Florida (its registered agent's office). No public email exists, so the contact is Instagram @valonmarqs plus mail. ⬜ If they set up an email, add it in `src/lib/legal.ts` and it appears everywhere. |
| 17 | Age consent | ✅ | Both consent boxes confirm 13+ (COPPA). The terms say under-18s need a parent's OK. ⚠️ The learner quiz asks "In school?", so if you recruit minors, talk to a lawyer about parental consent. |
| 18 | Unsubscribe in emails | ⬜ | The app sends no email or SMS today. When you start: every email needs a one-click unsubscribe and your mailing address (CAN-SPAM), and every text needs STOP handling. The consent wording already promises STOP. |
| 19 | Font and image licenses | ⚠️ | Bebas Neue, Anton and EB Garamond are under the SIL Open Font License (OK for commercial use). The Vosk model is Apache-2.0 (`public/licenses`). **⬜ The brand images (`public/brand/*`, including the jet team photo) belong to Valon Marqs: get written OK, and check that the people in the photo agreed.** |
| 20 | Data deletion | ✅ | `/privacy` says to DM @valonmarqs or write in for deletion, answered within 30 days. Admin has a "Delete (data request)" button on every lead and submission. It confirms first, is permanent, and removes the answers rows and the uploaded video too. API: `DELETE /api/admin/records`. |

## Verified

See the pull request for the latest check, build and e2e results. E2E covers: the storage notice, all 4 legal pages linked from the footer, the server refusing quiz contact and proof saves without consent, keyboard start, and admin-only delete.
