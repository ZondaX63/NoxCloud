import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import {
  LayoutDashboard,
  Package,
  Users,
  Wallet,
  LogOut,
  Loader2,
  Building2,
  FileText,
  CreditCard,
  Receipt,
  ChartNoAxesCombined,
  Shield,
  Settings,
  ClipboardList,
  ScanBarcode,
  Truck,
  UserRound,
  KeyRound,
  CalendarClock,
  ShoppingCart,
  Warehouse,
} from "lucide-react";
import { BrandLogo, BrandMark } from "@/components/BrandLogo";
import { PageHeader } from "@/components/PageHeader";
import { Partner360Provider } from "@/components/partners/Partner360Drawer";
import { GlobalSearch } from "@/components/GlobalSearch";
import { WorkspaceTools, WorkspaceRates } from "@/components/WorkspaceTools";
import { toast } from "sonner";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { CompanyProvider, useCompany } from "@/lib/company";
import { errMsg } from "@/lib/format";
import { pageAllowed, usePermissions } from "@/lib/permissions";
import { APPS, appForPath, appLicensed } from "@/lib/apps";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const MODULE_PATHS: Record<string, string> = {
  "/pos": "pos",
  "/faturalar": "documents",
  "/irsaliyeler": "documents",
  "/cek-senet": "instruments",
  "/raporlar": "reports",
  "/personel": "staff",
  "/sayim": "counts",
};
const NAV = [
  { to: "/", label: "Özet", icon: LayoutDashboard },
  { to: "/urunler", label: "Ürün & Stok", icon: Package },
  { to: "/faturalar", label: "Faturalar & Belgeler", icon: FileText },
  { to: "/cariler", label: "Cari Hesaplar", icon: Users },
  { to: "/kasa-banka", label: "Kasa & Banka", icon: Wallet },
  { to: "/tahsilatlar", label: "Tahsilat & Ödeme", icon: CreditCard },
  { to: "/cek-senet", label: "Çek & Senet", icon: Receipt },
  { to: "/pos", label: "POS Satış", icon: CreditCard },
  { to: "/raporlar", label: "Kâr & Zarar", icon: ChartNoAxesCombined },
  { to: "/vade-takibi", label: "Vade Takibi", icon: CalendarClock },
  { to: "/satin-alma-onerisi", label: "Satın Alma Önerisi", icon: ShoppingCart },
  { to: "/kullanicilar", label: "Kullanıcı Yetkileri", icon: Shield },
  { to: "/stok-hareketleri", label: "Stok Hareketleri", icon: ClipboardList },
  { to: "/sayim", label: "Stok Sayımı", icon: ClipboardList },
  { to: "/depolar", label: "Depolar & Transfer", icon: Warehouse },
  { to: "/etiketler", label: "Barkod & Raf Etiketi", icon: ScanBarcode },
  { to: "/irsaliyeler", label: "İrsaliyeler", icon: Truck },
  { to: "/hesabim", label: "Hesabım", icon: UserRound },
  { to: "/personel", label: "Personel Yönetimi", icon: Users },
  { to: "/ayarlar", label: "Ayarlar & Yedek", icon: Settings },
] as const;
const GROUPS = APPS.map((a) => ({ id: a.id, label: a.name, paths: a.paths }));

function FullScreenLoader() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background">
      <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
    </div>
  );
}

export function AppShell({
  title,
  actions,
  children,
}: {
  title: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const { user, loading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && !user) navigate({ to: "/auth" });
  }, [loading, user, navigate]);

  if (loading || !user) return <FullScreenLoader />;
  return (
    <CompanyProvider>
      <Shell title={title} actions={actions}>
        {children}
      </Shell>
    </CompanyProvider>
  );
}

