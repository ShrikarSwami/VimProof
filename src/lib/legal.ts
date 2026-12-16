// One place for business details and consent wording. The legal pages, footer and consent boxes all read this.
// Have a lawyer review the pages before launch.

/**
 * Sources (checked Dec 15, 2026):
 * - Florida Division of Corporations (Sunbiz): VALON MARQS LLC, doc no. L26000198340, Active, filed Apr 7, 2026.
 *   Its principal address on file is its registered agent's office (Northwest Registered Agent), used here as the mailing address.
 * - LinkedIn company page: headquarters Miami, Florida. No street address or email is published anywhere we found.
 * - Contact: Instagram @valonmarqs (named as their channel on LinkedIn and valonmarqs.com). No public email exists.
 *   If Valon Marqs sets up an email (e.g. privacy@valonmarqs.com), add it as `email` and it shows on every legal page.
 */
export const BUSINESS = {
  legalName: "Valon Marqs LLC",
  brand: "Valon Marqs",
  state: "Florida",
  city: "Miami, Florida",
  registration: "Florida LLC no. L26000198340",
  address: "7901 4th St N, Ste 300, St. Petersburg, FL 33702",
  email: null as string | null,
  contact: { label: "DM @valonmarqs on Instagram", href: "https://instagram.com/valonmarqs" },
  site: "vim-proof.vercel.app",
};

/** How people reach us for privacy and deletion requests, in words. */
export const HOW_TO_REACH = BUSINESS.email
  ? `email ${BUSINESS.email}, DM @valonmarqs on Instagram, or write to us at the address below`
  : "DM @valonmarqs on Instagram or write to us at the address below";

export const POLICY_UPDATED = "December 15, 2026";

/** How long we keep records. No period was published by Valon Marqs, so this states what the code does: nothing auto-deletes. */
export const RETENTION = "We keep it until you ask us to delete it";

export const MIN_AGE = 13; // COPPA: no data from under-13s. Under 18 needs a parent's OK (see terms).

/** Bump the version whenever the wording changes. Each saved record keeps the version it agreed to. */
export const CONSENT = {
  version: "2026-12-15",
  lead:
    "I'm 13 or older. Valon Marqs can store my answers and contact me about my roadmap by text, call or email. Consent isn't required to buy anything. Msg & data rates may apply; reply STOP to opt out.",
  proof:
    "I'm 13 or older. My name, the amount I typed, my clip transcripts and my finished video are saved by Valon Marqs for its sales playbook, and anyone I send my video link to can watch it.",
};

export type ConsentRecord = { version: string; at: string; text: string };

export function consentRecord(kind: keyof Omit<typeof CONSENT, "version">): ConsentRecord {
  return { version: CONSENT.version, at: new Date().toISOString(), text: CONSENT[kind] };
}
