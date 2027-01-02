import "server-only";
import Stripe from "stripe";

export const STRIPE_API_VERSION = "2026-12-16.endive";

export function stripeClient(): Stripe | null {
  const secretKey = process.env.STRIPE_SECRET_KEY;
  return secretKey ? new Stripe(secretKey, { apiVersion: STRIPE_API_VERSION }) : null;
}
