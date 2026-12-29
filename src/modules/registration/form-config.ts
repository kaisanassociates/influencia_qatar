import { z } from "zod";

export const REGISTRATION_FORM_KEYS = [
  "full_name",
  "email",
  "mobile",
  "whatsapp",
  "organization",
  "designation",
  "department",
  "city",
  "category",
  "previous_participation",
  "referral_code",
] as const;

export type RegistrationFormFieldKey = (typeof REGISTRATION_FORM_KEYS)[number];

export interface RegistrationFormField {
  key: RegistrationFormFieldKey;
  label: string;
  hint: string;
}

export interface RegistrationFormConfig {
  fields: RegistrationFormField[];
}

export const DEFAULT_REGISTRATION_FORM: RegistrationFormConfig = {
  fields: [
    { key: "full_name", label: "Full name", hint: "" },
    { key: "email", label: "Email", hint: "" },
    { key: "mobile", label: "Mobile number", hint: "10-digit Indian number or with country code" },
    { key: "whatsapp", label: "WhatsApp number", hint: "Leave blank if same as mobile" },
    { key: "organization", label: "Organization / institution", hint: "" },
    { key: "designation", label: "Designation", hint: "" },
    { key: "department", label: "Department / industry", hint: "" },
    { key: "city", label: "City", hint: "" },
    { key: "category", label: "Participant category", hint: "" },
    { key: "previous_participation", label: "Attended a previous Influencia?", hint: "" },
    { key: "referral_code", label: "Referral code (optional)", hint: "Enter a code provided by the event team" },
  ],
};

const fieldSchema = z.object({
  key: z.enum(REGISTRATION_FORM_KEYS),
  label: z.string().trim().min(1).max(80),
  hint: z.string().trim().max(160),
}).strict();

export const registrationFormConfigSchema = z.object({
  fields: z.array(fieldSchema).length(REGISTRATION_FORM_KEYS.length),
}).strict().superRefine(({ fields }, ctx) => {
  const keys = new Set(fields.map((field) => field.key));
  if (keys.size !== REGISTRATION_FORM_KEYS.length) {
    ctx.addIssue({ code: "custom", path: ["fields"], message: "Every registration field must appear exactly once." });
  }
  if (fields[fields.length - 1]?.key !== "referral_code") {
    ctx.addIssue({ code: "custom", path: ["fields"], message: "Referral code must remain the final registration field." });
  }
});

export function parseRegistrationFormConfig(value: unknown): RegistrationFormConfig {
  const parsed = registrationFormConfigSchema.safeParse(value);
  return parsed.success ? parsed.data : DEFAULT_REGISTRATION_FORM;
}
