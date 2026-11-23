'use client';

import { useRef, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { Sheet, type SheetHandle } from '@/components/site/Sheet';
import { Field, describedBy } from '@/components/site/ui';
import { useBlurValidation, numberRule } from '@/components/forms/useBlurValidation';
import { addProduct } from '@/lib/actions/lab';
import { CATEGORIES, TEXTURES } from '@/lib/domain';
import { toast } from '@/lib/toast';

export type MyProduct = { id: string; category: string; name: string; unit: string; price: number | null; batch: string | null };
export type CertBatch = { id: string; public_code: string };

export function ProductsClient({ org, verified, products, batches }: { org: string; verified: boolean; products: MyProduct[]; batches: CertBatch[] }) {
  const t = useTranslations('products');
  const tl = useTranslations('labels');
  const tg = useTranslations('gate');
  const tc = useTranslations('company');
  const ts = useTranslations('shop');
  const locale = useLocale();
  const router = useRouter();
  const sheet = useRef<SheetHandle>(null);
  const [pending, start] = useTransition();
  const req = (v: string) => (v ? '' : t('required'));
  const { errors, bind, validate, reset } = useBlurValidation({
    category: req, name_en: req, name_fr: req, unit: req,
    waste_t_per_unit: numberRule(t('required'), tc('numMsg'), (max) => tc('maxMsg', { max }), 100000),
    price_dzd: numberRule('', tc('numMsg'), (max) => tc('maxMsg', { max }), undefined, false),
  });

  const open = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (!verified) { toast(tg('needVerified')); return; }
    sheet.current?.open(e.currentTarget);
  };
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    if (!validate(form)) return;
    const fd = Object.fromEntries(new FormData(form));
    start(async () => {
      const res = await addProduct(fd);
      if (!res.ok) { toast(res.error === 'not_verified' ? tg('needVerified') : tg('error')); return; }
      sheet.current?.close(); form.reset(); reset();
      toast(t('added', { name: locale === 'fr' ? String(fd.name_fr) : res.data.name }));
      router.refresh();
    });
  };
  const price = (p: number | null) => (p == null ? ts('onRequest') : ts('dzd', { p: new Intl.NumberFormat(locale).format(p) }));

  return (
    <>
      <section className="phead">
        <div>
          <p className="over">{t('over', { name: org })}</p>
          <h1 className="h1"><span className="ln" data-reveal="glitch">{t('h1')}</span></h1>
        </div>
        <div className="pside">
          <p className="lede">{t('lede')}</p>
          <div className="acts"><button className="pill f" type="button" onClick={open}>{t('add')}</button></div>
        </div>
      </section>
      <div className="frame">
        <div className="tbl">
          <table>
            <thead><tr>{(t.raw('th') as string[]).map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
            <tbody>
              {products.map((p) => (
                <tr key={p.id}><td><b>{p.name}</b></td><td>{tl(`category.${p.category}`)}</td><td>{p.unit}</td><td>{price(p.price)}</td><td className="id">{p.batch ?? '—'}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        {products.length === 0 ? <div className="empty"><b>{t('emptyB')}</b>{t('emptyT')}<br /><button className="pill f sm" type="button" style={{ marginTop: 14 }} onClick={open}>{t('add')}</button></div> : null}
      </div>

      <Sheet ref={sheet} id="prodsheet" title={t('sheetH')} sub={t('sheetP')} closeLabel={t('closeX')} onSubmit={submit}
        footer={<><button className="pill k" type="button" onClick={() => sheet.current?.close()}>{t('cancel')}</button><button className="pill f" type="submit" aria-busy={pending || undefined}>{t('save')}</button></>}>
        <Field id="pc" label={t('category')} req error={errors.category}>
          <select id="pc" required defaultValue="" aria-describedby={describedBy('pc', errors.category)} {...bind('category')}>
            <option value="" disabled>—</option>
            {CATEGORIES.map((c) => <option key={c} value={c}>{tl(`category.${c}`)}</option>)}
          </select>
        </Field>
        <div className="row2">
          <Field id="ne" label={t('nameEn')} req error={errors.name_en}><input id="ne" required maxLength={120} aria-describedby={describedBy('ne', errors.name_en)} {...bind('name_en')} /></Field>
          <Field id="nf" label={t('nameFr')} req error={errors.name_fr}><input id="nf" required maxLength={120} aria-describedby={describedBy('nf', errors.name_fr)} {...bind('name_fr')} /></Field>
        </div>
        <Field id="se" label={t('specEn')} opt={tc('optional')}><input id="se" name="spec_en" maxLength={200} /></Field>
        <Field id="sf" label={t('specFr')} opt={tc('optional')}><input id="sf" name="spec_fr" maxLength={200} /></Field>
        <div className="row2">
          <Field id="un" label={t('unit')} req error={errors.unit}><input id="un" required maxLength={60} placeholder={t('unitPh')} aria-describedby={describedBy('un', errors.unit)} {...bind('unit')} /></Field>
          <Field id="tp" label={t('tpu')} req error={errors.waste_t_per_unit}><input id="tp" inputMode="decimal" required placeholder={t('tpuPh')} aria-describedby={describedBy('tp', errors.waste_t_per_unit)} {...bind('waste_t_per_unit')} /></Field>
        </div>
        <Field id="pr" label={t('price')} opt={tc('optional')} help={t('priceHelp')} error={errors.price_dzd}>
          <input id="pr" inputMode="decimal" aria-describedby={describedBy('pr', errors.price_dzd, true)} {...bind('price_dzd')} />
        </Field>
        <Field id="tx" label={t('texture')}>
          <select id="tx" name="texture" defaultValue="brick">{TEXTURES.map((x) => <option key={x} value={x}>{t(`texture_opts.${x}`)}</option>)}</select>
        </Field>
        <Field id="sb" label={t('batch')} opt={tc('optional')}>
          <select id="sb" name="source_batch_id" defaultValue="">
            <option value="">{batches.length ? '—' : t('batchNone')}</option>
            {batches.map((b) => <option key={b.id} value={b.id}>{b.public_code}</option>)}
          </select>
        </Field>
      </Sheet>
    </>
  );
}
