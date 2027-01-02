"use client";
import Image from "next/image";
import Link from "next/link";
import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import type { CountryCode } from "libphonenumber-js/min";
import { createClient } from "@/lib/supabase/browser";
import { requestRegistrationImageUpload, submitRegistration, type RegisterState } from "@/modules/registration/actions";
import { waLink } from "@/modules/events/site-content";
import { mediaUrl } from "@/modules/content/media";
import type { RegistrationFormConfig, RegistrationFormField } from "@/modules/registration/form-config";
import { REGISTRATION_IMAGE_BUCKET } from "@/modules/registration/image-upload";
import { DEFAULT_PHONE_COUNTRY, isPhoneCountryCode, PHONE_COUNTRIES, phoneCallingCode } from "@/modules/registration/phone-countries";
import { Field, inputCls } from "./Field";
import { PaymentPanel } from "./PaymentPanel";

const MESSAGES: Record<string, string> = {
  event_ended: "This edition has concluded, so registration is closed.",
  registration_closed: "Registration is currently closed.",
  deadline_passed: "The registration deadline has passed.",
  legal_pages_required: "Registration is unavailable until the Privacy Policy and Terms are published.",
  duplicate_registration: "This email or mobile number is already registered for this edition. Use Registration Status to check it.",
  capacity_full: "All seats are currently taken. Please contact the team about the waiting list.",
  edition_not_found: "This edition could not be found.",
  rate_limited: "Too many attempts from your network. Please wait a few minutes and try again, or contact the team on WhatsApp.",
  unavailable: "We couldn’t complete your registration right now. Please try again in a few minutes or contact the team.",
  validation: "Please correct the highlighted fields.",
};
const IMAGE_UPLOAD_ERRORS: Record<string, string> = {
  type: "Upload a JPG, PNG or WebP image.",
  size: "Images must be 5 MB or smaller.",
  empty: "The selected image is empty.",
  rate_limited: "Too many image upload attempts. Please wait a few minutes and try again.",
  unavailable: "We couldn’t upload that image. Please try again.",
};
const IMAGE_ACCEPT = "image/jpeg,image/png,image/webp";

