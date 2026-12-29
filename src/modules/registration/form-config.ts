import { z } from "zod";
import { CATEGORIES } from "./categories";

export const REGISTRATION_QUESTION_TYPES = [
  "short_answer",
  "long_answer",
  "multiple_choice",
  "checkboxes",
  "dropdown",
  "date",
  "number",
] as const;

export type RegistrationQuestionType = (typeof REGISTRATION_QUESTION_TYPES)[number];
export type RegistrationFieldKind = RegistrationQuestionType | "email" | "phone" | "yes_no";

export interface RegistrationOption {
  value: string;
  label: string;
}

export interface RegistrationFormField {
  key: string;
  kind: RegistrationFieldKind;
  label: string;
  hint: string;
  required: boolean;
  options?: RegistrationOption[];
}

export interface RegistrationFormConfig {
  fields: RegistrationFormField[];
}

const BUILTIN_FIELDS: RegistrationFormField[] = [
  { key: "full_name", kind: "short_answer", label: "Full name", hint: "", required: true },
  { key: "email", kind: "email", label: "Email", hint: "", required: true },
  { key: "mobile", kind: "phone", label: "Mobile number", hint: "10-digit Indian number or with country code", required: true },
  { key: "whatsapp", kind: "phone", label: "WhatsApp number", hint: "Leave blank if same as mobile", required: false },
  { key: "organization", kind: "short_answer", label: "Organization / institution", hint: "", required: true },
  { key: "designation", kind: "short_answer", label: "Designation", hint: "", required: true },
  { key: "department", kind: "short_answer", label: "Department / industry", hint: "", required: true },
  { key: "city", kind: "short_answer", label: "City", hint: "", required: true },
  { key: "category", kind: "dropdown", label: "Participant category", hint: "", required: true, options: CATEGORIES.map(({ value, label }) => ({ value, label })) },
  { key: "previous_participation", kind: "yes_no", label: "Attended a previous Influencia?", hint: "", required: false },
  { key: "referral_code", kind: "short_answer", label: "Referral code (optional)", hint: "Enter a code provided by the event team", required: false },
];

export const DEFAULT_REGISTRATION_FORM: RegistrationFormConfig = {
  fields: BUILTIN_FIELDS.map((field) => ({ ...field, ...(field.options ? { options: field.options.map((option) => ({ ...option })) } : {}) })),
};

export const BUILTIN_REGISTRATION_FIELDS = BUILTIN_FIELDS;

const choiceKinds = new Set(["multiple_choice", "checkboxes", "dropdown"]);
const optionSchema = z.object({
  value: z.string().min(1).max(64).regex(/^[a-z0-9][a-z0-9_-]*$/),
  label: z.string().trim().min(1).max(120),
}).strict();

const fieldSchema = z.object({
  key: z.string().min(1).max(48),
  kind: z.enum(["short_answer", "long_answer", "multiple_choice", "checkboxes", "dropdown", "date", "number", "email", "phone", "yes_no"]),
  label: z.string().trim().min(1).max(80),
  hint: z.string().trim().max(160),
  required: z.boolean(),
  options: z.array(optionSchema).max(50).optional(),
}).strict().superRefine((field, ctx) => {
  const choices = choiceKinds.has(field.kind);
  if (choices && (!field.options || field.options.length === 0)) {
    ctx.addIssue({ code: "custom", path: ["options"], message: "Add at least one option." });
  }
  if (!choices && field.options) {
    ctx.addIssue({ code: "custom", path: ["options"], message: "Options are only supported for choice questions." });
  }
  if (field.options) {
    const values = new Set(field.options.map((option) => option.value));
    const labels = new Set(field.options.map((option) => option.label.toLowerCase()));
    if (values.size !== field.options.length || labels.size !== field.options.length) {
      ctx.addIssue({ code: "custom", path: ["options"], message: "Choice options must be unique." });
    }
  }
});

const builtinKinds: Record<string, RegistrationFieldKind> = {
  full_name: "short_answer",
  email: "email",
  mobile: "phone",
  whatsapp: "phone",
  organization: "short_answer",
  designation: "short_answer",
  department: "short_answer",
  city: "short_answer",
  category: "dropdown",
  previous_participation: "yes_no",
  referral_code: "short_answer",
};

export const registrationFormConfigSchema = z.object({
  fields: z.array(fieldSchema).min(1).max(50),
}).strict().superRefine(({ fields }, ctx) => {
  const byKey = new Map<string, RegistrationFormField>();
  fields.forEach((field, index) => {
    if (byKey.has(field.key)) {
      ctx.addIssue({ code: "custom", path: ["fields", index, "key"], message: "Field IDs must be unique." });
    } else {
      byKey.set(field.key, field);
    }
    const builtinKind = builtinKinds[field.key];
    if (builtinKind && field.kind !== builtinKind) {
      ctx.addIssue({ code: "custom", path: ["fields", index, "kind"], message: "Built-in question type cannot be changed." });
    } else if (!builtinKind && !/^custom_[a-f0-9]{8,32}$/.test(field.key)) {
      ctx.addIssue({ code: "custom", path: ["fields", index, "key"], message: "Unknown built-in field." });
    }
  });

  const name = byKey.get("full_name");
  if (!name?.required) {
    ctx.addIssue({ code: "custom", path: ["fields"], message: "Full name must remain required." });
  }
  const contactFields = ["email", "mobile"].map((key) => byKey.get(key)).filter(Boolean);
  if (contactFields.length === 0 || !contactFields.some((field) => field?.required)) {
    ctx.addIssue({ code: "custom", path: ["fields"], message: "Keep at least one required email or mobile field." });
  }
  const referralIndex = fields.findIndex((field) => field.key === "referral_code");
  if (referralIndex !== -1 && referralIndex !== fields.length - 1) {
    ctx.addIssue({ code: "custom", path: ["fields", referralIndex], message: "Referral code must remain last." });
  }
});

export function parseRegistrationFormConfig(value: unknown): RegistrationFormConfig {
  const parsed = registrationFormConfigSchema.safeParse(value);
  return parsed.success ? parsed.data : DEFAULT_REGISTRATION_FORM;
}
