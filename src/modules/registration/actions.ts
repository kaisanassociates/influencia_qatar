"use server";
import crypto from "node:crypto";
import { headers } from "next/headers";
import { rateLimitShared } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { getActiveEdition, getEditionByCode } from "@/modules/events/active-edition";
import { supabaseRegistrationRepository as repo } from "./repository";
import { notify, notifyAutoSend } from "@/modules/notifications/service";
import { registrationIdByReference } from "@/modules/notifications/lookup";
import { lookupStatus, registerParticipant, type RegisterResult, type StatusResult } from "./service";
import { registrationLimitKeys } from "./limits";
import { checkRegistrationImage, isSafeRegistrationImagePath, REGISTRATION_IMAGE_BUCKET, validateRegistrationImage } from "./image-upload";
import { getRegistrationFormConfig } from "@/modules/content/queries";

async function clientIp() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}
async function clientKey(scope: string) { return `${scope}:${await clientIp()}`; }

export type RegisterState = RegisterResult | null;

export type RegistrationImageUploadTicket =
  | { ok: true; path: string; token: string }
  | { ok: false; error: "type" | "size" | "empty" | "rate_limited" | "unavailable" };

export async function requestRegistrationImageUpload(editionCode: string, fieldKey: string, mime: string, size: number): Promise<RegistrationImageUploadTicket> {
  let stage = "rate_limit";
  try {
    if (!(await rateLimitShared(`registration-image-upload:${await clientIp()}`, 20, 10 * 60_000))) {
      return { ok: false, error: "rate_limited" };
    }
    stage = "file_validation";
    const type = checkRegistrationImage(mime, size);
    if (!type.ok) return { ok: false, error: type.reason };
    stage = "edition_lookup";
    const edition = await getEditionByCode(editionCode);
    if (!edition) {
      console.error("Registration image upload ticket unavailable", { stage, reason: "edition_not_found" });
      return { ok: false, error: "unavailable" };
    }
    stage = "form_config";
    const config = await getRegistrationFormConfig(edition.code);
    if (!config.fields.some((field) => field.key === fieldKey && field.kind === "image_upload")) {
      console.error("Registration image upload ticket unavailable", { stage, reason: "field_not_configured" });
      return { ok: false, error: "unavailable" };
    }
    const path = `${edition.code}/${crypto.randomUUID()}.${type.ext}`;
    stage = "signed_upload_url";
    const { data, error } = await createAdminClient().storage.from(REGISTRATION_IMAGE_BUCKET).createSignedUploadUrl(path);
    if (error || !data) {
      console.error("Registration image upload ticket failed", {
        stage,
        errorName: error instanceof Error ? error.name : "missing_data",
        errorCode: error && "code" in error && typeof error.code === "string" ? error.code : undefined,
        statusCode: error && "statusCode" in error && typeof error.statusCode === "string" ? error.statusCode : undefined,
      });
      return { ok: false, error: "unavailable" };
    }
    return { ok: true, path, token: data.token };
  } catch (error) {
    console.error("Registration image upload ticket failed", {
      stage,
      errorName: error instanceof Error ? error.name : "unknown",
      errorCode: typeof error === "object" && error !== null && "code" in error && typeof error.code === "string" ? error.code : undefined,
    });
    return { ok: false, error: "unavailable" };
  }
}

export async function submitRegistration(_prev: RegisterState, formData: FormData): Promise<RegisterState> {
  const raw: Record<string, unknown> = Object.fromEntries(formData.entries());
  // Two limits: a generous per-network ceiling and a strict per-person one, keyed by the contact they submit.
  const keys = registrationLimitKeys(await clientIp(), raw.email || raw.mobile);
  if (!(await rateLimitShared(keys.network, 30, 10 * 60_000)) || !(await rateLimitShared(keys.person, 5, 10 * 60_000))) return { ok: false, code: "rate_limited" };
  // Honeypot: bots fill the hidden field. Never claim success (a real person whose browser autofilled it must not think they registered).
  if (typeof raw.hp_check_7f3a === "string" && raw.hp_check_7f3a.length > 0) return { ok: false, code: "validation" };
  let stage = "form_setup";
  let registrationSaved = false;
  const imagePaths: string[] = [];
  try {
    const editionCode = typeof raw.editionCode === "string" ? raw.editionCode : "";
    const formConfig = await getRegistrationFormConfig(editionCode || undefined);
    stage = "edition_lookup";
    const edition = editionCode ? await getEditionByCode(editionCode) : await getActiveEdition();
    if (!edition) return { ok: false, code: "edition_not_found" };
    for (const field of formConfig.fields) {
      if (field.kind === "checkboxes") raw[field.key] = formData.getAll(field.key).filter((value): value is string => typeof value === "string");
      if (field.kind === "image_upload") {
        const file = formData.get(field.key);
        if (file instanceof File && file.size === 0) raw[field.key] = "";
        const path = raw[field.key];
        if (typeof path !== "string" || path === "") continue;
        if (!isSafeRegistrationImagePath(path, edition.code)) {
          return { ok: false, code: "validation", fieldErrors: { [field.key]: ["Upload a valid JPG, PNG or WebP image (maximum 5 MB)."] } };
        }
        imagePaths.push(path);
        const { data, error } = await createAdminClient().storage.from(REGISTRATION_IMAGE_BUCKET).download(path);
        if (error || !data) throw new Error("registration_image_download_failed");
        const checked = validateRegistrationImage(new Uint8Array(await data.arrayBuffer()));
        if (!checked.ok || !path.endsWith(`.${checked.ext}`)) {
          return { ok: false, code: "validation", fieldErrors: { [field.key]: ["Upload a valid JPG, PNG or WebP image (maximum 5 MB)."] } };
        }
      }
    }
    stage = "registration";
    const result = await registerParticipant(edition.code, raw, repo, new Date(), formConfig);
    if (result.ok) {
      registrationSaved = true;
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
  } finally {
    if (!registrationSaved && imagePaths.length) {
      try {
        const { error } = await createAdminClient().storage.from(REGISTRATION_IMAGE_BUCKET).remove(imagePaths);
        if (error) console.error("Registration image cleanup failed", { code: error.name });
      } catch (cleanupError) {
        console.error("Registration image cleanup failed", { errorName: cleanupError instanceof Error ? cleanupError.name : "unknown" });
      }
    }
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
