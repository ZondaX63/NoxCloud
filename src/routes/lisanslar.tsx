import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { MODULE_LABELS } from "@/components/settings/LicenseStatus";
import { financeHead } from "@/lib/finance";
import { errMsg } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const Route = createFileRoute("/lisanslar")({
  head: () => financeHead("Lisans Yönetimi", "Şirket paketleri, ürün ve kullanıcı limitleri, modüller ve lisans süreleri."),
  component: () => <AppShell title="Lisans Yönetimi"><Page /></AppShell>,
});

type Row = { company_id: string; company_name: string; plan: string; max_products: number; max_users: number; modules: string[]; expires_at: string | null; product_count: number; user_count: number };

function Page() {
  const [edit, setEdit] = useState<Row | null>(null);
  const q = useQuery({ queryKey: ["platform-licenses"], queryFn: async () => { const { data, error } = await supabase.rpc("platform_license_list"); if (error) throw error; return data as Row[]; } });
  if (q.isLoading) return <p>Yükleniyor…</p>;
  if (q.error) return <p className="text-destructive">{errMsg(q.error)}</p>;
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">Platform genelindeki tüm şirketlerin lisansları. Bu sayfa yalnızca platform yöneticilerine açıktır.</p>
      <Table>
        <TableHeader><TableRow><TableHead>Şirket</TableHead><TableHead>Paket</TableHead><TableHead className="text-right">Ürün</TableHead><TableHead className="text-right">Kullanıcı</TableHead><TableHead>Bitiş</TableHead><TableHead /></TableRow></TableHeader>
        <TableBody>{q.data?.map((r) => (
          <TableRow key={r.company_id}>
            <TableCell>{r.company_name}</TableCell><TableCell>{r.plan}</TableCell>
            <TableCell className="num text-right">{r.product_count} / {r.max_products}</TableCell>
            <TableCell className="num text-right">{r.user_count} / {r.max_users}</TableCell>
            <TableCell className={r.expires_at && new Date(r.expires_at) < new Date() ? "text-destructive" : ""}>{r.expires_at ? r.expires_at.slice(0, 10) : "Süresiz"}</TableCell>
            <TableCell><Button size="sm" variant="outline" onClick={() => setEdit(r)}>Düzenle</Button></TableCell>
          </TableRow>
        ))}</TableBody>
      </Table>
      {edit && <EditDialog row={edit} onClose={() => setEdit(null)} />}
    </div>
  );
}

function EditDialog({ row, onClose }: { row: Row; onClose: () => void }) {
  const qc = useQueryClient();
  const [f, setF] = useState({ plan: row.plan, max_products: String(row.max_products), max_users: String(row.max_users), expires: row.expires_at?.slice(0, 10) ?? "", modules: row.modules });
  const [busy, setBusy] = useState(false);
  async function save(e: React.FormEvent) {
    e.preventDefault(); setBusy(true);
    const { error } = await supabase.rpc("platform_license_update", { _company_id: row.company_id, _plan: f.plan, _max_products: Number(f.max_products), _max_users: Number(f.max_users), _modules: f.modules, _expires_at: f.expires ? new Date(`${f.expires}T23:59:59`).toISOString() : (null as unknown as string) });
    setBusy(false);
    if (error) { toast.error(errMsg(error)); return; }
    toast.success("Lisans güncellendi"); qc.invalidateQueries(); onClose();
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>{row.company_name}</DialogTitle></DialogHeader>
        <form onSubmit={save} className="space-y-3">
          <Label>Paket adı</Label><Input required value={f.plan} onChange={(e) => setF({ ...f, plan: e.target.value })} />
          <div className="grid grid-cols-2 gap-3"><div><Label>Ürün limiti</Label><Input type="number" min="1" required value={f.max_products} onChange={(e) => setF({ ...f, max_products: e.target.value })} /></div><div><Label>Kullanıcı limiti</Label><Input type="number" min="1" required value={f.max_users} onChange={(e) => setF({ ...f, max_users: e.target.value })} /></div></div>
          <Label>Bitiş tarihi (boş = süresiz)</Label><Input type="date" value={f.expires} onChange={(e) => setF({ ...f, expires: e.target.value })} />
          <div className="grid grid-cols-2 gap-2">{Object.entries(MODULE_LABELS).map(([k, v]) => <label key={k} className="flex items-center gap-2 text-sm"><Checkbox checked={f.modules.includes(k)} onCheckedChange={(c) => setF({ ...f, modules: c ? [...f.modules, k] : f.modules.filter((m) => m !== k) })} />{v}</label>)}</div>
          <Button disabled={busy}>Kaydet</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
