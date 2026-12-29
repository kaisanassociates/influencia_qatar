"use client";

import { useState } from "react";
import { btn, btnGhost, Card, field } from "@/components/admin/ui";
import { saveRegistrationForm } from "@/modules/content/actions";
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

export function RegistrationFormEditor({ initialConfig }: { initialConfig: RegistrationFormConfig }) {
  const [fields, setFields] = useState(() => initialConfig.fields.map(copyField));
  const [questionType, setQuestionType] = useState<RegistrationQuestionType>("short_answer");
  const [builtinKey, setBuiltinKey] = useState("");
  const editable = fields;
  const missingBuiltins = BUILTIN_REGISTRATION_FIELDS.filter((item) => !fields.some((current) => current.key === item.key));
  const contactFields = fields.filter((item) => CONTACT_KEYS.has(item.key));
  const referral = fields.find((item) => item.key === "referral_code");
  const validation = registrationFormConfigSchema.safeParse({ fields });

  const updateField = (key: string, patch: Partial<RegistrationFormField>) => {
    setFields((current) => current.map((item) => item.key === key ? { ...item, ...patch } : item));
  };

  const moveField = (key: string, direction: -1 | 1) => {
    setFields((current) => {
      const fixedReferral = current.find((item) => item.key === "referral_code");
      const movable = current.filter((item) => item.key !== "referral_code");
      const index = movable.findIndex((item) => item.key === key);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= movable.length) return current;
      [movable[index], movable[target]] = [movable[target], movable[index]];
      return fixedReferral ? [...movable, fixedReferral] : movable;
    });
  };

  const addBuiltin = () => {
    const template = BUILTIN_REGISTRATION_FIELDS.find((item) => item.key === builtinKey);
    if (!template) return;
    const next = copyField(template);
    setFields((current) => {
      const referralIndex = current.findIndex((item) => item.key === "referral_code");
      const position = referralIndex < 0 ? current.length : referralIndex;
      return [...current.slice(0, position), next, ...current.slice(position)];
    });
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
    setFields((current) => {
      const referralIndex = current.findIndex((item) => item.key === "referral_code");
      const position = referralIndex < 0 ? current.length : referralIndex;
      return [...current.slice(0, position), next, ...current.slice(position)];
    });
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
      <input type="hidden" name="config" value={JSON.stringify({ fields })} readOnly />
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
                  <button type="button" className={btnGhost} onClick={() => moveField(item.key, -1)} disabled={item.key === "referral_code" || index === 0} aria-label={`Move ${item.label} up`}>Move up</button>
                  <button type="button" className={btnGhost} onClick={() => moveField(item.key, 1)} disabled={item.key === "referral_code" || index === editable.length - 1} aria-label={`Move ${item.label} down`}>Move down</button>
                  <button type="button" className={btnGhost} onClick={() => removeField(item.key)} disabled={!canRemove}>Remove question</button>
                </div>
              </fieldset>
            );
          })}
          {editable.length === 0 && <p className="text-sm text-charcoal/70">Add a field or question to start building the form.</p>}
          {referral && <p className="rounded-lg bg-warm p-3 text-sm text-charcoal/70">Referral code is fixed as the final question before registration submission. You can edit it above or restore it if removed.</p>}
        </div>
      </Card>
      {!validation.success && <p role="alert" className="rounded-xl bg-crimson/10 p-4 text-sm text-crimson">{[...new Set(validation.error.issues.map((issue) => issue.message))].join(" ")}</p>}
      <button type="submit" className={btn} disabled={!validation.success}>Save registration form</button>
    </form>
  );
}
