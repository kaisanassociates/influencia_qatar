"use client";
import Link from "next/link";
import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { submitRegistration, type RegisterState } from "@/modules/registration/actions";
import { CATEGORIES } from "@/modules/registration/categories";
import type { RegistrationFormConfig } from "@/modules/registration/form-config";
import { waLink } from "@/modules/events/site-content";
import { Field, inputCls } from "./Field";
import { PaymentPanel } from "./PaymentPanel";

const MESSAGES: Record<string, string> = {
  event_ended: "This edition has concluded, so registration is closed.",
  registration_closed: "Registration is currently closed.",
  deadline_passed: "The registration deadline has passed.",
  legal_pages_required: "Registration is unavailable until the Privacy Policy and Terms are published.",
  duplicate_registration: "This email is already registered for this edition. Use Registration Status to check it.",
  invalid_referral_code: "That referral code is not valid for this edition.",
  referral_code_exhausted: "That referral code has reached its use limit.",
  referral_already_used: "This participant has already used that referral code.",
  capacity_full: "All seats are currently taken. Please contact the team about the waiting list.",
  edition_not_found: "This edition could not be found.",
  rate_limited: "Too many attempts from your network. Please wait a few minutes and try again, or contact the team on WhatsApp.",
  unavailable: "We couldn’t complete your registration right now. Please try again in a few minutes or contact the team.",
  validation: "Please correct the highlighted fields.",
};

export function RegistrationForm({ editionTitle, editionLabel, officeWa, formConfig }: {
  editionTitle: string;
  editionLabel: string;
  officeWa: string | null;
  formConfig: RegistrationFormConfig;
}) {
  const [state, action, pending] = useActionState<RegisterState, FormData>(submitRegistration, null);
  const [email, setEmail] = useState("");
  const alertRef = useRef<HTMLParagraphElement>(null);
  const regularFields = formConfig.fields.filter((field) => field.key !== "referral_code");
  const referralField = formConfig.fields.find((field) => field.key === "referral_code")!;

  // After a failed submit, move focus to the first invalid field (or the error banner) so keyboard and screen-reader users land on the problem.
  useEffect(() => {
    if (state && !state.ok) (document.querySelector<HTMLElement>('[aria-invalid="true"]') ?? alertRef.current)?.focus();
  }, [state]);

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
        <PaymentPanel reference={state.reference} contact={email} />
      </div>
    );
  }

  const fe = state && !state.ok ? state.fieldErrors ?? {} : {};
  const e = (k: string) => fe[k];
  const sel = (k: string) => ({ id: k, name: k, className: inputCls, "aria-invalid": e(k) ? true : undefined, "aria-describedby": e(k) ? `${k}-err` : undefined });

  return (
    <form noValidate onSubmit={(ev) => {
      // Dispatch manually: a form `action` prop makes React reset every field after submit, wiping the user's input on validation errors.
      ev.preventDefault();
      const fd = new FormData(ev.currentTarget);
      setEmail(String(fd.get("email") ?? "").trim().toLowerCase());
      startTransition(() => action(fd));
    }} className="space-y-6" aria-busy={pending}>
      {state && !state.ok && <p ref={alertRef} tabIndex={-1} role="alert" className="rounded-xl bg-crimson/10 p-4 text-crimson">{MESSAGES[state.code]}{state.code === "rate_limited" && officeWa && <> <a href={waLink(officeWa, "Hello, I am having trouble registering on the website.")} target="_blank" rel="noopener noreferrer" className="font-semibold underline">Open WhatsApp</a></>}</p>}
      <div className="grid gap-6 sm:grid-cols-2">
        {regularFields.map((field) => {
          const name = field.key;
          const hint = field.hint || undefined;
          switch (field.key) {
            case "full_name":
              return <Field key={name} label={field.label} name={name} errors={e(name)} hint={hint}><input {...sel(name)} autoComplete="name" required /></Field>;
            case "email":
              return <Field key={name} label={field.label} name={name} errors={e(name)} hint={hint}><input {...sel(name)} type="email" autoComplete="email" required /></Field>;
            case "mobile":
              return <Field key={name} label={field.label} name={name} errors={e(name)} hint={hint}><input {...sel(name)} type="tel" inputMode="tel" autoComplete="tel" required /></Field>;
            case "whatsapp":
              return <Field key={name} label={field.label} name={name} errors={e(name)} hint={hint}><input {...sel(name)} type="tel" inputMode="tel" /></Field>;
            case "organization":
              return <Field key={name} label={field.label} name={name} errors={e(name)} hint={hint}><input {...sel(name)} autoComplete="organization" required /></Field>;
            case "designation":
              return <Field key={name} label={field.label} name={name} errors={e(name)} hint={hint}><input {...sel(name)} autoComplete="organization-title" required /></Field>;
            case "department":
              return <Field key={name} label={field.label} name={name} errors={e(name)} hint={hint}><input {...sel(name)} required /></Field>;
            case "city":
              return <Field key={name} label={field.label} name={name} errors={e(name)} hint={hint}><input {...sel(name)} autoComplete="address-level2" required /></Field>;
            case "category":
              return <Field key={name} label={field.label} name={name} errors={e(name)} hint={hint}>
                <select {...sel(name)} defaultValue="" required>
                  <option value="" disabled>Select…</option>
                  {CATEGORIES.map((category) => <option key={category.value} value={category.value}>{category.label}</option>)}
                </select>
              </Field>;
            case "previous_participation":
              return <Field key={name} label={field.label} name={name} errors={e(name)} hint={hint}>
                <select {...sel(name)} defaultValue="no"><option value="no">No</option><option value="yes">Yes</option></select>
              </Field>;
            case "referral_code":
              return null;
          }
        })}
      </div>

      {/* Honeypot: hidden from people and assistive tech; obscure name so browser autofill leaves it alone */}
      <div aria-hidden className="absolute -left-[9999px]"><label>Leave this field empty<input name="hp_check_7f3a" tabIndex={-1} autoComplete="off" data-lpignore="true" data-1p-ignore="true" /></label></div>

      <div>
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" name="consent" id="consent" className="mt-1 h-5 w-5 accent-crimson" required aria-invalid={e("consent") ? true : undefined} aria-describedby={e("consent") ? "consent-err" : undefined} />
          <span>I agree to the <Link href="/privacy" className="underline">Privacy Policy</Link> and <Link href="/terms" className="underline">Terms</Link>, and consent to being contacted about this event.</span>
        </label>
        {e("consent") && <p id="consent-err" role="alert" className="mt-1 text-sm text-crimson">{e("consent")![0]}</p>}
      </div>

      <Field label={referralField.label} name="referral_code" errors={e("referral_code")} hint={referralField.hint || undefined}>
        <input {...sel("referral_code")} autoCapitalize="characters" autoComplete="off" />
      </Field>

      <button type="submit" disabled={pending} className="rounded-full bg-crimson px-8 py-4 text-sm font-semibold uppercase tracking-[0.15em] text-white transition hover:bg-maroon disabled:opacity-60">
        {pending ? "Submitting…" : "Submit registration"}
      </button>
    </form>
  );
}
