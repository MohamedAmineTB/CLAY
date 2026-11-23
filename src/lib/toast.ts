'use client';

let el: HTMLDivElement | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;

/** Bottom toast from design-reference/app.js (role=status, 3.6 s). */
export function toast(msg: string) {
  if (!el || !document.body.contains(el)) {
    el = document.createElement('div');
    el.className = 'toast';
    el.setAttribute('role', 'status');
    document.body.append(el);
  }
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(timer);
  timer = setTimeout(() => el?.classList.remove('show'), 3600);
}
