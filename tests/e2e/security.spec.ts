import { test, expect, request as pwRequest } from '@playwright/test';
import fs from 'node:fs';

/** Reads the public Supabase URL + publishable key from .env.local (both are public by design). */
function env(): { url: string; key: string } {
  const txt = fs.existsSync('.env.local') ? fs.readFileSync('.env.local', 'utf8') : '';
  const get = (k: string) => process.env[k] ?? txt.match(new RegExp(`^${k}=(.*)$`, 'm'))?.[1]?.trim() ?? '';
  return { url: get('NEXT_PUBLIC_SUPABASE_URL'), key: get('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY') };
}
const { url, key } = env();
const anon = { apikey: key, Authorization: `Bearer ${key}` };

test.describe('visitor (not signed in) via the public API key', () => {
  test.skip(!url || !key, 'Supabase env not configured');

  for (const table of ['batches', 'sites', 'verification_documents', 'lab_requests', 'certificates', 'tracking_events', 'quotes', 'quote_items', 'audit_log', 'profiles']) {
    test(`cannot read ${table}`, async () => {
      const api = await pwRequest.newContext();
      const res = await api.get(`${url}/rest/v1/${table}?select=*`, { headers: anon });
      const body = await res.text();
      // Either refused outright, or an empty list: never rows.
      expect(res.status() >= 400 || body.trim() === '[]', `${table}: ${res.status()} ${body.slice(0, 80)}`).toBe(true);
    });
  }

  test('cannot read private company columns (NIF, RC, phone)', async () => {
    const api = await pwRequest.newContext();
    for (const col of ['nif', 'rc_number', 'phone', 'email_domain']) {
      const res = await api.get(`${url}/rest/v1/companies?select=${col}`, { headers: anon });
      expect(res.status(), col).toBeGreaterThanOrEqual(400);
    }
  });

  test('cannot write anything', async () => {
    const api = await pwRequest.newContext();
    const tries = [
      ['companies', { legal_name: 'x', role: 'oil_company', email_domain: 'x.dz', status: 'verified' }],
      ['profiles', { user_id: '00000000-0000-4000-8000-000000000000', company_id: '00000000-0000-4000-8000-000000000000', is_admin: true }],
      ['batches', { company_id: '00000000-0000-4000-8000-000000000000', site_id: '00000000-0000-4000-8000-000000000000', waste_type: 'drilling_mud', quantity_t: 1 }],
    ] as const;
    for (const [table, row] of tries) {
      const res = await api.post(`${url}/rest/v1/${table}`, { headers: { ...anon, 'Content-Type': 'application/json' }, data: row });
      expect(res.status(), table).toBeGreaterThanOrEqual(400);
    }
  });

  test('cannot call account or workflow functions', async () => {
    const api = await pwRequest.newContext();
    for (const fn of ['my_account', 'list_waste', 'decide_lab_request', 'issue_certificate', 'admin_companies', 'admin_set_company_status', 'lab_jobs', 'marketplace_batches', 'batch_detail', 'create_quote']) {
      const res = await api.post(`${url}/rest/v1/rpc/${fn}`, { headers: { ...anon, 'Content-Type': 'application/json' }, data: {} });
      expect(res.status(), fn).toBeGreaterThanOrEqual(400);
    }
  });

  test('cannot list or download verification documents', async () => {
    const api = await pwRequest.newContext();
    const list = await api.post(`${url}/storage/v1/object/list/verification-docs`, { headers: { ...anon, 'Content-Type': 'application/json' }, data: { prefix: '' } });
    const body = await list.text();
    expect(list.status() >= 400 || body.trim() === '[]', body.slice(0, 80)).toBe(true);
    const pub = await api.get(`${url}/storage/v1/object/public/verification-docs/anything.pdf`);
    expect(pub.status()).toBeGreaterThanOrEqual(400);
  });
});

