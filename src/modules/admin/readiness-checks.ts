/** Pure launch-readiness evaluation: booleans in, a checklist out. Never carries secret values. */
export interface ReadinessInput {
  registrationOpen: boolean; hasEndTime: boolean; feeConfigured: boolean; methodEnabled: boolean; payoutDetails: boolean;
  emailConfigured: boolean; whatsappGroupSet: boolean; privacyPublished: boolean; termsPublished: boolean;
  logoUploaded: boolean; speakerUploaded: boolean; mfaRequired: boolean; programmePublished: boolean;
}
export interface ReadinessCheck { key: string; label: string; ok: boolean; hint: string; blocker: boolean }

export function evaluateReadiness(i: ReadinessInput): ReadinessCheck[] {
  return [
    { key: "privacy", label: "Privacy Policy published", ok: i.privacyPublished, blocker: true, hint: "Content → Pages → slug “privacy” (draft text is in docs/legal)." },
    { key: "terms", label: "Terms published", ok: i.termsPublished, blocker: true, hint: "Content → Pages → slug “terms”." },
    { key: "fee", label: "Registration fee configured", ok: i.feeConfigured, blocker: true, hint: "Payment settings → fee amount above 0." },
    { key: "method", label: "At least one payment method enabled", ok: i.methodEnabled, blocker: true, hint: "Payment settings → enable UPI or bank transfer." },
    { key: "payout", label: "UPI ID or bank details entered", ok: i.payoutDetails, blocker: true, hint: "Payment settings → UPI ID or account number + IFSC." },
    { key: "email", label: "Email provider configured", ok: i.emailConfigured, blocker: true, hint: "Set EMAIL_PROVIDER_API_KEY and EMAIL_FROM on the server." },
    { key: "open", label: "Registration open", ok: i.registrationOpen, blocker: false, hint: "Event settings → Registration open (needs the checks above)." },
    { key: "end", label: "Event end time set", ok: i.hasEndTime, blocker: false, hint: "Event settings → Ends (IST). Otherwise 23:59 on the start date is assumed." },
    { key: "wa", label: "WhatsApp group link set", ok: i.whatsappGroupSet, blocker: false, hint: "Event settings → official WhatsApp group link." },
    { key: "logo", label: "Logo uploaded", ok: i.logoUploaded, blocker: false, hint: "Branding → logo." },
    { key: "speaker", label: "Speaker portrait uploaded", ok: i.speakerUploaded, blocker: false, hint: "Branding → speaker portrait." },
    { key: "programme", label: "Programme schedule published", ok: i.programmePublished, blocker: false, hint: "Content → Programme." },
    { key: "mfa", label: "Admin MFA set to “required”", ok: i.mfaRequired, blocker: false, hint: "Set ADMIN_MFA=required on the server." },
  ];
}

/** Registration may only be opened once the legal pages exist. */
export const legalReady = (i: Pick<ReadinessInput, "privacyPublished" | "termsPublished">) => i.privacyPublished && i.termsPublished;
