import { z } from "zod";
import { rateLimitShared } from "@/lib/rate-limit";
import { stripeConfigured } from "@/lib/env";
import { stripeClient } from "@/modules/payments/stripe-client";
import { supabasePaymentRepository } from "@/modules/payments/repository";
import { startStripeCheckout, type Deps } from "@/modules/payments/service";
import { supabaseRegistrationRepository } from "@/modules/registration/repository";

const requestSchema = z.object({
  reference: z.string().trim().min(3).max(64),
  contact: z.string().trim().min(3).max(254),
  paymentId: z.string().uuid(),
}).strict();

export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "unknown";
  if (!(await rateLimitShared(`stripe-checkout:${ip}`, 10, 10 * 60_000))) {
    return Response.json({ error: "rate_limited" }, { status: 429 });
  }
  if (!stripeConfigured()) return Response.json({ error: "not_configured" }, { status: 503 });
  const stripe = stripeClient();
  if (!stripe) return Response.json({ error: "not_configured" }, { status: 503 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "invalid_input" }, { status: 400 });
  }
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) return Response.json({ error: "invalid_input" }, { status: 400 });

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  if (!siteUrl) return Response.json({ error: "not_configured" }, { status: 503 });
  let returnUrl: string;
  try {
    returnUrl = `${new URL("/registration-status", siteUrl).toString()}?session_id={CHECKOUT_SESSION_ID}`;
  } catch {
    return Response.json({ error: "not_configured" }, { status: 503 });
  }
  const deps: Deps = {
    reg: supabaseRegistrationRepository,
    pay: supabasePaymentRepository,
    razorpay: null,
    stripe: true,
  };

  try {
    const result = await startStripeCheckout(parsed.data, parsed.data.paymentId, deps, stripe, returnUrl);
    if (!result.ok) {
      const status = result.error === "unauthorized" ? 401
        : result.error === "invalid_input" ? 400
          : result.error === "payment_in_progress" || result.error === "invalid_payment" || result.error === "method_unavailable" ? 409
            : 503;
      return Response.json({ error: result.error }, { status });
    }
    return Response.json({ client_secret: result.clientSecret });
  } catch (error) {
    console.error("Stripe Checkout Session creation failed", {
      errorName: error instanceof Error ? error.name : "unknown",
      code: typeof error === "object" && error !== null && "code" in error && typeof error.code === "string" ? error.code : undefined,
    });
    return Response.json({ error: "unavailable" }, { status: 503 });
  }
}
