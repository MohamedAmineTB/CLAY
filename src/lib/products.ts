import 'server-only';
import { createClient } from '@/lib/supabase/server';
import { failIf } from '@/lib/must';
import type { Product } from '@/app/[locale]/(site)/shop/ShopClient';

type ProductRow = {
  id: string; category: string; name_en: string; name_fr: string; spec_en: string; spec_fr: string; unit: string;
  price_dzd: number | null; waste_t_per_unit: number; texture: string; source_batch_id: string | null; maker_company_id: string;
};

/** Public product list + maker names + passport codes (all public data). */
export async function loadProducts(locale: string): Promise<Product[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from('products')
    .select('id, category, name_en, name_fr, spec_en, spec_fr, unit, price_dzd, waste_t_per_unit, texture, source_batch_id, maker_company_id')
    .order('created_at', { ascending: false }).limit(200);
  failIf('products', error);
  const rows = (data ?? []) as ProductRow[];
  const makers = [...new Set(rows.map((r) => r.maker_company_id))];
  const batches = rows.map((r) => r.source_batch_id).filter((x): x is string => !!x);
  const [{ data: cos, error: e1 }, { data: pass, error: e2 }] = await Promise.all([
    makers.length ? supabase.from('companies').select('id, legal_name').in('id', makers) : Promise.resolve({ data: [], error: null }),
    batches.length ? supabase.from('passports').select('code, batch_id').in('batch_id', batches) : Promise.resolve({ data: [], error: null }),
  ]);
  failIf('product makers', e1, e2);
  const name = new Map((cos ?? []).map((c: { id: string; legal_name: string }) => [c.id, c.legal_name]));
  const code = new Map((pass ?? []).map((p: { code: string; batch_id: string }) => [p.batch_id, p.code]));
  return rows.map((r) => ({
    id: r.id, category: r.category, texture: r.texture,
    name: locale === 'fr' ? r.name_fr : r.name_en, spec: locale === 'fr' ? r.spec_fr : r.spec_en,
    unit: r.unit, price: r.price_dzd == null ? null : Number(r.price_dzd), t: Number(r.waste_t_per_unit),
    maker: name.get(r.maker_company_id) ?? '', passport: r.source_batch_id ? code.get(r.source_batch_id) ?? null : null,
  }));
}

