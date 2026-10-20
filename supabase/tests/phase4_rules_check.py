"""Atomic invoice payments, cheque settlement, POS and owner rules against Cloud."""
import json, os, uuid, requests
from pathlib import Path
env = dict(line.strip().split("=", 1) for line in Path("/dev-server/.env").read_text().splitlines() if line.startswith("VITE_SUPABASE"))
url = env["VITE_SUPABASE_URL"].strip('"')
session = json.loads(os.environ["LOVABLE_BROWSER_SUPABASE_SESSION_JSON"]) if os.environ.get("LOVABLE_BROWSER_AUTH_STATUS") == "injected" else json.loads(Path(os.path.expanduser("~/.cache/lovable-auth/session.json")).read_text())["session"]
h = {"apikey": env["VITE_SUPABASE_PUBLISHABLE_KEY"].strip('"'), "Authorization": "Bearer " + session["access_token"], "Prefer": "return=representation"}
def rpc(name, **args):
    r = requests.post(url + "/rest/v1/rpc/" + name, headers=h, json=args)
    return r.status_code, r.json() if r.text else None
def insert(table, data):
    r = requests.post(url + "/rest/v1/" + table, headers=h, json=data)
    assert r.ok, table
    return r.json()[0]["id"]
def row(table, id):
    r = requests.get(url + "/rest/v1/" + table + "?id=eq." + id, headers=h)
    assert r.ok, table
    return r.json()[0]
def key(): return uuid.uuid4().hex
def check(name, ok):
    assert ok, name
    print("OK", name)
status, cid = rpc("create_company", _name="QA Faz 4 " + key()[:6]); assert status == 200
account = insert("accounts", {"company_id": cid, "name": "QA TL"})
partner = insert("business_partners", {"company_id": cid, "name": "QA Müşteri"})
product = insert("products", {"company_id": cid, "sku": "QA", "name": "QA Parça", "purchase_price": 50, "sale_price": 100})
rpc("stock_adjust", _product_id=product, _type="manual_in", _quantity=10, _description="QA", _operation_key=key())
items = [{"product_id": product, "quantity": 1, "unit_price": 100, "vat_rate": 20, "discount_rate": 0}]
status, doc = rpc("document_create", _company_id=cid, _type="sale_invoice", _business_partner_id=partner, _doc_date=None, _due_date=None, _description="QA", _items=items, _operation_key=key())
assert status == 200
k = key()
status, tx = rpc("document_pay", _document_id=doc, _account_id=account, _amount=40, _operation_key=k)
status2, tx2 = rpc("document_pay", _document_id=doc, _account_id=account, _amount=40, _operation_key=k)
check("partial payment 40 and idempotency", status == 200 and tx == tx2 and row("documents", doc)["paid_amount"] == 40 and row("business_partners", partner)["balance"] == 80)
check("overpayment 81 blocked against remaining 80", rpc("document_pay", _document_id=doc, _account_id=account, _amount=81, _operation_key=key())[0] >= 400)
check("paid invoice cancellation blocked", rpc("document_cancel", _document_id=doc, _reason="QA")[0] >= 400)
rpc("account_cancel_transaction", _transaction_id=tx, _reason="QA")
check("payment reversal restores partner 120 and account 0", row("business_partners", partner)["balance"] == 120 and row("accounts", account)["balance"] == 0)
status, inst = rpc("instrument_create", _document_id=doc, _kind="cheque", _reference=key(), _bank="QA", _amount=120, _due_date="2026-12-01", _operation_key=key())
check("cheque receipt leaves cash unchanged", status == 200 and row("accounts", account)["balance"] == 0)
status, result = rpc("instrument_action", _id=inst, _action="settle", _account_id=account, _operation_key=key())
check("cheque clearance pays 120 once", status in (200, 204) and row("documents", doc)["status"] == "paid" and row("accounts", account)["balance"] == 120)
k = key()
status, pos = rpc("pos_checkout", _company_id=cid, _partner_id=partner, _account_id=account, _items=items, _operation_key=k)
status2, pos2 = rpc("pos_checkout", _company_id=cid, _partner_id=partner, _account_id=account, _items=items, _operation_key=k)
check("POS atomic stock 8 cash 240 partner 0", status == 200 and pos == pos2 and row("products", product)["quantity"] == 8 and row("accounts", account)["balance"] == 240 and row("business_partners", partner)["balance"] == 0)
status, report = rpc("profit_report", _company_id=cid, _from="2020-01-01", _to="2030-01-01")
check("frozen cost 100 and VAT-exclusive revenue 200", status == 200 and report["costs"] == 100 and report["sales"] == 200 and report["profit"] == 100)
check("owner cannot demote self", rpc("company_member_save", _company_id=cid, _email=session["user"]["email"], _role="member")[0] >= 400)
check("owner cannot remove self", rpc("company_member_remove", _company_id=cid, _user_id=session["user"]["id"])[0] >= 400)
check("instrument client writes denied", requests.patch(url + "/rest/v1/payment_instruments?id=eq." + inst, headers=h, json={"amount": 1}).status_code == 403)
status, outgoing = rpc("account_post", _account_id=account, _type="expense", _amount=200, _description="QA", _operation_key=key())
pos_tx = requests.get(url + "/rest/v1/account_transactions?document_id=eq." + pos, headers=h).json()[0]["id"]
check("cancellation cannot create negative cash", rpc("account_cancel_transaction", _transaction_id=pos_tx, _reason="QA")[0] >= 400 and row("accounts", account)["balance"] == 40)
rpc("account_cancel_transaction", _transaction_id=outgoing, _reason="QA")
requests.patch(url + "/rest/v1/products?id=eq." + product, headers=h, json={"purchase_price": 999})
status, report = rpc("profit_report", _company_id=cid, _from="2020-01-01", _to="2030-01-01")
check("product price edit cannot rewrite profit", report["costs"] == 100)
status, open_doc = rpc("document_create", _company_id=cid, _type="sale_invoice", _business_partner_id=partner, _doc_date=None, _due_date=None, _description="QA UI", _items=items, _operation_key=key())
assert status == 200
Path("/tmp/browser/finance").mkdir(parents=True, exist_ok=True)
Path("/tmp/browser/finance/test-state.json").write_text(json.dumps({"company": cid, "document": open_doc}))