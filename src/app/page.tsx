import Link from "next/link";
import { Eyebrow, Spear, Wordmark } from "@/components/ui";
import { LegalLinks } from "@/components/legal";
import StorageNotice from "@/components/StorageNotice";

// Home: two doors. VimProof is for the team, the quiz is the public lead magnet.
export default function Home() {
  return (
    <main className="relative min-h-dvh overflow-hidden">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/jet-team.jpg" alt="" className="vm-photo pointer-events-none absolute inset-0 h-full w-full object-cover" />
      <div className="absolute inset-0 bg-prussian/70" />
      <div className="screen relative">
        <header className="rise flex items-center justify-center pt-6">
          <Wordmark className="h-12" />
        </header>

        <section className="mt-auto pb-6">
          <Eyebrow className="eyebrow-pulse rise">Built for what&rsquo;s next.</Eyebrow>
          <h1 className="heading rise rise-2 mt-4 text-[clamp(38px,12.8vw,64px)]">
            Earn your
            <br />
            <span className="text-petal">seat.</span>
          </h1>
          <p className="italic-sub rise rise-3 mt-4 text-[20px] text-white/80">Not projected. Not revenue. Just what hit the account.</p>

          <div className="rise rise-3 mt-10 flex flex-col gap-3">
            <Link href="/proof" className="btn btn-primary">
              <span>Post your proof</span>
              <Spear className="h-[0.6em] w-auto" />
            </Link>
            <Link href="/quiz" className="btn btn-ghost">
              <span>Get your roadmap</span>
            </Link>
          </div>
          <LegalLinks className="mt-6" />
        </section>
      </div>
      {/* Entry screens only: never over the recorder or a pinned button mid-flow. */}
      <StorageNotice />
    </main>
  );
}
