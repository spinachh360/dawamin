# Password reset — setup required

Status today: **not enabled.** `POST /api/auth/forgot-password` returns an
honest `501` ("contact your company administrator or support") because the
codebase has **no email sender** — no Resend / SendGrid / SMTP / nodemailer
dependency or env var exists (checked 2026-12-30). Do not fake a "reset
email sent" response until a provider is actually wired.

## Pick a provider (one is enough)

| Option | Env vars | Notes |
| --- | --- | --- |
| Resend (recommended, simplest API) | `RESEND_API_KEY`, `EMAIL_FROM` | Verify your sending domain (SPF/DKIM DNS records) or mail lands in spam. |
| SendGrid | `SENDGRID_API_KEY`, `EMAIL_FROM` | Same domain-verification requirement. |
| SMTP (e.g. Google Workspace / Zoho) | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` | Needs a mail-sending library (nodemailer) — not currently a dependency. |

`EMAIL_FROM` should be an address on a domain you control, e.g.
`Dawamin <no-reply@yourdomain>`. Keep the existing support address as-is;
this doc does not change it.

## Steps to enable

1. Create the provider account, verify the sending domain (SPF + DKIM).
2. Add the env vars above to the deployment (Cloud Run / hosting secrets) —
   never commit them.
3. Implement the flow in `src/app/api/auth/forgot-password/route.ts`:
   - Always return the same generic success message whether or not the
     email exists (no account enumeration).
   - Generate a single-use, time-limited (≤30 min) reset token; store only
     its hash (e.g. `users.password_reset_token_hash` +
     `password_reset_expires_at`, added with `ADD COLUMN IF NOT EXISTS`).
   - Email a link to a reset page; on submit, verify hash + expiry, set the
     new password hash, clear the token, and invalidate other sessions.
   - Rate-limit by IP + email using the existing limiter
     (`src/lib/server/rateLimit.ts`: `consumeQuota` / `checkRateLimit`).
   - Log failures with structured `console.error` JSON; never log tokens.
4. Test end-to-end with a real inbox (including spam folder) before
   removing the 501.

Until then, admins reset access manually for their staff.
