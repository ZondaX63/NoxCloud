import { useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { usePlatformAdmin } from "@/lib/platform";
import { errMsg } from "@/lib/format";
import { BrandMark } from "@/components/BrandLogo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/admin/giris")({
  head: () => ({
    meta: [
      { title: "Platform Yönetici Girişi | Nox Cloud" },
      { name: "description", content: "Nox Cloud platform yöneticileri için ayrı giriş ekranı." },
      { property: "og:title", content: "Platform Yönetici Girişi | Nox Cloud" },
      { property: "og:description", content: "Nox Cloud platform yöneticileri için ayrı giriş ekranı." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AdminLogin,
});

function AdminLogin() {
  const navigate = useNavigate();
  const { user, isAdmin, loading } = usePlatformAdmin();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (!loading && user && isAdmin) navigate({ to: "/admin" }); }, [loading, user, isAdmin, navigate]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      const roles = await supabase.from("user_roles").select("role").eq("user_id", data.user.id);
      if (!(roles.data ?? []).some((r) => r.role === "platform_admin")) {
        await supabase.auth.signOut();
        throw new Error("Bu hesap platform yöneticisi değil. Normal giriş ekranını kullanın.");
      }
      navigate({ to: "/admin" });
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-sidebar px-4 text-sidebar-foreground">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-xl border border-sidebar-border bg-sidebar-accent/40 p-8">
        <div className="flex items-center gap-3"><BrandMark className="h-10 w-10" /><div><div className="font-semibold">Nox Cloud Platform</div><div className="flex items-center gap-1 text-xs text-sidebar-primary"><ShieldCheck className="size-3" />Yönetici girişi</div></div></div>
        {user && !isAdmin && !loading && <p className="rounded-md bg-destructive/20 p-2 text-xs">Şu an yönetici olmayan bir hesapla oturum açık. Yönetici hesabıyla giriş yapın.</p>}
        <div className="space-y-2"><Label htmlFor="ae">E-posta</Label><Input id="ae" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="bg-background text-foreground" /></div>
        <div className="space-y-2"><Label htmlFor="ap">Şifre</Label><Input id="ap" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} className="bg-background text-foreground" /></div>
        <Button className="w-full" disabled={busy}>Giriş yap</Button>
        <Button type="button" variant="outline" className="w-full text-foreground" onClick={async () => { const r = await lovable.auth.signInWithOAuth("google", { redirect_uri: `${window.location.origin}/admin/giris` }); if (r.error) toast.error(errMsg(r.error)); }}>Google ile giriş</Button>
        <a href="/auth" className="block text-center text-xs text-sidebar-foreground/60 underline">Şirket kullanıcı girişi</a>
      </form>
    </div>
  );
}
