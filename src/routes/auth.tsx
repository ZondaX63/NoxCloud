import { useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { useAuth } from "@/lib/auth";
import { errMsg } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Giriş | Nox Cloud" },
      { name: "description", content: "Nox Cloud hesabınıza giriş yapın veya yeni hesap oluşturun." },
      { property: "og:title", content: "Giriş | Nox Cloud" },
      { property: "og:description", content: "Nox Cloud hesabınıza giriş yapın veya yeni hesap oluşturun." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    if (user) navigate({ to: "/" });
  }, [user, navigate]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin },
        });
        if (error) throw error;
        if (!data.session) setSent(true);
      }
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  async function google() {
    // Self-hosted production builds set VITE_AUTH_PROVIDER=supabase; Lovable dev/preview keeps the default broker flow.
    if (import.meta.env["VITE_AUTH_PROVIDER"] === "supabase") {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: window.location.origin },
      });
      if (error) toast.error(errMsg(error));
      return;
    }
    const result = await lovable.auth.signInWithOAuth("google", { redirect_uri: window.location.origin });
    if (result.error) toast.error(errMsg(result.error));
  }

  return (
    <div className="grid min-h-screen md:grid-cols-2">
      <div className="hidden flex-col justify-between bg-sidebar p-10 text-sidebar-foreground md:flex">
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-md bg-sidebar-primary font-mono font-bold text-sidebar-primary-foreground">N</div>
          <span className="text-xl font-semibold">Nox Cloud</span>
        </div>
        <div className="space-y-4">
          <p className="text-3xl font-semibold leading-tight">Stok, cari ve kasanız<br />tek defterde.</p>
          <p className="max-w-sm text-sidebar-foreground/70">Ürünlerinizi OEM koduyla bulun, müşteri ve tedarikçi bakiyelerini izleyin, kasa ve bankanızı güvenle yönetin.</p>
        </div>
        <p className="font-mono text-xs text-sidebar-foreground/50">© Nox Cloud</p>
      </div>

      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm space-y-6">
          <div>
            <h1 className="text-2xl font-semibold">{mode === "signin" ? "Giriş yap" : "Hesap oluştur"}</h1>
            <p className="text-sm text-muted-foreground">
              {mode === "signin" ? "Hesabınıza devam edin." : "Birkaç saniyede başlayın."}
            </p>
          </div>

          {sent ? (
            <div className="rounded-lg border bg-card p-4 text-sm">
              <strong>{email}</strong> adresine bir onay bağlantısı gönderdik. Bağlantıya tıkladıktan sonra giriş yapabilirsiniz.
            </div>
          ) : (
            <>
              <Button variant="outline" className="w-full" onClick={google} type="button">
                Google ile devam et
              </Button>
              <div className="flex items-center gap-3 text-xs text-muted-foreground">
                <div className="h-px flex-1 bg-border" />veya<div className="h-px flex-1 bg-border" />
              </div>
              <form onSubmit={submit} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="email">E-posta</Label>
                  <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="password">Şifre</Label>
                  <Input id="password" type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} />
                </div>
                <Button type="submit" className="w-full" disabled={busy}>
                  {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  {mode === "signin" ? "Giriş yap" : "Kayıt ol"}
                </Button>
              </form>
            </>
          )}

          <button
            className="w-full text-center text-sm text-muted-foreground hover:text-foreground"
            onClick={() => {
              setMode(mode === "signin" ? "signup" : "signin");
              setSent(false);
            }}
          >
            {mode === "signin" ? "Hesabınız yok mu? Kayıt olun" : "Zaten hesabınız var mı? Giriş yapın"}
          </button>
        </div>
      </div>
    </div>
  );
}
