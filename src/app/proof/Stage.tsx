// The shell every proof screen lives in: a 9:16 frame centered on Prussian navy, phone or laptop.
// What's inside the frame is what ends up in the video. Around it: branding, progress, actions.
// No hooks, so the share page (a server component) uses it too.
import type { ReactNode } from "react";

export function Stage(props: {
  top?: ReactNode; // above the frame on phones and narrow windows
  aside?: ReactNode; // left of the frame on wide screens
  side?: ReactNode; // right of the frame on wide screens
  below?: ReactNode; // under the frame on phones and narrow windows
  scroll?: boolean; // phones: the page keeps going under the frame (final screen)
  children: ReactNode; // inside the frame
}) {
  const { scroll } = props;
  return (
    <div className={`fixed inset-0 z-10 bg-prussian text-white ${scroll ? "overflow-y-auto lg:overflow-hidden" : "overflow-hidden"}`} data-testid="stage">
      <div className={`flex ${scroll ? "min-h-full lg:h-full" : "h-full"}`}>
        {/* my-auto, not justify-center: centered when it fits, scrollable from the top when it doesn't. */}
        <aside className="hidden min-w-0 flex-1 flex-col overflow-y-auto px-10 py-10 lg:flex xl:px-16">
          <div className="my-auto ml-auto w-full max-w-[400px]">{props.aside}</div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] lg:w-[min(calc((100dvh-4rem)*9/16),44vw)] lg:flex-none lg:py-8">
          {props.top && <div className="shrink-0 px-4 pb-2 pt-3 lg:hidden">{props.top}</div>}
          <div className={`relative flex min-h-0 items-center justify-center [container-type:size] ${scroll ? "h-[calc(100dvh-12.5rem)] shrink-0 lg:h-auto lg:flex-1" : "flex-1"}`}>
            <div
              className="relative aspect-[9/16] w-[min(100cqw,calc(100cqh*9/16))] overflow-hidden bg-prussian outline outline-1 outline-white/10 [container-type:inline-size]"
              data-testid="frame"
            >
              {props.children}
            </div>
          </div>
          {props.below && <div className="shrink-0 px-4 pb-4 pt-3 lg:hidden">{props.below}</div>}
        </div>

        <aside className="hidden min-w-0 flex-1 flex-col overflow-y-auto px-10 py-10 lg:flex xl:px-16">
          <div className="my-auto mr-auto w-full max-w-[400px]">{props.side}</div>
        </aside>
      </div>
    </div>
  );
}

/** Intro + 5 questions as 6 segments. `done` = finished clips, `at` = the one in progress. */
export function Segments({ total, done, at }: { total: number; done: number; at: number }) {
  return (
    <div className="flex gap-1" aria-hidden="true">
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={`h-[3px] flex-1 ${i < done ? "bg-petal" : i === at ? "bg-petal/50" : "bg-white/15"}`} />
      ))}
    </div>
  );
}
