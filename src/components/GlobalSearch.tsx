import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { FileText, Package, Search, Users } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useCompanyId } from "@/lib/company";
import { DOC_TYPE_LABEL, money } from "@/lib/format";
import { usePartner360 } from "@/components/partners/Partner360Drawer";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";

/** Ctrl/Cmd+K: ürün (ad, SKU, barkod, OEM), cari ve belge numarasında tek arama. */
export function GlobalSearch() {
  const cid = useCompanyId();
  const navigate = useNavigate();
  const open360 = usePartner360();
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState("");
  const [debounced, setDebounced] = useState("");
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen((o) => !o); } };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);
  useEffect(() => { const t = setTimeout(() => setDebounced(term.trim()), 250); return () => clearTimeout(t); }, [term]);
  const enabled = open && debounced.length >= 2;
  const q = useQuery({
    queryKey: ["global-search", cid, debounced],
    enabled,
    queryFn: async () => {
      const like = `%${debounced.replace(/[%_,()]/g, " ")}%`;
      const [products, partners, docs] = await Promise.all([
        supabase.rpc("search_products", { _company_id: cid, _q: debounced }).limit(8),
        supabase.from("business_partners").select("id,name,phone,tax_number,balance").eq("company_id", cid).or(`name.ilike.${like},phone.ilike.${like},tax_number.ilike.${like}`).limit(6),
        supabase.from("documents").select("id,doc_number,type,grand_total").eq("company_id", cid).ilike("doc_number", like).limit(6),
      ]);
      return { products: products.data ?? [], partners: partners.data ?? [], docs: docs.data ?? [] };
    },
  });
  const go = (fn: () => void) => { setOpen(false); setTerm(""); fn(); };
  const empty = enabled && q.data && !q.data.products.length && !q.data.partners.length && !q.data.docs.length;
  return (
    <>
      <Button variant="outline" size="sm" className="gap-2 text-muted-foreground" onClick={() => setOpen(true)} aria-label="Genel arama">
        <Search className="size-4" /><span className="hidden lg:inline">Ara…</span><kbd className="hidden rounded border px-1 text-[10px] lg:inline">Ctrl K</kbd>
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="overflow-hidden p-0">
        <DialogTitle className="sr-only">Genel arama</DialogTitle>
        <Command shouldFilter={false}>
        <CommandInput placeholder="Ürün, barkod, OEM, cari veya belge no…" value={term} onValueChange={setTerm} />
        <CommandList>
          {!enabled && <p className="p-4 text-sm text-muted-foreground">En az 2 karakter yazın.</p>}
          {enabled && q.isLoading && <p className="p-4 text-sm text-muted-foreground">Aranıyor…</p>}
          {empty && <CommandEmpty>Sonuç bulunamadı.</CommandEmpty>}
          {!!q.data?.products.length && enabled && (
            <CommandGroup heading="Ürünler">
              {q.data.products.map((p) => (
                <CommandItem key={p.id} value={`p-${p.id}`} onSelect={() => go(() => navigate({ to: "/urunler", search: { q: p.sku } }))}>
                  <Package className="mr-2 size-4" /><span className="flex-1 truncate">{p.name}</span><span className="font-mono text-xs text-muted-foreground">{p.sku} · {Number(p.quantity)}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          )}
          {!!q.data?.partners.length && enabled && (
            <CommandGroup heading="Cariler">
              {q.data.partners.map((p) => (
                <CommandItem key={p.id} value={`c-${p.id}`} onSelect={() => go(() => open360(p.id))}>
                  <Users className="mr-2 size-4" /><span className="flex-1 truncate">{p.name}</span><span className="num text-xs text-muted-foreground">{money(p.balance)}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          )}
          {!!q.data?.docs.length && enabled && (
            <CommandGroup heading="Belgeler">
              {q.data.docs.map((d) => (
                <CommandItem key={d.id} value={`d-${d.id}`} onSelect={() => go(() => navigate({ to: "/faturalar/$id", params: { id: d.id } }))}>
                  <FileText className="mr-2 size-4" /><span className="flex-1 font-mono">{d.doc_number}</span><span className="text-xs text-muted-foreground">{DOC_TYPE_LABEL[d.type] ?? d.type} · {money(d.grand_total)}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          )}
        </CommandList>
      </Command>
        </DialogContent>
      </Dialog>
    </>
  );
}
