import type { ReactNode } from "react";

export type PrintCompany = { name?: string | null; tax_office?: string | null | undefined; tax_number?: string | null | undefined; address?: string | null | undefined; phone?: string | null | undefined; email?: string | null | undefined };

/** Letterhead used by every A4 output: company block left, document title/number right. */
export function PrintHeader({ company, title, number, meta }: { company: PrintCompany; title: string; number?: string | null; meta?: [string, ReactNode][] }) {
  const initials = (company.name ?? "N").split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toLocaleUpperCase("tr");
  return (
    <header className="print-header grid grid-cols-[1fr_auto] gap-6 border-b-2 border-primary pb-5">
      <div className="flex gap-4">
        <div className="grid size-14 shrink-0 place-items-center rounded-md bg-primary text-lg font-semibold text-primary-foreground">{initials}</div>
        <div className="min-w-0 text-xs leading-relaxed text-muted-foreground">
          <div className="text-base font-semibold text-foreground">{company.name}</div>
          {company.address && <div className="whitespace-pre-line">{company.address}</div>}
          <div>{[company.phone && `Tel: ${company.phone}`, company.email].filter(Boolean).join(" · ")}</div>
          {(company.tax_office || company.tax_number) && <div>VD: {company.tax_office || "-"} · VKN: <span className="num">{company.tax_number || "-"}</span></div>}
        </div>
      </div>
      <div className="text-right">
        <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-accent-foreground"><span className="rounded-sm bg-accent px-2 py-0.5">{title}</span></div>
        {number && <div className="num mt-2 text-xl font-semibold text-foreground">{number}</div>}
        {meta && <dl className="mt-2 grid grid-cols-[auto_auto] justify-end gap-x-3 text-xs">{meta.map(([k, v]) => <div key={k} className="contents"><dt className="text-muted-foreground">{k}</dt><dd className="num text-right text-foreground">{v}</dd></div>)}</dl>}
      </div>
    </header>
  );
}

export function PrintParty({ label, name, lines }: { label: string; name?: string | null | undefined; lines: (string | null | undefined)[] }) {
  return (
    <div className="rounded-md border p-3 text-xs">
      <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</div>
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
