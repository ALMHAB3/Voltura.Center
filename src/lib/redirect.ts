/**
 * Returns `target` only when it is a path on this site; anything else becomes `fallback`.
 * Browsers read "/\evil.com" and "//evil.com" as another host, so both are rejected,
 * as are control characters and anything that resolves to a different origin.
 */
export function safeRedirect(target: unknown, fallback = "/account"): string {
  if (typeof target !== "string" || !target.startsWith("/")) return fallback;
  if (target.startsWith("//") || target.includes("\\") || /[\u0000-\u001f\u007f]/.test(target)) return fallback;
  try {
    const base = "http://local.invalid";
    const url = new URL(target, base);
    if (url.origin !== base) return fallback;
    return url.pathname + url.search + url.hash;
  } catch {
    return fallback;
  }
}
