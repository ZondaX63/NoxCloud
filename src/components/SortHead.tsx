import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { TableHead } from "@/components/ui/table";
import { nextSort, type SortDir, type SortState } from "@/lib/sorting";

export function SortHead<K extends string>({ label, k, sort, onSort, firstDir = "asc", className = "" }: { label: string; k: K; sort: SortState<K>; onSort: (s: SortState<K>) => void; firstDir?: SortDir; className?: string }) {
  const active = sort.key === k;
  const Icon = !active ? ArrowUpDown : sort.dir === "asc" ? ArrowUp : ArrowDown;
  return (
    <TableHead className={className} aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}>
      <button type="button" onClick={() => onSort(nextSort(sort, k, firstDir))} className={`inline-flex items-center gap-1 hover:text-foreground ${active ? "text-foreground" : ""}`}>
        {label}
        <Icon className={`size-3.5 ${active ? "" : "opacity-40"}`} />
      </button>
    </TableHead>
  );
}
