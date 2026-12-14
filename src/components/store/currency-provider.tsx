"use client";

import { createContext, useContext, type ReactNode } from "react";
import { formatPrice } from "@/lib/format";
import { formatUsd, lydToUsd, usdAfterDiscount, type Currency } from "@/lib/currency";

type Ctx = { currency: Currency; rate: number };
const CurrencyContext = createContext<Ctx>({ currency: "LYD", rate: 0 });

export function CurrencyProvider({ currency, rate, children }: Ctx & { children: ReactNode }) {
  return <CurrencyContext.Provider value={{ currency, rate }}>{children}</CurrencyContext.Provider>;
}

/** Price formatting in the visitor's chosen currency. */
export function useMoney() {
  const { currency, rate } = useContext(CurrencyContext);
  const usd = currency === "USD" && rate > 0;
  return {
    currency,
    rate,
    isUsd: usd,
    /** A product's list price. */
    list: (lyd: number, priceUsd: number) => (usd ? formatUsd(priceUsd) : formatPrice(lyd)),
    /** A product's price after its discount. */
    sale: (saleLyd: number, priceUsd: number, percent: number) => (usd ? formatUsd(usdAfterDiscount(priceUsd, percent)) : formatPrice(saleLyd)),
    /** Any other dinar amount (delivery, coupon, totals). */
    amount: (lyd: number) => (usd ? formatUsd(lydToUsd(lyd, rate)) : formatPrice(lyd)),
    /** Numeric value of a product's price after discount, in the display currency (for sums). */
    saleValue: (saleLyd: number, priceUsd: number, percent: number) => (usd ? usdAfterDiscount(priceUsd, percent) : saleLyd),
    listValue: (lyd: number, priceUsd: number) => (usd ? priceUsd : lyd),
    /** Formats a number that is already in the display currency. */
    format: (value: number) => (usd ? formatUsd(value) : formatPrice(value)),
    toDisplay: (lyd: number) => (usd ? lydToUsd(lyd, rate) : lyd),
  };
}
