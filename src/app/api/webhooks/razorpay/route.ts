import { NextResponse } from "next/server";
import { razorpayConfigured } from "@/lib/env";
import { supabasePaymentRepository } from "@/modules/payments/repository";
import { handleRazorpayWebhook } from "@/modules/payments/service";
import { registrationIdForVerifiedGatewayOrder } from "@/modules/notifications/lookup";
import { notifyAutoSend } from "@/modules/notifications/service";

export async function POST(req: Request) {
  if (!razorpayConfigured()) return NextResponse.json({ error: "not_configured" }, { status: 404 });
  const raw = await req.text(); // raw body is required for signature verification
  const e = process.env;
  try {
    const outcome = await handleRazorpayWebhook(
      raw, req.headers.get("x-razorpay-signature") ?? "", req.headers.get("x-razorpay-event-id") ?? "",
      { pay: supabasePaymentRepository, razorpay: { keyId: e.RAZORPAY_KEY_ID!, keySecret: e.RAZORPAY_KEY_SECRET!, webhookSecret: e.RAZORPAY_WEBHOOK_SECRET! } },
    );
    if (outcome === "invalid_signature") return NextResponse.json({ error: "invalid_signature" }, { status: 400 });
    if (outcome === "processed" || outcome === "duplicate") {
      const payload = JSON.parse(raw) as {
        event?: unknown;
        payload?: { payment?: { entity?: { order_id?: unknown } } };
      };
      const orderId = payload.payload?.payment?.entity?.order_id;
      if ((payload.event === "payment.captured" || payload.event === "order.paid") && typeof orderId === "string") {
        const registrationId = await registrationIdForVerifiedGatewayOrder(orderId);
        if (registrationId) await notifyAutoSend("payment_verified", registrationId);
      }
    }
    return NextResponse.json({ ok: true, outcome });
  } catch {
    return NextResponse.json({ error: "retry" }, { status: 500 }); // non-2xx makes Razorpay retry
  }
}
