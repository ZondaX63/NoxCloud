import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, Mail, ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { approveRegistration, resendRegistrationAccess } from "@/lib/registration.functions";
import { licenseSchema, type LicenseInput } from "@/lib/registration";
import { PLAN_TEMPLATES } from "@/lib/apps";
import { dateTime, errMsg } from "@/lib/format";
import { LicenseEditor } from "./LicenseEditor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
type Application = Tables<"pre_registrations">;
export function RegistrationInbox() {
  const [status,setStatus] = useState("pending"); const [page,setPage] = useState(0); const [size,setSize] = useState(25);
  const [selected,setSelected] = useState<Application | null>(null); const [search,setSearch] = useState("");
  const q = useQuery({ queryKey:["pre-registrations",status,page,size,search], queryFn: async () => {
    let query = supabase.from("pre_registrations").select("*",{ count:"exact" }).eq("status",status).order("created_at",{ ascending:false });
    const term = search.trim().replace(/[%_,().]/g,""); if (term) query = query.or(`company_name.ilike.%${term}%,email.ilike.%${term}%`);
    const { data,error,count } = await query.range(page*size,(page+1)*size-1); if (error) throw error; return { rows:data,count:count ?? 0 };
  } });
  return <section className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-xl font-semibold">Ön kayıt başvuruları</h1><div className="flex flex-wrap gap-2"><Input aria-label="Başvuru ara" placeholder="Şirket veya e-posta" className="w-60" value={search} onChange={e => { setSearch(e.target.value);setPage(0); }}/><Select value={status} onValueChange={v => { setStatus(v);setPage(0); }}><SelectTrigger className="w-40"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="pending">Bekleyen</SelectItem><SelectItem value="approved">Onaylanan</SelectItem><SelectItem value="rejected">Reddedilen</SelectItem></SelectContent></Select></div></div>
    {q.error ? <p role="alert" className="text-destructive">{errMsg(q.error)}</p> : <Table><TableHeader><TableRow><TableHead>Şirket / Yetkili</TableHead><TableHead>E-posta / Telefon</TableHead><TableHead>Başvuru tarihi</TableHead><TableHead>Bildirim</TableHead><TableHead/></TableRow></TableHeader><TableBody>
      {q.isLoading && <TableRow><TableCell colSpan={5}>Yükleniyor…</TableCell></TableRow>}
      {q.data?.rows.length === 0 && <TableRow><TableCell colSpan={5} className="py-10 text-center text-muted-foreground">Bu durumda başvuru yok.</TableCell></TableRow>}
      {q.data?.rows.map(r => <TableRow key={r.id}><TableCell><div className="font-medium">{r.company_name}</div><div className="text-xs text-muted-foreground">{r.contact_name} · {r.city}</div></TableCell><TableCell><div>{r.email}</div><div className="text-xs text-muted-foreground">{r.phone}</div></TableCell><TableCell>{dateTime(r.created_at)}</TableCell><TableCell>{r.status === "approved" ? r.access_mail_sent_at ? "E-posta gönderildi" : "E-posta gönderilemedi" : "—"}</TableCell><TableCell><Button size="sm" variant="outline" onClick={() => setSelected(r)}>İncele{r.status === "pending" ? " & onayla" : ""}</Button></TableCell></TableRow>)}
    </TableBody></Table>}
    <div className="flex items-center justify-between border-t pt-3 text-sm"><span>{q.data?.count ?? 0} başvuru · Sayfa {page+1}</span><div className="flex items-center gap-2"><Select value={String(size)} onValueChange={v => {setSize(Number(v));setPage(0);}}><SelectTrigger aria-label="Sayfa başına kayıt" className="w-20"><SelectValue/></SelectTrigger><SelectContent>{[10,25,50,100].map(n => <SelectItem key={n} value={String(n)}>{n}</SelectItem>)}</SelectContent></Select><Button size="icon" variant="outline" aria-label="Önceki sayfa" disabled={page===0} onClick={() => setPage(page-1)}><ChevronLeft/></Button><Button size="icon" variant="outline" aria-label="Sonraki sayfa" disabled={(page+1)*size >= (q.data?.count ?? 0)} onClick={() => setPage(page+1)}><ChevronRight/></Button></div></div>
    {selected && <ReviewApplication row={selected} onClose={() => setSelected(null)}/>}
  </section>;
}
function ReviewApplication({ row:r,onClose }: { row:Application;onClose:() => void }) {
  const qc = useQueryClient(); const approve = useServerFn(approveRegistration); const resend = useServerFn(resendRegistrationAccess);
  const t = PLAN_TEMPLATES[0]; const [license,setLicense] = useState<LicenseInput>({ plan:t?.name ?? "Özel",apps:[...(t?.apps ?? [])],modules:[...(t?.modules ?? [])],max_products:t?.max_products ?? 500,max_users:t?.max_users ?? 3,expires_at:null });
  const [busy,setBusy] = useState(false); const [reason,setReason] = useState("");
  async function submit(e:React.FormEvent) { e.preventDefault();const parsed = licenseSchema.safeParse(license);if (!parsed.success) {toast.error(parsed.error.issues[0]?.message ?? "Lisansı kontrol edin");return;}setBusy(true);try {const result = await approve({ data:{ id:r.id,license:parsed.data } });toast[result.mailSent ? "success" : "warning"](result.mailSent ? "Şirket açıldı; şifre belirleme bağlantısı gönderildi" : "Şirket açıldı; e-posta gönderilemedi. Yeniden gönderin.");await qc.invalidateQueries();onClose();} catch(e) {toast.error(errMsg(e));}finally {setBusy(false);} }
  async function reject() {if (!reason.trim()) {toast.error("Ret nedeni girin");return;}setBusy(true);const result = await supabase.rpc("pre_registration_reject",{ _id:r.id,_reason:reason });setBusy(false);if(result.error) toast.error(errMsg(result.error));else {await qc.invalidateQueries();onClose();} }
  return <Dialog open onOpenChange={o => !o && !busy && onClose()}><DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto"><DialogHeader><DialogTitle>Başvuru · {r.company_name}</DialogTitle></DialogHeader>
    <dl className="grid gap-x-6 gap-y-3 border-b pb-4 text-sm sm:grid-cols-2">{[["Yetkili",r.contact_name],["E-posta",r.email],["Telefon",r.phone],["Vergi dairesi / VKN-TCKN",`${r.tax_office} / ${r.tax_number}`],["Adres",`${r.address}, ${r.district} / ${r.city}`],["İlgilendiği uygulamalar",r.interested_apps.join(", ") || "Belirtilmedi"],["Not",r.note || "—"]].map(([k,v]) => <div key={k}><dt className="text-xs text-muted-foreground">{k}</dt><dd className="break-words">{v}</dd></div>)}</dl>
    {r.status === "pending" ? <form onSubmit={submit} className="space-y-5"><LicenseEditor value={license} onChange={setLicense}/><div className="space-y-2 border-t pt-4"><Label htmlFor="rejection">Ret nedeni</Label><Input id="rejection" value={reason} onChange={e => setReason(e.target.value)}/><div className="flex flex-wrap justify-end gap-2"><Button type="button" variant="outline" disabled={busy} onClick={reject}>Başvuruyu reddet</Button><Button disabled={busy}>{busy ? <Loader2 className="mr-2 size-4 animate-spin"/> : <Check className="mr-2 size-4"/>}Onayla & lisansı aç</Button></div></div></form> : <div className="space-y-3"><p>{r.status === "approved" ? "Onaylandı" : `Reddedildi: ${r.review_note}`} · {r.reviewed_at ? dateTime(r.reviewed_at) : ""}</p>{r.status === "approved" && <Button variant="outline" disabled={busy} onClick={async () => {setBusy(true);try {const result = await resend({ data:{id:r.id} });toast[result.mailSent ? "success" : "error"](result.mailSent ? "Şifre belirleme bağlantısı yeniden gönderildi" : "E-posta gönderilemedi");await qc.invalidateQueries();}catch(e){toast.error(errMsg(e));}finally{setBusy(false);}}}><Mail className="mr-2 size-4"/>Giriş e-postasını yeniden gönder</Button>}</div>}
  </DialogContent></Dialog>;
}
