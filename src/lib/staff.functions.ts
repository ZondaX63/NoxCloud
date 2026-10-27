import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

type Role = "admin" | "member";

/** Caller must be owner, or admin creating/managing a plain member. */
async function assertManager(sb: any, companyId: string, role: Role) {
  const roles = role === "admin" ? ["owner"] : ["owner", "admin"];
  const { data, error } = await sb.rpc("has_company_role", { _company_id: companyId, _roles: roles });
  if (error || !data) throw new Error(role === "admin" ? "Yönetici hesabını yalnızca şirket sahibi açabilir" : "Bu işlem için yetkiniz yok");
}

export const createStaffAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { companyId: string; name: string; title: string; phone: string; email: string; password: string; role: Role; permissions: string[] }) => {
    if (!i.email?.includes("@")) throw new Error("Geçerli e-posta girin");
    if (!i.password || i.password.length < 6) throw new Error("Şifre en az 6 karakter olmalı");
    if (!i.name?.trim()) throw new Error("Ad soyad zorunlu");
    if (i.role !== "admin" && i.role !== "member") throw new Error("Geçersiz rol");
    return i;
  })
  .handler(async ({ data, context }) => {
    await assertManager(context.supabase, data.companyId, data.role);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const email = data.email.trim().toLowerCase();
    const created = await supabaseAdmin.auth.admin.createUser({ email, password: data.password, email_confirm: true, user_metadata: { name: data.name } });
    if (created.error) throw new Error(/already/i.test(created.error.message) ? "Bu e-posta ile zaten bir hesap var" : created.error.message);
    const uid = created.data.user.id;
    const fail = async (msg: string) => { await supabaseAdmin.auth.admin.deleteUser(uid); throw new Error(msg); };
    const m = await supabaseAdmin.from("company_members").insert({ company_id: data.companyId, user_id: uid, role: data.role });
    if (m.error) await fail(m.error.message);
    const p = await supabaseAdmin.from("company_member_permissions").upsert({ company_id: data.companyId, user_id: uid, permissions: data.permissions, updated_by: context.userId });
    if (p.error) { await supabaseAdmin.from("company_members").delete().eq("company_id", data.companyId).eq("user_id", uid); await fail(p.error.message); }
    const e = await supabaseAdmin.from("employees").insert({ company_id: data.companyId, user_id: uid, name: data.name.trim(), title: data.title || null, phone: data.phone || null, email });
    if (e.error) throw new Error(e.error.message);
    return { userId: uid };
  });

export const resetStaffPassword = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { companyId: string; userId: string; password: string }) => {
    if (!i.password || i.password.length < 6) throw new Error("Şifre en az 6 karakter olmalı");
    return i;
  })
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: mem } = await supabaseAdmin.from("company_members").select("role").eq("company_id", data.companyId).eq("user_id", data.userId).maybeSingle();
    if (!mem || mem.role === "owner") throw new Error("Bu kullanıcının şifresi değiştirilemez");
    await assertManager(context.supabase, data.companyId, mem.role as Role);
    const r = await supabaseAdmin.auth.admin.updateUserById(data.userId, { password: data.password });
    if (r.error) throw new Error(r.error.message);
    return { ok: true };
  });

export const deleteStaff = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { companyId: string; employeeId: string }) => i)
  .handler(async ({ data, context }) => {
    const { data: ok } = await context.supabase.rpc("has_company_permission", { _company_id: data.companyId, _permission: "staff.manage" });
    if (!ok) throw new Error("Bu işlem için yetkiniz yok");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: emp } = await supabaseAdmin.from("employees").select("id,user_id").eq("id", data.employeeId).eq("company_id", data.companyId).maybeSingle();
    if (!emp) throw new Error("Personel bulunamadı");
    if (emp.user_id) {
      if (emp.user_id === context.userId) throw new Error("Kendi hesabınızı silemezsiniz");
      const { data: mem } = await supabaseAdmin.from("company_members").select("role").eq("company_id", data.companyId).eq("user_id", emp.user_id).maybeSingle();
      if (mem?.role === "owner") throw new Error("Şirket sahibi silinemez");
      if (mem) await assertManager(context.supabase, data.companyId, mem.role as Role);
      await supabaseAdmin.from("company_member_permissions").delete().eq("company_id", data.companyId).eq("user_id", emp.user_id);
      await supabaseAdmin.from("company_members").delete().eq("company_id", data.companyId).eq("user_id", emp.user_id);
    }
    const { error } = await supabaseAdmin.from("employees").delete().eq("id", emp.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
