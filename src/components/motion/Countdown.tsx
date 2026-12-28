"use client";
import { useSyncExternalStore } from "react";
import { eventPhase } from "@/modules/events/timing";

const subscribe = (cb: () => void) => {
  const id = setInterval(cb, 1000);
  return () => clearInterval(id);
};
const nowSec = () => Math.floor(Date.now() / 1000);

/**
 * Three states: before the start (timer), between start and end ("live"), after the end (concluded).
 * `endIso` is optional: without it the event is treated as ending at 23:59:59 IST on its start date.
 */
export function Countdown({ targetIso, endIso, variant = "dark", liveText = "Happening today — see you there!", completedText = "This edition has concluded. Thank you for being part of it." }: {
  targetIso: string; endIso?: string | null; liveText?: string; completedText?: string;
  variant?: "dark" | "light";
}) {
  const now = useSyncExternalStore(subscribe, nowSec, () => 0);
  const target = Math.floor(new Date(targetIso).getTime() / 1000);
  const ready = now !== 0;
  const diff = Math.max(0, target - now);

  if (ready) {
    const phase = eventPhase(now * 1000, targetIso, endIso);
    if (phase === "live") return <p role="status" className={`font-serif text-xl ${variant === "light" ? "text-crimson" : "text-white"}`}>{liveText}</p>;
    if (phase === "after") return <p className={`font-serif text-xl ${variant === "light" ? "text-crimson" : "text-white"}`}>{completedText}</p>;
  }

  const parts = [
    ["Days", Math.floor(diff / 86400)],
    ["Hours", Math.floor((diff % 86400) / 3600)],
    ["Minutes", Math.floor((diff % 3600) / 60)],
    ["Seconds", diff % 60],
  ] as const;
  return (
    <div role="timer" aria-label="Time until the event" className="flex gap-3 sm:gap-5">
      {parts.map(([label, v]) => (
        <div key={label} className={`min-w-[4.2rem] rounded-xl border px-3 py-3 text-center sm:min-w-[5.5rem] ${variant === "light" ? "border-crimson/15 bg-warm" : "border-white/25 bg-black/20 backdrop-blur-sm"}`}>
          <div className={`font-display text-4xl tabular-nums leading-none sm:text-5xl ${variant === "light" ? "text-crimson" : "text-white"}`}>
            {ready ? String(v).padStart(2, "0") : "--"}
          </div>
          <div className={`mt-1 text-xs uppercase tracking-[0.2em] ${variant === "light" ? "text-charcoal/70" : "text-white/85"}`}>{label}</div>
        </div>
      ))}
    </div>
  );
}
