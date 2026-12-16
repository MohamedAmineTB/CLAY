# C.L.A.Y. — From the oil field to the brick

C.L.A.Y. (**C**ollect · **L**ab-test · **A**pprove · **Y**ield) is a B2B marketplace for Algeria
(Hassi Messaoud context) that turns oil-drilling waste into building materials:

- **Oil companies** list drill cuttings, drilling mud and oily sludge, and follow each batch until it becomes bricks.
- **Labs and recyclers** accept test requests, sign lab certificates, and sell the products they make.
- **Builders** browse certified bricks, blocks, paving and road base, and request quotes.
- **The C.L.A.Y. team (admin)** checks every company before it can list waste, sign certificates or request quotes.

Built with Next.js 16 (App Router), Supabase (Postgres, Auth, Storage, Row Level Security),
next-intl (English and French), Tailwind CSS v4, Leaflet, @react-pdf/renderer, Zod, Playwright and Vitest.

## Try it

The live demo database already has sample companies and batches. On `/en/login`, press one of
the **Try a demo account** buttons, or sign in by hand. Password for all three: `clay-demo-2026`.

| Account | Email | What you can do |
|---|---|---|
| Oil company | `ops@petro-demo.dz` | List waste, follow 9 batches from the well to the brick |
| Lab / recycler | `lab@labo-demo.dz` | Accept test requests, sign certificates, sell products |
| Builder | `builder@batir-demo.dz` | Browse certified products, request quotes |

## Put it online (free)

1. Sign in to [Vercel](https://vercel.com) with GitHub and choose **Add New → Project**.
2. Import this repository and press **Deploy**. Nothing to fill in: the public Supabase settings
   are in `.env.production`, and email links use Vercel's address automatically.

Optional: set `NEXT_PUBLIC_SITE_URL` in Vercel if you add your own domain, and
`NEXT_PUBLIC_DEMO_MODE=false` to hide the demo buttons.

**Keeping the database awake.** A free Supabase project pauses after about a week with no use.
The GitHub Action `.github/workflows/keep-supabase-awake.yml` asks the database for the impact
numbers every three days so the demo stays up. If it was paused anyway, press **Restore** in the
Supabase dashboard.

## Run it locally

You need **Node.js 22+**. For a local database you also need **Docker Desktop** and the
**Supabase CLI** (`npm i -g supabase`). You can use a Supabase cloud project instead of Docker.

```bash
npm install
cp .env.example .env.local        # then fill in the values (see below)
supabase start                    # local Supabase in Docker (skip when using a cloud project)
supabase db reset                 # applies supabase/migrations/* and supabase/seed.sql
npm run dev                       # http://localhost:3000
```

With a **cloud project** instead: `supabase link --project-ref <ref>` then `supabase db push`
(or paste each file of `supabase/migrations/` into the dashboard SQL Editor, in order).

### Environment variables (`.env.local`)

| Variable | What it is |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL (public) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable / anon key (public; RLS protects the data) |
| `NEXT_PUBLIC_SITE_URL` | Address of the site, used in email links and QR codes |
| `NEXT_PUBLIC_DEMO_MODE` | `true` shows the demo account buttons on `/login`; `false` for real use |
| `DEMO_ACCOUNTS` | Optional. Other demo logins, as `role:email:password` separated by commas |
| `RESEND_API_KEY`, `EMAIL_FROM` | Optional. Without them, notification emails are only logged (no content) |

No service-role or secret key is needed: the app runs every query as the signed-in user, and
the database enforces the rules. Never put a secret key in a `NEXT_PUBLIC_` variable.

### Accounts

- **Sign up** at `/en/signup`: only email, password, account type and company name are required.
  Everything else (RC, NIF, NIS, ALGERAC number, phone, documents) is optional and can be added
  later from **Account**. New companies show **Not verified** until an admin approves them.
- **Email confirmation**: for quick local testing turn it off in Supabase → Authentication →
  Sign In / Providers → Email → *Confirm email*. **Turn it back on for production.**
  Supabase's built-in email only reaches your own team members; connect SMTP (e.g. Resend) under
  Authentication → SMTP Settings for real users.
- **First admin** (only from the database, never from the app):
  ```sql
  update public.profiles set is_admin = true
  where user_id = (select id from auth.users where email = 'you@your-company.dz');
  ```
  Admins see **Company checks** at `/en/admin`.

## Tests

```bash
npm run lint          # ESLint
npm run typecheck     # TypeScript (strict)
npm test              # Vitest unit tests (validation rules, open-redirect guard)
npm run build && npm start   # production build on :3000, then in another terminal:
npm run test:e2e      # Playwright, desktop 1440×900 + mobile 390×844, EN + FR
```

Playwright covers every route and link (no 404/5xx, visitors sent to sign-in), security headers,
and what an anonymous visitor can reach through the public API key. The signed-in role tests
(company A vs B, self-promotion, unverified blocking, expiring document URLs) create users
named `e2e-<timestamp>-…@e2e-clay.dz`; run them with `E2E_ACCOUNTS=1 npm run test:e2e` and
delete those users afterwards:

```sql
delete from public.companies where id in (select company_id from public.profiles p join auth.users u on u.id = p.user_id where u.email like 'e2e-%@e2e-clay.dz');
delete from auth.users where email like 'e2e-%@e2e-clay.dz';
```

## Project structure

```
src/
  app/[locale]/(home)/      Home page (own root layout + CSS ported from the design)
  app/[locale]/(site)/      Every other page: company, lab, shop, impact, passport, signup,
                            login, account, admin … (shared header/footer)
  app/api/                  Route handlers: certificate PDF, Supabase email-link callback
  components/               Home animation engine, site header/footer, forms, sheet, toast
  lib/actions/              Server Actions (each checks identity, role, verification, Zod input)
  lib/                      Supabase clients, auth, guards, validation, rate limit, email, PDF
  i18n/, messages/          next-intl routing and EN/FR text
  styles/                   Ported design CSS (scoped per page)
  proxy.ts                  Locale routing + Supabase session refresh
supabase/
  migrations/               Schema, RLS, workflow functions (apply in order)
  seed.sql                  Demo companies, batches and the three demo logins
tests/
  e2e/                      Playwright (routes, security)
  unit/                     Vitest
```

See `DECISIONS.md` for design/implementation choices, `SECURITY_REPORT.md` for the security
review and `QA_REPORT.md` for test results.