export function RegistrationForm({ editionTitle, editionLabel, editionCode, officeWa, formConfig }: {
  editionTitle: string;
  editionLabel: string;
  editionCode: string;
  officeWa: string | null;
  formConfig: RegistrationFormConfig;
}) {
  const [state, action, pending] = useActionState<RegisterState, FormData>(submitRegistration, null);
  const [contact, setContact] = useState("");
  const [phoneNumbers, setPhoneNumbers] = useState<Record<string, string | undefined>>({});
  const [phoneCountries, setPhoneCountries] = useState<Record<string, CountryCode>>({});
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const alertRef = useRef<HTMLParagraphElement>(null);
  const uploadLock = useRef(false);
  useEffect(() => {
    if (state && !state.ok) (document.querySelector<HTMLElement>('[aria-invalid="true"]') ?? alertRef.current)?.focus();
  }, [state]);

  const fe = state && !state.ok ? state.fieldErrors ?? {} : {};
  const errors = (key: string) => fe[key];
  const sel = (key: string) => ({
    id: key,
    name: key,
    className: inputCls,
    "aria-invalid": errors(key) ? true : undefined,
    "aria-describedby": errors(key) ? `${key}-err` : undefined,
  });

  const renderField = (item: RegistrationFormField) => {
    const error = errors(item.key);
    const hint = item.hint || undefined;
    const sampleImage = item.kind === "image_upload" ? mediaUrl(item.sample_image) : null;
    switch (item.kind) {
      case "email":
        return <Field key={item.key} label={item.label} name={item.key} errors={error} hint={hint}><input {...sel(item.key)} type="email" autoComplete="email" required={item.required} /></Field>;
      case "phone":
        {
          const selectedCountry = phoneCountries[item.key] ?? formConfig.default_phone_country ?? DEFAULT_PHONE_COUNTRY;
          return <Field key={item.key} label={item.label} name={item.key} errors={error} hint={hint}>
            <div className="grid grid-cols-1 gap-2 lg:grid-cols-[minmax(3.5rem,10%)_minmax(0,1fr)]">
              <select
                aria-label={`Country calling code for ${item.label}`}
                title={`${phoneCallingCode(selectedCountry)} · ${PHONE_COUNTRIES.find(({ country }) => country === selectedCountry)?.name ?? selectedCountry}`}
                value={selectedCountry}
                onChange={(event) => {
                  const country = event.target.value;
                  if (isPhoneCountryCode(country)) setPhoneCountries((current) => ({ ...current, [item.key]: country }));
                }}
                className={`${inputCls} min-w-0 text-xs`}
                style={{ paddingInline: "0.35rem" }}
              >
                {PHONE_COUNTRIES.map(({ country, name, callingCode }) =>
                  <option key={country} value={country}>{callingCode} · {name}</option>)}
              </select>
              <input
                {...sel(item.key)}
                className={`${inputCls} min-w-0`}
                type="tel"
                inputMode="tel"
                autoComplete={item.key === "mobile" ? "tel-national" : "off"}
                value={phoneNumbers[item.key] ?? ""}
                onChange={(event) => setPhoneNumbers((current) => ({ ...current, [item.key]: event.target.value }))}
                required={item.required}
              />
            </div>
          </Field>;
        }
      case "short_answer":
        return <Field key={item.key} label={item.label} name={item.key} errors={error} hint={hint}>
          <input {...sel(item.key)} autoComplete={item.key === "full_name" ? "name" : item.key === "organization" ? "organization" : item.key === "designation" ? "organization-title" : item.key === "city" ? "address-level2" : "off"}
            maxLength={item.key === "full_name" ? 120 : 500} required={item.required} />
        </Field>;
        return <Field key={item.key} label={item.label} name={item.key} errors={error} hint={hint}><input {...sel(item.key)} type="tel" inputMode="tel" autoComplete={item.key === "mobile" ? "tel" : "off"} required={item.required} /></Field>;
     case "short_answer": 
        return <Field key={item.key} label={item.label} name={item.key} errors={error} hint={hint}> <input {...sel(item.key)} onInput={(e) => { e.currentTarget.value = e.currentTarget.value.toUpperCase(); }} autoComplete={item.key === "full_name" ? "name" : item.key === "organization" ? "organization" : item.key === "designation" ? "organization-title" : item.key === "city" ? "address-level2" : "off"} maxLength={item.key === "full_name" ? 120 : 500} required={item.required} /> </Field>;
      case "long_answer":
        return <Field key={item.key} label={item.label} name={item.key} errors={error} hint={hint}><textarea {...sel(item.key)} rows={5} maxLength={5000} required={item.required} /></Field>;
      case "date":
        return <Field key={item.key} label={item.label} name={item.key} errors={error} hint={hint}><input {...sel(item.key)} type="date" required={item.required} /></Field>;
      case "number":
        return <Field key={item.key} label={item.label} name={item.key} errors={error} hint={hint}><input {...sel(item.key)} type="number" inputMode="decimal" step="any" required={item.required} /></Field>;
      case "image_upload":
        return <Field key={item.key} label={item.label} name={item.key} errors={error} hint={hint}>
          <div className={sampleImage ? "flex flex-wrap items-start gap-4" : undefined}>
            <div className="min-w-0 flex-1">
              <input {...sel(item.key)} type="file" accept={IMAGE_ACCEPT} required={item.required} className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-warm file:px-3 file:py-2" />
              <p className="mt-1 text-xs text-charcoal/70">JPG, PNG or WebP · maximum 5 MB</p>
            </div>
            {sampleImage && <div className="shrink-0">
              <p className="mb-1 text-xs font-medium text-charcoal/70">Sample photo</p>
              <Image src={sampleImage} alt={`Example for ${item.label}`} width={160} height={120} className="h-24 w-32 rounded-lg border border-charcoal/10 bg-warm object-contain p-1" />
            </div>}
          </div>
        </Field>;
      case "dropdown":
        return <Field key={item.key} label={item.label} name={item.key} errors={error} hint={hint}>
          <select {...sel(item.key)} defaultValue="" required={item.required}>
            <option value="" disabled>Select…</option>
            {(item.options ?? []).map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </Field>;
      case "yes_no":
        return <Field key={item.key} label={item.label} name={item.key} errors={error} hint={hint}>
          <select {...sel(item.key)} defaultValue="no" required={item.required}><option value="no">No</option><option value="yes">Yes</option></select>
        </Field>;
      case "multiple_choice":
      case "checkboxes":
        return (
          <fieldset key={item.key} aria-describedby={error ? `${item.key}-err` : undefined} aria-required={item.required} className="min-w-0">
            <legend className="mb-1.5 text-sm font-medium text-charcoal">{item.label}{item.required ? <span aria-hidden> *</span> : null}</legend>
            {hint && <p className="mb-2 text-xs text-charcoal/70">{hint}</p>}
            <div className="space-y-2 rounded-xl border border-charcoal/20 bg-white p-4">
              {(item.options ?? []).map((option, index) => (
                <label key={option.value} className="flex items-start gap-2 text-sm">
                  <input
                    id={`${item.key}-${option.value}`}
                    name={item.key}
                    type={item.kind === "multiple_choice" ? "radio" : "checkbox"}
                    value={option.value}
                    required={item.kind === "multiple_choice" && item.required && index === 0}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? `${item.key}-err` : undefined}
                    className="mt-1 h-4 w-4 accent-crimson"
                  />
                  <span>{option.label}</span>
                </label>
              ))}
            </div>
            {error?.length ? <p id={`${item.key}-err`} role="alert" className="mt-1 text-sm text-crimson">{error[0]}</p> : null}
          </fieldset>
        );
    }
  };

  if (state?.ok) {
    return (
      <div role="status" className="rounded-2xl border border-crimson/20 bg-white p-8">
        <p className="text-xs uppercase tracking-[0.3em] text-crimson">Registration received</p>
        <h2 className="mt-2 font-serif text-3xl">Your registration ID</h2>
        <p className="mt-3 select-all font-display text-5xl tracking-wider text-crimson">{state.reference}</p>
        <p className="mt-4 text-charcoal/80">Keep this ID. Your seat is confirmed only after payment is verified and the organizers approve your registration.</p>
        <div className="mt-6 flex flex-wrap gap-4 text-sm font-semibold">
          <Link href="/registration-status" className="text-crimson underline underline-offset-4">Check status</Link>
          {officeWa && <a href={waLink(officeWa, `Hello, I registered for ${editionTitle} ${editionLabel}. My registration ID is ${state.reference}.`)} target="_blank" rel="noopener noreferrer" className="text-crimson underline underline-offset-4">Message the office on WhatsApp</a>}
        </div>
        <PaymentPanel reference={state.reference} contact={contact} />
      </div>
    );
  }

  return (
    <form noValidate onSubmit={async (ev) => {
      // Dispatch manually: a form `action` prop makes React reset every field after submit, wiping the user's input on validation errors.
      ev.preventDefault();
      if (uploadLock.current) return;
      uploadLock.current = true;
      setUploading(true);
      setUploadError(null);
      const fd = new FormData(ev.currentTarget);
      try {
        for (const item of formConfig.fields) {
          if (item.kind === "phone") {
            const number = phoneNumbers[item.key]?.trim() ?? "";
            const country = phoneCountries[item.key] ?? formConfig.default_phone_country ?? DEFAULT_PHONE_COUNTRY;
            fd.set(item.key, number.startsWith("+") ? number : number ? `${phoneCallingCode(country)}${number}` : "");
          }
        }
        for (const item of formConfig.fields) {
          if (item.kind !== "image_upload") continue;
          const image = fd.get(item.key);
          if (!(image instanceof File) || image.size === 0) continue;
          const ticket = await requestRegistrationImageUpload(editionCode, item.key, image.type, image.size);
          if (!ticket.ok) {
            setUploadError(IMAGE_UPLOAD_ERRORS[ticket.error] ?? IMAGE_UPLOAD_ERRORS.unavailable);
            return;
          }
          const { error: storageError } = await createClient().storage.from(REGISTRATION_IMAGE_BUCKET)
            .uploadToSignedUrl(ticket.path, ticket.token, image, { contentType: image.type });
          if (storageError) {
            console.error("Registration image storage upload failed", {
              errorName: storageError.name,
              statusCode: storageError.statusCode,
              message: storageError.message,
            });
            setUploadError(IMAGE_UPLOAD_ERRORS.unavailable);
            return;
          }
          fd.set(item.key, ticket.path);
        }
        const email = String(fd.get("email") ?? "").trim().toLowerCase();
        const mobile = String(fd.get("mobile") ?? "").trim();
        setContact(email || mobile);
        startTransition(() => action(fd));
      } catch {
        setUploadError(IMAGE_UPLOAD_ERRORS.unavailable);
      } finally {
        uploadLock.current = false;
        setUploading(false);
      }
    }} className="space-y-6" aria-busy={pending || uploading}>
      {state && !state.ok && <p ref={alertRef} tabIndex={-1} role="alert" className="rounded-xl bg-crimson/10 p-4 text-crimson">{MESSAGES[state.code]}{state.code === "rate_limited" && officeWa && <> <a href={waLink(officeWa, "Hello, I am having trouble registering on the website.")} target="_blank" rel="noopener noreferrer" className="font-semibold underline">Open WhatsApp</a></>}</p>}
      {uploadError && <p role="alert" className="rounded-xl bg-crimson/10 p-4 text-crimson">{uploadError}</p>}
      <div className="grid gap-6 sm:grid-cols-2">
        <input type="hidden" name="editionCode" value={editionCode} />
        {formConfig.fields.map(renderField)}
      </div>

      <div aria-hidden className="absolute -left-[9999px]"><label>Leave this field empty<input name="hp_check_7f3a" tabIndex={-1} autoComplete="off" data-lpignore="true" data-1p-ignore="true" /></label></div>

      <div>
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" name="consent" id="consent" className="mt-1 h-5 w-5 accent-crimson" required aria-invalid={errors("consent") ? true : undefined} aria-describedby={errors("consent") ? "consent-err" : undefined} />
          <span>I agree to the <Link href="/privacy" className="underline">Privacy Policy</Link> and <Link href="/terms" className="underline">Terms</Link>, and consent to being contacted about this event.</span>
        </label>
        {errors("consent") && <p id="consent-err" role="alert" className="mt-1 text-sm text-crimson">{errors("consent")![0]}</p>}
      </div>

      <button type="submit" disabled={pending || uploading} className="rounded-full bg-crimson px-8 py-4 text-sm font-semibold uppercase tracking-[0.15em] text-white transition hover:bg-maroon disabled:opacity-60">
        {uploading ? "Uploading image…" : pending ? "Submitting…" : "Submit registration"}
      </button>
    </form>
  );
}
