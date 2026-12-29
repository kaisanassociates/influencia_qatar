import { z } from "zod";

import { CATEGORIES } from "./categories";
import type { RegistrationFormConfig } from "./form-config";
export { CATEGORIES };

const categoryValues = CATEGORIES.map((c) => c.value) as [string, ...string[]];

/** Strip control characters and collapse whitespace. */
export function clean(s: string): string {
  return s.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
}

/** Normalise to +<digits>. 10-digit Indian mobiles (6–9…) get +91. Returns null if invalid. */
export function normalizePhone(raw: string): string | null {
  const digits = raw.replace(/[^\d+]/g, "");
  if (/^[6-9]\d{9}$/.test(digits)) return `+91${digits}`;
  if (/^0[6-9]\d{9}$/.test(digits)) return `+91${digits.slice(1)}`;
  if (/^\+?91[6-9]\d{9}$/.test(digits)) return `+91${digits.replace(/^\+?91/, "")}`;
  if (/^\+[1-9]\d{9,14}$/.test(digits)) return digits;
  return null;
}

const text = (label: string, max: number, min = 1) =>
  z.string().transform(clean).pipe(z.string().min(min, `${label} is required`).max(max, `${label} is too long`));
const optionalText = (max: number) =>
  z.string().optional().transform((v) => clean(v ?? "")).pipe(z.string().max(max, "Too long"));
const phone = (label: string) =>
  z.string().transform((v) => normalizePhone(v)).refine((v): v is string => v !== null, `Enter a valid ${label}`);

export const registrationSchema = z.object({
  full_name: text("Full name", 120, 2),
  mobile: phone("mobile number"),
  whatsapp: z.string().optional().transform((v) => (v && v.trim() ? normalizePhone(v) : "")).refine((v) => v !== null, "Enter a valid WhatsApp number"),
  email: z.string().transform((v) => v.trim().toLowerCase()).pipe(z.email("Enter a valid email address").max(200)),
  organization: text("Organization / institution", 160),
  designation: text("Designation", 120),
  department: text("Department / industry", 120),
  city: text("City", 80),
  category: z.enum(categoryValues, "Select your category"),
  referral_code: z.string().optional().transform((v) => clean(v ?? "").toUpperCase())
    .pipe(z.string().max(32).regex(/^[A-Z0-9-]*$/, "Enter a valid referral code")),
  previous_participation: z.preprocess((v) => v === "yes" || v === "true" || v === true, z.boolean()),
  consent: z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean().refine((v) => v, "You must accept the privacy policy to register")),
  hp_check_7f3a: optionalText(0).optional(), // honeypot (obscure name so browser autofill never fills it): must stay empty
});

export type RegistrationInput = z.output<typeof registrationSchema>;

export interface RegistrationSubmissionData {
  full_name: string;
  email: string | null;
  mobile: string | null;
  whatsapp: string | null;
  organization: string | null;
  designation: string | null;
  department: string | null;
  city: string | null;
  category: string | null;
  previous_participation: boolean;
  referral_code: string | null;
  custom_answers: Record<string, string | number | string[]>;
  form_snapshot: RegistrationFormConfig["fields"];
}

export type RegistrationSubmissionResult =
  | { success: true; data: RegistrationSubmissionData }
  | { success: false; fieldErrors: Record<string, string[]> };

function isValidDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function parseRegistrationSubmission(raw: Record<string, unknown>, config: RegistrationFormConfig): RegistrationSubmissionResult {
  const normalized: Record<string, string | number | boolean | string[] | null> = {};
  const customAnswers: RegistrationSubmissionData["custom_answers"] = {};
  const fieldErrors: Record<string, string[]> = {};

  if (raw.consent !== "on" && raw.consent !== "true" && raw.consent !== true) {
    fieldErrors.consent = ["You must accept the privacy policy to register"];
  }

  for (const field of config.fields) {
    const rawValue = raw[field.key];
    let value: string | number | boolean | string[] | null | undefined;
    let error: string | null = null;

    if (field.kind === "checkboxes") {
      const choices = Array.isArray(rawValue) ? rawValue : typeof rawValue === "string" ? [rawValue] : [];
      const selected = choices.filter((choice): choice is string => typeof choice === "string").map((choice) => choice.trim()).filter(Boolean);
      if (field.required && selected.length === 0) error = `${field.label} is required`;
      else if (selected.some((choice) => !field.options?.some((option) => option.value === choice))) error = "Choose valid options";
      else if (selected.length > 50) error = "Choose fewer options";
      else value = [...new Set(selected)];
    } else {
      const textValue = typeof rawValue === "string" ? rawValue : "";
      const empty = textValue.trim().length === 0;
      if (empty && field.required) error = `${field.label} is required`;
      else if (empty) value = null;
      else switch (field.kind) {
        case "email": {
          const email = textValue.trim().toLowerCase();
          const parsed = z.email().max(200).safeParse(email);
          if (!parsed.success) error = "Enter a valid email address";
          else value = parsed.data;
          break;
        }
        case "phone": {
          const phone = normalizePhone(textValue);
          if (!phone) error = `Enter a valid ${field.label.toLowerCase()}`;
          else value = phone;
          break;
        }
        case "short_answer": {
          const answer = field.key === "referral_code" ? clean(textValue).toUpperCase() : clean(textValue);
          const max = field.key === "full_name" ? 120 : field.key === "referral_code" ? 32 : 500;
          if (field.key === "full_name" && answer.length < 2) error = "Full name must be at least 2 characters";
          else if (answer.length > max) error = `${field.label} is too long`;
          else if (field.key === "referral_code" && !/^[A-Z0-9-]*$/.test(answer)) error = "Enter a valid referral code";
          else value = answer;
          break;
        }
        case "long_answer": {
          const answer = textValue.replace(/\r/g, "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim();
          if (answer.length > 5000) error = `${field.label} is too long`;
          else value = answer;
          break;
        }
        case "date":
          if (!isValidDate(textValue)) error = "Enter a valid date";
          else value = textValue;
          break;
        case "number": {
          const number = Number(textValue);
          if (!Number.isFinite(number)) error = "Enter a valid number";
          else value = number;
          break;
        }
        case "multiple_choice":
        case "dropdown":
          if (!field.options?.some((option) => option.value === textValue)) error = "Choose a valid option";
          else value = textValue;
          break;
        case "yes_no":
          if (textValue !== "yes" && textValue !== "no") error = "Choose yes or no";
          else value = textValue === "yes";
          break;
      }
    }

    if (error) {
      fieldErrors[field.key] = [error];
      continue;
    }
    if (value === undefined) continue;
    if (["full_name", "email", "mobile", "whatsapp", "organization", "designation", "department", "city", "category", "previous_participation", "referral_code"].includes(field.key)) {
      normalized[field.key] = value;
    } else if (typeof value === "string" || typeof value === "number") {
      customAnswers[field.key] = value;
    } else if (Array.isArray(value) && value.every((item): item is string => typeof item === "string")) {
      customAnswers[field.key] = value;
    }
  }

  if (Object.keys(fieldErrors).length > 0) return { success: false, fieldErrors };
  const fullName = normalized.full_name;
  const email = normalized.email;
  const mobile = normalized.mobile;
  if (typeof fullName !== "string" || (typeof email !== "string" && typeof mobile !== "string")) {
    return { success: false, fieldErrors: { email: ["Enter an email address or mobile number"] } };
  }

  return {
    success: true,
    data: {
      full_name: fullName,
      email: typeof email === "string" ? email : null,
      mobile: typeof mobile === "string" ? mobile : null,
      whatsapp: typeof normalized.whatsapp === "string" ? normalized.whatsapp : null,
      organization: typeof normalized.organization === "string" ? normalized.organization : null,
      designation: typeof normalized.designation === "string" ? normalized.designation : null,
      department: typeof normalized.department === "string" ? normalized.department : null,
      city: typeof normalized.city === "string" ? normalized.city : null,
      category: typeof normalized.category === "string" ? normalized.category : null,
      previous_participation: normalized.previous_participation === true,
      referral_code: typeof normalized.referral_code === "string" ? normalized.referral_code : null,
      custom_answers: customAnswers,
      form_snapshot: config.fields,
    },
  };
}

export const statusLookupSchema = z.object({
  reference: z.string().transform((v) => clean(v).toUpperCase())
    .pipe(z.string().regex(/^(?:[A-Z0-9]{2,8}-[A-Z0-9]{6}|IRGQA27\d{3,})$/)),
  contact: z.string().transform(clean).pipe(z.string().min(5).max(200)),
});
