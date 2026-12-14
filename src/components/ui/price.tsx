"use client";

import { useMoney } from "@/components/store/currency-provider";
import { cn } from "@/lib/cn";

type Props = {
  price: number;
  salePrice: number;
  priceUsd: number;
  discountPercent: number;
  size?: "sm" | "md" | "lg";
  className?: string;
};

/** A product's price in the visitor's chosen currency (dinar or dollar), never both. */
export function Price({ price, salePrice, priceUsd, discountPercent, size = "md", className }: Props) {
  const money = useMoney();
  const discounted = salePrice < price;
  return (
    <div className={cn("flex flex-wrap items-baseline gap-x-2 gap-y-0.5", className)}>
      <span className={cn("num font-bold text-foreground", size === "sm" && "text-base", size === "md" && "text-lg", size === "lg" && "text-3xl")}>
        {money.sale(salePrice, priceUsd, discountPercent)}
      </span>
      {discounted && (
        <span className={cn("num text-muted line-through", size === "lg" ? "text-lg" : "text-xs")}>{money.list(price, priceUsd)}</span>
      )}
    </div>
  );
}

/** "Save X" badge in the chosen currency. */
export function Savings({ price, salePrice, priceUsd, discountPercent }: Omit<Props, "size" | "className">) {
  const money = useMoney();
  const value = money.listValue(price, priceUsd) - money.saleValue(salePrice, priceUsd, discountPercent);
  return (
    <span className="num rounded-lg bg-sale px-2.5 py-1 text-sm font-bold text-sale-foreground">وفّر {money.format(value)}</span>
  );
}
