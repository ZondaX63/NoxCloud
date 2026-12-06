import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useCompanyId } from "@/lib/company";
import { moduleLicensed } from "@/lib/apps";
export function useLicenseModules() {
 const companyId=useCompanyId();
 const q=useQuery({queryKey:["license-modules",companyId],queryFn:async()=>{const r=await supabase.from("tenant_licenses").select("apps,modules,expires_at").eq("company_id",companyId).single();if(r.error)throw r.error;return r.data;}});
 return { hasModule:(key:string)=>!!q.data && (!q.data.expires_at || new Date(q.data.expires_at).getTime()>Date.now()) && moduleLicensed(key,q.data.apps,q.data.modules) };
}
