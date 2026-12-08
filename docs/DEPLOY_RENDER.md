# Deploying Influencia on Render

1. Push the project to a GitHub repo.
2. Render dashboard → **New + → Blueprint** → select the repo. Render reads `render.yaml`.
3. Fill the prompted variables (Supabase URL/keys, site URL, Razorpay/email if used). `NEXT_PUBLIC_*` values are baked in at build time, so set them before the first build and **redeploy after changing them**.
4. Choose the **Starter** plan or higher for the event. The free plan sleeps when idle.
5. After the first deploy: open `/api/health` (should say `"status":"ok"`), then run `npm run check:env -- --production` locally with the same values.
6. Custom domain: Render → Settings → Custom Domains; then update `NEXT_PUBLIC_SITE_URL`, the Supabase Auth Site URL / redirect list, and the Razorpay webhook URL (`https://YOUR-DOMAIN/api/webhooks/razorpay`), and redeploy.

Notes
- Region `singapore` is the nearest to India. Keep Supabase in a nearby region too (Mumbai or Singapore) to keep page loads fast.
- Rate limiting uses the first `x-forwarded-for` address, which Render sets correctly.
- Certificate fonts in `assets/fonts` are read from disk at runtime; they are part of the build, nothing extra to configure.
- `vercel.json` is ignored on Render and can stay or be deleted.
