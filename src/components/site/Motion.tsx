'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

const GC = '14,107,87';
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const easeOC = (t: number) => 1 - Math.pow(1 - t, 3);

function fmt(el: HTMLElement, v: number) {
  const to = +(el.dataset.to ?? 0), dec = +(el.dataset.dec || 0);
  let s = dec ? v.toFixed(dec) : String(Math.round(v));
  if (to >= 1000) s = s.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  el.textContent = (el.dataset.pre || '') + s + (el.dataset.suf || '');
}

/** Reveal, glitch and count-up behaviour from design-reference/app.js, re-run on every page. */
export function Motion() {
  const pathname = usePathname();
  useEffect(() => {
    const H = document.documentElement;
    const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let alive = true;
    const glitch = (el: HTMLElement, delay = 0) => {
      if (RM) { el.style.opacity = '1'; return; }
      el.animate([
        { offset: 0, opacity: 0, clipPath: 'inset(0 100% 0 0)', transform: 'translateX(-.05em)', textShadow: `-.12em 0 0 rgba(${GC},.8), .07em 0 0 rgba(17,17,17,.25)` },
        { offset: 0.3, opacity: 1, clipPath: 'inset(0 38% 0 0)', transform: 'translateX(.035em)', textShadow: `.09em 0 0 rgba(${GC},.65), -.05em 0 0 rgba(17,17,17,.3)` },
        { offset: 0.55, opacity: 0.8, clipPath: 'inset(0 0% 0 0)', transform: 'translateX(-.018em)', textShadow: `-.045em 0 0 rgba(${GC},.55), .025em 0 0 rgba(17,17,17,.2)` },
        { offset: 0.78, opacity: 1, clipPath: 'inset(0 0% 0 0)', transform: 'translateX(.008em)', textShadow: `.015em 0 0 rgba(${GC},.35), 0 0 0 rgba(17,17,17,0)` },
        { offset: 1, opacity: 1, clipPath: 'inset(0 0% 0 0)', transform: 'translateX(0)', textShadow: `0 0 0 rgba(${GC},0), 0 0 0 rgba(17,17,17,0)` },
      ], { duration: 900, delay, easing: 'steps(14,end)', fill: 'backwards' });
      el.style.opacity = '1';
    };
    const fadeUp = (el: HTMLElement, delay = 0) => {
      if (RM) { el.style.opacity = '1'; return; }
      el.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 600, delay, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'backwards' });
      el.style.opacity = '1';
    };
    const count = (el: HTMLElement, delay = 0) => {
      const to = +(el.dataset.to ?? 0);
      if (RM) { fmt(el, to); return; }
      const st = performance.now() + delay;
      const step = (now: number) => { if (!alive) return; const k = clamp((now - st) / 1400); fmt(el, to * easeOC(k)); if (k < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    };
    const reveal = (el: HTMLElement) => {
      const d = +(el.dataset.d || 0);
      if (el.dataset.reveal === 'glitch') glitch(el, d); else fadeUp(el, d);
      el.querySelectorAll<HTMLElement>('[data-to]').forEach((n) => count(n, d + 60));
      if (el.dataset.to) count(el, d + 60);
      el.dispatchEvent(new CustomEvent('revealed'));
    };
    H.classList.remove('anim-done');
    document.querySelectorAll<HTMLElement>('[data-reveal] [data-to],[data-reveal][data-to]').forEach((n) => { if (!RM) fmt(n, 0); });
    const io = new IntersectionObserver((es) => es.forEach((en) => {
      if (!en.isIntersecting) return;
      io.unobserve(en.target);
      reveal(en.target as HTMLElement);
    }), { threshold: 0, rootMargin: '0px 0px -8% 0px' });
    document.querySelectorAll('[data-reveal]').forEach((el) => io.observe(el));
    const t = setTimeout(() => H.classList.add('anim-done'), 4000);
    return () => { alive = false; io.disconnect(); clearTimeout(t); };
  }, [pathname]);
  return null;
}
