import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
export function MarketingShell({ children }: { children:ReactNode }) {
  const {user}=useAuth();
  return <div className="marketing-page min-h-screen bg-background text-foreground"><header className="border-b border-sidebar-border bg-sidebar text-sidebar-foreground"><div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-5 lg:px-8"><Link to="/" aria-label="Nox Cloud ana sayfa"><BrandLogo/></Link><nav className="flex items-center gap-4 text-sm sm:gap-7"><Link to="/uygulamalar" className="hidden hover:text-sidebar-primary sm:inline">Uygulamalar</Link><Link to="/on-kayit" className="hidden hover:text-sidebar-primary sm:inline">Ön kayıt</Link><Button asChild variant="ghost" className="text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground"><Link to={user?"/ozet":"/auth"}>{user?"Panele git":"Giriş yap"}<ArrowUpRight className="ml-2 size-4"/></Link></Button></nav></div></header>{children}<footer className="border-t bg-card"><div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-5 px-5 py-8 lg:px-8"><div><span className="font-semibold">Nox Cloud</span><p className="mt-1 text-xs text-muted-foreground">Stok, satış, finans ve personel. Birlikte.</p></div><div className="flex flex-wrap gap-5 text-xs text-muted-foreground"><Link to="/uygulamalar">Uygulamalar</Link><Link to="/on-kayit">Ön kayıt</Link><Link to="/admin/giris">Yönetici girişi</Link><span>© {new Date().getFullYear()} Nox Cloud</span></div></div></footer></div>;
}
