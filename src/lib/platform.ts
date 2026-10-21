import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";

export function usePlatformAdmin() {
  const { user, loading } = useAuth();
  const q = useQuery({
    queryKey: ["is-platform-admin", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("user_roles").select("role").eq("user_id", user!.id);
      if (error) throw error;
      return (data ?? []).some((r) => r.role === "platform_admin");
    },
  });
  return { user, loading: loading || (!!user && q.isLoading), isAdmin: !!q.data };
}

/** Days until a license expires; negative when already expired, null when unlimited. */
export function daysLeft(expiresAt: string | null, now = new Date()) {
  if (!expiresAt) return null;
  return Math.ceil((new Date(expiresAt).getTime() - now.getTime()) / 86_400_000);
}
