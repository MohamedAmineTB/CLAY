/** Enum values shared by client and server (mirror the Postgres enums). */
export const WASTE_TYPES = ['cuttings_obm', 'cuttings_wbm', 'drilling_mud', 'sludge_tank_bottoms', 'sludge_separator'] as const;
export type WasteType = (typeof WASTE_TYPES)[number];

export const METALS = ['within', 'above'] as const;
export const TREATMENTS = ['thermal_desorption', 'solidification', 'bioremediation'] as const;
export const SAFE_USES = ['bricks', 'blocks', 'paving', 'road_base', 'none'] as const;
export const CATEGORIES = ['brick', 'block', 'pave', 'road'] as const;
export const TEXTURES = ['brick', 'hollow', 'block', 'kerb', 'pave', 'road'] as const;
export const DOC_KINDS = ['rc_extract', 'tax_card', 'authorization_letter', 'algerac_accreditation', 'environmental_permit'] as const;
export type DocKind = (typeof DOC_KINDS)[number];

/** Documents asked for each account type (signup.html DOCS). */
export const DOCS_FOR: Record<'oil_company' | 'lab' | 'builder', DocKind[]> = {
  oil_company: ['rc_extract', 'tax_card', 'authorization_letter'],
  lab: ['rc_extract', 'tax_card', 'algerac_accreditation', 'environmental_permit'],
  builder: ['rc_extract', 'tax_card'],
};

/** Upload limits (also enforced by the storage bucket). */
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
export const UPLOAD_TYPES: Record<string, string> = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png' };

/** Free email providers that can't prove a company (prototype rule). */
export const FREE_EMAIL = /@(gmail|yahoo|hotmail|outlook|live|icloud|aol|ymail|protonmail|proton|gmx|mail|yandex)\./i;
