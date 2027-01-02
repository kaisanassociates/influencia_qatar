"use client";

import { useState } from "react";
import { btn, btnGhost, Card, field } from "@/components/admin/ui";
import { UploadField } from "@/components/admin/UploadField";
import { saveRegistrationForm } from "@/modules/content/actions";
import { DEFAULT_PHONE_COUNTRY, isPhoneCountryCode, PHONE_COUNTRIES } from "@/modules/registration/phone-countries";
import {
  BUILTIN_REGISTRATION_FIELDS,
  REGISTRATION_QUESTION_TYPES,
  registrationFormConfigSchema,
  type RegistrationFormConfig,
  type RegistrationFormField,
  type RegistrationQuestionType,
} from "@/modules/registration/form-config";

const TYPE_LABELS: Record<RegistrationQuestionType, string> = {
  short_answer: "Short answer",
  long_answer: "Long answer",
  multiple_choice: "Multiple choice",
  checkboxes: "Checkboxes",
  dropdown: "Dropdown",
  date: "Date",
  number: "Number",
  image_upload: "Image upload",
};

const OPTION_KINDS = new Set(["multiple_choice", "checkboxes", "dropdown"]);
const CONTACT_KEYS = new Set(["email", "mobile"]);

function optionValue(label: string) {
  const slug = label.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 32) || "option";
  return `${slug}_${crypto.randomUUID().replace(/-/g, "").slice(0, 8)}`;
}

function copyField(field: RegistrationFormField): RegistrationFormField {
  return { ...field, ...(field.options ? { options: field.options.map((option) => ({ ...option })) } : {}) };
}

