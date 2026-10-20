import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";
import { refreshTcmbRates } from "@/lib/fx.server";

export const Route = createFileRoute("/api/public/jobs/fx-rates")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;
        try {
          return Response.json({ success: true, ...(await refreshTcmbRates()) });
        } catch (e) {
          return Response.json({ success: false, error: String(e) }, { status: 502 });
        }
      },
    },
  },
});
