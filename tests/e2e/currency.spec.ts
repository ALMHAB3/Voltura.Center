import { expect, test } from "@playwright/test";
import { ADMIN, register, signIn, uniqueEmail } from "./helpers";

// Demo data: ASUS VivoBook 15 = $490, 12% off; the demo rate is 5 LYD per USD.
const PRODUCT = "/product/asus-vivobook-15";
const priceBlock = (page: import("@playwright/test").Page) => page.locator("#main").locator(".text-3xl").first();

test("a guest switches between dinar and dollar", async ({ page, isMobile }) => {
  await page.goto(PRODUCT);
  await expect(priceBlock(page)).toHaveText("2,160 د.ل"); // ceil5(2,450 × 0.88)

  if (isMobile) {
    await page.getByRole("button", { name: "القائمة" }).click();
    await page.getByRole("dialog").getByRole("radio", { name: "الدولار" }).click();
    await page.getByRole("button", { name: "إغلاق القائمة" }).click();
  } else {
    await page.getByRole("radio", { name: "الدولار" }).click();
  }
  await expect(priceBlock(page)).toHaveText("$431.20"); // 490 × 0.88, dollars only
  await expect(priceBlock(page)).not.toContainText("د.ل");

  // The choice is remembered on the next page, and checkout shows the dinar amount due.
  await page.locator("#main").getByRole("button", { name: "أضف للسلة" }).first().click();
  await page.goto("/checkout");
  await page.getByLabel("المدينة").selectOption({ index: 1 });
  await expect(page.getByText("المبلغ المطلوب بالدينار")).toBeVisible();
});

test("a signed-in customer's currency is saved in their account", async ({ page, browser }) => {
  const email = uniqueEmail("currency");
  await register(page, email);
  await page.goto(PRODUCT);
  const usd = page.getByRole("radio", { name: "الدولار" });
  if (await usd.isVisible()) await usd.click();
  else {
    await page.getByRole("button", { name: "القائمة" }).click();
    await page.getByRole("dialog").getByRole("radio", { name: "الدولار" }).click();
  }
  await expect(priceBlock(page)).toHaveText("$431.20");

  // A fresh browser (no cookie) picks the choice up from the account after sign-in.
  const other = await browser.newPage();
  await signIn(other, email, "Customer123!");
  await other.goto(PRODUCT);
  await expect(priceBlock(other)).toHaveText("$431.20");
  await other.close();
});

test("the admin's exchange rate reprices products, rounded up to 5", async ({ page }) => {
  await signIn(page, ADMIN.email, ADMIN.password, "/admin");
  await page.goto("/admin/settings");
  await page.getByLabel("كم ديناراً يساوي الدولار؟").fill("6.8");
  await page.getByRole("button", { name: "حفظ وتحديث الأسعار" }).click();
  await expect(page.getByText(/تم حفظ سعر الصرف/)).toBeVisible();

  await page.goto("/product/xiaomi-redmi-buds-5"); // $32 × 6.8 = 217.6 → 220
  await expect(priceBlock(page)).toHaveText("220 د.ل");
  await page.goto(PRODUCT); // $490 × 6.8 = 3,332 → 3,335; 12% off: 2,934.8 → 2,935
  await expect(priceBlock(page)).toHaveText("2,935 د.ل");

  await page.goto("/admin/settings"); // back to the demo rate for the other tests
  await page.getByLabel("كم ديناراً يساوي الدولار؟").fill("5");
  await page.getByRole("button", { name: "حفظ وتحديث الأسعار" }).click();
  await expect(page.getByText(/تم حفظ سعر الصرف/)).toBeVisible();
});
