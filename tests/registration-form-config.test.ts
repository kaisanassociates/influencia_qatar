import { describe, expect, it } from "vitest";
import {
  DEFAULT_REGISTRATION_FORM,
  parseRegistrationFormConfig,
  registrationFormConfigSchema,
  type RegistrationFormConfig,
  type RegistrationFormField,
} from "@/modules/registration/form-config";
import { parseRegistrationSubmission } from "@/modules/registration/schemas";
import { checkRegistrationImage, isSafeRegistrationImagePath, REGISTRATION_IMAGE_MAX_BYTES, validateRegistrationImage } from "@/modules/registration/image-upload";
import { PHONE_COUNTRIES } from "@/modules/registration/phone-countries";

const cloneFields = () => DEFAULT_REGISTRATION_FORM.fields.map((field) => ({
  ...field,
  ...(field.options ? { options: field.options.map((option) => ({ ...option })) } : {}),
}));

describe("registration form configuration", () => {
  it("provides editable built-in fields without referral codes", () => {
    expect(DEFAULT_REGISTRATION_FORM.fields.some((field) => field.key === "referral_code")).toBe(false);
    expect(registrationFormConfigSchema.safeParse(DEFAULT_REGISTRATION_FORM).success).toBe(true);
  });

  it("defaults to India and supports an edition-specific country calling-code default", () => {
    expect(parseRegistrationFormConfig({ fields: cloneFields() }).default_phone_country).toBe("IN");
    expect(registrationFormConfigSchema.safeParse({ fields: cloneFields(), default_phone_country: "AE" }).success).toBe(true);
    expect(registrationFormConfigSchema.safeParse({ fields: cloneFields(), default_phone_country: "XX" }).success).toBe(false);
    expect(PHONE_COUNTRIES.find(({ country }) => country === "AE")).toMatchObject({
      name: "United Arab Emirates",
      callingCode: "+971",
    });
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

  it("supports optional and required image upload questions with safe storage paths", () => {
    const config: RegistrationFormConfig = {
      fields: [
        { key: "full_name", kind: "short_answer", label: "Full name", hint: "", required: true },
        { key: "email", kind: "email", label: "Email", hint: "", required: true },
        { key: "custom_12345678", kind: "image_upload", label: "Upload a photo", hint: "", required: true },
      ],
    };
    const submission = { full_name: "A Participant", email: "person@example.com", consent: "on", custom_12345678: "INF4/123e4567-e89b-12d3-a456-426614174000.png" };
    expect(registrationFormConfigSchema.safeParse(config).success).toBe(true);
    expect(parseRegistrationSubmission(submission, config)).toMatchObject({
      success: true, data: { custom_answers: { custom_12345678: submission.custom_12345678 } },
    });
    expect(parseRegistrationSubmission({ ...submission, custom_12345678: "../private/image.png" }, config))
      .toMatchObject({ success: false, fieldErrors: { custom_12345678: ["Upload a valid image"] } });
    expect(isSafeRegistrationImagePath(submission.custom_12345678, "INF4")).toBe(true);
    expect(isSafeRegistrationImagePath(submission.custom_12345678, "INF3")).toBe(false);
  });

  it("accepts optional sample images only on image upload questions with safe media paths", () => {
    const sample: RegistrationFormField = {
      key: "custom_12345678",
      kind: "image_upload",
      label: "Upload a photo",
      hint: "",
      required: false,
      sample_image: "registration-samples/123e4567-e89b-12d3-a456-426614174000.jpg",
    };
    expect(registrationFormConfigSchema.safeParse({ fields: [...cloneFields(), sample] }).success).toBe(true);
    expect(registrationFormConfigSchema.safeParse({
      fields: [...cloneFields(), { ...sample, sample_image: "misc/example.jpg" }],
    }).success).toBe(false);
    expect(registrationFormConfigSchema.safeParse({
      fields: [...cloneFields(), { ...sample, kind: "short_answer" }],
    }).success).toBe(false);
  });

  it("checks image MIME and size and validates uploaded file signatures", () => {
    expect(checkRegistrationImage("image/png", REGISTRATION_IMAGE_MAX_BYTES)).toMatchObject({ ok: true, ext: "png" });
    expect(checkRegistrationImage("image/gif", 100)).toMatchObject({ ok: false, reason: "type" });
    expect(checkRegistrationImage("image/jpeg", REGISTRATION_IMAGE_MAX_BYTES + 1)).toMatchObject({ ok: false, reason: "size" });
    expect(validateRegistrationImage(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])))
      .toMatchObject({ ok: true, mime: "image/png", ext: "png" });
    expect(validateRegistrationImage(new TextEncoder().encode("<svg></svg>"))).toMatchObject({ ok: false, reason: "type" });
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
