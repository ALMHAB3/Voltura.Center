/**
 * JSON for a <script type="application/ld+json"> tag. "<" is escaped so text such as
 * "</script>" inside a product name or description cannot end the tag and inject HTML.
 */
export function jsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");
}
