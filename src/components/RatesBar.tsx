import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { refreshRatesNow } from "@/lib/fx.functions";
import { useLatestRates } from "@/lib/fx";
import { errMsg } from "@/lib/format";
import { Button } from "@/components/ui/button";

const SHOW = ["USD", "EUR", "GBP"];

export function RatesBar() {
  const rates = useLatestRates();
  const qc = useQueryClient();
  const refresh = useServerFn(refreshRatesNow);
  const [busy, setBusy] = useState(false);
  const date = rates.data?.["USD"]?.date ?? rates.data?.["EUR"]?.date;

  async function run() {
    setBusy(true);
    try {
      const r = await refresh();
      toast.success(`TCMB kurları güncellendi (${r.date})`);
      qc.invalidateQueries({ queryKey: ["fx-latest"] });
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border bg-card px-4 py-2.5 text-sm">
      <span className="text-xs font-medium text-muted-foreground">TCMB Döviz Satış</span>
      {SHOW.map((c) => (
        <span key={c}><span className="text-muted-foreground">{c}</span> <span className="num font-medium">{rates.data?.[c] ? rates.data[c]!.rate.toLocaleString("tr-TR", { minimumFractionDigits: 4 }) : "—"}</span></span>
      ))}
      <span className="text-xs text-muted-foreground">{date ? new Date(date).toLocaleDateString("tr-TR") : "Kur yok"}</span>
      <Button size="sm" variant="ghost" className="ml-auto h-7" disabled={busy} onClick={run}>
        <RefreshCw className={`mr-1 h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} />Güncelle
      </Button>
    </div>
  );
}
