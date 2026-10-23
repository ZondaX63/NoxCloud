# Invoice-linked partial returns, below-cost sales and warehouse transfers against the live backend with a minted session.
# Uses the minted user's own company and creates uniquely named test rows (no deletes of existing data).
import json, os, uuid, requests
env = dict(l.strip().split("=",1) for l in open("/dev-server/.env") if l.startswith("VITE_SUPABASE"))
URL = env["VITE_SUPABASE_URL"].strip('"'); KEY = env["VITE_SUPABASE_PUBLISHABLE_KEY"].strip('"')
tok = json.load(open(os.path.expanduser("~/.cache/lovable-auth/session.json")))["session"]["access_token"]
H = {"apikey": KEY, "Authorization": f"Bearer {tok}", "Content-Type": "application/json", "Prefer": "return=representation"}
rpc = lambda f, b: requests.post(f"{URL}/rest/v1/rpc/{f}", headers=H, json=b)
get = lambda p: requests.get(f"{URL}/rest/v1/{p}", headers=H).json()
post = lambda t, b: requests.post(f"{URL}/rest/v1/{t}", headers=H, json=b)
k = lambda: uuid.uuid4().hex
ok = True
def check(name, cond):
    global ok; ok &= bool(cond); print(("PASS " if cond else "FAIL ") + name)

cid = get("company_members?select=company_id&role=eq.owner&limit=1")[0]["company_id"]
tag = k()[:6]
prod = post("products", {"company_id": cid, "sku": f"T-{tag}", "name": f"Test ürün {tag}", "purchase_price": 100, "sale_price": 150}).json()[0]
part = post("business_partners", {"company_id": cid, "name": f"Test cari {tag}", "type": "both"}).json()[0]
line = lambda q, price: [{"product_id": prod["id"], "quantity": q, "unit_price": price, "vat_rate": 20, "discount_rate": 0}]
doc = lambda t, items: rpc("document_create", {"_company_id": cid, "_type": t, "_business_partner_id": part["id"], "_doc_date": None, "_due_date": None, "_description": "test", "_items": items, "_operation_key": k(), "_approve": True})
r = doc("purchase_invoice", line(10, 100)); check("purchase invoice posts", r.status_code == 200)
sale = doc("sale_invoice", line(5, 50)); check("below-cost sale is allowed (50 < cost 100)", sale.status_code == 200)
sale_id = sale.json()
item = get(f"document_items?document_id=eq.{sale_id}&select=id")[0]["id"]
bal0 = get(f"business_partners?id=eq.{part['id']}&select=balance")[0]["balance"]
key = k()
r1 = rpc("document_return_create", {"_source_id": sale_id, "_lines": [{"item_id": item, "quantity": 2}], "_operation_key": key})
check("partial return of 2 succeeds", r1.status_code == 200)
r1b = rpc("document_return_create", {"_source_id": sale_id, "_lines": [{"item_id": item, "quantity": 2}], "_operation_key": key})
check("retry with same key returns same return", r1b.json() == r1.json())
ret = get(f"documents?id=eq.{r1.json()}&select=type,source_document_id,grand_total")[0]
check("return linked to source invoice", ret["source_document_id"] == sale_id and ret["type"] == "sales_return")
check("return price copied from invoice (2×50+20% = 120)", float(ret["grand_total"]) == 120)
r2 = rpc("document_return_create", {"_source_id": sale_id, "_lines": [{"item_id": item, "quantity": 4}], "_operation_key": k()})
check("returning more than remaining (4 > 3) is rejected", r2.status_code >= 400)
qty = get(f"products?id=eq.{prod['id']}&select=quantity")[0]["quantity"]
check("stock back to 7 after return (10-5+2)", float(qty) == 7)
bal1 = get(f"business_partners?id=eq.{part['id']}&select=balance")[0]["balance"]
check("partner balance reduced by 120", round(float(bal0) - float(bal1), 2) == 120)
wh = post("warehouses", {"company_id": cid, "name": f"Şube {tag}"}).json()[0]
t1 = rpc("warehouse_transfer", {"_product_id": prod["id"], "_from": None, "_to": wh["id"], "_quantity": 3, "_description": "", "_operation_key": k()})
check("transfer 3 from main to branch", t1.status_code == 200)
t2 = rpc("warehouse_transfer", {"_product_id": prod["id"], "_from": None, "_to": wh["id"], "_quantity": 5, "_description": "", "_operation_key": k()})
check("transfer above main availability (5 > 4) rejected", t2.status_code >= 400)
ws = get(f"warehouse_stock?product_id=eq.{prod['id']}&select=quantity")
check("branch holds 3, total unchanged", float(ws[0]["quantity"]) == 3 and float(get(f"products?id=eq.{prod['id']}&select=quantity")[0]["quantity"]) == 7)
anon = requests.get(f"{URL}/rest/v1/partner_notes?select=id", headers={"apikey": KEY})
check("anonymous cannot read notes", anon.status_code >= 400 or anon.json() == [])
n = post("partner_notes", {"company_id": cid, "partner_id": part["id"], "body": "Ödeme sözü", "kind": "task", "due_date": "2026-10-23", "created_by": json.load(open(os.path.expanduser("~/.cache/lovable-auth/session.json")))["session"]["user"]["id"]})
check("note/task saved", n.status_code == 201)
print("ALL PASS" if ok else "SOME FAILED")
