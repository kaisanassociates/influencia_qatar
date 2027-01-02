# Stripe Embedded Checkout

## Values to Replace

Copy `.env.example` to `.env.local` for local development, and set the matching variables in the production host before enabling Stripe. Never commit secret keys.

**Files containing setup placeholders:**
- [.env.example](.env.example)
- [src/app/api/create-checkout-session/route.ts](src/app/api/create-checkout-session/route.ts)

| Field | Current Value | What to Set |
|-------|---------------|-------------|
| `NEXT_PUBLIC_SITE_URL` | `http://localhost:3000` in the template | The canonical HTTPS URL of the deployed site. Stripe returns to `/registration-status` with the Checkout Session ID. |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | Blank in the template | The publishable key from the matching Stripe test or live account. |
| `STRIPE_SECRET_KEY` | Blank in the template | The server-only secret key from that same Stripe account and mode. Never expose it in browser code. |
| `STRIPE_WEBHOOK_SECRET` | Blank in the template | The signing secret for the webhook endpoint configured below. Use the test listener secret locally and the endpoint's secret in production. |

There is no fixed Stripe Price ID placeholder: Checkout uses `price_data` built server-side from the verified payment record, so advances and referral discounts are charged correctly.

## Configured Parameters

**Files containing these parameters:**
- [src/modules/payments/service.ts](src/modules/payments/service.ts)
- [src/modules/payments/stripe-client.ts](src/modules/payments/stripe-client.ts)
- [src/app/api/create-checkout-session/route.ts](src/app/api/create-checkout-session/route.ts)

| Parameter | Value |
|-----------|-------|
| `ui_mode` | `form` |
| `mode` | `payment` (one-time registration balance) |
| `billing_address_collection` | `auto` |
| `phone_number_collection.enabled` | `false` |
| `automatic_tax.enabled` | `false` |
| `submit_type` | `auto` |
| `integration_identifier` | `custom_embedded_web_0001` |
| `return_url` | `${NEXT_PUBLIC_SITE_URL}/registration-status?session_id={CHECKOUT_SESSION_ID}` |
| `line_items` | One item priced from the server-verified payment amount and currency |
| `payment_method_collection` | Omitted; this payment-mode checkout uses the one-time payment flow. |
| Stripe API version | `2026-12-16.endive` |

## Setup and Next Steps

1. Install dependencies with `npm install` (the Stripe server SDK is in `package.json`).
2. Add the environment values above. Do not enable Stripe until the secret, publishable, and webhook keys are configured for the same Stripe mode.
3. Apply [migration 0034](supabase/migrations/0034_stripe_checkout.sql). It adds Stripe as a disabled payment method for existing editions; new editions inherit it disabled.
4. In Admin → Payment settings, choose the edition, enable **Stripe (card and wallet payments)**, and set its currency and fee. The participant checkout uses the payment amount captured by the existing registration ledger.
5. Add a Stripe webhook endpoint at `https://<your-site>/api/webhooks/stripe` for `checkout.session.completed` and `checkout.session.async_payment_succeeded`. Set its signing secret as `STRIPE_WEBHOOK_SECRET`. For local testing, forward events with `stripe listen --forward-to localhost:3000/api/webhooks/stripe`.
6. Test with Stripe test-mode credentials and card `4242 4242 4242 4242`, any future expiry date, and any CVC. Confirm that the webhook marks the existing registration payment verified before switching to live keys.

## Project Structure

- `src/app/api/create-checkout-session/route.ts` validates registration credentials and returns a JSON Checkout Session client secret.
- `src/app/api/webhooks/stripe/route.ts` verifies Stripe signatures and applies paid sessions to the existing payment ledger.
- `src/components/public/registration/StripeCheckoutForm.tsx` loads Stripe.js from Stripe's hosted Dahlia URL and mounts the embedded form.
- `src/modules/payments/stripe-client.ts` creates the server-only Stripe SDK client at API version `2026-12-16.endive`.
- `supabase/migrations/0034_stripe_checkout.sql` adds the disabled Stripe method and per-edition settings.

## Flow and Remaining Product Work

The participant selects Stripe from the existing payment options. The server authenticates their registration ID and contact, reads the pending payment record, and creates an embedded one-time Checkout Session for that exact amount. Stripe returns the participant to Registration Status; a signed webhook verifies payment and updates the existing ledger. The browser never supplies the charge amount.

Stripe refunds are not yet sent to Stripe by the existing admin refund workflow. Add provider-side refund handling and reconciliation before using admin refunds for Stripe payments. Test mode, webhook delivery, and the production domain/keys must be confirmed before going live.

Resources: [Stripe Support](https://support.stripe.com) · [Stripe docs and MCP](https://docs.stripe.com/mcp)
