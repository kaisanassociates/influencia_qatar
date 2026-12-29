"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { eventPhase } from "@/modules/events/timing";

const LABEL: Record<string, string> = { upcoming: "Upcoming", active: "Open now", completed: "Completed", archived: "Archived" };

export function EditionStatus({ status, startsAt, endsAt }: { status: string; startsAt: string | null; endsAt: string | null }) {
  const [result, setResult] = useState<{ label: string; canRegister: boolean } | null>(null);

  useEffect(() => {
    const update = () => {
      const phase = startsAt ? eventPhase(Date.now(), startsAt, endsAt) : null;
      const label = status === "archived" ? "Archived"
        : status === "completed" || phase === "after" ? "Completed"
          : LABEL[status] ?? status;
      setResult({ label, canRegister: status === "active" && phase !== "after" });
    };
    const initial = window.setTimeout(update, 0);
    const timer = window.setInterval(update, 60_000);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(timer);
    };
  }, [status, startsAt, endsAt]);

  return (
    <>
      <p className="text-xs uppercase tracking-widest text-crimson" aria-live="polite">{result?.label ?? "Checking status…"}</p>
      <p className="mt-3 text-sm">
        <Link className="text-crimson underline" href="/gallery">Photos</Link> · <Link className="text-crimson underline" href="/videos">Videos</Link>
        {result?.canRegister && <> · <Link className="text-crimson underline" href="/register">Register</Link></>}
      </p>
    </>
  );
}
