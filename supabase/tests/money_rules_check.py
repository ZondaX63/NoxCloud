import json, os, requests, uuid
env = dict(l.strip().split("=",1) for l in open("/dev-server/.env") if l.startswith("VITE_SUPABASE"))
URL = env["VITE_SUPABASE_URL"].strip('"'); KEY = env["VITE_SUPABASE_PUBLISHABLE_KEY"].strip('"')
tok = (json.loads(os.environ["LOVABLE_BROWSER_SUPABASE_SESSION_JSON"]) if os.environ.get("LOVABLE_BROWSER_AUTH_STATUS") == "injected" else json.load(open(os.path.expanduser("~/.cache/lovable-auth/session.json")))["session"])["access_token"]
H = {"apikey": KEY, "Authorization": f"Bearer {tok}", "content-type": "application/json", "Prefer": "return=representation"}
def rpc(n, **a):
    r = requests.post(f"{URL}/rest/v1/rpc/{n}", headers=H, json=a); return r.status_code, r.json() if r.text else None
def ins(t, row):
    r = requests.post(f"{URL}/rest/v1/{t}", headers=H, json=row); return r.status_code, r.json()
def bal(i):
    return requests.get(f"{URL}/rest/v1/accounts?id=eq.{i}&select=balance", headers=H).json()[0]["balance"]
_, cid = rpc("create_company", _name="QA Test Firma 2")
print("company", bool(cid))
_, k = ins("accounts", {"company_id": cid, "name": "Merkez Kasa", "type": "cash"}); kasa = k[0]["id"]
_, b = ins("accounts", {"company_id": cid, "name": "Ziraat", "type": "bank"}); banka = b[0]["id"]
print(rpc("account_post", _account_id=kasa, _type="opening", _amount=1000, _description="a", _operation_key="open-"+uuid.uuid4().hex)[0])
key = "dup-"+uuid.uuid4().hex
r1 = rpc("account_post", _account_id=kasa, _type="income", _amount=200, _description="x", _operation_key=key)
r2 = rpc("account_post", _account_id=kasa, _type="income", _amount=200, _description="x", _operation_key=key)
print("dup same id:", r1[1]==r2[1], "kasa=", bal(kasa), "(expect 1200)")
s, trf = rpc("account_transfer", _from_account_id=kasa, _to_account_id=banka, _amount=500, _description="v", _operation_key="t-"+uuid.uuid4().hex)
print("transfer", s, "kasa/banka", bal(kasa), bal(banka), "(expect 700/500)")
print("overdraft:", rpc("account_post", _account_id=kasa, _type="expense", _amount=99999, _description="x", _operation_key="o-"+uuid.uuid4().hex))
r = requests.patch(f"{URL}/rest/v1/accounts?id=eq.{kasa}", headers=H, json={"balance": 1}); print("direct balance edit:", r.status_code, r.text[:90])
r = requests.post(f"{URL}/rest/v1/account_transactions", headers=H, json={"company_id":cid,"account_id":kasa,"type":"income","amount":5}); print("direct tx insert:", r.status_code)
print("cancel", rpc("account_cancel_transaction", _transaction_id=trf, _reason="test")[0], "kasa/banka", bal(kasa), bal(banka), "(expect 1200/0)")
_, p = ins("products", {"company_id": cid, "sku": "FR-001", "name": "Fren Balatası Ön", "critical_stock_level": 5, "sale_price": 450, "purchase_price": 300}); pid = p[0]["id"]
print("oem", ins("product_oem_codes", {"company_id": cid, "product_id": pid, "code": "04465-02220"})[0])
print("stock", rpc("stock_adjust", _product_id=pid, _type="manual_in", _quantity=3, _description="ilk", _operation_key="s-"+uuid.uuid4().hex)[0])
print("oem search:", [x["sku"] for x in rpc("search_products", _company_id=cid, _q="0446502220")[1]])
print("stock negative:", rpc("stock_adjust", _product_id=pid, _type="manual_out", _quantity=10, _description="", _operation_key="s-"+uuid.uuid4().hex))
ins("business_partners", {"company_id": cid, "name": "Yılmaz Oto", "type": "customer", "credit_limit": 50000, "discount1": 10, "discount2": 5})
# foreign tenant
r = requests.post(f"{URL}/rest/v1/products", headers=H, json={"company_id": str(uuid.uuid4()), "sku":"X","name":"X"}); print("foreign tenant insert:", r.status_code)
