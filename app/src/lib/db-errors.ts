/** Kode error Postgres 23505 (unique_violation), juga saat dibungkus DrizzleQueryError. */
export function isUniqueViolation(e: unknown, constraint?: string): boolean {
  let cur: unknown = e;
  for (let i = 0; i < 3 && cur; i++) {
    const err = cur as { code?: string; constraint?: string; cause?: unknown };
    if (err.code === "23505") return constraint ? err.constraint === constraint : true;
    cur = err.cause;
  }
  return false;
}
