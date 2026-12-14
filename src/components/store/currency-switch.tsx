"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { setCurrency } from "@/app/actions/currency";
import type { Currency } from "@/lib/currency";
import { cn } from "@/lib/cn";
import { useMoney } from "./currency-provider";

const options: { value: Currency; label: string; name: string }[] = [
  { value: "LYD", label: "د.ل", name: "الدينار الليبي" },
  { value: "USD", label: "$", name: "الدولار" },
];

export function CurrencySwitch({ tone = "dark", className }: { tone?: "dark" | "light"; className?: string }) {
  const { currency } = useMoney();
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div
      role="radiogroup"
      aria-label="عملة العرض"
      className={cn("flex items-center rounded-xl p-0.5", tone === "dark" ? "bg-white/10" : "border border-border bg-surface", pending && "opacity-60", className)}
    >
      {options.map((o) => {
        const active = currency === o.value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={o.name}
            disabled={pending}
            onClick={() =>
              !active &&
              start(async () => {
                await setCurrency(o.value);
                // A price range in the URL is in the old currency; drop it.
                const url = new URL(window.location.href);
                if (url.searchParams.has("min") || url.searchParams.has("max")) {
                  url.searchParams.delete("min");
                  url.searchParams.delete("max");
                  url.searchParams.delete("page");
                  router.replace(url.pathname + url.search, { scroll: false });
                }
                router.refresh();
              })
            }
            className={cn(
              "num h-8 min-w-9 rounded-lg px-2 text-sm font-bold transition-colors",
              active ? "bg-primary text-primary-foreground" : tone === "dark" ? "text-ink-muted hover:text-ink-foreground" : "text-muted hover:text-foreground",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
