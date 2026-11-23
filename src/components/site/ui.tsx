import type { ReactNode } from 'react';

export type BatchStatus = 'waiting_lab' | 'certified' | 'recycler_found' | 'on_the_road' | 'at_plant' | 'recycled' | 'disposal';

const TAG: Record<BatchStatus, string> = {
  waiting_lab: 't-a', certified: 't-g', recycler_found: 't-b', on_the_road: 't-b', at_plant: 't-b', recycled: 't-k', disposal: 't-k',
};

/** Status pill (app.js `OL.tag`). */
export function Tag({ status, label, extra }: { status: BatchStatus; label: string; extra?: string }) {
  return <span className={`tag ${TAG[status]}`}>{label}{extra ? ` · ${extra}` : ''}</span>;
}

export const Chev = () => <svg className="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>;
export const SearchIcon = () => <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>;

/** Field wrapper: label, optional help text, and the blur-first error (app.js `show`). */
export function Field({ id, label, req, opt, help, error, children, className }: {
  id: string; label: ReactNode; req?: boolean; opt?: string; help?: ReactNode; error?: string; children: ReactNode; className?: string;
}) {
  return (
    <div className={`field${error ? ' bad' : ''}${className ? ' ' + className : ''}`}>
      <label htmlFor={id}>
        {label}
        {req ? <> <span className="req" aria-hidden="true">*</span></> : null}
        {opt ? <> <span className="opt">{opt}</span></> : null}
      </label>
      {children}
      {help && !error ? <p className="help" id={`${id}-help`}>{help}</p> : null}
      {error ? <p className="err" id={`${id}-err`}>{error}</p> : null}
    </div>
  );
}

/** aria-describedby matching Field's help/error ids. */
export const describedBy = (id: string, error?: string, hasHelp?: boolean) => (error ? `${id}-err` : hasHelp ? `${id}-help` : undefined);