export function RegistrationFormEditor({ initialConfig, editionCode }: { initialConfig: RegistrationFormConfig; editionCode?: string }) {
  const [fields, setFields] = useState(() => initialConfig.fields.map(copyField));
  const [defaultPhoneCountry, setDefaultPhoneCountry] = useState(() =>
    isPhoneCountryCode(initialConfig.default_phone_country) ? initialConfig.default_phone_country : DEFAULT_PHONE_COUNTRY);
  const [questionType, setQuestionType] = useState<RegistrationQuestionType>("short_answer");
  const [builtinKey, setBuiltinKey] = useState("");
  const editable = fields;
  const missingBuiltins = BUILTIN_REGISTRATION_FIELDS.filter((item) => !fields.some((current) => current.key === item.key));
  const contactFields = fields.filter((item) => CONTACT_KEYS.has(item.key));
  const validation = registrationFormConfigSchema.safeParse({ fields, default_phone_country: defaultPhoneCountry });

  const updateField = (key: string, patch: Partial<RegistrationFormField>) => {
    setFields((current) => current.map((item) => item.key === key ? { ...item, ...patch } : item));
  };

  const moveField = (key: string, direction: -1 | 1) => {
    setFields((current) => {
      const next = [...current];
      const index = next.findIndex((item) => item.key === key);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= next.length) return current;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const addBuiltin = () => {
    const template = BUILTIN_REGISTRATION_FIELDS.find((item) => item.key === builtinKey);
    if (!template) return;
    const next = copyField(template);
    setFields((current) => [...current, next]);
    setBuiltinKey("");
  };

  const addQuestion = () => {
    const key = `custom_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
    const choice = OPTION_KINDS.has(questionType);
    const next: RegistrationFormField = {
      key,
      kind: questionType,
      label: "New question",
      hint: "",
      required: false,
      ...(choice ? { options: [
        { value: optionValue("Option 1"), label: "Option 1" },
        { value: optionValue("Option 2"), label: "Option 2" },
      ] } : {}),
    };
    setFields((current) => [...current, next]);
  };

  const removeField = (key: string) => {
    if (key === "full_name") return;
    if (CONTACT_KEYS.has(key)) {
      const anotherRequiredContact = fields.some((item) => item.key !== key && CONTACT_KEYS.has(item.key) && item.required);
      if (!anotherRequiredContact) return;
    }
    setFields((current) => current.filter((item) => item.key !== key));
  };

  const addOption = (item: RegistrationFormField) => {
    const options = item.options ?? [];
    updateField(item.key, { options: [...options, { value: optionValue(`Option ${options.length + 1}`), label: `Option ${options.length + 1}` }] });
  };

  const updateOption = (item: RegistrationFormField, index: number, label: string) => {
    const options = [...(item.options ?? [])];
    options[index] = { ...options[index], label };
    updateField(item.key, { options });
  };

  const removeOption = (item: RegistrationFormField, index: number) => {
    const options = [...(item.options ?? [])];
    if (options.length <= 1) return;
    options.splice(index, 1);
    updateField(item.key, { options });
  };

  return (
    <form action={saveRegistrationForm} className="space-y-5">
      {editionCode && <input type="hidden" name="editionCode" value={editionCode} />}
      <input type="hidden" name="config" value={JSON.stringify({ fields, default_phone_country: defaultPhoneCountry })} readOnly />
      <Card title="Phone number country">
        <p className="mb-3 text-sm text-charcoal/70">Choose the country and calling code preselected for phone fields in this edition. Participants can change it on the registration form.</p>
        <label className="block max-w-xl text-sm">Default country
          <select
            aria-label="Default phone country"
            value={defaultPhoneCountry}
            onChange={(event) => {
              if (isPhoneCountryCode(event.target.value)) setDefaultPhoneCountry(event.target.value);
            }}
            className={`${field} mt-1`}
          >
            {PHONE_COUNTRIES.map(({ country, name, callingCode }) =>
              <option key={country} value={country}>{name} ({callingCode})</option>)}
          </select>
        </label>
      </Card>
      <Card title="Add a question">
        <p className="mb-4 text-sm text-charcoal/70">Add a built-in registration field again or create a custom question. Answers are saved with the registration and shown in admin and CSV exports.</p>
        <div className="flex flex-wrap gap-3">
          <label className="min-w-56 flex-1 text-sm">Existing field
            <select value={builtinKey} onChange={(event) => setBuiltinKey(event.target.value)} className={`${field} mt-1`}>
              <option value="">Choose a field to restore…</option>
              {missingBuiltins.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
            </select>
          </label>
          <button type="button" className={`${btnGhost} self-end`} onClick={addBuiltin} disabled={!builtinKey || fields.length >= 50}>Add existing field</button>
          <label className="min-w-56 flex-1 text-sm">New question type
            <select value={questionType} onChange={(event) => setQuestionType(event.target.value as RegistrationQuestionType)} className={`${field} mt-1`}>
              {REGISTRATION_QUESTION_TYPES.map((type) => <option key={type} value={type}>{TYPE_LABELS[type]}</option>)}
            </select>
          </label>
          <button type="button" className={`${btn} self-end`} onClick={addQuestion} disabled={fields.length >= 50}>Add question</button>
        </div>
      </Card>

      <Card title="Questions">
        <div className="space-y-4">
          {editable.map((item, index) => {
            const requiredContact = CONTACT_KEYS.has(item.key) && item.required;
            const otherRequiredContact = contactFields.some((contact) => contact.key !== item.key && contact.required);
            const canRemove = item.key !== "full_name" && (!CONTACT_KEYS.has(item.key) || otherRequiredContact);
            return (
              <fieldset key={item.key} className="space-y-3 rounded-xl border border-charcoal/10 p-4">
                <legend className="px-1 text-sm font-semibold">{TYPE_LABELS[item.kind as RegistrationQuestionType] ?? item.kind.replace(/_/g, " ")}</legend>
                <div className="grid gap-3 md:grid-cols-2">
                  <label className="text-sm">Question / field label
                    <input value={item.label} maxLength={80} required onChange={(event) => updateField(item.key, { label: event.target.value })} className={`${field} mt-1`} />
                  </label>
                  <label className="text-sm">Help text
                    <input value={item.hint} maxLength={160} onChange={(event) => updateField(item.key, { hint: event.target.value })} className={`${field} mt-1`} />
                  </label>
                </div>
                {item.kind === "image_upload" && <UploadField
                  name={`${item.key}_sample_image`}
                  folder="registration-samples"
                  label="Sample image for participants (optional)"
                  initial={item.sample_image}
                  onPathChange={(sample_image) => updateField(item.key, { sample_image: sample_image || undefined })}
                />}
                {OPTION_KINDS.has(item.kind) && <div>
                  <p className="mb-2 text-sm font-medium">Choices</p>
                  <div className="space-y-2">
                    {(item.options ?? []).map((option, optionIndex) => (
                      <div key={option.value} className="flex gap-2">
                        <input
                          aria-label={`Choice ${optionIndex + 1} for ${item.label}`}
                          value={option.label}
                          maxLength={120}
                          required
                          onChange={(event) => updateOption(item, optionIndex, event.target.value)}
                          className={field}
                        />
                        <button type="button" className={btnGhost} onClick={() => removeOption(item, optionIndex)} disabled={(item.options?.length ?? 0) <= 1}>Remove choice</button>
                      </div>
                    ))}
                  </div>
                  <button type="button" className={`${btnGhost} mt-2`} onClick={() => addOption(item)} disabled={(item.options?.length ?? 0) >= 50}>Add choice</button>
                </div>}
                <div className="flex flex-wrap items-center gap-3">
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={item.required}
                      disabled={item.key === "full_name" || (CONTACT_KEYS.has(item.key) && requiredContact && !otherRequiredContact)}
                      onChange={(event) => updateField(item.key, { required: event.target.checked })}
                    />
                    Required
                  </label>
                  <button type="button" className={btnGhost} onClick={() => moveField(item.key, -1)} disabled={index === 0} aria-label={`Move ${item.label} up`}>Move up</button>
                  <button type="button" className={btnGhost} onClick={() => moveField(item.key, 1)} disabled={index === editable.length - 1} aria-label={`Move ${item.label} down`}>Move down</button>
                  <button type="button" className={btnGhost} onClick={() => removeField(item.key)} disabled={!canRemove}>Remove question</button>
                </div>
              </fieldset>
            );
          })}
          {editable.length === 0 && <p className="text-sm text-charcoal/70">Add a field or question to start building the form.</p>}
        </div>
      </Card>
      {!validation.success && <p role="alert" className="rounded-xl bg-crimson/10 p-4 text-sm text-crimson">{[...new Set(validation.error.issues.map((issue) => issue.message))].join(" ")}</p>}
      <button type="submit" className={btn} disabled={!validation.success}>Save registration form</button>
    </form>
  );
}
