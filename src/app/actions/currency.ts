"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { CURRENCY_COOKIE, isCurrency, type Currency } from "@/lib/currency";

/** Saves the visitor's display currency: in the account when signed in, and in the browser either way. */
export async function setCurrency(currency: Currency) {
  if (!isCurrency(currency)) return;
  (await cookies()).set(CURRENCY_COOKIE, currency, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) await supabase.from("profiles").update({ preferred_currency: currency }).eq("id", user.id);
  revalidatePath("/", "layout");
}
