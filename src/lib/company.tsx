import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";

export type Membership = {
  company_id: string;
  role: "owner" | "admin" | "member";
  is_platform_guest: boolean;
  companies: { id: string; name: string } | null;
};

type CompanyState = {
  companyId: string | null;
  companyName: string;
  role: Membership["role"] | null;
  memberships: Membership[];
  loading: boolean;
  setCompanyId: (id: string) => void;
  refetch: () => void;
};

const Ctx = createContext<CompanyState | null>(null);
const KEY = "noxstock.company";

export function CompanyProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    setSelected(localStorage.getItem(KEY));
  }, []);

  const q = useQuery({
    queryKey: ["memberships", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_members")
        .select("company_id, role, is_platform_guest, companies(id, name)")
        .eq("user_id", user!.id)
        .order("created_at");
      if (error) throw error;
      return (data ?? []) as Membership[];
    },
  });

  const memberships = q.data ?? [];
  const current = memberships.find((m) => m.company_id === selected) ?? memberships[0] ?? null;

  const value: CompanyState = {
    companyId: current?.company_id ?? null,
    companyName: current?.companies?.name ?? "",
    role: current?.role ?? null,
    memberships,
    loading: q.isLoading,
    setCompanyId: (id) => {
      localStorage.setItem(KEY, id);
      setSelected(id);
    },
    refetch: () => void q.refetch(),
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCompany() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useCompany must be used inside CompanyProvider");
  return v;
}

/** Sayfalar yalnızca şirket seçiliyken render edilir; bu hook seçili şirketi garanti eder. */
export function useCompanyId() {
  const { companyId } = useCompany();
  return companyId as string;
}
