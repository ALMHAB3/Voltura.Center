/** Display currency. Orders are always recorded and paid in dinars; this only changes what customers see. */
export type Currency = "LYD" | "USD";
export const CURRENCY_COOKIE = "vc-currency";

export function isCurrency(value: unknown): value is Currency {
  return value === "LYD" || value === "USD";
}

const usdWhole = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const usdCents = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** "$490" for whole dollars, "$431.20" when there are cents. */
export function formatUsd(value: number | null | undefined): string {
  const v = Math.round((value ?? 0) * 100) / 100;
  return Number.isInteger(v) ? usdWhole.format(v) : usdCents.format(v);
}

/** Dollar price after a percentage discount, to the cent (dinar prices round up to 5 instead). */
export function usdAfterDiscount(priceUsd: number, percent: number): number {
  return percent > 0 ? Math.round(priceUsd * (100 - percent)) / 100 : priceUsd;
}

/** A dinar amount (delivery fee, coupon, total) shown in dollars at the current rate. */
export function lydToUsd(lyd: number, rate: number): number {
  return rate > 0 ? Math.round((lyd / rate) * 100) / 100 : 0;
}

/** Mirrors public.ceil5(): dinar price from dollars, rounded up to the next 5. Admin previews only. */
export function lydFromUsd(usd: number, rate: number): number {
  return Math.ceil((usd * rate) / 5) * 5;
}
