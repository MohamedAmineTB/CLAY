import { describe, it, expect } from 'vitest';
import { nifSchema, nisSchema, rcSchema, workEmailSchema, passwordSchema, signupSchema, tonsSchema, safeNextPath, optionalNif } from '@/lib/validation';
import { DOCS_FOR, FREE_EMAIL } from '@/lib/domain';

describe('NIF', () => {
  it('accepts 15 or 20 digits, with spaces, dots or dashes', () => {
    expect(nifSchema.parse('000016123456789')).toBe('000016123456789');
    expect(nifSchema.parse('0000 1612.3456-789')).toBe('000016123456789');
    expect(nifSchema.parse('00001612345678900001')).toHaveLength(20);
  });
  it('rejects other lengths and letters', () => {
    for (const v of ['12345', '0000161234567890', '00001612345678A', '']) expect(nifSchema.safeParse(v).success).toBe(false);
  });
  it('is optional on sign-up (empty becomes null)', () => {
    expect(optionalNif.parse('')).toBeNull();
    expect(optionalNif.parse(undefined)).toBeNull();
  });
});

describe('NIS and RC', () => {
  it('NIS has 15 digits', () => {
    expect(nisSchema.safeParse('000016010123456').success).toBe(true);
    expect(nisSchema.safeParse('0000160101234').success).toBe(false);
  });
  it('RC has at least 6 characters', () => {
    expect(rcSchema.safeParse('16/00-1234567B12').success).toBe(true);
    expect(rcSchema.safeParse('16 00').success).toBe(false);
  });
});

describe('work email', () => {
  it('rejects free providers', () => {
    for (const e of ['a@gmail.com', 'b@yahoo.fr', 'c@hotmail.com', 'd@outlook.com', 'e@protonmail.com']) {
      expect(workEmailSchema.safeParse(e).success).toBe(false);
      expect(FREE_EMAIL.test(e)).toBe(true);
    }
  });
  it('accepts company domains and lowercases them', () => {
    expect(workEmailSchema.parse('Ops@Petro-Example.DZ')).toBe('ops@petro-example.dz');
  });
});

describe('password', () => {
  it('needs 8+ characters with letters and digits', () => {
    expect(passwordSchema.safeParse('short1').success).toBe(false);
    expect(passwordSchema.safeParse('onlyletters').success).toBe(false);
    expect(passwordSchema.safeParse('12345678').success).toBe(false);
    expect(passwordSchema.safeParse('brick2026x').success).toBe(true);
  });
});

describe('sign-up', () => {
  const base = { role: 'oil_company', legal_name: 'Sonatrach Hassi Messaoud', email: 'ops@company.dz', password: 'brick2026x' };
  it('only needs email, password, account type and company name', () => {
    const r = signupSchema.safeParse(base);
    expect(r.success).toBe(true);
    if (r.success) expect([r.data.nif, r.data.rc_number, r.data.nis, r.data.algerac_number, r.data.phone]).toEqual([null, null, null, null, null]);
  });
  it('rejects a missing company name or an unknown role', () => {
    expect(signupSchema.safeParse({ ...base, legal_name: '' }).success).toBe(false);
    expect(signupSchema.safeParse({ ...base, role: 'admin' }).success).toBe(false);
  });
  it('still validates optional fields when they are filled', () => {
    expect(signupSchema.safeParse({ ...base, nif: '123' }).success).toBe(false);
    expect(signupSchema.safeParse({ ...base, nif: '000016123456789', rc_number: '16/00-1234567B12' }).success).toBe(true);
  });
  it('asks each account type for the right documents', () => {
    expect(DOCS_FOR.oil_company).toContain('authorization_letter');
    expect(DOCS_FOR.lab).toContain('algerac_accreditation');
    expect(DOCS_FOR.builder).toEqual(['rc_extract', 'tax_card']);
  });
});

describe('quantities', () => {
  const tons = tonsSchema(5000);
  it('accepts "120", "12,5" and "12.5"', () => {
    expect(tons.parse('120')).toBe(120);
    expect(tons.parse('12,5')).toBe(12.5);
    expect(tons.parse('12.5')).toBe(12.5);
  });
  it('rejects zero, negatives, text and amounts over the max', () => {
    for (const v of ['0', '-3', 'abc', '5001']) expect(tons.safeParse(v).success).toBe(false);
  });
});

describe('redirect after sign-in (open-redirect guard)', () => {
  it('keeps same-site paths under a locale', () => {
    expect(safeNextPath('/en/shop', '/en/start')).toBe('/en/shop');
    expect(safeNextPath('/fr/company/batches/abc-123', '/fr/start')).toBe('/fr/company/batches/abc-123');
  });
  it('refuses other sites and tricks', () => {
    for (const v of ['//evil.com', 'https://evil.com', '/en//evil.com', '/\\evil.com', '/de/x', 'javascript:alert(1)', null, 42]) {
      expect(safeNextPath(v, '/en/start')).toBe('/en/start');
    }
  });
});
