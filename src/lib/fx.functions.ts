import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Giriş yapmış kullanıcı "Kurları güncelle" dediğinde TCMB'den anlık çeker. */
export const refreshRatesNow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const { refreshTcmbRates } = await import("@/lib/fx.server");
    return refreshTcmbRates();
  });
