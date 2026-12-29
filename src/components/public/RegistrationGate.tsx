"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { registrationBlockReason, type RegistrationBlockReason, type RegistrationGateInput } from "@/modules/registration/gate";

const MESSAGES: Record<RegistrationBlockReason, string> = {
  event_ended: "This edition has concluded, so registration is closed.",
  registration_closed: "Registration is currently closed. Please contact the organizers for updates.",
  deadline_passed: "The registration deadline has passed.",
  legal_pages_required: "Registration is unavailable until the Privacy Policy and Terms are published.",
};

export function RegistrationGate({ input, children, compact = false }: {
  input: RegistrationGateInput; children: ReactNode; compact?: boolean;
}) {
  const { registrationOpen, startsAt, endsAt, deadline, legalReady } = input;
  const [blocked, setBlocked] = useState<RegistrationBlockReason | "checking" | null>("checking");

  useEffect(() => {
    const check = () => setBlocked(registrationBlockReason({ registrationOpen, startsAt, endsAt, deadline, legalReady }));
    const initial = window.setTimeout(check, 0);
    const timer = window.setInterval(check, 60_000);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(timer);
    };
  }, [registrationOpen, startsAt, endsAt, deadline, legalReady]);

  if (blocked === "checking") {
    return <p role="status" className={compact ? "text-sm text-charcoal/70" : "rounded-xl border border-charcoal/10 bg-white p-4 text-charcoal/70"}>Checking registration availability…</p>;
  }
  if (!blocked) return children;
  if (compact) return <p role="status" className="rounded-lg border border-charcoal/15 px-6 py-3.5 text-sm font-semibold text-charcoal/70">Registration closed</p>;

  return (
    <div role="status" className="rounded-2xl border border-charcoal/10 bg-white p-6">
      <h2 className="font-serif text-2xl">Registration unavailable</h2>
      <p className="mt-2 text-charcoal/75">{MESSAGES[blocked]}</p>
      <div className="mt-4 flex gap-4 text-sm font-semibold">
        {blocked === "legal_pages_required" && <>
          <Link href="/privacy" className="text-crimson underline">Privacy Policy</Link>
          <Link href="/terms" className="text-crimson underline">Terms</Link>
        </>}
        <Link href="/contact" className="text-crimson underline">Contact the organizers</Link>
      </div>
    </div>
  );
}
