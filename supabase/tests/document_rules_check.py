# Faz 2: fatura -> stok + cari bakiyesi, mükerrer kayıt, yetersiz stok, iptal geri alma.
import json, os, requests, uuid
env = dict(l.strip().split("=",1) for l in open("/dev-server/.env") if l.startswith("VITE_SUPABASE"))
URL = env["VITE_SUPABASE_URL"].strip('"'); KEY = env["VITE_SUPABASE_PUBLISHABLE_KEY"].strip('"')
tok = (json.loads(os.environ["LOVABLE_BROWSER_SUPABASE_SESSION_JSON"]) if os.environ.get("LOVABLE_BROWSER_AUTH_STATUS") == "injected" else json.load(open(os.path.expanduser("~/.cache/lovable-auth/session.json")))["session"])["access_token"]
H = {"apikey": KEY, "Authorization": f"Bearer {tok}", "content-type": "application/json", "Prefer": "return=representation"}
def rpc(n, **a):
    r = requests.post(f"{URL}/rest/v1/rpc/{n}", headers=H, json=a); return r.status_code, r.json() if r.text else None
def ins(t, row): return requests.post(f"{URL}/rest/v1/{t}", headers=H, json=row).json()[0]
def get(t, i, col): return float(requests.get(f"{URL}/rest/v1/{t}?id=eq.{i}&select={col}", headers=H).json()[0][col])
def check(name, ok): print(("OK  " if ok else "FAIL"), name); assert ok, name
_, cid = rpc("create_company", _name="QA Fatura Test")
pid = ins("products", {"company_id": cid, "sku": "P1", "name": "Yağ Filtresi", "vat_rate": 20})["id"]
sup = ins("business_partners", {"company_id": cid, "name": "Tedarikçi A", "type": "supplier"})["id"]
cus = ins("business_partners", {"company_id": cid, "name": "Müşteri B", "type": "customer"})["id"]
doc = lambda t, p, q, price, key, disc=0: rpc("document_create", _company_id=cid, _type=t, _business_partner_id=p, _doc_date=None, _due_date=None, _description="", _items=[{"product_id": pid, "quantity": q, "unit_price": price, "discount_rate": disc, "vat_rate": 20}], _operation_key=key)
k = "k-"+uuid.uuid4().hex
s, a1 = doc("purchase_invoice", sup, 10, 100, k); s2, a2 = doc("purchase_invoice", sup, 10, 100, k)
check("double submit returns same invoice", a1 == a2)
check("purchase adds stock 10", get("products", pid, "quantity") == 10)
check("supplier balance -1200 (1000 + 20% KDV)", get("business_partners", sup, "balance") == -1200)
s, sid = doc("sale_invoice", cus, 4, 200, "k-"+uuid.uuid4().hex, disc=10)
check("sale grand total 864 (800 -10% +20% KDV)", get("documents", sid, "grand_total") == 864)
check("sale drops stock to 6", get("products", pid, "quantity") == 6)
check("customer balance +864", get("business_partners", cus, "balance") == 864)
s, e = doc("sale_invoice", cus, 99, 1, "k-"+uuid.uuid4().hex)
check("oversell blocked", s >= 400 and get("products", pid, "quantity") == 6)
s, oid = doc("offer", cus, 50, 1, "k-"+uuid.uuid4().hex)
check("offer leaves stock untouched", s == 200 and get("products", pid, "quantity") == 6)
rpc("document_cancel", _document_id=sid, _reason="test")
check("cancel restores stock 10 and customer 0", get("products", pid, "quantity") == 10 and get("business_partners", cus, "balance") == 0)
r = requests.patch(f"{URL}/rest/v1/documents?id=eq.{a1}", headers=H, json={"grand_total": 1})
check("approved invoice not editable", requests.get(f"{URL}/rest/v1/documents?id=eq.{a1}&select=grand_total", headers=H).json()[0]["grand_total"] == 1200)
# Faz 3: dövizli ürün -> faturaya kur sabitlenir
eur = requests.get(f"{URL}/rest/v1/exchange_rates?currency=eq.EUR&order=rate_date.desc&limit=1", headers=H).json()
if eur:
    rate = float(eur[0]["forex_selling"])
    fx = ins("products", {"company_id": cid, "sku": "FX1", "name": "İthal Parça", "currency": "EUR", "sale_price": 100, "purchase_price": 60})["id"]
    rpc("stock_adjust", _product_id=fx, _type="manual_in", _quantity=5, _description="", _operation_key="s-"+uuid.uuid4().hex)
    tl = round(100 * rate, 2)
    s, fid = rpc("document_create", _company_id=cid, _type="sale_invoice", _business_partner_id=cus, _doc_date=None, _due_date=None, _description="", _items=[{"product_id": fx, "quantity": 1, "unit_price": tl, "discount_rate": 0, "vat_rate": 0}], _operation_key="k-"+uuid.uuid4().hex)
    it = requests.get(f"{URL}/rest/v1/document_items?document_id=eq.{fid}&select=fx_currency,fx_rate,fx_unit_price,unit_price", headers=H).json()[0]
    check("FX line frozen with EUR rate", it["fx_currency"] == "EUR" and float(it["fx_rate"]) == rate and abs(float(it["fx_unit_price"]) - 100) < 0.01)
else:
    print("SKIP FX: no EUR rate yet")
