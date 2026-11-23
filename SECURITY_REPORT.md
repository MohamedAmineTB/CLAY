# Security report

Date: 2026-11-19. Scope: the Next.js app in this repo and the Supabase project `clay-platform`.

**Status:** everything below that lives in code or in already-applied migrations is done and
tested. Items marked **PENDING** need `supabase/migrations/20261119100200_workflow.sql` and
`…100300_optional_verification.sql` applied to the cloud project (bundled in
`supabase/manual/apply_all.sql`); the tool session could not write to the database.

## 5.1 Secrets

| Check | Result |
|---|---|
| Service-role / secret key used anywhere | **None.** The app never needs it: every query runs as the signed-in user and RLS decides. |
| `NEXT_PUBLIC_` variables | Only the project URL, the publishable key, the site URL and the demo flag. All public by design. |
| Keys, passwords or tokens in files | Searched all files (excluding `node_modules`, `.next`, the ignored `.env.local`): none. The only "password" is a fake fixture in a unit test. |
| Git history | One commit (create-next-app template). No secrets. |
| Earlier test-account passwords | Removed from `.env.example`, seed and notes. They were never committed. **No key to rotate.** |
| `.gitignore` | Covers `.env*` (except `.env.example`), `.next`, `node_modules`, `supabase/.temp`, `test-results`, `playwright-report`, `*.pem`, `*.key`. |

## 5.2 Database (RLS)

- **RLS is ON for all 13 public tables**, each with explicit policies (verified with a catalog query).
  Default deny everywhere else.
- **Column grants** hide private columns even where a row is visible: visitors and other companies
  can read only `id, legal_name, role, status` of verified companies, never NIF, RC, phone or email domain.
- **Per role:**
  - Oil company: its own batches, sites and tracking events. It can insert a batch only when verified, for its own site, in the starting state.
  - Lab: only batches offered to it or assigned to it. "Find waste" goes through `marketplace_batches()`, which returns rounded positions (~5 km) and never coordinates.
  - Builder: reads products and creates quotes only when verified.
  - Admin: reads everything through RLS. Changes go only through admin functions that write `audit_log`.
  - Visitor: products, passports, the public passport function, impact numbers. Nothing else.
- **Role, verified status and admin flag can't be self-changed:**
  - No UPDATE grant on those columns.
  - Triggers `private.guard_companies` / `guard_profiles` reject the change for non-admins.
  - Identity fields (RC/NIF/NIS/ALGERAC) lock once the company is verified.
  - Admin comes only from `profiles.is_admin`, set by SQL. Never from sign-up or user metadata.
- **Sign-up metadata:**
  - The form's account type and company name travel in `user_metadata`, so the database trigger can create the company.
  - The company always starts **pending** ("Not verified"), and its role is then locked.
  - No permission is ever read from metadata.
- **SECURITY DEFINER functions:**
  - All have `search_path = ''`, check the caller's role and verification inside, and are granted to `authenticated` only, except `passport_public` and `impact_stats`.
  - Helpers live in schema `private`, which isn't exposed by the API.
- **Views:** none. Public data is served by functions that return only public fields.
- **Advisors (security):** two WARN left, both explained:
  1. `my_account()` is callable by signed-in users. This is intended: it returns only the caller's own row.
  2. Leaked-password protection is off. It's a dashboard switch (see "You must do").

  After the pending migration the advisor will also list the workflow functions under the same lint. They are intended for signed-in users, and each one checks role and verification itself.
- **Found and fixed during this pass:**
  - **Labs could request any batch by ID.** The old RLS insert policy let them, which would have revealed private batches. Now `request_batch()` accepts only open batches. *(PENDING apply)*
  - **The Find-waste preview exposed lab results.** The limited batch view included the full certificate; it's now removed from that view. *(PENDING apply)*
  - **NIF lookup by anyone.** `nif_available()` would have let anyone check whether a NIF is registered; it was removed. Duplicate NIFs are dropped by the trigger instead.

## 5.3 Storage

