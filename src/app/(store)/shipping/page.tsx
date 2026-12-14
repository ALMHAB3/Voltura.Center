import type { Metadata } from "next";
import { getCities } from "@/lib/queries";
import { deliveryNote, deliveryRegions, type DeliveryRegion } from "@/lib/site";
import { ProsePage } from "@/components/ui/prose-page";

export const metadata: Metadata = {
  title: "الشحن والتوصيل",
  description: "مدة التوصيل من فولتورا سنتر: المنطقة الغربية من يوم إلى يومين، الشرقية من يومين إلى 4 أيام، الجنوبية من 3 إلى 5 أيام.",
  alternates: { canonical: "/shipping" },
};

export default async function ShippingPage() {
  const cities = await getCities();
  const regions = Object.keys(deliveryRegions) as DeliveryRegion[];
  return (
    <ProsePage title="الشحن والتوصيل" intro={`نوصل إلى كل المدن الليبية. سعر التوصيل ${deliveryNote}.`}>
      <section>
        <h2>مدة التوصيل حسب المنطقة</h2>
        <ul className="!ms-0 grid gap-3 sm:grid-cols-3">
          {regions.map((r) => (
            <li key={r} className="!ms-0 list-none rounded-2xl border border-border bg-surface-2 p-4">
              <p className="font-bold">{deliveryRegions[r].label}</p>
              <p className="text-primary-strong">{deliveryRegions[r].days}</p>
              <p className="mt-1 text-sm leading-6 text-muted">
                {cities
                  .filter((c) => c.region === r)
                  .map((c) => c.name)
                  .join("، ") || "—"}
              </p>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h2>كيف يتم التوصيل؟</h2>
        <ul>
          <li>بعد تأكيد الطلب على واتساب، نجهّزه ونسلّمه لشركة التوصيل.</li>
          <li>يتصل بك المندوب قبل الوصول. ادفع له إذا اخترت الدفع عند الاستلام.</li>
          <li>تابع حالة طلبك في أي وقت من صفحة «تتبع طلبك».</li>
        </ul>
      </section>
    </ProsePage>
  );
}
