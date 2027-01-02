"use client";
import Script from "next/script";
import { useEffect, useId, useRef, useState } from "react";

interface StripeFormConfirmActions {
  confirm(input: { formConfirmEvent: unknown }): Promise<unknown>;
}

interface StripeCheckoutFormInstance {
  mount(selector: string): void;
  on(event: "confirm", listener: (event: unknown) => void): void;
}

interface StripeCheckoutSdk {
  createForm(options: { layout: "expanded" }): StripeCheckoutFormInstance;
  loadActions(): Promise<{ type: string; actions?: StripeFormConfirmActions }>;
}

interface StripeInstance {
  initCheckoutFormSdk(options: {
    clientSecret: Promise<string>;
    appearance: {
      theme: "stripe";
      labels: "auto";
      inputs: "spaced";
      variables: Record<string, string>;
    };
  }): StripeCheckoutSdk;
}

declare global {
  interface Window {
    Stripe?: (publishableKey: string) => StripeInstance;
  }
}

const APPEARANCE = {
  theme: "stripe",
  labels: "auto",
  inputs: "spaced",
  variables: {
    borderRadius: "4px",
    colorBackground: "#ffffff",
    colorDanger: "#df1b41",
    colorPrimary: "#0570de",
    colorSuccess: "#00c853",
    colorText: "#30313d",
    fontFamily: "default",
    fontSizeBase: "16px",
    spacingUnit: "4px",
  },
} as const;

export function StripeCheckoutForm({ reference, contact, paymentId }: { reference: string; contact: string; paymentId: string }) {
  const containerId = useId().replace(/:/g, "");
  const started = useRef(false);
  const [scriptReady, setScriptReady] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<{ message: string; error: boolean }>({ message: "Loading secure checkout…", error: false });
  const publishableKey = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? "";

  useEffect(() => {
    if (!scriptReady || started.current) return;
    started.current = true;
    let active = true;
    void (async () => {
      try {
        const response = await fetch("/api/create-checkout-session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reference, contact, paymentId }),
        });
        const body: unknown = await response.json();
        if (!response.ok || typeof body !== "object" || body === null || !("client_secret" in body) || typeof body.client_secret !== "string") {
          throw new Error("session_unavailable");
        }
        const initializeStripe = window.Stripe;
        if (!initializeStripe || !publishableKey) throw new Error("stripe_script_unavailable");
        const checkout = initializeStripe(publishableKey).initCheckoutFormSdk({
          clientSecret: Promise.resolve(body.client_secret),
          appearance: APPEARANCE,
        });
        const form = checkout.createForm({ layout: "expanded" });
        form.mount(`#${containerId}`);
        const loaded = await checkout.loadActions();
        if (!loaded.actions || loaded.type !== "success") throw new Error("checkout_actions_unavailable");
        const actions = loaded.actions;
        form.on("confirm", async (event) => {
          try {
            await actions.confirm({ formConfirmEvent: event });
          } catch {
            if (active) setStatus({ message: "Payment confirmation failed. Please try again.", error: true });
          }
        });
        if (active) setStatus({ message: "Complete payment securely with Stripe.", error: false });
      } catch {
        if (active) setStatus({ message: "Stripe checkout could not be loaded. Please try again.", error: true });
      }
    })();
    return () => { active = false; };
  }, [attempt, contact, containerId, paymentId, publishableKey, reference, scriptReady]);

  const retry = () => {
    started.current = false;
    setStatus({ message: "Loading secure checkout…", error: false });
    setAttempt((current) => current + 1);
  };

  return (
    <div className="space-y-3">
      <Script src="https://js.stripe.com/dahlia/stripe.js" strategy="afterInteractive" onReady={() => setScriptReady(true)} onError={() => setStatus({ message: "Stripe checkout could not be loaded. Please try again.", error: true })} />
      {status.error ? <p role="alert" className="text-sm text-crimson">{status.message}</p> : <p role="status" className="text-sm text-charcoal/70">{status.message}</p>}
      {status.error && <button type="button" onClick={retry} className="text-sm font-semibold text-crimson underline">Try again</button>}
      <div id={containerId} />
    </div>
  );
}
