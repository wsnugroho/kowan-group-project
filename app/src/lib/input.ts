/**
 * Pembersih dan pemeriksa input yang dipakai di semua pintu masuk data
 * (form, argumen server action, parameter URL). Tidak boleh mengimpor kode server.
 */

/** Karakter kontrol, termasuk NUL yang ditolak Postgres. Tab dan baris baru dibiarkan. */
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

export function cleanText(value: string) {
  return value.replace(CONTROL_CHARS, "");
}

/** ID buatan app (`newId`) dan Better Auth: huruf, angka, `-`, `_`. */
const ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

/** Argumen server action dan parameter URL tidak dijamin string, apalagi ID yang sah. */
export function isId(value: unknown): value is string {
  return typeof value === "string" && ID_PATTERN.test(value);
}

/** Kata kunci pencarian dari URL: selalu string pendek tanpa karakter kontrol. */
export function cleanSearch(value: unknown) {
  return typeof value === "string" ? cleanText(value).trim().slice(0, 100) : "";
}

/** Pola ILIKE "mengandung", dengan `%`, `_`, dan `\` dari pengguna dianggap huruf biasa. */
export function containsPattern(search: string) {
  return `%${search.replace(/[\\%_]/g, "\\$&")}%`;
}

/** Slug di URL publik. Sengaja longgar (ID event juga bisa jadi slug), yang penting tanpa karakter aneh. */
export function isSlug(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(value);
}