- Buckets `verification-docs` and `certificates` are **private**. No public URL works (tested).
- Users upload and read only inside `company_id/…`. Admins read through **signed URLs that expire after 120 s**.
- Uploads go through a Server Action that checks:
  - identity
  - document kind
  - size ≤ 5 MB
  - MIME type and **magic bytes** (PDF/PNG/JPG)

  The path is built on the server with a **random UUID name**; no user-supplied names or paths are used. The bucket itself also enforces 5 MB and the type list *(the 5 MB bucket limit is PENDING apply; it is 10 MB until then)*.

## 5.4 Authentication and sessions

- The server checks identity with `getUser()` (pages and actions) and `getClaims()` (proxy). Never `getSession()`.
- Every protected page calls `requireArea()` (identity + role). Every Server Action calls `requireActor()` (identity + role + verified where needed). The database functions check again.
- Passwords: 8+ characters with letters and digits (Zod, client and server).
- Rate limits (in-memory per instance; Supabase's own per-IP limits stay behind them):

  | Action | Limit |
  |---|---|
  | Sign-in | 10 per 10 min per email+IP, 30 per IP |
  | Sign-up | 5 per 10 min per IP |
  | Password reset | 5 per IP, 3 per email per 10 min |
  | Passport lookup | 60 per minute per IP |
  | Uploads | 30 per hour per user |
  | Quotes | 10 per hour per user |
- No open redirect: `next` must match `/(en|fr)/…` with no `//` (unit-tested; also applied in the email callback, which is e2e-tested).
- Sign-out clears the session cookie.
- Session cookies are **HttpOnly, SameSite=Lax, Secure in production**. The browser never needs the session.
- Unverified accounts can browse but are blocked **on the server and in the database** from listing waste, accepting or requesting batches, issuing certificates, adding products and requesting quotes. The interface explains how to get verified.

## 5.5 Input and application security

- Zod validates every Server Action and route handler.
- No SQL is built from user text: PostgREST and RPC parameters only. The site-name lookup escapes `%` and `_`.
- `dangerouslySetInnerHTML` is used only for a constant one-line script. PDFs and QR codes contain only data we generate.
- Route handlers are GET only:
  - The certificate PDF needs a signed-in user plus database visibility.
  - The email callback only exchanges a code.
- Server Actions reject cross-origin requests (Next.js Origin check).
- No CORS headers are added, so the site is same-origin only.
- Headers in `next.config.ts`:
  - CSP: self + Supabase + OpenStreetMap tiles, `frame-ancestors 'none'`, `object-src 'none'`
  - X-Content-Type-Options: nosniff
  - X-Frame-Options: DENY
  - Referrer-Policy
  - Permissions-Policy
  - COOP
  - HSTS in production
  - `X-Powered-By` removed
- CSP limitation: `script-src` allows `'unsafe-inline'`, which Next.js hydration needs without nonces. A nonce-based CSP is the next step.
- Errors:
  - Users see generic messages.
  - Server logs carry only codes, never passwords, tokens or emails.
  - Sign-in never reveals whether an email exists.

## 5.6 Dependencies

`npm audit`: **0 vulnerabilities**. Unused template assets were removed. The lockfile is committed.

## Tests

| Test | Result |
|---|---|
| `tests/e2e/security.spec.ts` | 18 pass on each viewport |
| `tests/e2e/routes.spec.ts` | Protected pages redirect visitors to sign-in |
| Signed-in role tests (A vs B, self-promotion, unverified blocking, expiring URLs) | Written; **PENDING**: need the migration and `E2E_ACCOUNTS=1` |

The anonymous-access tests cover:
- reading 10 private tables
- reading private columns
- writing anything
- calling 10 functions
- listing or downloading documents
- headers, the PDF route without a session, off-site redirects, and private data on the passport page

## You must do

1. Apply `supabase/manual/apply_all.sql` (or allow the tool to), then run the role tests.
2. Supabase → Authentication → Passwords: enable **leaked-password protection** and set the minimum length to **8**.
3. Turn **Confirm email** back on before production, and configure SMTP.
4. In production, use a shared rate-limit store (e.g. Upstash Redis) if you run more than one instance.
