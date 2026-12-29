import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  AUTO_SEND_TRIGGERS,
  DEFAULTS,
  isCustomNotificationKey,
  renderTemplate,
  TEMPLATE_KEYS,
  TEMPLATE_LABELS,
  textToHtml,
  type AutoSendTrigger,
  type TemplateKey,
  type Vars,
} from "./templates";
import { sendEmail } from "./email";
import { waLink } from "@/modules/events/site-content";

const db = () => createAdminClient();
const siteUrl = () => (process.env.NEXT_PUBLIC_SITE_URL ?? "").replace(/\/$/, "");

interface Ctx { registrationId: string; email: string | null; mobile: string | null; whatsapp: string | null; status: string; vars: Vars }

async function context(registrationId: string, extra: Vars): Promise<Ctx | null> {
  const { data } = await db().from("registrations").select("id,reference,status,participants(full_name,email,mobile,whatsapp),event_editions(title,starts_at,venue_name,venue_city,whatsapp_group_url)").eq("id", registrationId).maybeSingle();
  if (!data) return null;
  const p = data.participants as unknown as { full_name: string; email: string | null; mobile: string | null; whatsapp: string | null };
  const e = data.event_editions as unknown as { title: string; starts_at: string | null; venue_name: string | null; venue_city: string | null; whatsapp_group_url: string | null };
  return {
    registrationId, email: p.email, mobile: p.mobile, whatsapp: p.whatsapp, status: data.status,
    vars: {
      name: p.full_name, reference: data.reference, event_title: e.title,
      event_date: e.starts_at ? new Date(e.starts_at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "long", year: "numeric" }) : "the announced date",
      venue: [e.venue_name, e.venue_city].filter(Boolean).join(", ") || "the announced venue",
      status_url: `${siteUrl()}/registration-status`,
      // The WhatsApp group link is only ever released for confirmed registrations.
      group_link: data.status === "confirmed" && e.whatsapp_group_url ? e.whatsapp_group_url : "(shared with confirmed participants)",
      ...extra,
    },
  };
}

export interface NotificationTemplateRecord {
  key: string;
  label: string;
  subject: string;
  body: string;
  auto_triggers: AutoSendTrigger[];
  isBuiltIn: boolean;
  customized: boolean;
}

export async function getNotificationTemplates(): Promise<NotificationTemplateRecord[]> {
  const { data, error } = await db().from("notification_templates").select("key,label,subject,body,auto_triggers");
  if (error) throw new Error(`notification_templates_unavailable: ${error.message}`);
  const saved = new Map((data ?? []).map((row) => [row.key, row]));
  const builtIns = TEMPLATE_KEYS.map((key) => {
    const row = saved.get(key);
    return {
      key,
      label: TEMPLATE_LABELS[key],
      subject: row?.subject ?? DEFAULTS[key].subject,
      body: row?.body ?? DEFAULTS[key].body,
      auto_triggers: [] as AutoSendTrigger[],
      isBuiltIn: true,
      customized: !!row,
    };
  });
  const custom = (data ?? []).filter((row) => isCustomNotificationKey(row.key)).map((row) => ({
    key: row.key,
    label: row.label ?? "Custom notification",
    subject: row.subject ?? "",
    body: row.body,
    auto_triggers: ((row.auto_triggers ?? []) as string[]).filter((trigger: string): trigger is AutoSendTrigger =>
      (AUTO_SEND_TRIGGERS as readonly string[]).includes(trigger)),
    isBuiltIn: false,
    customized: true,
  }));
  return [...builtIns, ...custom];
}

async function template(key: string) {
  const defaultTemplate = (TEMPLATE_KEYS as readonly string[]).includes(key)
    ? DEFAULTS[key as TemplateKey]
    : null;
  const { data, error } = await db().from("notification_templates").select("subject,body").eq("key", key).maybeSingle();
  if (error) throw new Error(`notification_template_unavailable: ${error.message}`);
  if (!data && !defaultTemplate) throw new Error("notification_template_not_found");
  return data ? { subject: data.subject ?? defaultTemplate?.subject ?? "", body: data.body } : defaultTemplate!;
}

export interface NotifyResult { ok: boolean; error?: string }

/** Sends one email and records it. Never throws: a failed notification must not break registration, payment or approval. */
export async function notify(key: string, registrationId: string, extra: Vars = {}): Promise<NotifyResult> {
  try {
    const ctx = await context(registrationId, extra); if (!ctx) return { ok: false, error: "not_found" };
    if (!ctx.email) return { ok: false, error: "no_email" };
    const r = renderTemplate(await template(key), ctx.vars);
    const res = await sendEmail({ to: ctx.email, subject: r.subject, text: r.text, html: textToHtml(r.text) });
    await db().from("notifications").insert({ registration_id: registrationId, channel: "email", template_key: key, status: res.ok ? "sent" : "failed", error: res.ok ? null : res.error, sent_at: res.ok ? new Date().toISOString() : null });
    return res.ok ? { ok: true } : { ok: false, error: res.error };
  } catch { return { ok: false, error: "unexpected" }; }
}

/** wa.me click-to-chat link carrying the rendered message (no WhatsApp API involved). */
export async function whatsappLink(key: string, registrationId: string, extra: Vars = {}): Promise<string | null> {
  const ctx = await context(registrationId, extra); if (!ctx) return null;
  const phone = ctx.whatsapp || ctx.mobile; if (!phone) return null;
  const number = phone.replace(/\D/g, ""); if (number.length < 10) return null;
  const r = renderTemplate(await template(key), ctx.vars);
  return waLink(number, r.text);
}

export async function logWhatsAppOpened(registrationId: string, key: string) {
  await db().from("notifications").insert({ registration_id: registrationId, channel: "whatsapp_link", template_key: key, status: "sent", sent_at: new Date().toISOString() });
}

/** Sends enabled custom templates after the corresponding registration workflow event. */
export async function notifyAutoSend(trigger: AutoSendTrigger, registrationId: string): Promise<void> {
  if (!(AUTO_SEND_TRIGGERS as readonly string[]).includes(trigger)) {
    throw new Error("invalid_notification_trigger");
  }
  try {
    const { data, error } = await db().from("notification_templates").select("key")
      .contains("auto_triggers", [trigger]);
    if (error) {
      console.error("Automatic notification lookup failed", { trigger, error: error.message });
      return;
    }
    for (const row of data ?? []) {
      if (!isCustomNotificationKey(row.key)) continue;
      const { error: claimError } = await db().from("notification_auto_dispatches").insert({
        registration_id: registrationId,
        template_key: row.key,
        trigger,
      });
      if (claimError?.code === "23505") continue;
      if (claimError) {
        console.error("Automatic notification claim failed", { trigger, key: row.key, error: claimError.message });
        continue;
      }
      const result = await notify(row.key, registrationId);
      const { error: updateError } = await db().from("notification_auto_dispatches")
        .update({ status: result.ok ? "sent" : "failed", completed_at: new Date().toISOString() })
        .eq("registration_id", registrationId).eq("template_key", row.key).eq("trigger", trigger);
      if (!result.ok) console.error("Automatic notification failed", { trigger, key: row.key, error: result.error });
      if (updateError) console.error("Automatic notification status update failed", { trigger, key: row.key, error: updateError.message });
    }
  } catch (error) {
    console.error("Automatic notification dispatch failed", {
      trigger,
      error: error instanceof Error ? error.message : "unexpected",
    });
  }
}
