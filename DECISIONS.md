# Decisions

Choices made while rebuilding `design-reference/` as a Next.js app. Visual design, copy, colours,
fonts and animations are unchanged; these notes cover how, and the few places where it couldn't be 1:1.

## Structure
- **Two root layouts.** The home page (`src/app/[locale]/(home)`) and every other page
  (`src/app/[locale]/(site)`) have separate root layouts. The prototype's `index.html` has its own
  stylesheet whose class names (`.logo`, `.pill`, `.over`, `.lede`, `.foot`) clash with `app.css`, and
  the prototype never loads both on one page. Moving between home and other pages is a full page
  load, as in the prototype.
- **Home CSS and SVGs are generated** by `scripts/port-home.mjs` from `design-reference/index.html`
  and `index-fr.html` (`src/styles/home.css`, `IsoField.tsx`, `RigScene.tsx`). Re-run the script
  rather than hand-editing coordinates. French-only rules keep their original position in the
  cascade (later rules in the prototype override some of them), scoped with
  `:where(html[lang=fr])`, which adds no specificity.
- **Home animation engine** (`src/components/home/motion.ts`) is the prototype's inline script, typed,
  with a full teardown function (React StrictMode mounts effects twice in development).

## Styling
- **Tailwind v4 without preflight.** `site.css` imports only Tailwind's theme and utilities layers.
  Preflight would remove link underlines and make inline SVGs `display:block`, both of which the
  prototype relies on. The prototype's own reset in `app.css` stays in charge.
- **Fonts via `next/font`.** It hashes family names, so every `font-family` in the ported CSS and
  SVG text now starts with `var(--font-anton|--font-archivo|--font-jbm)`, followed by the original
  names. The canvas reads `--font-jbm` at runtime for its labels.

## Framework
- **`cacheComponents` is off.** Next 16.4's template enables it. Nearly every page reads the auth
  cookie, which under cacheComponents needs a Suspense boundary around each read. Turning it off
  keeps auth checks simple and explicit.

## New copy (not in the prototype)
- 404 page text (EN/FR) in `messages/*.json` → `common.notFound*`, written in the prototype's voice.

## Database and security
- **Supabase cloud instead of local.** This machine has no Docker or Supabase CLI. With the owner's
  OK, a cloud project `clay-platform` (eu-west-3, Paris) was created. Every schema change is also a
  file in `supabase/migrations/`, so `supabase db reset` reproduces it locally once Docker is installed.
- **Helper functions live in schema `private`**, which the Data API doesn't expose. The prompt's
  `current_role()` is named `private.current_company_role()` because `current_role` is a reserved
  word in Postgres.
- **Private columns are hidden with column grants, not only RLS.** For example, anon and other
  companies can read `companies.id, legal_name, role, status` for verified companies, but never
  `nif`, `phone` or `rc_number`. A user reads their own full record through `public.my_account()`.
  The Supabase advisor flags it (security definer callable by signed-in users). That is
  intentional: it only returns the caller's own row.
- **Status changes and admin flags are guarded twice**: there's no UPDATE grant on those columns, and
  triggers (`private.guard_companies`, `private.guard_profiles`) reject them for anyone except
  admins and platform SQL.
- **Leaked-password protection** (Supabase Auth setting) must be switched on in the dashboard:
  Authentication → Passwords. It can't be set from SQL.

## Sign-in
- **Generic error on failed sign-in.** The prototype said "No account uses this email", which tells
  an attacker which emails exist. The real page says the email and password don't match an
  account, keeping the "create a company account" link.
- **Demo panel** shows only the demo users that actually exist in the database and in
  `DEMO_ACCOUNTS`. Its footnote was rewritten, since accounts no longer live in the browser.
  Demo passwords stay on the server.
- **After sign-in, users land on `/account`** until the oil-company and lab pages are built (then:
  `/company`, `/lab`, `/shop`, as in the prototype).

## Pages and workflow (pass 2)
- **Page CSS is scoped** under `.pg-<page>` (`scripts/scope-page-css.mjs`). In the App Router, page CSS stays loaded after client-side navigation, and the prototype pages reuse class names (`.done`, `.card`, `.step`).
- **Visitors are redirected to /login** on protected pages (owner's request). The prototype's "Not your area" panel is kept for signed-in users in the wrong area.
- **"Sample data" badges removed** where the numbers now come from the database. Unknown values keep visible placeholders: `[legal limit]`, `[X]` bricks, `[X] t` CO₂, `[YOUR PRICE]`, `[value] %`.
- **New status labels** for states the prototype had no tag for: "At the plant" / "À l’usine" (blue) and "Safe disposal" / "Élimination sécurisée" (grey).
- **"Not verified" / "Non vérifié"** replaces "Checks pending" in the badge and banner (owner's request). Verification documents are optional; unverified accounts can browse but not act.
- **Workflow order** follows the spec: accept → `recycler_found`; certificate → `certified` or `disposal`; then the assigned lab records on the road → at the plant → recycled. The tracking line shows every step up to the latest one as done.
- **Find waste map** is Leaflet + OpenStreetMap with muted tiles. Batch positions are rounded to ~5 km in the database, so exact wells never reach the browser.
- **Lab "Your products"** page added (same design language): products have to come from somewhere real for the shop.
- **Cart** lives in the browser (localStorage), which keeps it intact through sign-in. A per-builder cart table was not added.
- **Certificate PDF** is rendered on request by `/api/certificates/[batchId]` after the database confirms the reader may see the batch. Nothing is stored in a bucket.
- **The public passport** is served by `passport_public()`, which returns only public fields.
- **Sign-up in one pass** (owner's request): only email, password, account type and company name are required. The company row is created by a database trigger when the user is confirmed. With "Confirm email" off, that happens immediately.

## December 2026 update

- **Demo data is back.** `supabase/seed.sql` creates three verified demo companies (oil company,
  lab, builder), 9 batches at every stage, certificates, products and passports. It stops if the
  data is already there, so it is safe to run twice. Demo password: `clay-demo-2026` (public on
  purpose, it is a demo).
- **Demo panel** on `/login` shows those three logins when `NEXT_PUBLIC_DEMO_MODE=true`.
  `DEMO_ACCOUNTS` can replace them. A button fills the form and signs in.
- **Placeholders replaced.** Batch page tiles now show tracking steps done and days from listing to
  recycled, read from the batch's own events. Impact page shows recycled batches and tons with a lab
  now (new fields in `impact_stats`). Values we do not have yet say so in words ("check pending",
  "agreed with the recycler") or show "—", instead of `[X]` markers.
- **Errors are shown, not hidden.** A failed database read used to show zeros or empty lists. Now it
  opens an error page with a **Try again** button (`src/lib/must.ts`, `error.tsx`).
- **Hosting.** `.env.production` holds only the public Supabase URL and publishable key, so a Vercel
  deploy needs no settings. The site address falls back to Vercel's production address.
- **Keep-alive.** A GitHub Action pings the database every three days so the free project does not pause.

