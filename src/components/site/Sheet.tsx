'use client';

import { forwardRef, useImperativeHandle, useRef, type FormEvent, type ReactNode, type Ref } from 'react';

export type SheetHandle = { open: (opener?: HTMLElement | null) => void; close: () => void };

type Props = {
  id: string;
  title: string;
  sub?: ReactNode;
  closeLabel: string;
  children: ReactNode;
  footer: ReactNode;
  onSubmit?: (e: FormEvent<HTMLFormElement>) => void;
  formRef?: Ref<HTMLFormElement>;
};

/** Slide-over <dialog class="sheet"> from app.js: backdrop click closes, Esc closes, focus returns to the opener. */
export const Sheet = forwardRef<SheetHandle, Props>(function Sheet({ id, title, sub, closeLabel, children, footer, onSubmit, formRef }, ref) {
  const d = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  useImperativeHandle(ref, () => ({
    open: (o) => {
      opener.current = o ?? (document.activeElement as HTMLElement | null);
      d.current?.showModal();
      const f = d.current?.querySelector<HTMLElement>('input,select,textarea');
      if (f) setTimeout(() => f.focus(), 60);
    },
    close: () => d.current?.close(),
  }));
  return (
    <dialog
      className="sheet"
      id={id}
      ref={d}
      aria-labelledby={`${id}-h`}
      onClick={(e) => { if (e.target === d.current) d.current?.close(); }}
      onClose={() => opener.current?.focus?.()}
    >
      <form noValidate style={{ display: 'contents' }} onSubmit={onSubmit} ref={formRef}>
        <div className="sheet-h">
          <div><h2 id={`${id}-h`}>{title}</h2>{sub ? <p>{sub}</p> : null}</div>
          <button className="xbtn" type="button" aria-label={closeLabel} onClick={() => d.current?.close()}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </div>
        <div className="sheet-b"><div className="form">{children}</div></div>
        <div className="sheet-f">{footer}</div>
      </form>
    </dialog>
  );
});
