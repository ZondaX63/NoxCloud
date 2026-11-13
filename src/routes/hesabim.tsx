import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { useCompanyId } from "@/lib/company";
import { useAuth } from "@/lib/auth";
import { financeHead } from "@/lib/finance";
import { money } from "@/lib/format";
import { employeePayments } from "@/lib/people";
import { PaymentList } from "@/components/people/PaymentList";
import { usePermissions } from "@/lib/permissions";
import { Button } from "@/components/ui/button";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { errMsg } from "@/lib/format";

export const Route = createFileRoute("/hesabim")({
  head: () => financeHead("Hesabım", "Kendi personel bilgileriniz, maaş ve avans geçmişiniz."),
  component: () => <AppShell title="Hesabım"><Page /></AppShell>,
});

function Page() {
  const cid = useCompanyId(); const { user } = useAuth(); const { can } = usePermissions(); const qc = useQueryClient();
  async function createSelf() {
    try {
      const { data, error } = await supabase.from("employees").insert({ company_id: cid, name: user!.email ?? "Ben", email: user!.email ?? null }).select("id").single();
      if (error) throw error;
      const r = await supabase.rpc("employee_link_user", { _employee_id: data.id, _user_id: user!.id }); if (r.error) throw r.error;
      toast.success("Personel kartınız oluşturuldu"); qc.invalidateQueries();
    } catch (e) { toast.error(errMsg(e)); }
  }
  const me = useQuery({ queryKey: ["my-employee", cid, user?.id], enabled: !!user, queryFn: async () => {
    const { data, error } = await supabase.from("employees").select("*").eq("company_id", cid).eq("user_id", user!.id).maybeSingle();
    if (error) throw error; return data;
  } });
  const emp = me.data;
  const priv = useQuery({ queryKey: ["my-employee-private", emp?.id], enabled: !!emp, queryFn: async () => {
    const { data } = await supabase.from("employee_private").select("*").eq("employee_id", emp!.id).maybeSingle(); return data;
  } });
  const pays = useQuery({ queryKey: ["employee-payments", cid, emp?.id], enabled: !!emp, queryFn: () => employeePayments(cid, emp!.id) });
  if (me.isLoading) return null;
  if (!emp) return can("staff.manage") ? <div className="space-y-3"><p className="text-muted-foreground">Giriş hesabınıza bağlı bir personel kartı yok. Kendinize bir kart oluşturabilir veya Personel Yönetimi'nde mevcut bir kartı "Giriş hesabı" alanından hesabınıza bağlayabilirsiniz.</p><Button onClick={createSelf}>Kendime personel kartı oluştur</Button></div> : <p className="text-muted-foreground">Hesabınıza bağlı bir personel kartı yok. Yöneticinizden personel kaydınızı giriş hesabınıza bağlamasını isteyin.</p>;
  const info: [string, string | null | undefined][] = [["Ad soyad", emp.name], ["Görev", emp.title], ["Telefon", emp.phone], ["E-posta", emp.email],
    ["İşe giriş", emp.hire_date ? new Date(emp.hire_date).toLocaleDateString("tr-TR") : null], ["Net maaş", priv.data ? money(priv.data.salary) : null], ["IBAN", priv.data?.iban]];
  return <div className="space-y-6">
    <div className="grid gap-3 rounded-lg border bg-card p-4 sm:grid-cols-2">{info.map(([k, v]) => <div key={k}><div className="text-xs text-muted-foreground">{k}</div><div className="font-medium">{v || "—"}</div></div>)}</div>
    <div><h2 className="mb-2 font-semibold">Maaş, avans ve prim ödemelerim</h2><PaymentList rows={pays.data ?? []} /></div>
  </div>;
}
