# Pre-launch changes (this patch)

NOT yet run: `npm install`, lint, typecheck, tests, build (the sandbox had no network). Do these first:

    npm install            # adds @pdf-lib/fontkit and refreshes package-lock.json
    npm run lint && npm run typecheck && npm test && npm run build

## What changed
1. Countdown: three states (before / live all day / concluded); end time optional (defaults to 23:59 IST on the start date). `src/modules/events/timing.ts`, `Countdown.tsx`.
2. Event details now come from the database (`getActiveEdition`, constants only as fallback): hero, footer, JSON-LD, register, about, programme, registration action. New admin field "Ends (IST)".
3. Contacts editable in Admin → Contacts & display (stored in site_settings "contacts"); footer, contact page, homepage and WhatsApp links use them.
4. Certificates print Malayalam / Devanagari / Tamil names (embedded GNU FreeSerif in `assets/fonts`, see its README). Arabic still prints "?" (admin warned).
5. Registration: new `rate_limited` message with WhatsApp link; limits per network (30) and per person (5); honeypot renamed (`hp_check_7f3a`) and no longer fakes success; focus moves to first error.
6. Share image: `src/app/opengraph-image.tsx` generates a 1200×630 card; poster no longer used for sharing.
7. Hero: buttons no longer animated/delayed; animation delays cut to ≤0.3s; shorter on small phones.
8. Accessibility: skip link, visible focus ring, mobile menu closes on Escape/locks scroll/moves focus, form error focus, higher contrast eyebrow text.
9. Admin login: one generic error message; per-account limiter (8 / 15 min) plus the existing per-IP one.
10. Programme schedule (Admin → Programme), fee and "seats remaining" on the Register page (toggle in Contacts & display), all with empty states when nothing is configured.
11. Launch-readiness checklist on the admin dashboard (super admin), registration cannot be opened until Privacy and Terms pages are published, `/api/health` reports email/payment-method booleans.
12. Bug fix: the Programme page eyebrow showed the literal text `{edition.editionLabel}`.

## Not changed / still yours
Fee, UPI/bank details, legal text, Resend, Vercel/Supabase plans, logo and speaker photo, Supabase Auth dashboard settings, real Razorpay test, backup drill. No database migration is needed for this patch.

## Not done
No axe/Lighthouse automation (needs installs); Arabic certificates; bundle-size measurement.
