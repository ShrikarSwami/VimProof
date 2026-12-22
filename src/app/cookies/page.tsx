import type { Metadata } from "next";
import { LegalPage } from "@/components/legal";

export const metadata: Metadata = { title: "Cookie policy · VALON MARQS" };

// Keep this table in step with the code: grep for localStorage and set-cookie.
const ITEMS = [
  ["vp_admin", "Cookie", "Keeps our admins logged in. Never set for visitors.", "14 days"],
  ["vp_name, vp_tf", "Device storage", "Remembers your name and time period on VimProof so you don't retype them.", "Until you clear it"],
  ["vp_done, vp_count", "Device storage", "Stops VimProof repeating questions you've already answered.", "Until you clear it"],
  ["vp_notice", "Device storage", "Remembers that you closed the storage notice.", "Until you clear it"],
];

export default function Cookies() {
  return (
    <LegalPage title="Cookie policy">
      <p>
        We only store what the site needs to work. <b>No ad or tracking cookies.</b> Vercel Web Analytics counts page views
        without cookies or device storage. Because the storage below is strictly necessary, there&rsquo;s nothing to opt in or out of.
      </p>
      <h2>What we store</h2>
      <div className="mt-3 flex flex-col gap-3">
        {ITEMS.map(([name, kind, why, life]) => (
          <div key={name} className="border border-petal/25 p-3">
            <p className="micro text-petal">
              {name} · {kind}
            </p>
            <p className="mt-1">{why}</p>
            <p className="micro mt-1 text-white/60">Kept: {life}</p>
          </div>
        ))}
      </div>
      <h2>Clearing it</h2>
      <p>Clear this site&rsquo;s data in your browser settings at any time. The site still works, it just forgets your name.</p>
    </LegalPage>
  );
}
