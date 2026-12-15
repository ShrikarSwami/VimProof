// Legal page shell + the footer links every public screen carries.
import type { ReactNode } from "react";
import Link from "next/link";
import { BUSINESS, POLICY_UPDATED } from "@/lib/legal";
import { Wordmark } from "./ui";

export function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="screen">
      <header className="flex h-12 items-center justify-between">
        <Link href="/" className="micro -ml-2 flex h-12 min-w-11 items-center px-2 text-[13px] text-white/70">
          ← Home
        </Link>
        <Wordmark className="h-7" />
      </header>
      <article className="legal mt-6 pb-10">
        <h1 className="heading text-[44px]">{title}</h1>
        <p className="micro mt-2 text-white/60">Updated {POLICY_UPDATED}</p>
        {children}
        <h2>Contact</h2>
        <p>
          {BUSINESS.legalName} · {BUSINESS.registration} · Based in {BUSINESS.city}
          <br />
          Mail: {BUSINESS.address}
          <br />
          {BUSINESS.email && (
            <>
              <a href={`mailto:${BUSINESS.email}`}>{BUSINESS.email}</a>
              <br />
            </>
          )}
          <a href={BUSINESS.contact.href} target="_blank" rel="noopener noreferrer">
            {BUSINESS.contact.label}
          </a>
        </p>
      </article>
      <LegalLinks />
    </main>
  );
}

export function LegalLinks({ className = "" }: { className?: string }) {
  const links = [
    ["/privacy", "Privacy"],
    ["/terms", "Terms"],
    ["/cookies", "Cookies"],
    ["/refunds", "Refunds"],
  ];
  return (
    <nav aria-label="Legal" className={`micro flex flex-wrap items-center justify-center gap-x-1 text-white/60 ${className}`}>
      {links.map(([href, label]) => (
        <Link key={href} href={href} className="inline-flex min-h-11 items-center px-2 underline-offset-4 hover:underline">
          {label}
        </Link>
      ))}
      <span className="w-full text-center">© {BUSINESS.legalName.toUpperCase()} · MMXXVI</span>
    </nav>
  );
}
