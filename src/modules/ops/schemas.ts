import { z } from "zod";
import { clean } from "@/modules/registration/schemas";
import { AUTO_SEND_TRIGGERS, isCustomNotificationKey, TEMPLATE_KEYS } from "@/modules/notifications/templates";

const txt = (max: number) => z.string().optional().transform((v) => clean(v ?? "")).pipe(z.string().max(max, "Too long"));
const long = (max: number) => z.string().optional().transform((v) => (v ?? "").replace(/\r/g, "").trim()).pipe(z.string().max(max, "Too long"));

export const certificateTemplateSchema = z.object({
  organizer: txt(120), signatory_name: txt(80), signatory_title: txt(80), heading: txt(60), body_text: txt(80),
  // pdf-lib embeds PNG signatures; the upload folder/name format is enforced by isSafeMediaPath elsewhere.
  signature_path: z.string().optional().transform((v) => (v ?? "").trim()).refine((v) => v === "" || /^misc\/[A-Za-z0-9_-]+\.png$/.test(v), "Signature must be a PNG"),
});

export const notificationKeySchema = z.string().refine(
  (key) => (TEMPLATE_KEYS as readonly string[]).includes(key) || isCustomNotificationKey(key),
  "Unknown notification template",
);
const autoTriggers = z.array(z.enum(AUTO_SEND_TRIGGERS)).max(AUTO_SEND_TRIGGERS.length)
  .refine((values) => new Set(values).size === values.length, "Choose each trigger only once").default([]);
const subject = txt(150).pipe(z.string().min(3));
const body = long(4000).pipe(z.string().min(10));

export const notificationTemplateSchema = z.object({
  key: notificationKeySchema,
  label: txt(80),
  subject,
  body,
  auto_triggers: autoTriggers,
}).superRefine((value, context) => {
  if (isCustomNotificationKey(value.key) && value.label.length < 3) {
    context.addIssue({ code: "custom", message: "A custom notification needs a name", path: ["label"] });
  }
});

export const newNotificationTemplateSchema = z.object({
  label: txt(80).pipe(z.string().min(3)),
  subject,
  body,
  auto_triggers: autoTriggers,
});

export const BULK_KEYS = ["event_reminder", "event_day", "post_event_thanks"] as const;
export const bulkSchema = z.object({ key: z.enum(BULK_KEYS), confirm: z.literal("on") });
