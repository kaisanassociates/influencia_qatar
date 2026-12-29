import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
export async function registrationIdByReference(reference: string): Promise<string | null> {
  const { data } = await createAdminClient().from("registrations").select("id").eq("reference", reference).maybeSingle();
  return data?.id ?? null;
}
export async function registrationIdForPayment(paymentId: string): Promise<string | null> {
  const { data } = await createAdminClient().from("payments").select("registration_id").eq("id", paymentId).maybeSingle();
  return data?.registration_id ?? null;
}
export async function registrationIdForVerifiedGatewayOrder(orderId: string): Promise<string | null> {
  const { data, error } = await createAdminClient().from("payments")
    .select("registration_id,status").eq("gateway_order_id", orderId).maybeSingle();
  if (error) throw new Error(error.message);
  return data?.status === "verified" ? data.registration_id : null;
}
