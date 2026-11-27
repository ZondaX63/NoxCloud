import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { amountInWords } from "@/lib/amount-words";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/lib/company";
import { money } from "@/lib/format";
import type { ReactNode } from "react";

export type PrintCompany = { name?: string | null; tax_office?: string | null | undefined; tax_number?: string | null | undefined; address?: string | null | undefined; phone?: string | null | undefined; email?: string | null | undefined };

/** Letterhead used by every A4 output: company block left, document title/number right. */
export function PrintHeader({ company, title, number, meta }: { company: PrintCompany; title: string; number?: string | null; meta?: [string, ReactNode][] }) {
  return (
    <header className="print-header grid grid-cols-[1fr_auto_1fr] items-start gap-4 border-b pb-3">
      <div className="min-w-0 border-y py-1.5 text-[11px] leading-snug">
        <div className="text-sm font-bold">{company.name}</div>
        {company.address && <div className="whitespace-pre-line">{company.address}</div>}
        {company.phone && <div>Tel: {company.phone}</div>}
        {company.email && <div>E-Posta: {company.email}</div>}
        {(company.tax_office || company.tax_number) && <div>Vergi Dairesi: {company.tax_office || "-"}</div>}
        {company.tax_number && <div>VKN: <span className="num">{company.tax_number}</span></div>}
      </div>
      <div className="self-center px-2 text-center text-base font-bold uppercase tracking-wide">{title}</div>
      <div className="justify-self-end">
        <table className="text-[11px]"><tbody>
          {number && <tr><td className="border px-2 py-0.5 font-bold">Belge No</td><td className="num border px-2 py-0.5">{number}</td></tr>}
          {meta?.map(([k, v]) => <tr key={k}><td className="border px-2 py-0.5 font-bold">{k}</td><td className="num border px-2 py-0.5">{v}</td></tr>)}
        </tbody></table>
      </div>
    </header>
  );
}

export function PrintParty({ label, name, lines }: { label: string; name?: string | null | undefined; lines: (string | null | undefined)[] }) {
  return (
    <div className="border-y py-1.5 text-xs">
      <div className="mb-0.5 text-[11px] font-bold uppercase">{label}</div>
      <div className="text-sm font-semibold text-foreground">{name || "-"}</div>
      {lines.filter(Boolean).map((l, i) => <div key={i} className="text-muted-foreground">{l}</div>)}
    </div>
  );
}

export function PrintSignatures({ labels }: { labels: string[] }) {
  return (
    <div className="print-keep mt-10 grid gap-8 text-xs" style={{ gridTemplateColumns: `repeat(${labels.length}, 1fr)` }}>
      {labels.map((l) => <div key={l} className="border-t pt-2 text-center text-muted-foreground">{l}<div className="mt-1 text-[10px]">Kaşe / İmza</div></div>)}
    </div>
  );
}

export function PrintFooter({ note }: { note?: string | null | undefined }) {
  return (
    <footer className="print-keep mt-8 border-t pt-3 text-[10px] text-muted-foreground">
      {note && <p className="mb-2 whitespace-pre-wrap">{note}</p>}
      <div className="flex justify-between"><span>Bu belge Nox Cloud ile oluşturulmuştur.</span><span className="num">{new Date().toLocaleString("tr-TR", { dateStyle: "short", timeStyle: "short" })}</span></div>
    </footer>
  );
}

/** Antet için tam şirket bilgisi (unvan, VKN, VD, adres, iletişim). */
export function usePrintCompany(): PrintCompany & { invoice_footer?: string | null; receipt_footer?: string | null } {
  const { companyId, companyName } = useCompany();
  const q = useQuery({
    queryKey: ["print-company", companyId], enabled: !!companyId, staleTime: 60_000,
    queryFn: async () => {
      const [c, s] = await Promise.all([
        supabase.from("companies").select("name,tax_number,tax_office").eq("id", companyId as string).maybeSingle(),
        supabase.from("company_settings").select("address,phone,email,invoice_footer,receipt_footer").eq("company_id", companyId as string).maybeSingle(),
      ]);
      if (c.error) throw c.error; if (s.error) throw s.error;
      return { ...s.data, ...c.data };
    },
  });
  return { ...q.data, name: q.data?.name ?? companyName };
}

export function PrintVatTable({ rows, currency }: { rows: { rate: number; base: number; vat: number }[]; currency: string }) {
  return (
    <table className="print-vat w-full text-[11px]">
      <thead><tr className="border-b text-muted-foreground"><th className="py-1 text-left font-medium">KDV oranı</th><th className="py-1 text-right font-medium">Matrah</th><th className="py-1 text-right font-medium">KDV tutarı</th></tr></thead>
      <tbody>{rows.map((r) => <tr key={r.rate} className="border-b"><td className="num py-1">%{r.rate}</td><td className="num py-1 text-right">{money(r.base, currency)}</td><td className="num py-1 text-right">{money(r.vat, currency)}</td></tr>)}</tbody>
    </table>
  );
}

/** A4 makbuz/rapor modalı: yazdırırken yalnızca belge basılır. */
export function PrintModal({ title, onClose, children, printLabel = "Yazdır" }: { title: string; onClose: () => void; children: ReactNode; printLabel?: string }) {
  return <Dialog open onOpenChange={(o) => !o && onClose()}><DialogContent className="print-modal max-h-[90vh] max-w-3xl overflow-y-auto">
    <DialogHeader className="print:hidden"><DialogTitle>{title}</DialogTitle></DialogHeader>
    <div className="space-y-4 text-sm">{children}</div>
    <DialogFooter className="print:hidden"><Button variant="ghost" onClick={onClose}>Kapat</Button><Button onClick={() => window.print()}><Printer className="mr-2 size-4" />{printLabel}</Button></DialogFooter>
  </DialogContent></Dialog>;
}

/** Tahsilat / tediye / personel ödeme makbuzu gövdesi. */
export function ReceiptBody({ company, title, number, date, account, partyLabel, party, partyLines = [], amount, sentence, description, children, signatures }: { company: PrintCompany; title: string; number?: string | null; date: string; account?: string | null; partyLabel: string; party: string; partyLines?: (string | null | undefined)[]; amount: number; sentence: string; description?: string | null; children?: ReactNode; signatures: string[] }) {
  return <div className="print-doc space-y-4">
    <PrintHeader company={company} title={title} number={number ?? null} meta={[["Tarih", new Date(date).toLocaleDateString("tr-TR")], ...(account ? [["Kasa / Banka", account] as [string, ReactNode]] : [])]} />
    <PrintParty label={partyLabel} name={party} lines={partyLines} />
    <p>{sentence}</p>
    <div className="rounded-md border p-3"><div className="num text-2xl font-semibold">{money(amount)}</div><div className="text-xs italic text-muted-foreground">{amountInWords(amount)}</div></div>
    {children}
    {description && <p className="text-xs">Açıklama: {description}</p>}
    <PrintSignatures labels={signatures} />
    <PrintFooter />
  </div>;
}
