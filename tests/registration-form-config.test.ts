import { describe, expect, it } from "vitest";
import {
  DEFAULT_REGISTRATION_FORM,
  parseRegistrationFormConfig,
  registrationFormConfigSchema,
} from "@/modules/registration/form-config";

describe("registration form configuration", () => {
  it("keeps every built-in field and referral code last by default", () => {
    expect(DEFAULT_REGISTRATION_FORM.fields.at(-1)?.key).toBe("referral_code");
    expect(registrationFormConfigSchema.safeParse(DEFAULT_REGISTRATION_FORM).success).toBe(true);
  });

  it("accepts custom labels and ordering while keeping referral code last", () => {
    const fields = DEFAULT_REGISTRATION_FORM.fields.map((field) => ({ ...field })).reverse();
    const email = fields.find((field) => field.key === "email")!;
    email.label = "Work email";
    email.hint = "Use your work address";
    fields.push(fields.splice(fields.findIndex((field) => field.key === "referral_code"), 1)[0]);
    const result = registrationFormConfigSchema.safeParse({ fields });

    expect(result.success).toBe(true);
    expect(parseRegistrationFormConfig({ fields }).fields[0]).toMatchObject({ key: "previous_participation" });
    expect(parseRegistrationFormConfig({ fields }).fields.find((field) => field.key === "email")).toMatchObject({
      label: "Work email",
      hint: "Use your work address",
    });
  });

  it("falls back to defaults for incomplete or unsafe stored configuration", () => {
    expect(parseRegistrationFormConfig({ fields: [] })).toEqual(DEFAULT_REGISTRATION_FORM);
    expect(parseRegistrationFormConfig({ fields: [{ key: "custom_html", label: "Injected", hint: "" }] })).toEqual(DEFAULT_REGISTRATION_FORM);
  });

  it("rejects a configuration that moves referral code from the last position", () => {
    const fields = [...DEFAULT_REGISTRATION_FORM.fields];
    fields.unshift(fields.pop()!);

    expect(registrationFormConfigSchema.safeParse({ fields }).success).toBe(false);
  });
});
