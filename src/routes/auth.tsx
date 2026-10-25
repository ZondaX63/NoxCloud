import { useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Check, Eye, EyeOff, Loader2, X } from "lucide-react";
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

const MIN_PASSWORD = 8;

function AuthPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const signup = mode === "signup";
  const longEnough = password.length >= MIN_PASSWORD;
  const matches = password.length > 0 && password === confirm;

  useEffect(() => {
    if (user) navigate({ to: "/" });
  }, [user, navigate]);

  function switchMode(m: "signin" | "signup") {
    setMode(m);
    setSent(false);
    setConfirm("");
  }

  async function submit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (signup && !longEnough) {
      toast.error(`Şifre en az ${MIN_PASSWORD} karakter olmalı.`);
      return;
    }
    if (signup && !matches) {
      toast.error("Şifreler eşleşmiyor.");
      return;
    }
    setBusy(true);
    try {
      if (!signup) {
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
        <div className="space-y-6">
          <p className="text-3xl font-semibold leading-tight">Stok, cari ve kasanız<br />tek defterde.</p>
          <ul className="space-y-3 text-sm text-sidebar-foreground/80">
            {["OEM koduyla saniyede ürün bulma", "Müşteri ve tedarikçi bakiyeleri", "Kasa, banka, çek-senet takibi", "Dövizli alış, sabit kurlu fatura"].map((t) => (
              <li key={t} className="flex items-center gap-2"><Check className="h-4 w-4 text-sidebar-primary" />{t}</li>
            ))}
          </ul>
        </div>
        <p className="font-mono text-xs text-sidebar-foreground/50">© Nox Cloud</p>
      </div>

      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm space-y-6">
          <div className="flex items-center gap-2 md:hidden">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary font-mono font-bold text-primary-foreground">N</div>
            <span className="text-lg font-semibold">Nox Cloud</span>
          </div>

          <div className="grid grid-cols-2 rounded-lg border bg-muted p-1 text-sm">
            {(["signin", "signup"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => switchMode(m)}
                className={`rounded-md py-1.5 font-medium transition-colors ${mode === m ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
              >
                {m === "signin" ? "Giriş yap" : "Hesap oluştur"}
              </button>
            ))}
          </div>

          <div>
            <h1 className="text-2xl font-semibold">{signup ? "Yeni hesap oluşturun" : "Tekrar hoş geldiniz"}</h1>
            <p className="text-sm text-muted-foreground">
              {signup ? "Ücretsiz başlayın, şirketinizi birkaç adımda kurun." : "Hesabınıza devam edin."}
            </p>
          </div>

          {sent ? (
            <div className="space-y-3 rounded-lg border bg-card p-4 text-sm">
              <p><strong>{email}</strong> adresine bir onay bağlantısı gönderdik.</p>
              <p className="text-muted-foreground">Bağlantıya tıkladıktan sonra giriş yapabilirsiniz. Gelen kutunuzda yoksa gereksiz klasörünü kontrol edin.</p>
              <Button variant="outline" className="w-full" onClick={() => switchMode("signin")}>Giriş ekranına dön</Button>
            </div>
          ) : (
            <>
              <Button variant="outline" className="w-full" onClick={google} type="button">
                Google ile devam et
              </Button>
              <div className="flex items-center gap-3 text-xs text-muted-foreground">
                <div className="h-px flex-1 bg-border" />veya e-posta ile<div className="h-px flex-1 bg-border" />
              </div>
              <form onSubmit={submit} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="email">E-posta</Label>
                  <Input id="email" type="email" autoComplete="email" placeholder="ornek@firma.com" required value={email} onChange={(e) => setEmail(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="password">Şifre</Label>
                  <div className="relative">
                    <Input
                      id="password"
                      type={show ? "text" : "password"}
                      autoComplete={signup ? "new-password" : "current-password"}
                      required
                      minLength={signup ? MIN_PASSWORD : undefined}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="pr-10"
                    />
                    <button type="button" aria-label={show ? "Şifreyi gizle" : "Şifreyi göster"} onClick={() => setShow(!show)} className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted-foreground hover:text-foreground">
                      {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
                {signup && (
                  <>
                    <div className="space-y-2">
                      <Label htmlFor="confirm">Şifre tekrarı</Label>
                      <Input id="confirm" type={show ? "text" : "password"} autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
                    </div>
                    <ul className="space-y-1 text-xs">
                      <Rule ok={longEnough}>En az {MIN_PASSWORD} karakter</Rule>
                      <Rule ok={matches}>Şifreler eşleşiyor</Rule>
                    </ul>
                  </>
                )}
                <Button type="submit" className="w-full" disabled={busy || (signup && (!longEnough || !matches))}>
                  {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  {signup ? "Hesap oluştur" : "Giriş yap"}
                </Button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function Rule({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return (
    <li className={`flex items-center gap-2 ${ok ? "text-success" : "text-muted-foreground"}`}>
      {ok ? <Check className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" />}
      {children}
    </li>
  );
}
