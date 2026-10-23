import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { pageSlice, PAGE_SIZES } from "@/lib/pagination";

/** Client-side pagination over an already-filtered list. Resets to page 1 when `resetKey` changes. */
export function usePagination<T>(rows: T[], resetKey: unknown = "", initialSize = 25) {
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(initialSize);
  useEffect(() => setPage(1), [resetKey, size]);
  const result = useMemo(() => pageSlice(rows, page, size), [rows, page, size]);
  useEffect(() => { if (result.page !== page) setPage(result.page); }, [result.page, page]);
  return { ...result, size, setPage, setSize };
}

export function ListPagination({ page, pages, total, size, setPage, setSize }: { page: number; pages: number; total: number; size: number; setPage: (p: number) => void; setSize: (s: number) => void }) {
  const from = total ? (page - 1) * size + 1 : 0;
  const to = Math.min(total, page * size);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 py-2 text-sm print:hidden">
      <div className="flex items-center gap-2 text-muted-foreground">
        <span>Sayfa başına</span>
        <Select value={String(size)} onValueChange={(v) => setSize(Number(v))}>
          <SelectTrigger aria-label="Sayfa başına kayıt" className="h-8 w-20"><SelectValue /></SelectTrigger>
          <SelectContent>{PAGE_SIZES.map((s) => <SelectItem key={s} value={String(s)}>{s}</SelectItem>)}</SelectContent>
        </Select>
        <span className="num">{from}–{to} / {total}</span>
      </div>
      <div className="flex items-center gap-1">
        <Button size="icon" variant="outline" className="size-8" aria-label="İlk sayfa" disabled={page <= 1} onClick={() => setPage(1)}><ChevronsLeft className="size-4" /></Button>
        <Button size="icon" variant="outline" className="size-8" aria-label="Önceki sayfa" disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeft className="size-4" /></Button>
        <span className="num px-2">{page} / {pages}</span>
        <Button size="icon" variant="outline" className="size-8" aria-label="Sonraki sayfa" disabled={page >= pages} onClick={() => setPage(page + 1)}><ChevronRight className="size-4" /></Button>
        <Button size="icon" variant="outline" className="size-8" aria-label="Son sayfa" disabled={page >= pages} onClick={() => setPage(pages)}><ChevronsRight className="size-4" /></Button>
      </div>
    </div>
  );
}
