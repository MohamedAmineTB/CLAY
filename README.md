# C.L.A.Y. — From the oil field to the brick

[![CI](https://github.com/MohamedAmineTB/CLAY/actions/workflows/ci.yml/badge.svg)](https://github.com/MohamedAmineTB/CLAY/actions/workflows/ci.yml)

**[Live demo](https://clay-orpin-eight.vercel.app)**

<p align="center">
  <a href="https://github.com/MohamedAmineTB/CLAY/raw/main/docs/clay-explainer.mp4">
    <img src="docs/clay-explainer-poster.jpg" alt="C.L.A.Y. explainer video: collect, lab-test, approve, yield" width="300">
  </a>
  <br>
  <a href="https://github.com/MohamedAmineTB/CLAY/raw/main/docs/clay-explainer.mp4"><b>▶ Watch the 40-second explainer</b></a>
</p>

C.L.A.Y. (**C**ollect · **L**ab-test · **A**pprove · **Y**ield) is a B2B marketplace that turns
oil-drilling waste into certified building materials. It connects oil companies, accredited labs
and recyclers, and builders on one platform, and tracks every batch of waste from the well site
to the wall. It is built for Algeria, starting with the Hassi Messaoud oil fields, and is available
in English and French.

## The problem

Every oil well leaves behind tons of drill cuttings, drilling mud and oily sludge. Most of it is
stored in open waste pits or treated and buried, which takes up land, risks polluting soil and
groundwater, and wastes material that could be reused.

Research shows that, once treated, this waste can replace part of the sand and clay in bricks,
blocks, paving and road base. What is missing is the link between the people involved: oil
companies don't know which labs can take their waste, labs have no simple way to certify and sell
what they make, and builders have no proof that a recycled product is safe.

## The solution

C.L.A.Y. puts every batch through the same four steps, and nobody skips the lab:

1. **Collect** — an oil company lists its waste: type, amount, site and date it is ready.
2. **Lab-test** — an accredited lab measures the oil and heavy metals left in it.
3. **Approve** — the lab signs a certificate that says what the batch can safely become
   (bricks, blocks, paving, road base) or sends it to safe disposal.
4. **Yield** — the recycler turns it into building materials, and builders buy them in the shop.
   Each product carries a public passport that traces it back to its source batch.

## Features

**For oil companies**
- List waste batches (drill cuttings, drilling mud, oily sludge) with site, amount and date
- Follow each batch through six tracking steps, from listing to recycled
- Download the lab certificate as a PDF

**For labs and recyclers**
- Find waste on a map, with distance from their plant, and request batches
- Accept test requests and sign certificates (oil content before and after treatment, heavy
  metals, treatment method, safe use)
- List the products they make and link them to their source batches

**For builders**
- Browse certified bricks, blocks, paving stones and road base
- Request quotes
- Scan a QR code to open a product's public passport: source batch, certificate, maker and
  recycled content

**For everyone**
- Public impact page: tons recycled per month, certified batches, breakdown by waste type and use
- Company verification: an admin checks each company before it can list waste, sign
  certificates or request quotes
- English and French throughout, responsive on phone and desktop, accessible (keyboard,
  screen readers, reduced motion)
- Row-level security in the database: each company only sees its own data

## Screenshots

| Oil company dashboard | Batch tracking and certificate | Shop for builders |
|---|---|---|
| ![Oil company dashboard listing waste batches and their status](docs/screenshots/company-dashboard.png) | ![Batch OL-2490 with its six tracking steps and lab certificate](docs/screenshots/batch-tracking.png) | ![Shop with certified bricks and blocks and a quote panel](docs/screenshots/shop.png) |

## Tech stack

| Area | Tools |
|---|---|
| Web app | Next.js 16 (App Router, Server Components, Server Actions), React 19, TypeScript |
| Styling | Tailwind CSS v4 |
| Database and auth | Supabase: PostgreSQL, Auth, Storage, Row Level Security |
| Languages | next-intl (English, French) |
| Maps, PDF, QR | Leaflet, @react-pdf/renderer, qrcode |
| Validation | Zod |
| Tests | Vitest (unit), Playwright (end-to-end) |
| Hosting | Vercel and Supabase (free tiers) |

## Architecture

```
Browser ──► Next.js on Vercel ──► Supabase (PostgreSQL + Auth + Storage)
            Server Components      Row Level Security on every table
            Server Actions         Workflow functions for state changes
```

- **No secret key in the app.** Every query runs as the signed-in user with the public key, so
  the database's row-level security policies decide what each company can read and write.
- **Server Actions** check the session, the role, the company's verification and the input
  (Zod) before they call the database.
- **State changes go through database functions** (request a test, sign a certificate, move a
  batch to the next step), so a batch can only move forward in the right order and only by the
  right company.
- **Public pages** (impact, product passports) read through database functions that return only
  public fields, never a company's private data.

## Demo accounts

The demo database has three sample companies with batches at every stage. On the login page,
press one of the **Try a demo account** buttons, or sign in by hand. The password for all three is
`clay-demo-2026`.

| Account | Email | What you can do |
|---|---|---|
| Oil company | `ops@petro-demo.dz` | List waste and follow 9 batches from the well to the brick |
| Lab / recycler | `lab@labo-demo.dz` | Accept test requests, sign certificates, sell products |
| Builder | `builder@batir-demo.dz` | Browse certified products and request quotes |

Demo accounts are shared: anything you add there can be seen by other visitors. All demo
companies and batches are sample data.

## Run it locally

You need **Node.js 22+**. For a local database you also need **Docker** and the
**Supabase CLI** (`npm i -g supabase`). You can use a Supabase cloud project instead of Docker.

```bash
git clone https://github.com/MohamedAmineTB/CLAY.git
cd CLAY
npm install
cp .env.example .env.local        # then fill in the values (see below)
supabase start                    # local Supabase in Docker (skip when using a cloud project)
supabase db reset                 # applies supabase/migrations/* and supabase/seed.sql
npm run dev                       # http://localhost:3000
```

With a **cloud project** instead: run `supabase link --project-ref <ref>` then `supabase db push`,
and run `supabase/seed.sql` in the SQL Editor to add the demo data.

### Environment variables (`.env.local`)

| Variable | What it is |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL (public) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable key (public; row-level security protects the data) |
| `NEXT_PUBLIC_SITE_URL` | Address of the site, used in email links and QR codes |
| `NEXT_PUBLIC_DEMO_MODE` | `true` shows the demo account buttons on `/login`; `false` for real use |
| `DEMO_ACCOUNTS` | Optional. Other demo logins, as `role:email:password` separated by commas |
| `RESEND_API_KEY`, `EMAIL_FROM` | Optional. Without them, notification emails are only logged |

No service-role or secret key is needed: the app runs every query as the signed-in user, and the
database enforces the rules. Never put a secret key in a `NEXT_PUBLIC_` variable.

### Accounts

- **Sign up** at `/en/signup`: only email, password, account type and company name are required.
  Registration numbers (RC, NIF, NIS, ALGERAC), phone and documents can be added later from
  **Account**. New companies show **Not verified** until an admin approves them.
- **Email confirmation**: for quick local testing, turn it off in Supabase → Authentication →
  Sign In / Providers → Email → *Confirm email*. Turn it back on for production, and connect
  an SMTP provider (for example Resend) under Authentication → SMTP Settings.
- **First admin** (only from the database, never from the app):
  ```sql
  update public.profiles set is_admin = true
  where user_id = (select id from auth.users where email = 'you@your-company.dz');
  ```
  Admins see **Company checks** at `/en/admin`.

## Deploy

1. Sign in to [Vercel](https://vercel.com) with GitHub and choose **Add New → Project**.
2. Import this repository and press **Deploy**. The public Supabase settings are in
   `.env.production`, and email links use Vercel's address automatically.

Optional: set `NEXT_PUBLIC_SITE_URL` if you add your own domain, and `NEXT_PUBLIC_DEMO_MODE=false`
to hide the demo buttons.

A free Supabase project pauses after about a week without use. The GitHub Action
`.github/workflows/keep-supabase-awake.yml` queries the database every three days to keep the
demo online. If it was paused anyway, press **Restore** in the Supabase dashboard.

## Tests

```bash
npm run lint          # ESLint
npm run typecheck     # TypeScript (strict)
npm test              # Vitest unit tests
npm run build && npm start   # production build on :3000, then in another terminal:
npm run test:e2e      # Playwright, desktop and mobile, English and French
```

GitHub Actions runs lint, type checks, unit tests and a production build on every push and
pull request (`.github/workflows/ci.yml`).

Playwright checks every route and link, the security headers, and what an anonymous visitor can
reach through the public API key. The signed-in role tests create users named
`e2e-<timestamp>-…@e2e-clay.dz`; run them with `E2E_ACCOUNTS=1 npm run test:e2e` and delete those
users afterwards:

```sql
delete from public.companies where id in (select company_id from public.profiles p join auth.users u on u.id = p.user_id where u.email like 'e2e-%@e2e-clay.dz');
delete from auth.users where email like 'e2e-%@e2e-clay.dz';
```

## Project structure

```
src/
  app/[locale]/(home)/      Home page
  app/[locale]/(site)/      Every other page: company, lab, shop, impact, passport, signup,
                            login, account, admin
  app/api/                  Route handlers: certificate PDF, email-link callback
  components/               Home animation, site header and footer, forms, sheet, toast
  lib/actions/              Server Actions (each checks identity, role, verification and input)
  lib/                      Supabase clients, auth, guards, validation, rate limit, email, PDF
  i18n/, messages/          Routing and English/French text
  styles/                   Page styles
  proxy.ts                  Locale routing and session refresh
supabase/
  migrations/               Schema, row-level security, workflow functions (apply in order)
  seed.sql                  Demo companies, batches and the three demo logins
tests/
  e2e/                      Playwright
  unit/                     Vitest
```

See `DECISIONS.md` for design and implementation choices.
