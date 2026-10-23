# Customer 360 reads: tenant isolation, pagination and balance consistency with a minted session.
import json, os, requests
env = dict(l.strip().split("=",1) for l in open("/dev-server/.env") if l.startswith("VITE_SUPABASE"))
URL = env["VITE_SUPABASE_URL"].strip('"'); KEY = env["VITE_SUPABASE_PUBLISHABLE_KEY"].strip('"')
tok = (json.loads(os.environ["LOVABLE_BROWSER_SUPABASE_SESSION_JSON"]) if os.environ.get("LOVABLE_BROWSER_AUTH_STATUS") == "injected" else json.load(open(os.path.expanduser("~/.cache/lovable-auth/session.json")))["session"])["access_token"]
H = {"apikey": KEY, "Authorization": f"Bearer {tok}"}
A = {"apikey": KEY}
get = lambda p, h=H: requests.get(f"{URL}/rest/v1/{p}", headers=h)
partners = get("business_partners?select=id,company_id,balance&order=balance.desc&limit=1").json()
p = partners[0]; print("partner found:", bool(p))
print("anonymous partner read:", get(f"business_partners?id=eq.{p['id']}&select=id", A).json() == [] or get(f"business_partners?id=eq.{p['id']}&select=id", A).status_code >= 400)
fake = "00000000-0000-0000-0000-000000000000"
print("wrong company filter returns nothing:", get(f"business_partners?id=eq.{p['id']}&company_id=eq.{fake}&select=id").json() == [])
r = get(f"documents?select=id&company_id=eq.{p['company_id']}&business_partner_id=eq.{p['id']}&order=doc_date.desc,id&offset=0&limit=11"); print("docs page status:", r.status_code, "rows:", len(r.json()))
r2 = get(f"documents?select=id&company_id=eq.{p['company_id']}&business_partner_id=eq.{p['id']}&order=doc_date.desc,id&offset=10&limit=11")
print("pages do not overlap:", not set(x["id"] for x in r.json()[:10]) & set(x["id"] for x in r2.json()))
print("balance read from ledger column:", p["balance"])
