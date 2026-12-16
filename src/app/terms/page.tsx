import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal";
import { BUSINESS, MIN_AGE } from "@/lib/legal";

export const metadata: Metadata = { title: "Terms of service · VALON MARQS" };

export default function Terms() {
  return (
    <LegalPage title="Terms of service">
      <p>
        By using this site you agree to these terms and our <Link href="/privacy">privacy policy</Link>. If you don&rsquo;t agree,
        please don&rsquo;t use it.
      </p>

      <h2>Who can use it</h2>
      <p>You must be {MIN_AGE} or older. If you&rsquo;re under 18, you need a parent or guardian&rsquo;s permission.</p>

      <h2>The roadmap is general information</h2>
      <p>
        The roadmap and its numbers are rough estimates worked out from the answers you tap. They aren&rsquo;t financial, legal or
        business advice, and they don&rsquo;t promise any result or income.
      </p>

      <h2>VimProof recordings</h2>
      <p>
        You own your videos. Your finished video is saved so you can send it with a link, and anyone with that link can watch it. The
        amount on a proof card is whatever you typed, and you&rsquo;re responsible for it being true. Don&rsquo;t
        record customers&rsquo; names or private details, and don&rsquo;t post anything you don&rsquo;t have the right to post. By saving a
        recording, you let {BUSINESS.brand} use its transcript to train its sales team.
      </p>

      <h2>Fair use</h2>
      <p>Don&rsquo;t break the site, scrape it, overload it, or submit someone else&rsquo;s details.</p>

      <h2>No warranty</h2>
      <p>
        The site is provided as is. As far as the law allows, {BUSINESS.legalName} isn&rsquo;t liable for indirect losses that come from
        using it.
      </p>

      <h2>Changes</h2>
      <p>If we change these terms, we&rsquo;ll update the date at the top. These terms are governed by the laws of {BUSINESS.state}.</p>
    </LegalPage>
  );
}
