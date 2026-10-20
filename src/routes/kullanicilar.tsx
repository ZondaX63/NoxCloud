import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { useCompany, useCompanyId } from "@/lib/company";
import { financeHead } from "@/lib/finance";
import { errMsg } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const Route = createFileRoute("/kullanicilar")({ head: () => financeHead("Kullanıcı Yetkileri", "Şirket kullanıcılarını yönetici veya üye olarak yetkilendirin."), component: () => <AppShell title="Kullanıcı Yetkileri"><Page /></AppShell> });
const LABEL = { owner: "Sahip", admin: "Yönetici", member: "Üye" } as const;
function Page() {
  const cid = useCompanyId(); const { role } = useCompany(); const qc = useQueryClient(); const [email, setEmail] = useState(""); const [newRole, setNewRole] = useState<"admin" | "member">("member");
  const q = useQuery({ enabled: role !== "member", queryKey: ["members", cid], queryFn: async () => { const { data, error } = await supabase.rpc("company_member_list", { _company_id: cid }); if (error) throw error; return data; } });
  async function save(e: React.FormEvent) { e.preventDefault(); const { error } = await supabase.rpc("company_member_save", { _company_id: cid, _email: email, _role: newRole }); if (error) { toast.error(errMsg(error)); return; } toast.success("Yetki kaydedildi"); setEmail(""); qc.invalidateQueries(); }
  async function remove(uid: string) { const { error } = await supabase.rpc("company_member_remove", { _company_id: cid, _user_id: uid }); if (error) { toast.error(errMsg(error)); return; } qc.invalidateQueries(); }
  if (role === "member") return <p className="text-muted-foreground">Kullanıcıları yalnızca şirket sahibi ve yöneticiler görebilir.</p>;
  return <div className="space-y-4">{role === "owner" && <form onSubmit={save} className="flex flex-wrap gap-3 rounded-xl border bg-card p-4"><Input className="max-w-sm" required type="email" placeholder="Kayıtlı kullanıcı e-postası" value={email} onChange={e => setEmail(e.target.value)} /><Select value={newRole} onValueChange={v => setNewRole(v as any)}><SelectTrigger className="w-40"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="admin">Yönetici</SelectItem><SelectItem value="member">Üye</SelectItem></SelectContent></Select><Button>Ekle / Güncelle</Button></form>}{q.error && <p role="alert" className="text-destructive">{errMsg(q.error)}</p>}<div className="divide-y rounded-xl border bg-card">{q.data?.map(m => <div key={m.id} className="flex items-center justify-between p-4"><div><div>{m.email}</div><div className="text-sm text-muted-foreground">{LABEL[m.role]}</div></div>{role === "owner" && m.role !== "owner" && <Button variant="ghost" onClick={() => remove(m.user_id)}>Çıkar</Button>}</div>)}</div><p className="text-sm text-muted-foreground">Yönetici fatura iptali, çek-senet sonuçlandırma ve rapor görebilir; üye günlük kayıt girebilir.</p></div>;
}