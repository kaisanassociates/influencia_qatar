"use server";
import { headers } from "next/headers";
import { rateLimitShared } from "@/lib/rate-limit";
import { getActiveEdition, getEditionByCode } from "@/modules/events/active-edition";
import { supabaseRegistrationRepository as repo } from "./repository";
import { notify, notifyAutoSend } from "@/modules/notifications/service";
import { registrationIdByReference } from "@/modules/notifications/lookup";
import { lookupStatus, registerParticipant, type RegisterResult, type StatusResult } from "./service";
import { registrationLimitKeys } from "./limits";
import { getRegistrationFormConfig } from "@/modules/content/queries";

async function clientIp() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}
async function clientKey(scope: string) { return `${scope}:${await clientIp()}`; }

export type RegisterState = RegisterResult | null;

export async function submitRegistration(_prev: RegisterState, formData: FormData): Promise<RegisterState> {
  const raw: Record<string, unknown> = Object.fromEntries(formData.entries());
  // Two limits: a generous per-network ceiling and a strict per-person one, keyed by the contact they submit.
  const keys = registrationLimitKeys(await clientIp(), raw.email || raw.mobile);
  if (!(await rateLimitShared(keys.network, 30, 10 * 60_000)) || !(await rateLimitShared(keys.person, 5, 10 * 60_000))) return { ok: false, code: "rate_limited" };
  // Honeypot: bots fill the hidden field. Never claim success (a real person whose browser autofilled it must not think they registered).
  if (typeof raw.hp_check_7f3a === "string" && raw.hp_check_7f3a.length > 0) return { ok: false, code: "validation" };
  let stage = "form_setup";
  try {
    const editionCode = typeof raw.editionCode === "string" ? raw.editionCode : "";
    const formConfig = await getRegistrationFormConfig(editionCode || undefined);
    for (const field of formConfig.fields) {
      if (field.kind === "checkboxes") raw[field.key] = formData.getAll(field.key).filter((value): value is string => typeof value === "string");
    }
    stage = "edition_lookup";
    const edition = editionCode ? await getEditionByCode(editionCode) : await getActiveEdition();
    if (!edition) return { ok: false, code: "edition_not_found" };
    stage = "registration";
    const result = await registerParticipant(edition.code, raw, repo, new Date(), formConfig);
    if (result.ok) {
      stage = "registration_followup";
      const id = await registrationIdByReference(result.reference);
      if (id) {
        await notify("registration_ack", id);
        await notifyAutoSend("registration_created", id);
      }
    }
    return result;
  } catch (error) {
    const code = typeof error === "object" && error !== null && "code" in error && typeof error.code === "string"
      ? error.code
      : undefined;
    const errorName = error instanceof Error ? error.name : "unknown";
    console.error("Registration submission failed", { stage, code, errorName });
    return { ok: false, code: "unavailable" }; // e.g. Supabase not configured; never leak details
  }
}

export type StatusState = StatusResult | { error: "rate_limited" | "unavailable" } | null;

export async function checkStatus(_prev: StatusState, formData: FormData): Promise<StatusState> {
  if (!(await rateLimitShared(await clientKey("status"), 10, 10 * 60_000))) return { error: "rate_limited" };
  try {
    return await lookupStatus(Object.fromEntries(formData.entries()), repo);
  } catch {
    return { error: "unavailable" };
  }
}
