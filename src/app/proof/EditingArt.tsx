import { useEffect, useRef } from "react";
import styles from "./EditingArt.module.css";

/** A slate, reel and pair of scissors above the same strip of film. */
export default function EditingArt({ className }: { className: string }) {
  const art = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const svg = art.current;
    if (!svg) return;
    let visible = false;
    const update = () => { svg.dataset.paused = String(!visible || document.hidden); };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      update();
    });
    observer.observe(svg);
    document.addEventListener("visibilitychange", update);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", update);
    };
  }, []);

  return (
    <svg ref={art} className={`${styles.art} ${className}`} data-testid="editing-art" aria-hidden="true"
      viewBox="0 0 260 148" fill="#011c3a" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round">
      <path d="M12 104c9-25 26 9 49-1" fill="none" strokeWidth="6" />
      <path d="M12 104c9-25 26 9 49-1" fill="none" stroke="#011c3a" strokeWidth="2" strokeDasharray="3 4" />
      <g className={styles.reel}>
        <circle cx="58" cy="74" r="30" />
        <circle cx="58" cy="74" r="25" fill="currentColor" />
        {[0, 72, 144, 216, 288].map((angle) => (
          <circle key={angle} cx="58" cy="58" r="6.7" stroke="none" transform={`rotate(${angle} 58 74)`} />
        ))}
        <circle cx="58" cy="74" r="4" stroke="none" />
      </g>

      <g transform="rotate(-4 130 78)">
        <rect x="86" y="51" width="88" height="54" rx="2" />
        <path d="M86 64h88M95 91h70m-49 0v8m28-8v8" strokeWidth="1.5" />
        <path d="M125 70v15l13-7.5z" fill="currentColor" stroke="none" />
        <path d="M100 51l-8 13h12l8-13h11l-8 13h12l8-13h11l-8 13h12l8-13h11l-8 13h12V51Z" fill="currentColor" fillRule="evenodd" stroke="none" />
        <g className={styles.slate}>
          <rect x="86" y="38" width="88" height="13" rx="1" />
          <path d="M96 38l8 13h12l-8-13zm23 0 8 13h12l-8-13zm23 0 8 13h12l-8-13z" fill="currentColor" stroke="none" />
        </g>
        <circle cx="90" cy="51" r="3" />
        <path className={styles.snap} d="M181 44l6-6m-4 13h10m-12 7 6 6" strokeLinecap="round" />
      </g>

      <g transform="rotate(-20 215 78)">
        {[-1, 1].map((side) => (
          <g key={side} transform={`translate(215 78) scale(1 ${side})`}>
            <g className={styles.snip} strokeWidth="3.5">
              <path d="M-29-14Q-26-8-2 0L11 10" fill="currentColor" strokeLinecap="round" />
              <circle cx="16" cy="16" r="7.5" />
            </g>
          </g>
        ))}
        <circle cx="215" cy="78" r="3" />
      </g>

      <g strokeWidth="1.5">
        <path d="M19 119h222v20H19z" />
        <path d="M23 122h214M23 136h214" strokeDasharray="3 4" strokeWidth="2" />
        <path d="M24 129h55m3 0h36m3 0h71m3 0h41" strokeOpacity=".38" strokeWidth="7" />
        <g className={styles.cursor}>
          <path d="M31 114v30" strokeWidth="2" />
          <path d="M26 111h10v4l-5 4-5-4z" fill="currentColor" />
        </g>
      </g>
    </svg>
  );
}
