import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useCompanyId } from "@/lib/company";
import { errMsg } from "@/lib/format";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Trash2 } from "lucide-react";
export function useCatalog() {
  const cid = useCompanyId();
  return useQuery({
    queryKey: ["catalog", cid],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("product_catalog_options")
        .select("*")
        .eq("company_id", cid)
        .order("name");
      if (error) throw error;
      return data;
    },
  });
}
export function CatalogDialog({ onClose }: { onClose: () => void }) {
  const cid = useCompanyId(),
    q = useCatalog(),
    qc = useQueryClient();
  const [name, setName] = useState(""),
    [kind, setKind] = useState<"brand" | "category">("brand"),
    [busy, setBusy] = useState(false);
  async function add() {
    if (!name.trim()) return;
    setBusy(true);
    const { error } = await supabase
      .from("product_catalog_options")
      .insert({ company_id: cid, name: name.trim(), kind });
    setBusy(false);
    if (error) {
      toast.error(errMsg(error));
      return;
    }
    setName("");
    qc.invalidateQueries({ queryKey: ["catalog", cid] });
  }
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Marka & Kategori</DialogTitle>
        </DialogHeader>
        <div className="flex gap-2">
          {(["brand", "category"] as const).map((k) => (
            <Button key={k} variant={kind === k ? "default" : "outline"} onClick={() => setKind(k)}>
              {k === "brand" ? "Markalar" : "Kategoriler"}
            </Button>
          ))}
        </div>
        <div className="flex gap-2">
          <Input aria-label="Yeni ad" value={name} onChange={(e) => setName(e.target.value)} />
          <Button disabled={busy} onClick={add}>
            Ekle
          </Button>
        </div>
        <div className="max-h-72 overflow-auto">
          {q.data
            ?.filter((x) => x.kind === kind)
            .map((x) => (
              <div key={x.id} className="flex items-center justify-between border-b py-2">
                {x.name}
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={`${x.name} sil`}
                  onClick={async () => {
                    const { error } = await supabase
                      .from("product_catalog_options")
                      .delete()
                      .eq("id", x.id);
                    if (error) toast.error(errMsg(error));
                    else qc.invalidateQueries({ queryKey: ["catalog", cid] });
                  }}
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
