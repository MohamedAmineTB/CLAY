'use client';

import { useEffect, useRef, useState, useTransition, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { advanceBatch } from '@/lib/actions/lab';
import { toast } from '@/lib/toast';

/** "Copy batch number" (prototype behaviour, with the same toasts). */
export function CopyButton({ code, label, done, fail }: { code: string; label: string; done: string; fail: string }) {
  return (
    <button className="pill k" type="button" id="cp" onClick={async () => {
      try { await navigator.clipboard.writeText(code); toast(done); } catch { toast(fail); }
    }}>{label}</button>
  );
}

/** Tracking line: the green fill grows to the current step once the route is revealed (batch.html). */
export function RouteFill({ fraction, children }: { fraction: number; children: ReactNode }) {
  const route = useRef<HTMLDivElement>(null);
  const fill = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const r = route.current, f = fill.current;
    if (!r || !f) return;
    const go = () => {
      if (matchMedia('(max-width:820px)').matches) { f.style.width = '3px'; f.style.height = `calc((100% - 62px) * ${fraction})`; }
      else { f.style.height = '3px'; f.style.width = `calc((100% - 100%/6) * ${fraction})`; }
    };
    let t: ReturnType<typeof setTimeout> | undefined;
    const onReveal = () => { t = setTimeout(go, 150); };
    const onResize = () => { if (f.style.width) go(); };
    r.addEventListener('revealed', onReveal);
    window.addEventListener('resize', onResize);
    if (document.documentElement.classList.contains('anim-done')) go();
    return () => { r.removeEventListener('revealed', onReveal); window.removeEventListener('resize', onResize); clearTimeout(t); };
  }, [fraction]);
  return (
    <div className="route" id="route" data-reveal="fade" ref={route}>
      <div className="rail" /><div className="fill" id="fill" ref={fill} />
      {children}
    </div>
  );
}

/** Assigned lab moves the batch along: on the road -> at the plant -> recycled. */
export function BatchActions({ batchId, code, status }: { batchId: string; code: string; status: 'certified' | 'on_the_road' | 'at_plant' }) {
  const t = useTranslations('batch');
  const tg = useTranslations('gate');
  const router = useRouter();
  const [trucks, setTrucks] = useState('');
  const [pending, start] = useTransition();
  return (
    <div className="acts" style={{ marginTop: 18 }}>
      {status === 'certified' ? (
        <div className="field" style={{ maxWidth: 180 }}>
          <label htmlFor="tl">{t('trucks')}</label>
          <input id="tl" inputMode="numeric" value={trucks} placeholder={t('trucksPh')} maxLength={3} onChange={(e) => setTrucks(e.target.value.replace(/\D/g, ''))} />
        </div>
      ) : null}
      <button className="pill f" type="button" aria-busy={pending || undefined} style={{ alignSelf: 'flex-end' }} onClick={() => start(async () => {
        const res = await advanceBatch({ batchId, truckLoads: trucks || undefined });
        if (!res.ok) { toast(res.error === 'not_verified' ? tg('needVerified') : tg('error')); return; }
        toast(t('advanced', { id: code }));
        router.refresh();
      })}>{t(`next.${status}`)}</button>
    </div>
  );
}
