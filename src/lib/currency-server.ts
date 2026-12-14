import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { createClient } from "./supabase/server";
import { getCurrentUser } from "./auth";
import { CURRENCY_COOKIE, isCurrency, type Currency } from "./currency";

/** Dinars per dollar, set by the admin. */
export const getUsdRate = cache(async (): Promise<number> => {
  const supabase = await createClient();
  const { data } = await supabase.from("store_settings").select("usd_to_lyd").eq("id", 1).maybeSingle();
  return Number(data?.usd_to_lyd ?? 0);
});

/** Signed-in customers: the currency saved in their account. Guests: the one saved in their browser. */
export const getDisplayCurrency = cache(async (): Promise<Currency> => {
  const current = await getCurrentUser();
  const saved = current?.profile?.preferred_currency;
  if (isCurrency(saved)) return saved;
  const cookie = (await cookies()).get(CURRENCY_COOKIE)?.value;
  return isCurrency(cookie) ? cookie : "LYD";
});
