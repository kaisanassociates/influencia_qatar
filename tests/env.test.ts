import { afterEach, describe, expect, it } from "vitest";
import { publicEnv, razorpayConfigured, stripeConfigured } from "@/lib/env";

const saved = { ...process.env };
afterEach(() => { process.env = { ...saved }; });

describe("env", () => {
  it("rejects missing public vars", () => {
    delete process.env.NEXT_PUBLIC_SITE_URL;
    expect(() => publicEnv()).toThrow();
  });
  it("razorpay is optional", () => {
    delete process.env.RAZORPAY_KEY_ID;
    expect(razorpayConfigured()).toBe(false);
  });
  it("Stripe is optional and requires all three matching integration keys", () => {
    delete process.env.STRIPE_SECRET_KEY;
    delete process.env.STRIPE_WEBHOOK_SECRET;
    delete process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;
    expect(stripeConfigured()).toBe(false);
    process.env.STRIPE_SECRET_KEY = "sk_test_x";
    process.env.STRIPE_WEBHOOK_SECRET = "whsec_x";
    expect(stripeConfigured()).toBe(false);
    process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY = "pk_test_x";
    expect(stripeConfigured()).toBe(true);
  });
});
