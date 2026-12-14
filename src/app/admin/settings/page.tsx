import { createClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/format";
import { lydFromUsd } from "@/lib/currency";
import { AdminPageHeader, Panel } from "@/components/admin/ui";
import { EntityForm } from "@/components/admin/entity-form";
import { TextField } from "@/components/admin/fields";
import { saveSettings } from "@/app/actions/admin";

export const metadata = { title: "سعر الصرف" };

export default async function SettingsPage() {
  const supabase = await createClient();
  const { data } = await supabase.from("store_settings").select("usd_to_lyd, updated_at").eq("id", 1).single();
  const rate = Number(data?.usd_to_lyd ?? 0);
  const examples = [10, 32, 99.99, 490];

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <AdminPageHeader
        title="سعر صرف الدولار"
        description="أسعار المنتجات تُدخل بالدولار. السعر بالدينار = السعر بالدولار × سعر الصرف، مقرّباً لأعلى إلى أقرب 5. تغيير سعر الصرف يحدّث أسعار كل المنتجات فوراً."
      />
      <Panel title="سعر الصرف الحالي">
        <div className="flex flex-col gap-5 p-4">
          <p className="num text-2xl font-bold">
            1$ = {rate} د.ل
            {data?.updated_at && <span className="ms-3 text-xs font-normal text-muted">آخر تحديث: {formatDateTime(data.updated_at)}</span>}
          </p>
          <EntityForm action={saveSettings} submitLabel="حفظ وتحديث الأسعار">
            <TextField prefix="settings" name="usdToLyd" label="كم ديناراً يساوي الدولار؟" type="number" step="0.0001" defaultValue={rate} ltr hint="مثال: 6.85" />
          </EntityForm>
        </div>
      </Panel>
      <Panel title="أمثلة بسعر الصرف الحالي">
        <ul className="divide-y divide-border text-sm">
          {examples.map((usd) => (
            <li key={usd} className="num flex justify-between px-4 py-2.5">
              <span>${usd}</span>
              <span className="text-muted">
                {usd} × {rate} = {Number((usd * rate).toFixed(2))} ← <strong className="text-foreground">{lydFromUsd(usd, rate)} د.ل</strong>
              </span>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