function Shell({
  title,
  actions,
  children,
}: {
  title: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const { companyId, memberships, loading, setCompanyId } = useCompany();
  const { user } = useAuth();

  const access = useQuery({
    queryKey: ["license-access", companyId, user?.id],
    enabled: !!companyId && !!user,
    queryFn: async () => {
      const [l, r] = await Promise.all([
        supabase
          .from("tenant_licenses")
          .select("modules, apps")
          .eq("company_id", companyId!)
          .maybeSingle(),
        supabase.from("user_roles").select("role").eq("user_id", user!.id),
      ]);
      return {
        modules: l.data?.modules ?? null,
        apps: l.data?.apps ?? null,
        platformAdmin: (r.data ?? []).some((x) => x.role === "platform_admin"),
      };
    },
  });
  const guest = memberships.find((m) => m.company_id === companyId)?.is_platform_guest ?? false;
  const { permissions } = usePermissions();
  const nav = NAV.filter(
    (n) =>
      appLicensed(appForPath(n.to), access.data?.apps) &&
      (!MODULE_PATHS[n.to] ||
        !access.data?.modules ||
        access.data.modules.includes(MODULE_PATHS[n.to]!)) &&
      pageAllowed(n.to, permissions),
  );
  const path = useLocation({ select: (l) => l.pathname });
  const blocked = (!!permissions && !pageAllowed(path, permissions)) || !appLicensed(appForPath(path), access.data?.apps);
  const appId = appForPath(path);
  const apps = GROUPS.map((g) => ({
    ...APPS.find((a) => a.id === g.id)!,
    items: nav.filter((n) => g.paths.includes(n.to)),
  }))
    .filter((a) => a.items.length > 0)
    .map((a) => ({ ...a, home: a.items[0]!.to }));
  const activeApp = apps.find((a) => a.id === appId) ?? apps[0]!;
  const appNav = activeApp?.items ?? [];

  if (loading) return <FullScreenLoader />;
  if (!companyId)
    return access.isLoading && !companyId ? <FullScreenLoader /> : <AdminOrOnboarding />;

  return (
    <Partner360Provider>
    <div className="flex min-h-screen bg-background">
      <aside className="hidden print:!hidden w-60 shrink-0 flex-col bg-sidebar text-sidebar-foreground md:flex">
        <BrandLogo className="px-5 py-5" />
        <div className="px-3 pb-3">
          <Select value={companyId} onValueChange={setCompanyId}>
            <SelectTrigger className="border-sidebar-border bg-sidebar-accent text-sidebar-accent-foreground">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {memberships.map((m) => (
                <SelectItem key={m.company_id} value={m.company_id}>
                  {m.companies?.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <nav className="flex-1 space-y-1 px-3 pb-4" aria-label={`${activeApp.name} menüsü`}>
          <div className="px-3 pb-1 text-[10px] uppercase tracking-wide text-sidebar-foreground/50">
            {activeApp.name} · {activeApp.tagline}
          </div>
          {appNav.map((n) => (
            <Link
              key={n.to}
              to={n.to}
              activeOptions={{ exact: n.to === "/" }}
              className="flex items-center gap-3 rounded-md px-3 py-2 text-sm text-sidebar-foreground/80 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
              activeProps={{ className: "bg-sidebar-accent text-sidebar-primary font-medium" }}
            >
              <n.icon className="h-4 w-4" />
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="border-t border-sidebar-border px-3 py-3">
          <div className="truncate px-3 pb-2 text-xs text-sidebar-foreground/60">{user?.email}</div>
          <Button
            variant="ghost"
            onClick={() => supabase.auth.signOut()}
            className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm text-sidebar-foreground/80 hover:bg-sidebar-accent"
          >
            <LogOut className="h-4 w-4" /> Çıkış yap
          </Button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <nav
          aria-label="Uygulamalar"
          className="print:hidden flex items-center gap-1 overflow-x-auto border-b bg-card px-3 py-2"
        >
          <BrandMark className="mr-1 md:hidden" />
          {apps.map((a) => (
            <Link
              key={a.id}
              to={a.home}
              className={`flex shrink-0 flex-col rounded-md px-3 py-1.5 text-left transition-colors ${a.id === activeApp.id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"}`}
            >
              <span className="text-sm font-semibold leading-tight">{a.name}</span>
              <span className="text-[10px] leading-tight opacity-80">{a.tagline}</span>
            </Link>
          ))}
        </nav>
        <nav className="flex gap-1 overflow-x-auto border-b bg-sidebar px-2 py-2 md:hidden print:hidden">
          {appNav.map((n) => (
            <Link
              key={n.to}
              to={n.to}
              activeOptions={{ exact: n.to === "/" }}
              className="flex shrink-0 items-center gap-2 rounded-md px-3 py-1.5 text-xs text-sidebar-foreground/80"
              activeProps={{ className: "bg-sidebar-accent text-sidebar-primary" }}
            >
              <n.icon className="h-3.5 w-3.5" />
              {n.label}
            </Link>
          ))}
        </nav>
        <PageHeader
          eyebrow={activeApp.id === "cloud" ? "Nox Cloud" : `Nox Cloud · ${activeApp.name}`}
          title={title}
          badges={
            <>
              {guest && (
                <span className="flex flex-wrap items-center gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-1 text-xs font-medium text-destructive">
                  Admin misafir modu — işlemleriniz denetim kaydına "Platform admin" olarak yazılır
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-6 px-2 text-xs"
                    onClick={async () => {
                      await supabase.rpc("platform_exit_company", { _company_id: companyId! });
                      window.location.href = "/admin";
                    }}
                  >
                    Çık
                  </Button>
                </span>
              )}
              {access.data?.platformAdmin && (
                <Link to="/admin" className="text-xs underline">
                  Admin paneli
                </Link>
              )}
            </>
          }
          actions={
            <>
              {actions}
              <GlobalSearch />
              <WorkspaceTools />
            </>
          }
        />
        <WorkspaceRates />
        <main className="min-w-0 flex-1 p-4 md:p-6">
          {blocked ? (
            <div role="alert" className="rounded-xl border bg-card p-6 text-muted-foreground">
              {appLicensed(appId, access.data?.apps)
                ? "Bu sayfaya erişim yetkiniz yok. Şirket sahibi veya yöneticinizden yetki isteyin."
                : "Bu uygulama şirketinizin lisans paketinde yer almıyor. Paket yükseltmek için Nox Cloud ile iletişime geçin."}
            </div>
          ) : (
            children
          )}
        </main>
      </div>
    </div>
    </Partner360Provider>
  );
}

function Onboarding() {
  const { refetch, setCompanyId } = useCompany();
  const [name, setName] = useState("");
  const [taxNumber, setTaxNumber] = useState("");
  const [taxOffice, setTaxOffice] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { data, error } = await supabase.rpc("create_company", {
      _name: name,
      ...(taxNumber ? { _tax_number: taxNumber } : {}),
      ...(taxOffice ? { _tax_office: taxOffice } : {}),
    });
    setBusy(false);
    if (error) {
      toast.error(errMsg(error));
      return;
    }
    setCompanyId(data as string);
    refetch();
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <form
        onSubmit={submit}
        className="w-full max-w-md space-y-5 rounded-xl border bg-card p-8 shadow-sm"
      >
        <div className="flex items-center gap-3">
          <Building2 className="h-6 w-6 text-accent" />
          <div>
            <h1 className="text-lg font-semibold">Şirketinizi oluşturun</h1>
            <p className="text-sm text-muted-foreground">
              Tüm stok ve cari verileriniz bu şirkete ait olacak.
            </p>
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="cname">Şirket adı</Label>
          <Input id="cname" required value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2">
            <Label htmlFor="ctax">Vergi no</Label>
            <Input id="ctax" value={taxNumber} onChange={(e) => setTaxNumber(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="coffice">Vergi dairesi</Label>
            <Input id="coffice" value={taxOffice} onChange={(e) => setTaxOffice(e.target.value)} />
          </div>
        </div>
        <Button type="submit" className="w-full" disabled={busy}>
          {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Şirketi oluştur
        </Button>
        <button
          type="button"
          onClick={() => supabase.auth.signOut()}
          className="w-full text-center text-xs text-muted-foreground hover:underline"
        >
          Çıkış yap
        </button>
      </form>
    </div>
  );
}

function AdminOrOnboarding() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const q = useQuery({
    queryKey: ["is-platform-admin", user?.id],
    enabled: !!user,
    queryFn: async () =>
      (await supabase.from("user_roles").select("role").eq("user_id", user!.id)).data?.some(
        (r) => r.role === "platform_admin",
      ) ?? false,
  });
  useEffect(() => {
    if (q.data) navigate({ to: "/admin" });
  }, [q.data, navigate]);
  if (q.isLoading || q.data) return <FullScreenLoader />;
  return <Onboarding />;
}
