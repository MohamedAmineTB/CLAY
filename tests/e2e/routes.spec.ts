import { test, expect } from '@playwright/test';

const LOCALES = ['en', 'fr'] as const;
/** Public pages: must answer 200 for a visitor. */
const PUBLIC = ['', '/login', '/signup', '/forgot-password', '/shop', '/impact'];
/** Protected pages: a visitor is redirected to /login (never a 404 or 5xx). */
const PROTECTED = ['/company', '/lab', '/lab/find-waste', '/lab/products', '/account', '/admin',
  '/company/batches/00000000-0000-4000-8000-000000000000', '/admin/companies/00000000-0000-4000-8000-000000000000'];

for (const l of LOCALES) {
  for (const p of PUBLIC) {
    test(`${l}${p || '/'} opens for a visitor`, async ({ page }) => {
      const res = await page.goto(`/${l}${p}`);
      expect(res?.status(), `status of /${l}${p}`).toBe(200);
      await expect(page.locator('body')).not.toContainText(l === 'en' ? 'Page not found.' : 'Page introuvable.');
    });
  }
  for (const p of PROTECTED) {
    test(`${l}${p} sends a visitor to sign-in`, async ({ page }) => {
      const res = await page.goto(`/${l}${p}`);
      expect(res?.status()).toBeLessThan(400);
      await expect(page).toHaveURL(new RegExp(`/${l}/login\\?next=`));
    });
  }
  test(`${l} public passport page answers without a server error`, async ({ page }) => {
    const res = await page.goto(`/${l}/passport/CLAY-BP-0000`);
    expect(res?.status()).toBe(200);
  });
}

test('every link in the header, footer and home page works (EN + FR)', async ({ page, request }) => {
  const seen = new Set<string>();
  for (const start of ['/en', '/fr', '/en/shop', '/fr/shop']) {
    await page.goto(start);
    const hrefs = await page.$$eval('a[href^="/"]', (as) => as.map((a) => (a as HTMLAnchorElement).getAttribute('href') ?? ''));
    for (const h of hrefs) seen.add(h.split('#')[0]);
  }
  seen.delete('');
  expect(seen.size).toBeGreaterThan(10);
  for (const href of seen) {
    const res = await request.get(href, { maxRedirects: 5 });
    expect(res.status(), `link ${href}`).toBeLessThan(400);
    expect(await res.text(), `link ${href}`).not.toMatch(/<h1[^>]*>(Page not found\.|Page introuvable\.)<\/h1>/);
  }
});

test('an unknown path shows the styled 404, not a crash', async ({ page }) => {
  const res = await page.goto('/en/this-does-not-exist');
  expect(res?.status()).toBe(404);
  await expect(page.locator('h1')).toHaveText('Page not found.');
});
