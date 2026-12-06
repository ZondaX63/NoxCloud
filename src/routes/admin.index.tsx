import { useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LogOut } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { usePlatformAdmin, daysLeft } from "@/lib/platform";
import { APPS, LICENSED_APPS } from "@/lib/apps";
import { BrandLogo } from "@/components/BrandLogo";
import { errMsg, money } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RegistrationInbox } from "@/components/admin/RegistrationInbox";
import { LicenseEditor, normalizeLicense } from "@/components/admin/LicenseEditor";
import { licenseSchema, type LicenseInput } from "@/lib/registration";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const Route = createFileRoute("/admin/")({
  head: () => ({
    meta: [
      { title: "Platform Yönetimi | Nox Cloud" },
      { name: "description", content: "Şirketler, lisans süreleri, ödemeler ve misafir denetim girişi." },
      { property: "og:title", content: "Platform Yönetimi | Nox Cloud" },
      { property: "og:description", content: "Şirketler, lisans süreleri, ödemeler ve misafir denetim girişi." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AdminPage,
});

type Row = { company_id: string; company_name: string; owner_email: string | null; created_at: string; plan: string; max_products: number; max_users: number; modules: string[]; apps: string[]; expires_at: string | null; product_count: number; user_count: number; last_payment_at: string | null; total_paid: number; is_guest: boolean };

function AdminPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { user, isAdmin, loading } = usePlatformAdmin();
  useEffect(() => { if (!loading && (!user || !isAdmin)) navigate({ to: "/admin/giris" }); }, [loading, user, isAdmin, navigate]);
  if (loading || !user || !isAdmin) return <div className="p-10 text-muted-foreground">Yükleniyor…</div>;
  return (
    <div className="min-h-screen bg-background">
      <header className="flex items-center justify-between bg-sidebar px-6 py-3 text-sidebar-foreground">
        <div className="flex items-center gap-3"><BrandLogo /><span className="rounded bg-sidebar-primary px-2 py-0.5 text-[10px] font-semibold uppercase text-sidebar-primary-foreground">Platform admin</span></div>
        <div className="flex items-center gap-3 text-xs"><span className="text-sidebar-foreground/70">{user.email}</span><Button size="sm" variant="ghost" onClick={async () => { await qc.cancelQueries(); qc.clear(); await supabase.auth.signOut(); navigate({ to: "/admin/giris", replace: true }); }}><LogOut className="mr-1 size-4" />Çıkış</Button></div>
      </header>
      <main className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6"><Tabs defaultValue="registrations"><TabsList className="mb-6"><TabsTrigger value="registrations">Ön kayıt başvuruları</TabsTrigger><TabsTrigger value="licenses">Şirketler & lisanslar</TabsTrigger></TabsList><TabsContent value="registrations"><RegistrationInbox /></TabsContent><TabsContent value="licenses"><Dashboard /></TabsContent></Tabs></main>
    </div>
  );
}

function Dashboard() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [edit, setEdit] = useState<Row | null>(null);
  const [pay, setPay] = useState<Row | null>(null);
  const [del, setDel] = useState<Row | null>(null);
  const [search, setSearch] = useState("");
  const q = useQuery({ queryKey: ["platform-licenses"], queryFn: async () => {
    const [list, apps] = await Promise.all([supabase.rpc("platform_license_list"), supabase.from("tenant_licenses").select("company_id, apps")]);
    if (list.error || apps.error) throw list.error || apps.error;
    const byId = new Map((apps.data ?? []).map((a) => [a.company_id, a.apps]));
    return (list.data ?? []).map((r) => ({ ...r, apps: byId.get(r.company_id) ?? [...LICENSED_APPS] })) as Row[];
  } });
  const payments = useQuery({ queryKey: ["platform-payments"], queryFn: async () => { const { data, error } = await supabase.from("license_payments").select("*").order("paid_at", { ascending: false }).limit(20); if (error) throw error; return data; } });
  if (q.isLoading) return <p>Yükleniyor…</p>;
  if (q.error) return <p className="text-destructive">{errMsg(q.error)}</p>;
  const rows = q.data ?? [];
  const names = new Map(rows.map((r) => [r.company_id, r.company_name]));
  const expiring = rows.filter((r) => { const d = daysLeft(r.expires_at); return d !== null && d <= 30; }).sort((a, b) => (a.expires_at ?? "").localeCompare(b.expires_at ?? ""));
  const month = new Date().toISOString().slice(0, 7);
  const monthTotal = (payments.data ?? []).filter((p) => p.paid_at.startsWith(month)).reduce((s, p) => s + Number(p.amount), 0);
  const kpis: [string, string][] = [
    ["Toplam şirket", String(rows.length)],
    ["Aktif lisans", String(rows.filter((r) => (daysLeft(r.expires_at) ?? 1) > 0).length)],
    ["30 gün içinde bitecek", String(rows.filter((r) => { const d = daysLeft(r.expires_at); return d !== null && d > 0 && d <= 30; }).length)],
    ["Süresi dolmuş", String(rows.filter((r) => (daysLeft(r.expires_at) ?? 1) <= 0).length)],
    ["Bu ay tahsilat", money(monthTotal)],
  ];
  async function extend(r: Row, days: number) {
    const { error } = await supabase.rpc("platform_license_extend", { _company_id: r.company_id, _days: days });
    if (error) toast.error(errMsg(error)); else { toast.success(`${r.company_name}: +${days} gün`); qc.invalidateQueries(); }
  }
  async function enter(r: Row) {
    const { error } = await supabase.rpc("platform_enter_company", { _company_id: r.company_id });
    if (error) { toast.error(errMsg(error)); return; }
    localStorage.setItem("noxstock.company", r.company_id);
    await qc.invalidateQueries();
    navigate({ to: "/ozet" });
  }
  const s = search.trim().toLocaleLowerCase("tr");
  const visible = rows.filter((r) => !s || `${r.company_name} ${r.owner_email ?? ""}`.toLocaleLowerCase("tr").includes(s));
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-5">{kpis.map(([l, v]) => <div key={l} className="rounded-lg border bg-card p-4"><div className="text-xs text-muted-foreground">{l}</div><div className="num mt-1 text-2xl font-semibold">{v}</div></div>)}</div>
      <section className="space-y-2">
        <h2 className="font-semibold">Yaklaşan ve dolan lisanslar</h2>
        {expiring.length === 0 ? <p className="text-sm text-muted-foreground">30 gün içinde biten lisans yok.</p> : (
          <Table><TableHeader><TableRow><TableHead>Şirket</TableHead><TableHead>Bitiş</TableHead><TableHead>Kalan</TableHead><TableHead>Son ödeme</TableHead><TableHead>Uzat</TableHead></TableRow></TableHeader>
            <TableBody>{expiring.map((r) => { const d = daysLeft(r.expires_at) ?? 0; return (
              <TableRow key={r.company_id}><TableCell>{r.company_name}</TableCell><TableCell className="num">{r.expires_at?.slice(0, 10)}</TableCell><TableCell className={d <= 0 ? "font-semibold text-destructive" : d <= 7 ? "text-destructive" : ""}>{d <= 0 ? `${-d} gün geçti` : `${d} gün`}</TableCell><TableCell className="num">{r.last_payment_at ?? "—"}</TableCell>
                <TableCell><div className="flex gap-1">{[30, 90, 365].map((n) => <Button key={n} size="sm" variant="outline" onClick={() => extend(r, n)}>+{n}</Button>)}<Button size="sm" onClick={() => setPay(r)}>Ödendi</Button></div></TableCell></TableRow>
            ); })}</TableBody></Table>
        )}
      </section>
      <section className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-semibold">Şirketler</h2><Input className="w-64" placeholder="Şirket veya e-posta ara" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
        <Table><TableHeader><TableRow><TableHead>Şirket</TableHead><TableHead>Paket</TableHead><TableHead className="text-right">Ürün</TableHead><TableHead className="text-right">Kullanıcı</TableHead><TableHead>Bitiş</TableHead><TableHead className="text-right">Toplam ödeme</TableHead><TableHead /></TableRow></TableHeader>
          <TableBody>
            {visible.length === 0 && <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground">Henüz şirket yok</TableCell></TableRow>}
            {visible.map((r) => (
              <TableRow key={r.company_id}>
                <TableCell><div className="font-medium">{r.company_name}</div><div className="text-xs text-muted-foreground">{r.owner_email}</div></TableCell>
                <TableCell><div className="mb-1 text-sm">{r.plan}</div><AppBadges apps={r.apps} /></TableCell>
                <TableCell className="num text-right">{r.product_count} / {r.max_products}</TableCell>
                <TableCell className="num text-right">{r.user_count} / {r.max_users}</TableCell>
                <TableCell className={(daysLeft(r.expires_at) ?? 1) <= 0 ? "text-destructive" : ""}>{r.expires_at ? r.expires_at.slice(0, 10) : "Süresiz"}</TableCell>
                <TableCell className="num text-right">{money(r.total_paid)}</TableCell>
                <TableCell><div className="flex flex-wrap justify-end gap-1">
                  <Button size="sm" variant="outline" onClick={() => setEdit(r)}>Lisans</Button>
                  <Button size="sm" variant="outline" onClick={() => setPay(r)}>Ödeme</Button>
                  <Button size="sm" variant="outline" onClick={() => extend(r, 30)}>+30 gün</Button>
                  <Button size="sm" onClick={() => enter(r)}>{r.is_guest ? "Şirkete dön" : "Misafir gir"}</Button>
                  <Button size="sm" variant="destructive" onClick={() => setDel(r)}>Sil</Button>
                </div></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </section>
      <section className="space-y-2">
        <h2 className="font-semibold">Son ödemeler</h2>
        <Table><TableHeader><TableRow><TableHead>Tarih</TableHead><TableHead>Şirket</TableHead><TableHead className="text-right">Tutar</TableHead><TableHead>Uzatma</TableHead><TableHead>Not</TableHead></TableRow></TableHeader>
          <TableBody>{(payments.data ?? []).map((p) => <TableRow key={p.id}><TableCell className="num">{p.paid_at}</TableCell><TableCell>{names.get(p.company_id)}</TableCell><TableCell className="num text-right">{money(p.amount)}</TableCell><TableCell>{p.extended_days ? `+${p.extended_days} gün` : "—"}</TableCell><TableCell>{p.note}</TableCell></TableRow>)}</TableBody></Table>
      </section>
      {edit && <EditDialog row={edit} onClose={() => setEdit(null)} />}
      {pay && <PaymentDialog row={pay} onClose={() => setPay(null)} />}
      {del && <DeleteCompanyDialog row={del} onClose={() => setDel(null)} />}
    </>
  );
}

function PaymentDialog({ row, onClose }: { row: Row; onClose: () => void }) {
  const qc = useQueryClient();
  const [f, setF] = useState({ amount: "", paid_at: new Date().toISOString().slice(0, 10), days: "30", note: "" });
  const [busy, setBusy] = useState(false);
  async function save(e: React.FormEvent) {
    e.preventDefault(); setBusy(true);
    const { error } = await supabase.rpc("platform_payment_record", { _company_id: row.company_id, _amount: Number(f.amount), _paid_at: f.paid_at, _extend_days: Number(f.days || 0), _note: f.note });
    setBusy(false);
    if (error) { toast.error(errMsg(error)); return; }
    toast.success("Ödeme kaydedildi"); qc.invalidateQueries(); onClose();
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}><DialogContent><DialogHeader><DialogTitle>Ödeme kaydet · {row.company_name}</DialogTitle></DialogHeader>
      <form onSubmit={save} className="space-y-3">
        <div className="grid grid-cols-2 gap-3"><div><Label>Tutar (TL)</Label><Input type="number" min="0" step="0.01" required value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></div><div><Label>Ödeme tarihi</Label><Input type="date" required value={f.paid_at} onChange={(e) => setF({ ...f, paid_at: e.target.value })} /></div></div>
        <Label>Lisansı uzat (gün, 0 = uzatma)</Label>
        <div className="flex gap-2"><Input type="number" min="0" value={f.days} onChange={(e) => setF({ ...f, days: e.target.value })} />{[30, 90, 365].map((n) => <Button key={n} type="button" variant="outline" onClick={() => setF({ ...f, days: String(n) })}>{n}</Button>)}</div>
        <Input placeholder="Not (ör. havale, fatura no)" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
        <Button disabled={busy}>Kaydet</Button>
      </form></DialogContent></Dialog>
  );
}

function EditDialog({ row, onClose }: { row: Row; onClose: () => void }) {
  const qc = useQueryClient();
  const [license,setLicense] = useState<LicenseInput>(normalizeLicense({ plan:row.plan, apps:row.apps.filter((a): a is (typeof LICENSED_APPS)[number] => LICENSED_APPS.some(x => x === a)), modules:row.modules, max_products:row.max_products, max_users:row.max_users, expires_at:row.expires_at }));
  const [busy,setBusy] = useState(false);
  return <Dialog open onOpenChange={o => !o && !busy && onClose()}><DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto"><DialogHeader><DialogTitle>Lisans & kapsam · {row.company_name}</DialogTitle></DialogHeader><form className="space-y-5" onSubmit={async e => {
    e.preventDefault();const parsed=licenseSchema.safeParse(license);if(!parsed.success){toast.error(parsed.error.issues[0]?.message ?? "Lisansı kontrol edin");return;}setBusy(true);const l=parsed.data;
    const result=await supabase.rpc("platform_license_set",{ _company_id:row.company_id,_plan:l.plan,_apps:l.apps,_modules:l.modules,_max_products:l.max_products,_max_users:l.max_users,_expires_at:l.expires_at as unknown as string });setBusy(false);
    if(result.error){toast.error(errMsg(result.error));return;}toast.success("Lisans güncellendi");await qc.invalidateQueries();onClose();
  }}><LicenseEditor value={license} onChange={setLicense}/><Button className="w-full" disabled={busy}>Lisansı kaydet</Button></form></DialogContent></Dialog>;
}

function AppBadges({ apps }: { apps: string[] }) {
  return <div className="flex flex-wrap gap-1">{LICENSED_APPS.map((a) => <span key={a} className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${apps.includes(a) ? "border-primary/50 bg-primary/10" : "text-muted-foreground line-through opacity-60"}`}>{APPS.find((x) => x.id === a)?.name}</span>)}</div>;
}

function DeleteCompanyDialog({ row, onClose }: { row: Row; onClose: () => void }) {
  const qc = useQueryClient();
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  async function remove() {
    setBusy(true);
    const { error } = await supabase.rpc("platform_company_delete", { _company_id: row.company_id });
    setBusy(false);
    if (error) { toast.error(errMsg(error)); return; }
    if (localStorage.getItem("noxstock.company") === row.company_id) localStorage.removeItem("noxstock.company");
    toast.success(`${row.company_name} silindi`);
    qc.invalidateQueries();
    onClose();
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Şirketi kalıcı olarak sil</DialogTitle></DialogHeader>
        <p className="text-sm text-muted-foreground"><b>{row.company_name}</b> şirketinin tüm ürünleri, carileri, belgeleri, kasa hareketleri, yedekleri, lisansı ve üyelikleri silinecek. Bu işlem geri alınamaz.</p>
        <div className="space-y-1"><Label>Onay için şirket adını yazın</Label><Input value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder={row.company_name} /></div>
        <div className="flex justify-end gap-2"><Button variant="outline" onClick={onClose}>Vazgeç</Button><Button variant="destructive" disabled={busy || confirm.trim() !== row.company_name} onClick={remove}>{busy ? "Siliniyor…" : "Kalıcı olarak sil"}</Button></div>
      </DialogContent>
    </Dialog>
  );
}
