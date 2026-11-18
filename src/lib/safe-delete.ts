import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { errMsg } from "@/lib/format";

/** Güvenli kart silme: hareketsiz kart kalıcı silinir, hareketli kart arşivlenir (geçmiş belgeler korunur). */
export async function safeDelete(kind: "partner" | "product", id: string, name: string): Promise<boolean> {
  const what = kind === "partner" ? "cari" : "ürün";
  if (!window.confirm(`"${name}" ${what} kartı silinsin mi?\n\nHiç hareketi yoksa kalıcı silinir. Geçmişte belge/hareket varsa kayıt bütünlüğü için arşivlenir (listelerde pasif görünür, eski belgeler bozulmaz).`)) return false;
  const { data, error } = kind === "partner"
    ? await supabase.rpc("partner_delete", { _partner_id: id })
    : await supabase.rpc("product_delete", { _product_id: id });
  if (error) { toast.error(errMsg(error)); return false; }
  toast.success(data === "deleted" ? `${name} kalıcı olarak silindi` : `${name} geçmiş hareketleri olduğu için arşivlendi (pasif)`);
  return true;
}
