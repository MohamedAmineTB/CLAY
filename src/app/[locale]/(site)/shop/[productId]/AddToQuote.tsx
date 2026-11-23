'use client';

import { useRouter } from 'next/navigation';
import { toast } from '@/lib/toast';

/** Adds one unit to the browser cart the shop page reads, then returns to the shop. */
export function AddToQuote({ id, label, done, href }: { id: string; name: string; label: string; done: string; href: string }) {
  const router = useRouter();
  return (
    <button className="pill f" type="button" onClick={() => {
      try {
        const c = JSON.parse(localStorage.getItem('clay-cart') || '{}') as Record<string, number>;
        c[id] = (c[id] || 0) + 1;
        localStorage.setItem('clay-cart', JSON.stringify(c));
      } catch { /* storage unavailable */ }
      toast(done);
      router.push(href);
    }}>{label}</button>
  );
}
