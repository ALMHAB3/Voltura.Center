import { createClient } from "@/lib/supabase/server";
import { deliveryRegions, type DeliveryRegion } from "@/lib/site";
import { AdminPageHeader, Panel } from "@/components/admin/ui";
import { EntityForm } from "@/components/admin/entity-form";
import { CheckField, EditDetails, SelectField, TextField } from "@/components/admin/fields";
import { DeleteButton } from "@/components/admin/delete-button";
import { deleteRow, saveCity } from "@/app/actions/admin";

export const metadata = { title: "المدن والتوصيل" };

type City = { id: number; name: string; region: DeliveryRegion; vanex_city_id: number | null; is_active: boolean };
const regions = Object.keys(deliveryRegions) as DeliveryRegion[];

function CityFields({ c }: { c?: City }) {
  const p = c ? `ct${c.id}` : "ctnew";
  return (
    <>
      {c && <input type="hidden" name="id" value={c.id} />}
      <TextField prefix={p} name="name" label="المدينة" defaultValue={c?.name} />
      <SelectField prefix={p} name="region" label="المنطقة" defaultValue={c?.region ?? "west"} hint="تحدد مدة التوصيل التي يراها الزبون">
        {regions.map((r) => (
          <option key={r} value={r}>
            {deliveryRegions[r].label} ({deliveryRegions[r].days})
          </option>
        ))}
      </SelectField>
      <TextField prefix={p} name="vanexCityId" label="رقم المدينة في Vanex" type="number" defaultValue={c?.vanex_city_id} hint="اختياري، للربط مع Vanex" />
      <CheckField name="isActive" label="التوصيل متاح" defaultChecked={c?.is_active ?? true} />
    </>
  );
}

export default async function CitiesPage() {
  const supabase = await createClient();
  const { data } = await supabase.from("cities").select("id, name, region, vanex_city_id, is_active").order("sort_order");
  const cities = (data ?? []) as City[];
  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title="المدن ومناطق التوصيل"
        description="سعر التوصيل لا يُضاف عند الطلب (يظهر للزبون: «سيتم احتسابه مع السعر»). مدة التوصيل تُحدد حسب منطقة المدينة."
      />
      <Panel title="مدينة جديدة">
        <div className="p-4">
          <EntityForm action={saveCity} submitLabel="إضافة" resetOnSuccess>
            <CityFields />
          </EntityForm>
        </div>
      </Panel>
      {regions.map((r) => (
        <Panel key={r} title={`${deliveryRegions[r].label} · ${deliveryRegions[r].days}`}>
          <ul className="divide-y divide-border">
            {cities
              .filter((c) => c.region === r)
              .map((c) => (
                <li key={c.id} className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <span className="flex-1">
                      <span className="font-semibold">{c.name}</span>
                      {!c.is_active && <span className="ms-2 text-xs text-danger">متوقف</span>}
                    </span>
                    <DeleteButton onDelete={deleteRow.bind(null, "cities", c.id)} />
                  </div>
                  <EditDetails>
                    <EntityForm action={saveCity}>
                      <CityFields c={c} />
                    </EntityForm>
                  </EditDetails>
                </li>
              ))}
          </ul>
        </Panel>
      ))}
    </div>
  );
}
