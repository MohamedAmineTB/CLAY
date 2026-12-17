// Database reads: throw on a failed read so the page shows the error screen
// (src/app/[locale]/(site)/error.tsx) instead of quietly showing empty lists or zeros.
type DbError = { message: string } | null | undefined;

export function failIf(what: string, ...errors: DbError[]): void {
  const e = errors.find(Boolean);
  if (e) throw new Error(`${what} failed: ${e.message}`);
}

export function must<T>(res: { data: unknown; error: DbError }, what: string): T {
  failIf(what, res.error);
  return res.data as T;
}