test.describe('app', () => {
  test('sends security headers', async ({ request }) => {
    const res = await request.get('/en');
    const h = res.headers();
    expect(h['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(h['x-content-type-options']).toBe('nosniff');
    expect(h['x-frame-options']).toBe('DENY');
    expect(h['referrer-policy']).toBe('strict-origin-when-cross-origin');
    expect(h['permissions-policy']).toContain('camera=()');
    expect(h['x-powered-by']).toBeUndefined();
  });

  test('certificate PDF needs a signed-in user', async ({ request }) => {
    const res = await request.get('/api/certificates/00000000-0000-4000-8000-000000000000');
    expect(res.status()).toBe(401);
  });

  test('public passport page shows no private data', async ({ page }) => {
    await page.goto('/en/passport/CLAY-BP-0000');
    const html = await page.content();
    for (const word of ['nif', 'rc_number', 'phone', 'lat', 'lng', 'storage_path', 'email']) {
      expect(html.toLowerCase()).not.toContain(`"${word}"`);
    }
  });

  test('auth callback never redirects off-site', async ({ request }) => {
    const res = await request.get('/api/auth/callback?next=//evil.com', { maxRedirects: 0 });
    expect(res.status()).toBe(307);
    expect(res.headers().location).not.toContain('evil.com');
  });
});

/**
 * Two-company tests (A vs B, self-promotion, unverified blocking, private document URLs).
 * They need the workflow migration applied and "Confirm email" off, then run with E2E_ACCOUNTS=1.
 * Test users are created with the prefix e2e-<timestamp> and must be deleted afterwards
 * (see README → "Delete test accounts").
 */
test.describe('signed-in roles', () => {
  test.skip(!process.env.E2E_ACCOUNTS, 'Set E2E_ACCOUNTS=1 once supabase/manual/apply_all.sql is applied');

  async function signUp(email: string, role: string, name: string) {
    const api = await pwRequest.newContext();
    const r = await api.post(`${url}/auth/v1/signup`, {
      headers: { apikey: key, 'Content-Type': 'application/json' },
      data: { email, password: 'Brick2026test', data: { role, legal_name: name } },
    });
    const j = await r.json();
    expect(j.access_token, `sign-up ${email}`).toBeTruthy();
    return { token: j.access_token as string, api };
  }
  const stamp = Date.now();

  test('a user cannot make themselves admin or verified', async () => {
    const a = await signUp(`e2e-${stamp}-a@e2e-clay.dz`, 'oil_company', `[E2E A ${stamp}]`);
    const h = { apikey: key, Authorization: `Bearer ${a.token}`, 'Content-Type': 'application/json', Prefer: 'return=representation' };
    const me = await (await a.api.post(`${url}/rest/v1/rpc/my_account`, { headers: h, data: {} })).json();
    const cid = me[0].company_id;
    const promote = await a.api.patch(`${url}/rest/v1/companies?id=eq.${cid}`, { headers: h, data: { status: 'verified' } });
    expect(promote.status()).toBeGreaterThanOrEqual(400);
    const admin = await a.api.patch(`${url}/rest/v1/profiles?company_id=eq.${cid}`, { headers: h, data: { is_admin: true } });
    expect(admin.status()).toBeGreaterThanOrEqual(400);
    const role = await a.api.patch(`${url}/rest/v1/companies?id=eq.${cid}`, { headers: h, data: { role: 'lab' } });
    expect(role.status()).toBeGreaterThanOrEqual(400);
  });

  test('an unverified oil company cannot list waste, even calling the database directly', async () => {
    const a = await signUp(`e2e-${stamp}-b@e2e-clay.dz`, 'oil_company', `[E2E B ${stamp}]`);
    const h = { apikey: key, Authorization: `Bearer ${a.token}`, 'Content-Type': 'application/json' };
    const r = await a.api.post(`${url}/rest/v1/rpc/list_waste`, { headers: h, data: { p_waste_type: 'drilling_mud', p_quantity: 10, p_site_name: 'Field X' } });
    expect(r.status()).toBeGreaterThanOrEqual(400);
    expect(await r.text()).toContain('not_verified');
  });

  test('company A cannot read company B data or B files', async () => {
    const a = await signUp(`e2e-${stamp}-c@e2e-clay.dz`, 'oil_company', `[E2E C ${stamp}]`);
    const b = await signUp(`e2e-${stamp}-d@e2e-clay.dz`, 'lab', `[E2E D ${stamp}]`);
    const hb = { apikey: key, Authorization: `Bearer ${b.token}`, 'Content-Type': 'application/json' };
    const bMe = await (await b.api.post(`${url}/rest/v1/rpc/my_account`, { headers: hb, data: {} })).json();
    const bid = bMe[0].company_id;
    // B uploads a private document into its own folder.
    const up = await b.api.post(`${url}/storage/v1/object/verification-docs/${bid}/rc_extract/e2e.pdf`, {
      headers: { apikey: key, Authorization: `Bearer ${b.token}`, 'Content-Type': 'application/pdf' }, data: Buffer.from('%PDF-1.4\n%e2e\n'),
    });
    expect(up.status()).toBeLessThan(300);
    const ha = { apikey: key, Authorization: `Bearer ${a.token}`, 'Content-Type': 'application/json' };
    for (const t of ['sites', 'verification_documents']) {
      const r = await a.api.get(`${url}/rest/v1/${t}?company_id=eq.${bid}&select=*`, { headers: ha });
      expect(await r.text(), t).toBe('[]');
    }
    const steal = await a.api.get(`${url}/storage/v1/object/verification-docs/${bid}/rc_extract/e2e.pdf`, { headers: { apikey: key, Authorization: `Bearer ${a.token}` } });
    expect(steal.status()).toBeGreaterThanOrEqual(400);
    const sign = await a.api.post(`${url}/storage/v1/object/sign/verification-docs/${bid}/rc_extract/e2e.pdf`, { headers: ha, data: { expiresIn: 60 } });
    expect(sign.status()).toBeGreaterThanOrEqual(400);
    // B's own signed URL works, then stops working after it expires.
    const own = await (await b.api.post(`${url}/storage/v1/object/sign/verification-docs/${bid}/rc_extract/e2e.pdf`, { headers: hb, data: { expiresIn: 2 } })).json();
    const signedUrl = `${url}/storage/v1${own.signedURL}`;
    expect((await a.api.get(signedUrl)).status()).toBe(200);
    await new Promise((r) => setTimeout(r, 4000));
    expect((await a.api.get(signedUrl)).status()).toBeGreaterThanOrEqual(400);
  });
});
