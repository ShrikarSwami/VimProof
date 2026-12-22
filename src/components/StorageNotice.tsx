"use client";
// Cookie banner. Everything this site stores is strictly necessary (see /cookies), so the honest banner is a notice,
// not an Accept/Reject pair with nothing behind it. If analytics or ad pixels are ever added, they must stay off
// until the visitor opts in here: add a real "Allow" / "No thanks" choice first.
import { useEffect, useState } from "react";
import Link from "next/link";

const KEY = "vp_notice";

export default function StorageNotice() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    try {
      if (!localStorage.getItem(KEY)) setOpen(true); // eslint-disable-line react-hooks/set-state-in-effect -- client-only read
    } catch {
      // storage blocked: nothing gets stored, so nothing to tell them
    }
  }, []);

  if (!open) return null;
  const close = () => {
    try {
      localStorage.setItem(KEY, "1");
    } catch {}
    setOpen(false);
  };

  return (
    <div role="region" aria-label="Storage notice" className="fixed inset-x-0 bottom-0 z-50 border-t border-petal/40 bg-prussian/95 px-5 py-4 backdrop-blur">
      <div className="mx-auto flex max-w-[480px] items-center gap-4">
        <p className="flex-1 text-[14px] leading-snug text-white/80">
          No ads. Aggregate page views only, and we only store what the site needs to work.{" "}
          <Link href="/cookies" className="text-petal underline underline-offset-2">
            Cookie policy
          </Link>
        </p>
        <button type="button" onClick={close} className="micro min-h-11 border border-petal px-4 text-petal" data-testid="notice-ok">
          Got it
        </button>
      </div>
    </div>
  );
}
