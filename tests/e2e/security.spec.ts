import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { blockWhatsApp, register, uniqueEmail, uniquePhone } from "./helpers";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321";
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

test("guests are sent to sign-in from private pages", async ({ page }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/account\/login\?next=%2Fadmin/);
  await page.goto("/account/addresses");
  await expect(page).toHaveURL(/\/account\/login/);
});

test("a customer cannot open the admin dashboard", async ({ page }) => {
  await register(page, uniqueEmail("noadmin"));
  const res = await page.goto("/admin");
  expect(res?.status()).toBe(404);
  await expect(page.getByText("الصفحة غير موجودة")).toBeVisible();
});

test("a customer cannot read another customer's order", async ({ browser }) => {
  // Customer A places an order.
  const a = await browser.newPage();
  await blockWhatsApp(a);
  await register(a, uniqueEmail("owner"));
  await a.goto("/product/samsung-45w-charger");
  await a.locator("#main").getByRole("button", { name: "اشترِ الآن" }).first().click();
  await a.waitForURL("**/checkout");
  await a.getByLabel("رقم الهاتف").fill(uniquePhone());
  await a.getByLabel("المدينة").selectOption({ index: 1 });
  await a.getByLabel("العنوان بالتفصيل").fill("عنوان اختبار طويل");
  await a.getByRole("button", { name: "تأكيد الطلب" }).click();
  await a.waitForURL(/\/order\//);
  const orderNumber = (await a.locator("strong", { hasText: /^VC-\d+$/ }).textContent())!.trim();

  // The owner sees it in their account.
  await a.goto(`/account/orders/${orderNumber}`);
  await expect(a.getByText("Samsung 45W")).toBeVisible();

  // Customer B tries to open it.
  const b = await browser.newPage();
  await register(b, uniqueEmail("intruder"));
  await b.goto(`/account/orders/${orderNumber}`);
  // Streamed pages keep HTTP 200 and render the not-found screen (marked noindex).
  await expect(b.getByRole("heading", { name: "الصفحة غير موجودة" })).toBeVisible();
  await expect(b.getByText("Samsung 45W")).toHaveCount(0);
  await a.close();
  await b.close();
});

test("prices cannot be changed from the browser", async () => {
  const supabase = createClient(url, anonKey);
  const before = await supabase.from("products").select("price").eq("slug", "hp-250-g10").single();
  const update = await supabase.from("products").update({ price: 1 }).eq("slug", "hp-250-g10").select();
  expect(update.data ?? []).toHaveLength(0);
  const after = await supabase.from("products").select("price").eq("slug", "hp-250-g10").single();
  expect(after.data?.price).toBe(before.data?.price);

  // Orders cannot be inserted directly either; only place_order() creates them.
  const insert = await supabase.from("orders").insert({
    payment_method: "cash", customer_name: "x", phone: "0910000000", city_name: "x", address: "x",
    subtotal: 1, product_discount: 0, total: 1,
  });
  // (orders have no cost column any more; costs live in admin-only tables)
  expect(insert.error).not.toBeNull();
});

test("cost prices are hidden from visitors and customers", async () => {
  const visitor = createClient(url, anonKey);
  const products = await visitor.from("products").select("cost_price").limit(1);
  expect(products.error).not.toBeNull(); // the column no longer exists on the public table
  const costs = await visitor.from("product_costs").select("cost_price").limit(1);
  expect(costs.data ?? []).toHaveLength(0);

  const customer = createClient(url, anonKey);
  const email = uniqueEmail("cost");
  await customer.auth.signUp({ email, password: "Customer123!" });
  await customer.auth.signInWithPassword({ email, password: "Customer123!" });
  const placed = await customer.rpc("place_order", {
    p_items: [{ product_id: 40, quantity: 1 }],
    p_customer_name: "عميل",
    p_phone: uniquePhone(),
    p_city_id: 1,
    p_address: "عنوان اختبار",
    p_payment_method: "cash",
  });
  expect(placed.error).toBeNull();
  const orderCosts = await customer.from("order_costs").select("cost_total");
  expect(orderCosts.data ?? []).toHaveLength(0);
  const itemCosts = await customer.from("order_item_costs").select("unit_cost");
  expect(itemCosts.data ?? []).toHaveLength(0);
});

test("place_order rejects oversized fields sent straight to the database", async () => {
  const visitor = createClient(url, anonKey);
  const big = "x".repeat(5000);
  const res = await visitor.rpc("place_order", {
    p_items: [{ product_id: 40, quantity: 1 }],
    p_customer_name: big,
    p_phone: uniquePhone(),
    p_city_id: 1,
    p_address: big,
    p_payment_method: "cash",
  });
  expect(res.error?.message).toContain("بيانات الطلب غير صالحة");
});

test("sign-in never redirects to another site", async ({ page }) => {
  await page.route(/^https?:\/\/evil\.example\//, (r) => r.fulfill({ body: "evil" }));
  const email = uniqueEmail("redirect");
  await register(page, email);
  for (const next of ["https://evil.example/x", "//evil.example/x", "/\\evil.example/x"]) {
    await page.goto(`/account/login?next=${encodeURIComponent(next)}`);
    await expect(page).toHaveURL(/^http:\/\/localhost:3000\/account/);
  }
  await page.getByRole("button", { name: "تسجيل الخروج" }).click();
  await page.waitForURL("/");
  await page.goto(`/account/login?next=${encodeURIComponent("/\\evil.example/x")}`);
  await page.getByLabel("البريد الإلكتروني").fill(email);
  await page.getByLabel("كلمة المرور").fill("Customer123!");
  await page.getByRole("button", { name: "تسجيل الدخول" }).click();
  await page.waitForURL(/localhost:3000\/account/);
  expect(new URL(page.url()).host).toBe("localhost:3000");
});

test("security headers block framing", async ({ request }) => {
  const res = await request.get("/");
  expect(res.headers()["x-frame-options"]).toBe("DENY");
  expect(res.headers()["content-security-policy"]).toContain("frame-ancestors 'none'");
});

test("order tracking locks after 5 wrong phone numbers", async ({ page }) => {
  const visitor = createClient(url, anonKey);
  const phone = uniquePhone();
  const placed = await visitor.rpc("place_order", {
    p_items: [{ product_id: 40, quantity: 1 }],
    p_customer_name: "زبون التتبع",
    p_phone: phone,
    p_city_id: 1,
    p_address: "عنوان اختبار",
    p_payment_method: "cash",
  });
  expect(placed.error).toBeNull();
  const orderNumber = (placed.data as { order_number: string }).order_number;

  // The right phone works.
  await page.goto(`/track?order=${orderNumber}&phone=${phone}`);
  await expect(page.getByText("زبون التتبع")).toBeVisible();

  // Five wrong guesses…
  for (let i = 0; i < 5; i++) {
    await page.goto(`/track?order=${orderNumber}&phone=091000000${i}`);
    await expect(page.getByText("لم نجد طلباً بهذه البيانات")).toBeVisible();
  }
  // …then even the right phone is refused for the hour.
  await page.goto(`/track?order=${orderNumber}&phone=${phone}`);
  await expect(page.getByText(/محاولات كثيرة لهذا الطلب/)).toBeVisible();
  await expect(page.getByText("زبون التتبع")).toHaveCount(0);
});
