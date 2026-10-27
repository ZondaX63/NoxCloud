import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { useCompany, useCompanyId } from "@/lib/company";
import { financeHead } from "@/lib/finance";
import { errMsg } from "@/lib/format";
import { PERMISSION_GROUPS, PERMISSION_PRESETS, defaultPermissions, matchPreset } from "@/lib/permissions";
import { useServerFn } from "@tanstack/react-start";
import { resetStaffPassword } from "@/lib/staff.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const Route = createFileRoute("/kullanicilar")({ head: () => financeHead("Kullanıcı Yetkileri", "Şirket kullanıcılarına sayfa ve işlem bazlı yetki verin."), component: () => <AppShell title="Kullanıcı Yetkileri"><Page /></AppShell> });
const LABEL = { owner: "Sahip", admin: "Yönetici", member: "Üye" } as const;
type Role = keyof typeof LABEL;

function Page() {
  const cid = useCompanyId(); const { role } = useCompany(); const qc = useQueryClient();
  const [email, setEmail] = useState(""); const [newRole, setNewRole] = useState<"admin" | "member">("member");
  const [editing, setEditing] = useState<string | null>(null);
  const q = useQuery({ queryKey: ["members", cid], queryFn: async () => { const { data, error } = await supabase.rpc("company_member_list", { _company_id: cid }); if (error) throw error; return data; } });
  const perms = useQuery({ queryKey: ["member-permissions", cid], queryFn: async () => { const { data, error } = await supabase.rpc("company_member_permissions_list", { _company_id: cid }); if (error) throw error; return data; } });
  async function save(e: React.FormEvent) { e.preventDefault(); const { error } = await supabase.rpc("company_member_save", { _company_id: cid, _email: email, _role: newRole }); if (error) { toast.error(errMsg(error)); return; } toast.success("Kullanıcı kaydedildi"); setEmail(""); qc.invalidateQueries(); }
  async function remove(uid: string) { const { error } = await supabase.rpc("company_member_remove", { _company_id: cid, _user_id: uid }); if (error) { toast.error(errMsg(error)); return; } qc.invalidateQueries(); }
  const staff = useQuery({ queryKey: ["employees", cid, "linked"], queryFn: async () => { const { data, error } = await supabase.from("employees").select("user_id,name,title").eq("company_id", cid).not("user_id", "is", null); if (error) return []; return data; } });
  const resetFn = useServerFn(resetStaffPassword);
  async function resetPw(uid: string, mail: string) { const pw = window.prompt(`${mail} için yeni şifre (en az 6 karakter):`); if (!pw) return; try { await resetFn({ data: { companyId: cid, userId: uid, password: pw } }); toast.success("Şifre güncellendi"); } catch (e) { toast.error(errMsg(e)); } }
  const canEdit = (target: Role) => target !== "owner" && (role === "owner" || (role === "admin" && target === "member"));

  return <div className="space-y-4">
    {role === "owner" && <form onSubmit={save} className="flex flex-wrap gap-3 rounded-xl border bg-card p-4"><Input className="max-w-sm" required type="email" placeholder="Kayıtlı kullanıcı e-postası" value={email} onChange={e => setEmail(e.target.value)} /><Select value={newRole} onValueChange={v => setNewRole(v as "admin" | "member")}><SelectTrigger className="w-40"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="admin">Yönetici</SelectItem><SelectItem value="member">Üye</SelectItem></SelectContent></Select><Button>Ekle / Güncelle</Button></form>}
    {(q.error || perms.error) && <p role="alert" className="text-destructive">{errMsg(q.error ?? perms.error)}</p>}
    <div className="divide-y rounded-xl border bg-card">{q.data?.map(m => {
      const p = perms.data?.find(x => x.user_id === m.user_id);
      const emp = staff.data?.find(x => x.user_id === m.user_id);
      const preset = p && m.role !== "owner" ? matchPreset(p.permissions) : undefined;
      return <div key={m.id} className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-2"><div><div className="font-medium">{emp ? `${emp.name}${emp.title ? " — " + emp.title : ""}` : m.email}</div>{emp && <div className="text-xs text-muted-foreground">{m.email}</div>}<div className="text-sm text-muted-foreground">{LABEL[m.role]}{m.role !== "owner" && (preset ? ` · ${preset.label}` : p?.customized ? " · özel yetkiler" : " · varsayılan yetkiler")}{p && m.role !== "owner" && ` · ${p.permissions.length} yetki`}</div></div>
          <div className="flex gap-2">{canEdit(m.role) && <Button variant="outline" size="sm" onClick={() => setEditing(editing === m.user_id ? null : m.user_id)}>{editing === m.user_id ? "Kapat" : "Yetkileri düzenle"}</Button>}{canEdit(m.role) && <Button variant="outline" size="sm" onClick={() => resetPw(m.user_id, m.email)}>Şifre değiştir</Button>}{role === "owner" && m.role !== "owner" && <Button variant="ghost" size="sm" onClick={() => remove(m.user_id)}>Çıkar</Button>}</div></div>
        {editing === m.user_id && p && <PermissionEditor key={m.user_id} companyId={cid} userId={m.user_id} role={m.role} initial={p.permissions} onDone={() => { setEditing(null); qc.invalidateQueries(); }} />}
      </div>;
    })}</div>
    <p className="text-sm text-muted-foreground">Şirket sahibi her zaman tüm yetkilere sahiptir. Yönetici yalnızca üyelerin yetkilerini değiştirebilir. Kapatılan sayfalar menüden kalkar ve işlemler sistem tarafından da engellenir.</p>
  </div>;
}

function PermissionEditor({ companyId, userId, role, initial, onDone }: { companyId: string; userId: string; role: Role; initial: string[]; onDone: () => void }) {
  const [sel, setSel] = useState<string[]>(initial); const [busy, setBusy] = useState(false);
  const toggle = (k: string, on: boolean) => setSel(s => on ? [...new Set([...s, k])] : s.filter(x => x !== k));
  async function submit(list: string[] | null) {
    setBusy(true); const { error } = await supabase.rpc("company_member_permissions_set", { _company_id: companyId, _user_id: userId, _permissions: list as string[] }); setBusy(false);
    if (error) { toast.error(errMsg(error)); return; } toast.success("Yetkiler kaydedildi"); onDone();
  }
  return <div className="mt-4 space-y-4 rounded-lg border bg-muted/30 p-4">
    <div className="flex flex-wrap items-center gap-2"><span className="text-sm font-medium">Hazır yetki grubu:</span>{PERMISSION_PRESETS.filter(x => role === "admin" || x.role === "member").map(x => <Button key={x.id} type="button" size="sm" variant={matchPreset(sel)?.id === x.id ? "default" : "outline"} onClick={() => setSel(x.permissions)}>{x.label}</Button>)}</div>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{PERMISSION_GROUPS.map(g => <div key={g.label} className="rounded-md border bg-card p-3"><div className="mb-2 text-sm font-medium">{g.label}</div>{g.items.map(i => <label key={i.key} className="flex items-center gap-2 py-1 text-sm"><Checkbox checked={sel.includes(i.key)} onCheckedChange={v => toggle(i.key, v === true)} />{i.label}</label>)}</div>)}</div>
    <div className="flex flex-wrap gap-2"><Button disabled={busy} onClick={() => submit(sel)}>Kaydet</Button><Button variant="outline" disabled={busy} onClick={() => setSel(defaultPermissions(role))}>{LABEL[role]} varsayılanlarını seç</Button><Button variant="ghost" disabled={busy} onClick={() => submit(null)}>Varsayılana sıfırla</Button></div>
  </div>;
}
