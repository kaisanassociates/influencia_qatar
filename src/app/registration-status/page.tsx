import type { Metadata } from "next";
import { Suspense } from "react";
import { PageShell } from "@/components/public/PageShell";
import { StatusForm } from "@/components/public/registration/StatusForm";
import { formatMoney } from "@/modules/payments/fees";
import { supabasePaymentRepository } from "@/modules/payments/repository";
import { getStripePaymentReturnDetails } from "@/modules/payments/service";
import { stripeClient } from "@/modules/payments/stripe-client";

export const metadata: Metadata = { title: "Registration Status · Influencia" };

type SearchParams = Promise<{ session_id?: string | string[] }>;

export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return (
    <PageShell title="Registration Status" eyebrow="Check your registration">
      <Suspense fallback={<p role="status" className="mb-8 text-sm text-charcoal/70">Checking payment confirmation…</p>}>
        <StripePaymentReturn searchParams={searchParams} />
      </Suspense>
      <StatusForm />
    </PageShell>
  );
}

async function StripePaymentReturn({ searchParams }: { searchParams: SearchParams }) {
  const { session_id: sessionId } = await searchParams;
  if (typeof sessionId !== "string") return null;

  let stripeReturn: Awaited<ReturnType<typeof getStripePaymentReturnDetails>> = null;
  let stripeReturnFailed = false;

  const stripe = stripeClient();
  if (!stripe) {
    stripeReturnFailed = true;
  } else {
    try {
      stripeReturn = await getStripePaymentReturnDetails(sessionId, stripe, supabasePaymentRepository);
    } catch (error) {
      console.error("Stripe payment return lookup failed", {
        errorName: error instanceof Error ? error.name : "unknown",
        code: typeof error === "object" && error !== null && "code" in error && typeof error.code === "string" ? error.code : undefined,
      });
      stripeReturnFailed = true;
    }
  }

  return (
    <section aria-live="polite" className="mb-8 rounded-2xl border border-crimson/20 bg-white p-6">
      {stripeReturn ? (
        <>
          <h2 className="font-serif text-2xl text-crimson">Payment received</h2>
          <p className="mt-2 text-sm">
            {stripeReturn.paymentVerified
              ? "Payment confirmed. Your registration is now under organizer verification; your seat is confirmed after organizer approval."
              : "Stripe confirms your payment. We’re syncing the confirmation; your registration will remain under verification until it is recorded."}
          </p>
          <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-[auto_1fr] sm:gap-x-4">
            <dt className="text-charcoal/70">Amount</dt><dd className="font-semibold">{formatMoney(stripeReturn.amount, stripeReturn.currency)}</dd>
            <dt className="text-charcoal/70">Stripe transaction ID</dt><dd className="break-all font-mono text-xs">{stripeReturn.transactionId}</dd>
            <dt className="text-charcoal/70">Payment status</dt><dd>{stripeReturn.paymentVerified ? "Confirmed" : "Confirmation processing"}</dd>
            <dt className="text-charcoal/70">Registration status</dt><dd>{stripeReturn.paymentVerified ? "Under organizer verification" : "Awaiting payment confirmation"}</dd>
          </dl>
        </>
      ) : (
        <>
          <h2 className="font-serif text-2xl text-crimson">{stripeReturnFailed ? "Checking your payment" : "Payment not confirmed yet"}</h2>
          <p className="mt-2 text-sm text-charcoal/80">
            {stripeReturnFailed
              ? "We couldn’t retrieve the payment confirmation right now. Check Registration Status again in a moment, and contact the team if the payment was charged."
              : "This checkout session is not marked as paid. Check Registration Status before trying another payment."}
          </p>
        </>
      )}
    </section>
  );
}
