import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { registrationSchema, licenseSchema } from "@/lib/registration";

export const submitRegistration = createServerFn({ method: "POST" }).inputValidator((input: unknown) => registrationSchema.parse(input)).handler(async ({ data }) => {
  if (data.website) return { ok: true };
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const ip = getRequestHeader("cf-connecting-ip") ?? "unknown";
  const hash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(ip)))).map(b => b.toString(16).padStart(2,"0")).join("");
  const { operation_key, website: _website, consent: _consent, ...payload } = data;
  const { error } = await supabaseAdmin.rpc("pre_registration_submit", { _payload: payload, _operation_key: operation_key, _request_hash: hash });
  if (error) throw new Error("Başvuru alınamadı. Lütfen daha sonra tekrar deneyin.");
  return { ok: true };
});

export const approveRegistration = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid(), license: licenseSchema }).parse(input))
  .handler(async ({ data, context }) => {
    const role = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "platform_admin" });
    if (role.error || !role.data) throw new Error("Bu işlem için yetkiniz yok");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const r = await supabaseAdmin.from("pre_registrations").select("*").eq("id", data.id).single();
    if (r.error || !r.data) throw new Error("Başvuru bulunamadı");
    const application = r.data;
    if (application.status === "approved") return { companyId: application.company_id, mailSent: !!application.access_mail_sent_at };
    if (application.status !== "pending") throw new Error("Başvuru beklemede değil");
    const existing = await supabaseAdmin.auth.admin.getUserById(application.provision_user_id);
    if (!existing.data.user) {
      const created = await supabaseAdmin.auth.admin.createUser({ id: application.provision_user_id, email: application.email, password: crypto.randomUUID()+crypto.randomUUID(), email_confirm: true, user_metadata: { name: application.contact_name, company_name: application.company_name, license_plan: data.license.plan } });
      if (created.error) throw new Error("Hesap açılamadı. E-posta mevcut bir hesaba ait olabilir.");
    } else if (existing.data.user.email?.toLowerCase() !== application.email) throw new Error("Başvuru hesabı doğrulanamadı");
    const l = data.license;
    const approved = await supabaseAdmin.rpc("pre_registration_approve", { _id: data.id, _actor: context.userId, _plan: l.plan, _apps: l.apps, _modules: l.modules, _max_products: l.max_products, _max_users: l.max_users, _expires_at: l.expires_at as unknown as string });
    if (approved.error) throw new Error("Lisans onaylanamadı. Başvuruyu yeniden inceleyin.");
    const { sendAccessMail } = await import("@/lib/registration.server");
    const mailSent = await sendAccessMail(supabaseAdmin, application.email, application.id);
    return { companyId: approved.data, mailSent };
  });

export const resendRegistrationAccess = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const role = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "platform_admin" });
    if (role.error || !role.data) throw new Error("Yetkiniz yok");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const r = await supabaseAdmin.from("pre_registrations").select("email,status").eq("id",data.id).single();
    if (r.error || r.data?.status !== "approved") throw new Error("Onaylı başvuru bulunamadı");
    const { sendAccessMail } = await import("@/lib/registration.server");
    return { mailSent: await sendAccessMail(supabaseAdmin,r.data.email,data.id) };
  });
