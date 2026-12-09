"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";

export function Button({
  variant = "primary",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "ghost" | "danger" }) {
  const base =
    "inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-40";
  const styles = {
    primary: "bg-accent text-black hover:brightness-110",
    secondary: "bg-accent2 text-white hover:brightness-110",
    ghost: "border border-line bg-transparent text-foreground hover:border-neutral-600",
    danger: "border border-red-900 bg-transparent text-red-400 hover:bg-red-950",
  }[variant];
  return <button className={`${base} ${styles} ${className}`} {...props} />;
}

export function Card({ title, children, right }: { title?: ReactNode; children: ReactNode; right?: ReactNode }) {
  return (
    <section className="rounded-xl border border-line bg-panel p-4 sm:p-5">
      {(title || right) && (
        <div className="mb-4 flex items-center justify-between gap-3">
          {title && <h2 className="text-base font-bold tracking-tight">{title}</h2>}
          {right}
        </div>
      )}
      {children}
    </section>
  );
}

export function Progress({ value, label }: { value: number; label?: string }) {
  return (
    <div className="space-y-1.5">
      <div className="h-2 w-full overflow-hidden rounded-full bg-neutral-900">
        <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${Math.max(2, Math.min(100, value))}%` }} />
      </div>
      {label && <p className="text-xs text-muted">{label}</p>}
    </div>
  );
}

export function Notice({ kind = "info", children }: { kind?: "info" | "error" | "ok"; children: ReactNode }) {
  const c = {
    info: "border-neutral-800 text-neutral-300",
    error: "border-red-900 bg-red-950/40 text-red-300",
    ok: "border-green-900 bg-green-950/30 text-green-300",
  }[kind];
  return <div className={`rounded-lg border px-3 py-2.5 text-sm ${c}`}>{children}</div>;
}

export function Waveform({ peaks, progress = 0 }: { peaks: number[]; progress?: number }) {
  const n = peaks.length || 1;
  return (
    <svg viewBox={`0 0 ${n * 3} 40`} preserveAspectRatio="none" className="h-10 w-full">
      {peaks.map((p, i) => {
        const h = Math.max(1.5, p * 38);
        return (
          <rect
            key={i}
            x={i * 3}
            y={20 - h / 2}
            width={2}
            height={h}
            rx={1}
            fill={i / n <= progress ? "var(--accent)" : "#3a3a3a"}
          />
        );
      })}
    </svg>
  );
}
