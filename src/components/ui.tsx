// Shared brand pieces. Everything square, navy/petal, per DESIGN_LANGUAGE.md.
import type { ButtonHTMLAttributes, ReactNode } from "react";

export function Spear({ className = "", color = "currentColor" }: { className?: string; color?: string }) {
  return (
    <svg viewBox="0 0 101.5 53" className={className} aria-hidden="true">
      <polygon fill={color} points="101.5,26.5 19,53 0,38 18,32.5 18,29.5 0,31.5 0,21.5 18,23.5 18,20.5 0,15 19,0" />
    </svg>
  );
}

export function Wordmark({ className = "h-9" }: { className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/brand/wordmark-petal.png" alt="VALON MARQS" className={`${className} w-auto select-none`} draggable={false} />;
}

export function Eyebrow({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <p className={`eyebrow ${className}`}>{children}</p>;
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "quiet"; spear?: boolean };

export function Btn({ variant = "primary", spear = false, className = "", children, ...rest }: BtnProps) {
  return (
    <button type="button" className={`btn btn-${variant} ${className}`} {...rest}>
      <span>{children}</span>
      {spear && <Spear className="h-[0.6em] w-auto" />}
    </button>
  );
}

export function Bracketed({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`brackets relative ${className}`}>
      {children}
      <span className="bk-b" />
    </div>
  );
}

export function Progress({ value, className = "" }: { value: number; className?: string }) {
  return (
    <div className={`h-[3px] w-full bg-white/10 ${className}`} role="progressbar" aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full bg-petal transition-[width] duration-300 ease-out" style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} />
    </div>
  );
}

export function TopBar({ onBack, right }: { onBack?: () => void; right?: ReactNode }) {
  return (
    <div className="flex h-12 items-center justify-between">
      {onBack ? (
        <button type="button" onClick={onBack} className="micro -ml-2 flex h-12 items-center px-2 text-white/60" aria-label="Back">
          ← Back
        </button>
      ) : (
        <span />
      )}
      {right}
    </div>
  );
}

export function Hairline({ className = "" }: { className?: string }) {
  return <div className={`h-px w-full bg-petal/25 ${className}`} />;
}
