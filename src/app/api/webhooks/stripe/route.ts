import type Stripe from "stripe";
import { stripeClient } from "@/modules/payments/stripe-client";
import { supabasePaymentRepository } from "@/modules/payments/repository";
import { handleStripeWebhook } from "@/modules/payments/service";
import { registrationIdForVerifiedGatewayOrder } from "@/modules/notifications/lookup";
import { notifyAutoSend } from "@/modules/notifications/service";

export async function POST(request: Request) {
  const stripe = stripeClient();
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  const signature = request.headers.get("stripe-signature");
  if (!stripe || !webhookSecret) return Response.json({ error: "not_configured" }, { status: 404 });
  if (!signature) return Response.json({ error: "invalid_signature" }, { status: 400 });

  const raw = await request.text();
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(raw, signature, webhookSecret);
  } catch {
    return Response.json({ error: "invalid_signature" }, { status: 400 });
  }

  try {
    const outcome = await handleStripeWebhook(event, supabasePaymentRepository);
    if ((event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded")
      && (outcome === "processed" || outcome === "duplicate")) {
      const session = event.data.object as Stripe.Checkout.Session;
      const registrationId = await registrationIdForVerifiedGatewayOrder(session.id);
      if (registrationId) await notifyAutoSend("payment_verified", registrationId);
    }
    return Response.json({ ok: true, outcome });
  } catch {
    return Response.json({ error: "retry" }, { status: 500 });
  }
}
