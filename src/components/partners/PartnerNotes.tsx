import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { dateTime, errMsg } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";

/** Customer 360 notları ve takip görevleri (görüşme notu, ödeme sözü, hatırlatma). */
export function PartnerNotes({ companyId, partnerId }: { companyId: string; partnerId: string }) {
  const qc = useQueryClient();
  const { user } = useAuth();
  const [body, setBody] = useState("");
  const [due, setDue] = useState("");
  const [busy, setBusy] = useState(false);
  const key = ["partner-notes", partnerId];
  const q = useQuery({
    queryKey: key,
    queryFn: async () => {
      const { data, error } = await supabase.from("partner_notes").select("*").eq("company_id", companyId).eq("partner_id", partnerId).order("created_at", { ascending: false }).limit(100);
      if (error) throw error;
      return data;
    },
  });
  async function add() {
    if (!body.trim()) return undefined;
    setBusy(true);
    const { error } = await supabase.from("partner_notes").insert({ company_id: companyId, partner_id: partnerId, body: body.trim(), kind: due ? "task" : "note", due_date: due || null, created_by: user!.id });
    setBusy(false);
    if (error) { toast.error(errMsg(error)); return; }
    setBody(""); setDue("");
    qc.invalidateQueries({ queryKey: key });
    qc.invalidateQueries({ queryKey: ["workspace-alerts"] });
  }
  async function toggle(id: string, done: boolean) {
    const { error } = await supabase.from("partner_notes").update({ done }).eq("id", id);
    if (error) { toast.error(errMsg(error)); return; }
    qc.invalidateQueries({ queryKey: key });
    qc.invalidateQueries({ queryKey: ["workspace-alerts"] });
  }
  const today = new Date().toISOString().slice(0, 10);
  return (
    <div className="space-y-3 pt-2">
      <div className="space-y-2 rounded-md border p-3">
        <Textarea placeholder="Görüşme notu veya takip görevi…" value={body} onChange={(e) => setBody(e.target.value)} />
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-xs text-muted-foreground" htmlFor="note-due">Hatırlatma tarihi (görev için)</label>
          <Input id="note-due" type="date" className="w-40" value={due} onChange={(e) => setDue(e.target.value)} />
          <Button size="sm" className="ml-auto" disabled={busy || !body.trim()} onClick={add}>{due ? "Görev ekle" : "Not ekle"}</Button>
        </div>
      </div>
      {q.isLoading ? <p className="text-sm text-muted-foreground">Yükleniyor…</p> : q.error ? <p className="text-sm text-destructive">Notlar alınamadı.</p> : !q.data?.length ? (
        <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">Bu cari için henüz not veya görev yok.</p>
      ) : (
        <ul className="space-y-2">
          {q.data.map((n) => (
            <li key={n.id} className="flex gap-3 rounded-md border p-3 text-sm">
              {n.kind === "task" && <Checkbox checked={n.done} aria-label="Tamamlandı" onCheckedChange={(v) => toggle(n.id, !!v)} />}
              <div className="min-w-0 flex-1">
                <p className={`whitespace-pre-wrap ${n.done ? "text-muted-foreground line-through" : ""}`}>{n.body}</p>
                <p className="text-xs text-muted-foreground">
                  {dateTime(n.created_at)}
                  {n.due_date && <span className={!n.done && n.due_date < today ? "ml-2 text-destructive" : "ml-2"}>· Hatırlatma {n.due_date.split("-").reverse().join(".")}</span>}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
