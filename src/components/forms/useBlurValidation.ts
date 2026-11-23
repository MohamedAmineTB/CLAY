'use client';

import { useCallback, useRef, useState, type FormEvent } from 'react';

/** A rule returns an error message, or '' when the value is fine. */
export type Rule = (value: string) => string;
type Valued = { currentTarget: { value: string } };
type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

/**
 * Prototype form rules (app.js `wire`): errors show only after leaving a field, clear on focus
 * or typing, the submit button is never disabled, and submit focuses the first invalid field.
 */
export function useBlurValidation(rules: Record<string, Rule>) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const touched = useRef<Set<string>>(new Set());
  const skipFocus = useRef<string | null>(null);

  const set = useCallback((name: string, msg: string) => setErrors((e) => (e[name] === msg ? e : { ...e, [name]: msg })), []);

  const bind = (name: string) => ({
    name,
    'aria-invalid': errors[name] ? (true as const) : undefined,
    onBlur: (e: Valued) => {
      touched.current.add(name);
      set(name, rules[name](e.currentTarget.value.trim()));
    },
    onFocus: () => {
      if (skipFocus.current === name) { skipFocus.current = null; return; }
      if (errors[name]) set(name, '');
    },
    onInput: (e: Valued) => {
      if (errors[name]) set(name, '');
      else if (touched.current.has(name) && !rules[name](e.currentTarget.value.trim())) set(name, '');
    },
    onChange: (e: Valued) => {
      if (errors[name] && !rules[name](e.currentTarget.value.trim())) set(name, '');
    },
  });

  /** Checks every rule; focuses the first invalid field. Returns true when the form is valid. */
  const validate = (form: HTMLFormElement): boolean => {
    const next: Record<string, string> = {};
    let first: Control | null = null;
    for (const name of Object.keys(rules)) {
      touched.current.add(name);
      const el = form.elements.namedItem(name) as Control | null;
      const msg = rules[name]((el?.value ?? '').trim());
      next[name] = msg;
      if (msg && !first && el) first = el;
    }
    setErrors(next);
    if (first) {
      skipFocus.current = first.name;
      first.focus();
      const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
      first.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
      return false;
    }
    return true;
  };

  /** Use as a form's onSubmit when it posts to a server action: blocks submission if invalid. */
  const onSubmit = (e: FormEvent<HTMLFormElement>) => { if (!validate(e.currentTarget)) e.preventDefault(); };

  const reset = () => { touched.current.clear(); setErrors({}); };

  return { errors, bind, onSubmit, validate, reset, setError: set };
}

/** Number rule from app.js (`data-num`, `data-max`). */
export const numberRule = (requiredMsg: string, numMsg: string, maxMsg: (max: number) => string, max?: number, required = true): Rule => (v) => {
  if (!v) return required ? requiredMsg : '';
  const n = parseFloat(v.replace(',', '.'));
  if (!(n > 0) || !/^\d+([.,]\d+)?$/.test(v)) return numMsg;
  if (max && n > max) return maxMsg(max);
  return '';
};
