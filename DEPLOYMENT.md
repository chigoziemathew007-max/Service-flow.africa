# ServiceFlow Africa — Production Deployment & Operations Guide

## 1. Required Environment Variables

Configure these in Netlify Site Settings → Environment Variables (or your production host). **Never prefix secret keys with `VITE_` or commit them to Git.**

| Variable | Scope | Purpose |
| --- | --- | --- |
| `PAYSTACK_SECRET_KEY` | Server-only | Live Paystack secret key (`sk_live_...`) for initializing, verifying, and validating webhooks |
| `PAYSTACK_PUBLIC_KEY` | Server-only | Paystack public key (`pk_live_...`) paired with your merchant account |
| `PAYSTACK_TRANSFERS_ENABLED` | Server-only | Optional feature switch (`"false"` by default; set `"true"` only after Paystack approves transfers/OTP) |
| `APP_URL` | Server-only | Production HTTPS URL (e.g., `https://serviceflowafrica.com`) |
| `FIREBASE_CLIENT_EMAIL` | Optional (standalone Netlify only) | Service account client email if running `firebase-admin` webhook writes outside AI Studio |
| `FIREBASE_PRIVATE_KEY` | Optional (standalone Netlify only) | Service account private key (PEM) for standalone Netlify webhook writes |

Support contact details (`supportEmail`, `supportPhone`, `supportWhatsApp`), founding offer limits, and the confidential affiliate commission rate are managed directly in the app under `/admin` → **Config** (stored in Firestore `platformConfig/settings` and admin-only `adminConfig/settings`), not via environment variables. Administrator access is bound to the verified identity `michealegbosionu@gmail.com` and `/admins/{uid}`, and Firebase project config is already supplied by `firebase-applet-config.json`.

## 2. Firebase Console Setup Checklist

1. **Google Sign-In**: Enabled automatically when provisioned in AI Studio. Verify your production domain is added under **Authentication → Settings → Authorized domains**.
2. **Email/Password Sign-In**: Enable in **Firebase Console → Authentication → Sign-in method → Email/Password** so email registration, login, and password reset work seamlessly.
3. **Security Rules**: Deploy `firestore.rules` (already deployed to the provisioned database `ai-studio-a61c55f1-a149-4217-b3ef-1b2d8fdba8d8`). Always review and tighten rules before broad commercial launch.
4. **Composite Indexes**: Deploy `firestore.indexes.json` using Firebase CLI:
   ```bash
   firebase deploy --only firestore:indexes,firestore:rules
   ```
5. **Initial Platform Config Document**: Sign in as the verified admin (`michealegbosionu@gmail.com`), open `/admin` → **Config**, and save your support email, phone, WhatsApp, and Founding Offer count.

## 3. Paystack Webhook Setup

1. Log into your Paystack Dashboard → **Settings → API Keys & Webhooks**.
2. Set the **Live Webhook URL** to:
   `https://<your-production-domain>/api/paystack/webhook`
3. Netlify routes `/api/paystack/*` automatically to `netlify/functions/paystack-*.ts` via `netlify.toml`.
4. The webhook validates `x-paystack-signature` (HMAC SHA-512) using `PAYSTACK_SECRET_KEY` and recognizes:
   - `charge.success` (activate/renew subscription and compute eligible affiliate commissions)
   - `invoice.payment_failed` (enter 3-day `past_due` grace window)
   - `subscription.disable` / `subscription.not_renew` (mark `cancelAtPeriodEnd: true`)
5. **Important Production Wiring**: To automatically write `verifiedByServer: true`, extend `businesses/{id}.planId` / `subscriptionExpiresAt`, handle grace windows, and compute eligible affiliate commissions inside `netlify/functions/paystack-webhook.ts`, install `firebase-admin` in your standalone Netlify production deployment and configure `FIREBASE_CLIENT_EMAIL` and `FIREBASE_PRIVATE_KEY` (`projectId` `gen-lang-client-0281858119` is already supplied by `firebase-applet-config.json`).

## 4. Additional Collections & Indexes

`firestore.rules` and `firestore.indexes.json` now include:
- `/supportTickets/{ticketId}` (owner + admin composite index `ownerId + createdAt DESC`)
- `/refundRequests/{refundId}` (owner + admin composite index `ownerId + createdAt DESC`)
- `/systemEvents/{eventId}` (signed-in create-only, admin read/list)

## 5. Publishing to Netlify

1. Connect your exported repository to Netlify.
2. Build command: `npm run build`
3. Publish directory: `dist`
4. Functions directory: `netlify/functions`
5. Add all environment variables above (especially `APP_URL`, `PAYSTACK_SECRET_KEY`, `PAYSTACK_PUBLIC_KEY`), then deploy.
6. Verify `/api/health`, `/api/config-status`, `/api/system-health`, `/robots.txt`, and `/sitemap.xml` respond cleanly.

