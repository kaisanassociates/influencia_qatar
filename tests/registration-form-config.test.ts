import { describe, expect, it } from "vitest";
import {
  DEFAULT_REGISTRATION_FORM,
  parseRegistrationFormConfig,
  registrationFormConfigSchema,
  type RegistrationFormConfig,
  type RegistrationFormField,
} from "@/modules/registration/form-config";
import { parseRegistrationSubmission } from "@/modules/registration/schemas";

const cloneFields = () => DEFAULT_REGISTRATION_FORM.fields.map((field) => ({
  ...field,
  ...(field.options ? { options: field.options.map((option) => ({ ...option })) } : {}),
}));

describe("registration form configuration", () => {
  it("provides editable built-in fields without referral codes", () => {
    expect(DEFAULT_REGISTRATION_FORM.fields.some((field) => field.key === "referral_code")).toBe(false);
    expect(registrationFormConfigSchema.safeParse(DEFAULT_REGISTRATION_FORM).success).toBe(true);
  });

  it("allows custom questions and editable category choices", () => {
    const fields = cloneFields();
    const category = fields.find((field) => field.key === "category")!;
    category.options = [...(category.options ?? []), { value: "founder", label: "Founder" }];
    const question: RegistrationFormField = {
      key: "custom_1234567890abcdef",
      kind: "checkboxes",
      label: "Areas of interest",
      hint: "",
      required: true,
      options: [{ value: "growth", label: "Growth" }, { value: "funding", label: "Funding" }],
    };
    fields.push(question);

    expect(registrationFormConfigSchema.safeParse({ fields }).success).toBe(true);
    expect(parseRegistrationFormConfig({ fields }).fields.some((field) => field.key === question.key)).toBe(true);
  });

  it("allows removing optional built-ins while retaining a required contact", () => {
    const fields = cloneFields().filter((field) => !["mobile", "category", "city"].includes(field.key));

    expect(registrationFormConfigSchema.safeParse({ fields }).success).toBe(true);
  });

  it("rejects removing the name or every required contact", () => {
    const noName = cloneFields().filter((field) => field.key !== "full_name");
    const noContacts = cloneFields().filter((field) => field.key !== "email" && field.key !== "mobile");
    const optionalContacts = cloneFields().map((field) => field.key === "email" || field.key === "mobile" ? { ...field, required: false } : field);

    expect(registrationFormConfigSchema.safeParse({ fields: noName }).success).toBe(false);
    expect(registrationFormConfigSchema.safeParse({ fields: noContacts }).success).toBe(false);
    expect(registrationFormConfigSchema.safeParse({ fields: optionalContacts }).success).toBe(false);
  });

  it("strips a legacy referral question and rejects invalid choices", () => {
    const fields = [...cloneFields(), { key: "referral_code", kind: "short_answer", label: "Referral code", hint: "", required: false }];
    expect(parseRegistrationFormConfig({ fields }).fields.some((field) => field.key === "referral_code")).toBe(false);
    expect(registrationFormConfigSchema.safeParse({ fields }).success).toBe(false);

    const noOptions = cloneFields();
    noOptions.find((item) => item.key === "category")!.options = [];
    expect(registrationFormConfigSchema.safeParse({ fields: noOptions }).success).toBe(false);
  });

  it("falls back to defaults for incomplete or unsafe stored configuration", () => {
    expect(parseRegistrationFormConfig({ fields: [] })).toEqual(DEFAULT_REGISTRATION_FORM);
    expect(parseRegistrationFormConfig({ fields: [{ key: "custom_html", label: "Injected", hint: "" }] })).toEqual(DEFAULT_REGISTRATION_FORM);
  });

  it("validates consent and parses configurable choice, date, and number answers", () => {
    const config: RegistrationFormConfig = {
      fields: [
        { key: "full_name", kind: "short_answer", label: "Full name", hint: "", required: true },
        { key: "email", kind: "email", label: "Email", hint: "", required: true },
        { key: "custom_12345678", kind: "checkboxes", label: "Interests", hint: "", required: true, options: [{ value: "growth", label: "Growth" }, { value: "research", label: "Research" }] },
        { key: "custom_abcdef12", kind: "date", label: "Date", hint: "", required: false },
        { key: "custom_87654321", kind: "number", label: "Years", hint: "", required: false },
      ],
    };

    expect(parseRegistrationSubmission({ full_name: "A Participant", email: "person@example.com", "custom_12345678": ["growth"] }, config))
      .toMatchObject({ success: false, fieldErrors: { consent: ["You must accept the privacy policy to register"] } });

    expect(parseRegistrationSubmission({
      full_name: "A Participant",
      email: "person@example.com",
      consent: "on",
      "custom_12345678": ["growth", "research"],
      "custom_abcdef12": "2026-06-12",
      "custom_87654321": "4",
    }, config)).toMatchObject({
      success: true,
      data: { custom_answers: { "custom_12345678": ["growth", "research"], "custom_abcdef12": "2026-06-12", "custom_87654321": 4 } },
    });

    expect(parseRegistrationSubmission({
      full_name: "A Participant",
      email: "person@example.com",
      consent: "on",
      "custom_12345678": ["invalid"],
    }, config)).toMatchObject({ success: false, fieldErrors: { "custom_12345678": ["Choose valid options"] } });
  });
});
