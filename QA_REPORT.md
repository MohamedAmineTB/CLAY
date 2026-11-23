# QA report

Date: 2026-11-19. Production build (`next build && next start`) on Windows 11, Chromium (Playwright 1.65).

## Automated

| Check | Result |
|---|---|
| `npm run lint` | ✅ clean |
| `npm run typecheck` | ✅ clean |
| `npm test` (Vitest) | ✅ 16 / 16 (NIF, NIS, RC, work email, password, optional sign-up fields, documents per role, quantities, open-redirect guard) |
| `next build` | ✅ |
| `npm audit` | ✅ 0 vulnerabilities |
| Playwright, desktop 1440×900 + mobile 390×844 | ✅ 100 passed · 6 skipped (signed-in role tests, need the pending migration) |
| Supabase security advisors | 2 WARN, both explained in SECURITY_REPORT.md (intended function, dashboard switch) |
| RLS | ON for all 13 public tables |

### Part 1: no more 404s

The cause: the pages behind the header and footer links had never been created. Only home, login and account existed. Every page from design-reference now exists.

`tests/e2e/routes.spec.ts`, run in EN and FR at both sizes, checks:
- 6 public pages answer 200 with no "Page not found"
- 8 protected pages send a visitor to `/login?next=…`
- the passport page answers without error
- every link on home, shop, header and footer answers below 400 and never shows the 404 page
- an unknown path shows the styled 404

## Visual check against design-reference

| Page | Desktop / mobile, EN / FR | Differences |
|---|---|---|
| Home | 62 screenshot pairs | Page heights identical (9671 / 9753 / 12211 / 12413 px). No console errors, no horizontal scroll. Pixel differences only in the animated canvas, blinking lights and route dashes (<1 %). |
| Login | full page | Intended: the "Try a demo account" panel is gone (no demo accounts), "Forgot your password?" is now a link to the real reset flow. Otherwise identical. |
| Sign-up | full page | Intended (Part 3): a short line explaining what each account type does; step 4 is "Done" instead of "Email code"; optional fields carry an example placeholder and "Optional. You can add this later from your account." |
| Company, lab, batch, find waste | — | **Not compared yet**: these pages need a signed-in account, and accounts can't be created until the pending migration is applied. |

Reduced motion (home): identical to the prototype (pause button hidden, content visible, final numbers shown).

## Not done yet, and why

The Claude Code session was not allowed to write to the Supabase database: every write was declined automatically, even after approval. Until `supabase/manual/apply_all.sql` is applied:

- the two earlier test accounts still exist in Supabase Auth (they're removed from the code, seed and notes; Storage was already empty)
- sign-up, listing waste, lab requests, certificates, quotes and admin approval can't save anything (pages load, actions return a generic error)
- the manual browser walkthrough (sign up as oil company and lab, use each page, sign out) and the signed-in Playwright role tests are pending
- the visual check of the company and lab pages is pending
- design-reference/, docs/, CLAUDE_CODE_PROMPT.md and START_HERE.md stay in place until that check passes (they are git-ignored, so they won't be pushed)

No test accounts were created during this pass, so none need deleting.
