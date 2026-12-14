import type { Metadata } from "next";
import { ProsePage } from "@/components/ui/prose-page";
import { site } from "@/lib/site";

export const metadata: Metadata = { title: "من نحن", description: site.description, alternates: { canonical: "/about" } };

export default function AboutPage() {
  return (
    <ProsePage title="من نحن" intro={site.tagline}>
      <section>
        <h2>فولتورا سنتر</h2>
        <p>
          فولتورا سنتر متجر إلكترونيات مقرّه مصراتة. نوفّر اللابتوبات والهواتف والشاشات وقطع الكمبيوتر وتجهيزات الألعاب والإكسسوارات، ونوصلها
          إلى كل المدن الليبية، من الغرب إلى الشرق والجنوب.
        </p>
      </section>
      <section>
        <h2>ما نلتزم به</h2>
        <ul>
          <li>منتجات أصلية، مع ضمان واضح على كل منتج.</li>
          <li>أسعار معلنة بالدينار الليبي أو بالدولار حسب اختيارك، وسعر التوصيل يُحتسب مع السعر.</li>
          <li>نؤكد كل طلب معك على واتساب قبل الشحن، حتى تعرف كل التفاصيل قبل أن تدفع.</li>
          <li>طرق دفع متعددة: كاش عند الاستلام، حوالة مصرفية، ون باي، و LyPay.</li>
        </ul>
      </section>
      <section>
        <h2>تواصل معنا</h2>
        <p>
          واتساب والهاتف: <span dir="ltr">{site.phoneDisplay}</span> · البريد: {site.email}
        </p>
      </section>
    </ProsePage>
  );
}
