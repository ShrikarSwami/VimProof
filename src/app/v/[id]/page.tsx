// The link "Send to boss" copies: the finished proof video in the same 9:16 frame, with the number beside it.
import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import Link from "next/link";
import { Eyebrow, Wordmark } from "@/components/ui";
import { formatMoney, payPeriod } from "@/lib/format";
import { getStore } from "@/lib/store";
import { Stage } from "@/app/proof/Stage";

export const metadata: Metadata = { title: "Proof of work · VALON MARQS", robots: { index: false, follow: false } };

export default function WatchPage({ params }: PageProps<"/v/[id]">) {
  return (
    <Suspense fallback={<Shell />}>
      <Watch params={params} />
    </Suspense>
  );
}

function Shell({ children, aside, below }: { children?: React.ReactNode; aside?: React.ReactNode; below?: React.ReactNode }) {
  return (
    <main>
      <Stage top={<Wordmark className="h-6" />} aside={aside} below={below}>
        {children ?? <div className="absolute inset-0 bg-prussian" />}
      </Stage>
    </main>
  );
}

async function Watch({ params }: { params: PageProps<"/v/[id]">["params"] }) {
  await connection();
  const { id } = await params;
  const store = getStore();
  const sub = /^sub_[a-z0-9]{8,24}$/.test(id) ? await store.getSubmission(id).catch(() => null) : null;
  const src = sub?.video?.path ? await store.videoUrl(sub.video.path).catch(() => null) : null;

  if (!sub || !src) {
    return (
      <Shell>
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-prussian px-[8cqw] text-center" data-testid="watch-missing">
          <Eyebrow>Proof of work</Eyebrow>
          <h1 className="heading mt-3 text-[clamp(30px,11cqw,52px)] leading-[0.95]">This video isn&rsquo;t here.</h1>
          <p className="italic-sub mt-3 text-white/60">Ask for a fresh link.</p>
          <Link href="/" className="micro mt-8 text-white/50 underline underline-offset-4">
            VimProof
          </Link>
        </div>
      </Shell>
    );
  }

  const first = sub.name.split(" ")[0];
  // Rendered twice (side panel on wide screens, under the frame on phones); only one copy is visible.
  const info = (wide: boolean) => (
    <div className="rise">
      <Wordmark className="hidden h-8 lg:block" />
      <Eyebrow className="lg:mt-10">Proof of work · {first}</Eyebrow>
      <p className="impact mt-2 text-[clamp(48px,16vw,80px)] leading-none text-petal" data-testid={wide ? "watch-amount-wide" : "watch-amount"}>
        {formatMoney(sub.amountCents)}
      </p>
      <p className="micro mt-2 text-white/50">{payPeriod(sub.timeframe, new Date(sub.createdAt))}</p>
      <p className="heading mt-6 text-[32px] leading-none">Earn your seat.</p>
    </div>
  );
  return (
    <Shell aside={info(true)} below={info(false)}>
      <video src={src} className="absolute inset-0 h-full w-full bg-prussian object-cover" controls playsInline preload="metadata" data-testid="watch-video" />
    </Shell>
  );
}
