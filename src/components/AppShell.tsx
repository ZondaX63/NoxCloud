import { useEffect, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import {
  LayoutDashboard,
  Package,
  Users,
  Wallet,
  LogOut,
  Loader2,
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
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { CompanyProvider, useCompany } from "@/lib/company";
import { pageAllowed, usePermissions } from "@/lib/permissions";
import { APPS, appForPath, pageLicensed } from "@/lib/apps";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const NAV = [
  { to: "/ozet", label: "Özet", icon: LayoutDashboard },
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
  const qc = useQueryClient();
  const navigate = useNavigate();

  const access = useQuery({
    queryKey: ["license-access", companyId, user?.id],
    enabled: !!companyId && !!user,
    queryFn: async () => {
      const [l, r] = await Promise.all([
        supabase
          .from("tenant_licenses")
          .select("modules, apps, expires_at")
          .eq("company_id", companyId ?? "")
          .maybeSingle(),
        supabase.from("user_roles").select("role").eq("user_id", user?.id ?? ""),
      ]);
      if (l.error || r.error) throw l.error ?? r.error;
      return {
        expiresAt: l.data?.expires_at ?? null,
        modules: l.data?.modules ?? null,
        apps: l.data?.apps ?? null,
        platformAdmin: (r.data ?? []).some((x) => x.role === "platform_admin"),
      };
    },
  });
  const guest = memberships.find((m) => m.company_id === companyId)?.is_platform_guest ?? false;
  const { permissions } = usePermissions();
  const nav = NAV.filter(n => pageLicensed(n.to,access.data?.apps,access.data?.modules) && pageAllowed(n.to,permissions));
  const path = useLocation({ select: l => l.pathname });
  const expired = !!access.data?.expiresAt && new Date(access.data.expiresAt).getTime() <= Date.now();
  const blocked = (!!permissions && !pageAllowed(path,permissions)) || !pageLicensed(path,access.data?.apps,access.data?.modules) || (expired && path !== "/ayarlar");
  const appId = appForPath(path);
  const apps = GROUPS.map((g) => ({
    ...APPS.find((a) => a.id === g.id),
    items: nav.filter((n) => g.paths.includes(n.to)),
  }))
    .filter((a) => a.items.length > 0)
    .map((a) => ({ ...a, home: a.items[0]?.to ?? "/ozet" }));
  const activeApp = apps.find((a) => a.id === appId) ?? apps[0];
  const appNav = activeApp?.items ?? [];

  if (loading || (companyId && access.isLoading)) return <FullScreenLoader />;
  if (access.error) return <div role="alert" className="p-8">Lisans bilgileri alınamadı. Sayfayı yenileyin.</div>;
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
        <nav className="flex-1 space-y-1 px-3 pb-4" aria-label={`${activeApp?.name} menüsü`}>
          <div className="px-3 pb-1 text-[10px] uppercase tracking-wide text-sidebar-foreground/50">
            {activeApp?.name} · {activeApp?.tagline}
          </div>
          {appNav.map((n) => (
            <Link
              key={n.to}
              to={n.to}
              activeOptions={{ exact: n.to === "/ozet" }}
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
            onClick={async () => { await qc.cancelQueries(); qc.clear(); await supabase.auth.signOut(); navigate({ to: "/auth", replace: true }); }}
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
              className={`flex shrink-0 flex-col rounded-md px-3 py-1.5 text-left transition-colors ${a.id === activeApp?.id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"}`}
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
              activeOptions={{ exact: n.to === "/ozet" }}
              className="flex shrink-0 items-center gap-2 rounded-md px-3 py-1.5 text-xs text-sidebar-foreground/80"
              activeProps={{ className: "bg-sidebar-accent text-sidebar-primary" }}
            >
              <n.icon className="h-3.5 w-3.5" />
              {n.label}
            </Link>
          ))}
        </nav>
        <PageHeader
          eyebrow={activeApp?.id === "cloud" ? "Nox Cloud" : `Nox Cloud · ${activeApp?.name}`}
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
                      await supabase.rpc("platform_exit_company", { _company_id: companyId ?? "" });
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
              {expired ? "Lisans süreniz dolmuş. Yenileme için Nox Cloud ile iletişime geçin." : !pageLicensed(path,access.data?.apps,access.data?.modules) ? "Bu uygulama veya modül lisansınızda yer almıyor." : "Bu sayfaya erişim yetkiniz yok. Şirket yöneticinizden yetki isteyin."}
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

function PendingAccess() {
  return <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-5 px-6"><h1 className="text-2xl font-semibold">Şirket erişimi bekleniyor</h1><p className="text-muted-foreground">Henüz onaylanmış bir şirketiniz yok. Başvurunuz onaylandıktan sonra giriş yapabilirsiniz.</p><Button asChild><Link to="/on-kayit">Ön kayıt başvurusu</Link></Button><Button variant="outline" onClick={() => supabase.auth.signOut()}>Çıkış yap</Button></div>;
}

function AdminOrOnboarding() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const q = useQuery({
    queryKey: ["is-platform-admin", user?.id],
    enabled: !!user,
    queryFn: async () =>
      (await supabase.from("user_roles").select("role").eq("user_id", user?.id ?? "")).data?.some(
        (r) => r.role === "platform_admin",
      ) ?? false,
  });
  useEffect(() => {
    if (q.data) navigate({ to: "/admin" });
  }, [q.data, navigate]);
  if (q.isLoading || q.data) return <FullScreenLoader />;
  return <PendingAccess />;
}
