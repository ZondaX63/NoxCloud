import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
/** Native auth mail uses the configured production SMTP, or managed auth mail in Cloud. Never store passwords or recovery tokens. */
export async function sendAccessMail(client: SupabaseClient<Database>, email: string, registrationId: string) {
  const site = process.env["SITE_URL"] ?? "https://noxstock.lovable.app";
  const url = new URL(site);
  if (url.protocol !== "https:" && url.hostname !== "localhost") throw new Error("Giriş adresi güvenli değil");
  const sent = await client.auth.resetPasswordForEmail(email, { redirectTo: `${url.origin}/sifre-belirle` });
  if (sent.error) return false;
  const recorded = await client.from("pre_registrations").update({ access_mail_sent_at: new Date().toISOString() }).eq("id",registrationId).eq("status","approved");
  return !recorded.error;
}
