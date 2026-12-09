import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { NumberingSettings } from "@/components/settings/NumberingSettings";
import { LicenseStatus } from "@/components/settings/LicenseStatus";
import { AppShell } from "@/components/AppShell";
import { useCompany, useCompanyId } from "@/lib/company";
import { companyRows } from "@/lib/operations";
import { financeHead } from "@/lib/finance";
import { dateTime, errMsg } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Table, TableHeader, TableHead, TableRow, TableBody, TableCell } from "@/components/ui/table";

const BACKUP_LABELS: Record<string, string> = {
  daily: "Günlük",
  weekly: "Haftalık",
  monthly: "Aylık",
  yearly: "Yıllık",
  manual: "Anlık",
};

export const Route = createFileRoute("/ayarlar")({
  head: () => financeHead("Şirket Ayarları", "Şirket ve fatura ayarları, denetim geçmişi ve otomatik sunucu yedekleme durumu."),
  component: () => <AppShell title="Ayarlar"><Page /></AppShell>,
});

function Page() {
  const cid = useCompanyId();
  const { role } = useCompany();
  const [tab, setTab] = useState("company");

  const q = useQuery({
    queryKey: ["company-preferences", cid],
    enabled: role !== "member",
    queryFn: async () => {
      const [company, settings] = await Promise.all([
        supabase.from("companies").select("*").eq("id", cid).single(),
        supabase.from("company_settings").select("*").eq("company_id", cid).maybeSingle(),
      ]);
      if (company.error || settings.error) throw company.error || settings.error;
      return { company: company.data, settings: settings.data };
    },
  });

  const audits = useQuery({
    queryKey: ["audit-events", cid],
    enabled: tab === "audit" && role !== "member",
    queryFn: () => companyRows("audit_events", cid),
  });

  const backups = useQuery({
    queryKey: ["system-backups"],
    enabled: tab === "backup" && role !== "member",
    queryFn: async () => {
      const { data, error } = await supabase
        .from("system_backups")
        .select("id,backup_type,status,completed_at")
        .order("completed_at", { ascending: false })
        .limit(10);
      if (error) throw error;
      return data;
    },
  });

  if (role === "member") return <p>Bu sayfa şirket sahibi ve yöneticilere açıktır.</p>;

  const latestSuccess = backups.data?.find((b) => b.status === "success");

  return (
    <div className="space-y-5">
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="flex h-auto flex-wrap justify-start">
          <TabsTrigger value="company">Şirket &amp; Fatura</TabsTrigger>
          <TabsTrigger value="numbering">Belge numaraları</TabsTrigger>
          <TabsTrigger value="license">Lisans</TabsTrigger>
          <TabsTrigger value="audit">Denetim kayıtları</TabsTrigger>
          <TabsTrigger value="backup">Yedekleme durumu</TabsTrigger>
        </TabsList>
        <TabsContent value="company">
          {q.error && <p className="text-destructive">{errMsg(q.error)}</p>}
          {q.data && <SettingsForm key={cid} company={q.data.company} settings={q.data.settings} />}
        </TabsContent>
        <TabsContent value="numbering">
          <NumberingSettings companyId={cid} />
        </TabsContent>
        <TabsContent value="license">
          <LicenseStatus companyId={cid} />
        </TabsContent>
        <TabsContent value="audit">
          {audits.error && <p className="text-destructive">{errMsg(audits.error)}</p>}
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Tarih</TableHead>
                <TableHead>İşlem</TableHead>
                <TableHead>Kayıt türü</TableHead>
                <TableHead>Kullanıcı</TableHead>
                <TableHead>Detay</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {audits.data
                ?.sort((a, b) => b.created_at.localeCompare(a.created_at))
                .map((a) => (
                  <TableRow key={a.id}>
                    <TableCell className="whitespace-nowrap">{dateTime(a.created_at)}</TableCell>
                    <TableCell>{a.action}</TableCell>
                    <TableCell>{a.entity}</TableCell>
                    <TableCell className="num text-xs">
                      {a.by_platform_admin ? (
                        <span className="rounded bg-destructive/10 px-2 py-0.5 font-sans font-semibold text-destructive">
                          Platform admin
                        </span>
                      ) : (
                        a.actor_id?.slice(0, 8)
                      )}
                    </TableCell>
                    <TableCell>
                      <details>
                        <summary className="cursor-pointer text-xs">Değişiklikler</summary>
                        <pre className="max-w-lg overflow-auto whitespace-pre-wrap break-all text-xs">
                          {JSON.stringify(a.details, null, 2)}
                        </pre>
                      </details>
                    </TableCell>
                  </TableRow>
                ))}
            </TableBody>
          </Table>
        </TabsContent>
        <TabsContent value="backup">
          <div className="max-w-3xl space-y-5 py-4">
            <div className="rounded-lg border bg-card p-5 space-y-4">
              <div className="flex items-start gap-3">
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                <div className="space-y-1">
                  <h2 className="text-base font-semibold">Otomatik Sunucu Yedekleme</h2>
                  <p className="text-sm text-muted-foreground">
                    Verileriniz sunucu altyapısında düzenli olarak otomatik yedeklenir ve güvenli arşiv politikasıyla saklanır.
                  </p>
                </div>
              </div>
              <div className="grid gap-4 border-t pt-4 sm:grid-cols-3">
                <div>
                  <div className="text-xs text-muted-foreground">Son başarılı yedekleme</div>
                  <div className="mt-1 font-medium num">
                    {latestSuccess ? dateTime(latestSuccess.completed_at) : "Henüz kayıt yok"}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">Zamanlama</div>
                  <div className="mt-1 font-medium">Her gece 03:00 (Otomatik)</div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">Saklama politikası</div>
                  <div className="mt-1 text-sm">7 gün · 4 hafta · 12 ay · Yıllık</div>
                </div>
              </div>
            </div>
            {backups.error && <p className="text-destructive">{errMsg(backups.error)}</p>}
            {backups.data && backups.data.length > 0 && (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tarih</TableHead>
                    <TableHead>Yedek türü</TableHead>
                    <TableHead>Durum</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {backups.data.map((b) => (
                    <TableRow key={b.id}>
                      <TableCell className="whitespace-nowrap num">{dateTime(b.completed_at)}</TableCell>
                      <TableCell>{BACKUP_LABELS[b.backup_type] ?? b.backup_type}</TableCell>
                      <TableCell>
                        <span
                          className={
                            b.status === "success"
                              ? "rounded bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary"
                              : "rounded bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive"
                          }
                        >
                          {b.status === "success" ? "Başarılı" : "Hata"}
                        </span>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function SettingsForm({
  company,
  settings,
}: {
  company: Tables<"companies">;
  settings: Tables<"company_settings"> | null;
}) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({
    name: company.name,
    tax_number: company.tax_number ?? "",
    tax_office: company.tax_office ?? "",
    address: settings?.address ?? "",
    phone: settings?.phone ?? "",
    email: settings?.email ?? "",
    invoice_footer: settings?.invoice_footer ?? "",
    receipt_footer: settings?.receipt_footer ?? "",
  });
  return (
    <form
      className="max-w-3xl space-y-5 py-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
          const { name, tax_number, tax_office, ...prefs } = f;
          const c = await supabase.from("companies").update({ name, tax_number, tax_office }).eq("id", company.id);
          if (c.error) throw c.error;
          const s = await supabase.from("company_settings").upsert({ ...prefs, company_id: company.id }, { onConflict: "company_id" });
          if (s.error) throw s.error;
          toast.success("Ayarlar kaydedildi");
          qc.invalidateQueries();
        } catch (e) {
          toast.error(errMsg(e));
        } finally {
          setBusy(false);
        }
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {([
          ["name", "Şirket adı"],
          ["tax_number", "Vergi no"],
          ["tax_office", "Vergi dairesi"],
          ["address", "Adres"],
          ["phone", "Telefon"],
          ["email", "E-posta"],
        ] as const).map(([k, label]) => (
          <div key={k} className="space-y-2">
            <Label>{label}</Label>
            <Input
              required={k === "name"}
              type={k === "email" ? "email" : "text"}
              value={f[k]}
              onChange={(e) => setF({ ...f, [k]: e.target.value })}
            />
          </div>
        ))}
      </div>
      <Label>Fatura alt notu</Label>
      <Textarea value={f.invoice_footer} onChange={(e) => setF({ ...f, invoice_footer: e.target.value })} />
      <Label>Termal fiş alt notu</Label>
      <Textarea value={f.receipt_footer} onChange={(e) => setF({ ...f, receipt_footer: e.target.value })} />
      <Button disabled={busy}>Ayarları kaydet</Button>
    </form>
  );
}