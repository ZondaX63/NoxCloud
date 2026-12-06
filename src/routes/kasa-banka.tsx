import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Ban, Plus, Printer } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { AppShell } from "@/components/AppShell";
import { CashDayReport } from "@/components/print/Reports";
import { ListPagination } from "@/components/ListPagination";
import { pagerProps, serverPageQuery, useServerPage } from "@/lib/server-page";
import { Can } from "@/lib/permissions";
import { useCompany, useCompanyId } from "@/lib/company";
import { ACCOUNT_TYPE_LABEL, TX_INFLOW, TX_TYPE_LABEL, dateTime, errMsg, money, newOperationKey } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

type Account = Tables<"accounts">;
type DialogKind = "account" | "income" | "expense" | "transfer" | null;

export const Route = createFileRoute("/kasa-banka")({
  head: () => ({
    meta: [
      { title: "Kasa & Banka | Nox Cloud" },
      { name: "description", content: "Nakit, banka ve kredi kartı hesapları; para giriş, çıkış ve virman işlemleri." },
      { property: "og:title", content: "Kasa & Banka | Nox Cloud" },
      { property: "og:description", content: "Nakit, banka ve kredi kartı hesapları; para giriş, çıkış ve virman işlemleri." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AccountsRoute,
});

function AccountsRoute() {
  const [dialog, setDialog] = useState<DialogKind>(null);
  const [report, setReport] = useState(false);
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === "F9") { e.preventDefault(); setDialog(e.shiftKey ? "expense" : "income"); } };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);
  return (
    <AppShell
      title="Kasa & Banka"
      actions={
        <><Can perm="cash.manage">
          <Button variant="outline" onClick={() => setDialog("income")}><ArrowDownLeft className="mr-1 h-4 w-4" />Para girişi (F9)</Button>
          <Button variant="outline" onClick={() => setDialog("expense")}><ArrowUpRight className="mr-1 h-4 w-4" />Para çıkışı (Shift+F9)</Button>
          <Button variant="outline" onClick={() => setDialog("transfer")}><ArrowLeftRight className="mr-1 h-4 w-4" />Virman</Button>
          <Button onClick={() => setDialog("account")}><Plus className="mr-1 h-4 w-4" />Yeni hesap</Button>
        </Can>
        <Button variant="outline" onClick={() => setReport(true)}><Printer className="mr-1 h-4 w-4" />Gün sonu raporu</Button></>
      }
    >
      <AccountsPage dialog={dialog} setDialog={setDialog} />
      {report && <CashDayReport onClose={() => setReport(false)} />}
    </AppShell>
  );
}

function useInvalidateMoney() {
  const qc = useQueryClient();
  const companyId = useCompanyId();
  return () => {
    for (const k of ["accounts", "account-tx", "recent-tx"]) qc.invalidateQueries({ queryKey: [k, companyId] });
    qc.invalidateQueries();
  };
}

function AccountsPage({ dialog, setDialog }: { dialog: DialogKind; setDialog: (d: DialogKind) => void }) {
  const companyId = useCompanyId();
  const { role } = useCompany();
  const invalidate = useInvalidateMoney();
  const [filter, setFilter] = useState<string>("all");

  const accounts = useQuery({
    queryKey: ["accounts", companyId, "all"],
    queryFn: async () => {
      const { data, error } = await supabase.from("accounts").select("*").eq("company_id", companyId).order("name");
      if (error) throw error;
      return data;
    },
  });

  const [txType, setTxType] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [dir, setDir] = useState<"desc" | "asc">("desc");
  const pager = useServerPage([filter, txType, from, to, dir], 25);
  const applyFilters = <Q extends { eq: any; gte: any; lt: any; in: any }>(q: Q): Q => {
    if (filter !== "all") q = q.eq("account_id", filter);
    if (txType === "in") q = q.in("type", ["income", "collection"]);
    else if (txType === "out") q = q.in("type", ["expense", "payment"]);
    else if (txType === "transfer") q = q.in("type", ["transfer_in", "transfer_out"]);
    else if (txType !== "all") q = q.eq("type", txType);
    if (from) q = q.gte("transaction_date", from);
    if (to) q = q.lt("transaction_date", new Date(new Date(to).getTime() + 86400000).toISOString().slice(0, 10));
    return q;
  };
  const txs = useQuery({
    queryKey: ["account-tx", companyId, filter, txType, from, to, dir, pager.page, pager.size],
    ...serverPageQuery,
    queryFn: async () => {
      const q = applyFilters(supabase
        .from("account_transactions")
        .select("*, accounts!account_transactions_account_id_fkey(name), related:accounts!account_transactions_related_account_id_fkey(name)", { count: "exact" })
        .eq("company_id", companyId)
        .order("transaction_date", { ascending: dir === "asc" })
        .order("created_at", { ascending: dir === "asc" })
        .order("id")
        .range(pager.from, pager.to));
      const { data, error, count } = await q;
      if (error) throw error;
      const ids = data.map((r) => r.id);
      const run = new Map<string, number>();
      if (ids.length) { const rb = await supabase.from("account_running_balances").select("id,running_balance").in("id", ids); if (rb.error) throw rb.error; for (const r of rb.data) run.set(r.id!, Number(r.running_balance)); }
      return { rows: data.map((r) => ({ ...r, running: run.get(r.id) ?? null })), total: count ?? 0 };
    },
  });
  const summary = useQuery({
    queryKey: ["account-tx-sum", companyId, filter, txType, from, to],
    queryFn: async () => {
      let inflow = 0, outflow = 0;
      for (let off = 0; ; off += 1000) {
        const { data, error } = await applyFilters(supabase.from("account_transactions").select("type,amount").eq("company_id", companyId).neq("status", "cancelled").neq("type", "reversal").order("id").range(off, off + 999));
        if (error) throw error;
        for (const r of data) { if (TX_INFLOW.has(r.type)) inflow += Number(r.amount); else outflow += Number(r.amount); }
        if (data.length < 1000) break;
      }
      return { inflow, outflow };
    },
  });
  const rows = txs.data?.rows;

  async function cancel(id: string) {
    const reason = window.prompt("İptal nedeni?");
    if (reason === null) return;
    const { error } = await supabase.rpc("account_cancel_transaction", { _transaction_id: id, _reason: reason });
    if (error) { toast.error(errMsg(error)); return; }
    toast.success("İşlem iptal edildi, bakiye geri alındı");
    invalidate();
  }

  const active = (accounts.data ?? []).filter((a) => a.is_active);
  const canManage = role === "owner" || role === "admin";

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {accounts.data?.map((a) => (
          <button
            key={a.id}
            onClick={() => setFilter(filter === a.id ? "all" : a.id)}
            className={`rounded-xl border bg-card p-5 text-left transition-colors hover:border-accent ${filter === a.id ? "border-accent ring-2 ring-accent/30" : ""} ${a.is_active ? "" : "opacity-50"}`}
          >
            <div className="text-xs uppercase tracking-wide text-muted-foreground">{ACCOUNT_TYPE_LABEL[a.type]}</div>
            <div className="font-medium">{a.name}</div>
            <div className={`num mt-2 text-xl font-semibold ${Number(a.balance) < 0 ? "text-destructive" : ""}`}>{money(a.balance, a.currency)}</div>
          </button>
        ))}
        {accounts.data?.length === 0 && (
          <div className="col-span-full rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
            Henüz hesap yok. "Yeni hesap" ile nakit kasa, banka veya kredi kartı ekleyin.
          </div>
        )}
      </div>

      <div className="rounded-xl border bg-card">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <h2 className="font-medium">Hareketler</h2>
          {filter !== "all" && <Button size="sm" variant="ghost" onClick={() => setFilter("all")}>Hesap filtresini kaldır</Button>}
        </div>
        <div className="flex flex-wrap items-center gap-3 border-b px-4 py-3">
          <Select value={txType} onValueChange={setTxType}>
            <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tüm işlemler</SelectItem>
              <SelectItem value="in">Para girişleri</SelectItem>
              <SelectItem value="out">Para çıkışları</SelectItem>
              <SelectItem value="transfer">Virmanlar</SelectItem>
              {Object.entries(TX_TYPE_LABEL).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
            </SelectContent>
          </Select>
          <Input aria-label="Başlangıç tarihi" type="date" className="w-44" value={from} onChange={(e) => setFrom(e.target.value)} />
          <Input aria-label="Bitiş tarihi" type="date" className="w-44" value={to} onChange={(e) => setTo(e.target.value)} />
          {(txType !== "all" || from || to) && <Button size="sm" variant="ghost" onClick={() => { setTxType("all"); setFrom(""); setTo(""); }}>Temizle</Button>}
          <div className="ml-auto flex gap-4 text-sm">
            <span>Giriş <b className="num text-success">+{money(summary.data?.inflow)}</b></span>
            <span>Çıkış <b className="num text-destructive">-{money(summary.data?.outflow)}</b></span>
            <span>Net <b className="num">{money((summary.data?.inflow ?? 0) - (summary.data?.outflow ?? 0))}</b></span>
          </div>
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead><button type="button" className="font-medium" onClick={() => setDir(dir === "desc" ? "asc" : "desc")}>Tarih {dir === "desc" ? "↓" : "↑"}</button></TableHead>
              <TableHead>Hesap</TableHead>
              <TableHead>İşlem</TableHead>
              <TableHead>Açıklama</TableHead>
              <TableHead className="text-right">Tutar</TableHead>
              <TableHead className="text-right">Bakiye</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows?.map((t) => {
              const inflow = TX_INFLOW.has(t.type);
              const cancelled = t.status === "cancelled";
              return (
                <TableRow key={t.id} className={cancelled ? "opacity-50" : ""}>
                  <TableCell className="num text-xs">{dateTime(t.transaction_date)}</TableCell>
                  <TableCell>{t.accounts?.name}</TableCell>
                  <TableCell>
                    {TX_TYPE_LABEL[t.type]}
                    {t.related?.name && <span className="text-xs text-muted-foreground"> · {t.related.name}</span>}
                    {cancelled && <div className="text-xs text-destructive">İptal: {t.cancellation_reason || "-"}</div>}
                  </TableCell>
                  <TableCell className="max-w-xs truncate text-sm text-muted-foreground">{t.description}</TableCell>
                  <TableCell className={`num text-right ${cancelled ? "line-through" : inflow ? "text-success" : "text-destructive"}`}>
                    {inflow ? "+" : "-"}{money(t.amount, t.currency)}
                  </TableCell>
                  <TableCell className="num text-right text-xs text-muted-foreground">{!cancelled && t.running != null ? money(t.running, t.currency) : ""}</TableCell>
                  <TableCell className="text-right">
                    {!cancelled && (
                      <Can perm="cash.cancel"><Button size="sm" variant="ghost" className="text-destructive" onClick={() => cancel(t.id)}><Ban className="mr-1 h-4 w-4" />İptal et</Button></Can>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
            {rows?.length === 0 && (
              <TableRow><TableCell colSpan={7} className="py-10 text-center text-muted-foreground">Hareket yok.</TableCell></TableRow>
            )}
          </TableBody>
        </Table>
        <div className="px-4 pb-3"><ListPagination {...pagerProps(pager, txs.data?.total ?? 0)} /></div>
      </div>

      {dialog === "account" && <AccountDialog onClose={() => setDialog(null)} />}
      {(dialog === "income" || dialog === "expense") && <PostDialog kind={dialog} accounts={active} onClose={() => setDialog(null)} />}
      {dialog === "transfer" && <TransferDialog accounts={active} onClose={() => setDialog(null)} />}
    </div>
  );
}

function AccountDialog({ onClose }: { onClose: () => void }) {
  const companyId = useCompanyId();
  const invalidate = useInvalidateMoney();
  const [opKey] = useState(newOperationKey);
  const [name, setName] = useState("");
  const [type, setType] = useState<Account["type"]>("cash");
  const [currency, setCurrency] = useState("TRY");
  const [opening, setOpening] = useState("");
  const [allowNegative, setAllowNegative] = useState(false);
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const { data, error } = await supabase
        .from("accounts")
        .insert({ company_id: companyId, name: name.trim(), type, currency, allow_negative: allowNegative || type === "credit_card" })
        .select("id")
        .single();
      if (error) throw error;
      if (Number(opening) > 0) {
        const { error: e2 } = await supabase.rpc("account_post", {
          _account_id: data.id, _type: "opening", _amount: Number(opening), _description: "Açılış bakiyesi", _operation_key: opKey,
        });
        if (e2) throw e2;
      }
      toast.success("Hesap oluşturuldu");
      invalidate();
      onClose();
    } catch (err) {
      const m = errMsg(err);
      toast.error(m.includes("duplicate") ? "Bu isimde bir hesap zaten var" : m);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Yeni hesap</DialogTitle></DialogHeader>
        <form onSubmit={save} className="space-y-4">
          <Field label="Hesap adı *"><Input required value={name} onChange={(e) => setName(e.target.value)} placeholder="ör. Merkez Kasa" /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Tür">
              <Select value={type} onValueChange={(v) => setType(v as Account["type"])}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(ACCOUNT_TYPE_LABEL).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Para birimi">
              <Select value={currency} onValueChange={setCurrency}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{["TRY", "USD", "EUR"].map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
          </div>
          <Field label="Açılış bakiyesi"><Input type="number" min="0" step="0.01" value={opening} onChange={(e) => setOpening(e.target.value)} /></Field>
          {type !== "credit_card" && (
            <label className="flex items-center justify-between rounded-md border p-3 text-sm">
              <span>Eksi bakiyeye izin ver <span className="block text-xs text-muted-foreground">Kapalıyken bakiyeden fazla çıkış engellenir.</span></span>
              <Switch checked={allowNegative} onCheckedChange={setAllowNegative} />
            </label>
          )}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>Vazgeç</Button>
            <Button type="submit" disabled={busy}>Oluştur</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function PostDialog({ kind, accounts, onClose }: { kind: "income" | "expense"; accounts: Account[]; onClose: () => void }) {
  const invalidate = useInvalidateMoney();
  const [opKey] = useState(newOperationKey);
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");
  const [amount, setAmount] = useState("");
  const [desc, setDesc] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!accountId) { toast.error("Hesap seçin"); return; }
    setBusy(true);
    const { error } = await supabase.rpc("account_post", {
      _account_id: accountId, _type: kind, _amount: Number(amount), _description: desc, _operation_key: opKey,
    });
    setBusy(false);
    if (error) { toast.error(errMsg(error)); return; }
    toast.success(kind === "income" ? "Para girişi kaydedildi" : "Para çıkışı kaydedildi");
    invalidate();
    onClose();
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>{kind === "income" ? "Para girişi" : "Para çıkışı"}</DialogTitle></DialogHeader>
        <form onSubmit={save} className="space-y-4">
          <AccountSelect label="Hesap" value={accountId} onChange={setAccountId} accounts={accounts} />
          <Field label="Tutar *"><Input type="number" min="0.01" step="0.01" required value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
          <Field label="Açıklama"><Input value={desc} onChange={(e) => setDesc(e.target.value)} /></Field>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>Vazgeç</Button>
            <Button type="submit" disabled={busy}>Kaydet</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function TransferDialog({ accounts, onClose }: { accounts: Account[]; onClose: () => void }) {
  const invalidate = useInvalidateMoney();
  const [opKey] = useState(newOperationKey);
  const [from, setFrom] = useState(accounts[0]?.id ?? "");
  const [to, setTo] = useState(accounts[1]?.id ?? "");
  const [amount, setAmount] = useState("");
  const [desc, setDesc] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!from || !to || from === to) { toast.error("İki farklı hesap seçin"); return; }
    setBusy(true);
    const { error } = await supabase.rpc("account_transfer", {
      _from_account_id: from, _to_account_id: to, _amount: Number(amount), _description: desc, _operation_key: opKey,
    });
    setBusy(false);
    if (error) { toast.error(errMsg(error)); return; }
    toast.success("Virman yapıldı");
    invalidate();
    onClose();
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Virman</DialogTitle></DialogHeader>
        <form onSubmit={save} className="space-y-4">
          <AccountSelect label="Kaynak hesap" value={from} onChange={setFrom} accounts={accounts} />
          <AccountSelect label="Hedef hesap" value={to} onChange={setTo} accounts={accounts.filter((a) => a.id !== from)} />
          <Field label="Tutar *"><Input type="number" min="0.01" step="0.01" required value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
          <Field label="Açıklama"><Input value={desc} onChange={(e) => setDesc(e.target.value)} /></Field>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>Vazgeç</Button>
            <Button type="submit" disabled={busy}>Aktar</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function AccountSelect({ label, value, onChange, accounts }: { label: string; value: string; onChange: (v: string) => void; accounts: Account[] }) {
  return (
    <Field label={label}>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger><SelectValue placeholder="Hesap seçin" /></SelectTrigger>
        <SelectContent>
          {accounts.map((a) => (
            <SelectItem key={a.id} value={a.id}>{a.name} · {money(a.balance, a.currency)}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="space-y-1.5"><Label className="text-xs">{label}</Label>{children}</div>;
}
