import { APP_MODULES, APPS, LICENSED_APPS, PLAN_TEMPLATES } from "@/lib/apps";
import type { LicenseInput } from "@/lib/registration";
import { licenseExpiry } from "@/lib/registration";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
export function normalizeLicense(v: LicenseInput): LicenseInput {
  return { ...v, modules: v.modules.filter(m => v.apps.some(a => APP_MODULES[a].some(x => x.key === m))) };
}
export function LicenseEditor({ value: v, onChange }: { value: LicenseInput; onChange: (v: LicenseInput) => void }) {
  function toggleModule(key: string, on: boolean) {
    let modules = on ? [...new Set([...v.modules,key])] : v.modules.filter(m => m !== key);
    if (on && key === "returns") modules = [...new Set([...modules,"documents"])];
    if (on && key === "salaries") modules = [...new Set([...modules,"staff"])];
    if (!on && key === "documents") modules = modules.filter(m => m !== "returns");
    if (!on && key === "staff") modules = modules.filter(m => m !== "salaries");
    onChange({ ...v, modules });
  }
  return <div className="space-y-5">
    <div className="grid gap-3 sm:grid-cols-2"><div className="space-y-1"><Label>Paket şablonu</Label><Select onValueChange={id => { const t = PLAN_TEMPLATES.find(t => t.id === id); if (t) onChange({ ...v, plan:t.name, apps:[...t.apps], modules:[...t.modules], max_products:t.max_products, max_users:t.max_users }); }}><SelectTrigger><SelectValue placeholder="Şablon seçin" /></SelectTrigger><SelectContent>{PLAN_TEMPLATES.map(t => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}</SelectContent></Select></div><div className="space-y-1"><Label htmlFor="license-plan">Paket adı</Label><Input id="license-plan" required value={v.plan} onChange={e => onChange({ ...v,plan:e.target.value })}/></div></div>
    <div className="grid gap-4 sm:grid-cols-2">{LICENSED_APPS.map(a => { const app = APPS.find(x => x.id === a); if (!app) return null; const on = v.apps.includes(a); return <fieldset key={a} className="border-t pt-3"><label className="mb-2 flex items-center gap-2 font-semibold"><Checkbox checked={on} onCheckedChange={checked => onChange(normalizeLicense({ ...v,apps:checked ? [...v.apps,a] : v.apps.filter(x => x !== a), modules:checked ? [...new Set([...v.modules,...APP_MODULES[a].map(m => m.key)])] : v.modules }))}/>{app.name}</label><div className="space-y-2 pl-6">{APP_MODULES[a].map(m => <label key={m.key} className={`flex items-start gap-2 text-sm ${on ? "" : "text-muted-foreground"}`}><Checkbox className="mt-0.5" disabled={!on} checked={on && v.modules.includes(m.key)} onCheckedChange={checked => toggleModule(m.key,!!checked)}/>{m.label}</label>)}</div></fieldset>; })}</div>
    <div className="grid gap-3 sm:grid-cols-3"><div><Label htmlFor="product-quota">Ürün kotası</Label><Input id="product-quota" type="number" min="1" required value={v.max_products} onChange={e => onChange({ ...v,max_products:Number(e.target.value) })}/></div><div><Label htmlFor="user-quota">Kullanıcı kotası</Label><Input id="user-quota" type="number" min="1" required value={v.max_users} onChange={e => onChange({ ...v,max_users:Number(e.target.value) })}/></div><div><Label htmlFor="license-expiry">Lisans bitişi</Label><Input id="license-expiry" type="date" value={v.expires_at?.slice(0,10) ?? ""} onChange={e => onChange({ ...v,expires_at:licenseExpiry(e.target.value) })}/></div></div>
  </div>;
}
