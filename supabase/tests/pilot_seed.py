"""Seed ONLY an approved pilot company using its owner's minted session.

Run: python3 supabase/tests/pilot_seed.py COMPANY_UUID
Requires company name PILOT_NAME and invoice_footer PILOT_MARKER.
No credentials are stored; no existing rows are deleted or balances overwritten.
"""
import calendar
import json
import os
import sys
from datetime import datetime, timedelta
from decimal import Decimal
from pathlib import Path
from zoneinfo import ZoneInfo

from urllib.request import Request, urlopen
from urllib.error import HTTPError
from urllib.parse import quote

PILOT_NAME = "Atlas Dağıtım ve Ticaret — DEMO"
PILOT_MARKER = "DEMO — Tamamı hayali verilerdir; ticari veya resmî belge değildir."


def validate_target(company, settings):
    if company.get("name") != PILOT_NAME or settings.get("invoice_footer") != PILOT_MARKER:
        raise ValueError("Yalnızca işaretli pilot şirkete örnek veri yüklenebilir")


def month_date(now, months):
    index = now.year * 12 + now.month - 1 - months
    year, month = divmod(index, 12)
    return now.replace(year=year, month=month + 1, day=min(5, calendar.monthrange(year, month + 1)[1]), hour=11, minute=20, second=0, microsecond=0).isoformat()


def seed(cid):
    env = dict(line.strip().split("=", 1) for line in Path(".env").read_text().splitlines() if line.startswith("VITE_SUPABASE")) if Path(".env").exists() else {}
    session = json.loads(Path(os.environ.get("PILOT_SESSION_FILE", str(Path.home() / ".cache/lovable-auth/session.json"))).read_text())["session"]
    base = os.environ.get("PILOT_API_URL", env.get("VITE_SUPABASE_URL", "").strip('"')).rstrip("/") + "/rest/v1/"
    headers = {"apikey": os.environ.get("PILOT_PUBLIC_KEY", env.get("VITE_SUPABASE_PUBLISHABLE_KEY", "").strip('"')), "Authorization": "Bearer " + session["access_token"], "Prefer": "return=representation", "Content-Type": "application/json"}

    def request(method, path, data=None):
        try:
            with urlopen(Request(base + path, data=json.dumps(data).encode() if data is not None else None, headers=headers, method=method), timeout=45) as response:
                body = response.read()
                return json.loads(body) if body else None
        except HTTPError as error:
            raise RuntimeError(f"{path.split('?')[0]} başarısız ({error.code}): {error.read().decode()[:300]}") from None

    def rows(table):
        return request("GET", table + "?company_id=eq." + cid)

    company = request("GET", "companies?id=eq." + cid)
    settings = rows("company_settings")
    if len(company) != 1 or len(settings) != 1:
        raise ValueError("Pilot şirket veya erişimi bulunamadı")
    validate_target(company[0], settings[0])
    members = rows("company_members")
    if not any(m["user_id"] == session["user"]["id"] and m["role"] == "owner" and not m["is_platform_guest"] for m in members):
        raise ValueError("Pilot şirketin sahibi olarak giriş gerekli")

    def card(table, field, value, **data):
        found = request("GET", table + "?company_id=eq." + cid + "&" + field + "=eq." + quote(value, safe=""))
        if found:
            return found[0].get("id", found[0].get("employee_id"))
        result = request("POST", table, {"company_id": cid, field: value, **data})[0]
        return result.get("id", result.get("employee_id"))

    def rpc(name, label, **data):
        return request("POST", "rpc/" + name, {"_operation_key": "pilot-v1:" + label, **data})

    now = datetime.fromisoformat(company[0]["created_at"]).astimezone(ZoneInfo("Europe/Istanbul"))
    accounts = [card("accounts", "name", name, type=kind, currency="TRY") for name, kind in [("Merkez Nakit Kasa", "cash"), ("Demo Ticari Banka", "bank"), ("Demo POS Hesabı", "credit_card")]]
    for i, account in enumerate(accounts):
        rpc("account_post", f"opening-{i}", _account_id=account, _type="opening", _amount=500000 if i == 1 else 50000, _description="Demo başlangıç sermayesi", _transaction_date=month_date(now, 5))
    partners = [card("business_partners", "name", name, type="supplier" if i > 4 else "customer", tax_number=f"00000000{i:02}", tax_office="Demo Vergi Dairesi", address="Hayali adres — İstanbul", discount1=5 if i == 0 else 0) for i, name in enumerate(["Yıldız Filo — Demo", "Anadolu Servis — Demo", "Kaya Teknik — Demo", "Mavi Lojistik — Demo", "Perakende Müşteri — Demo", "Atlas Toptan — Demo", "Ufuk Parça — Demo", "Marmara Dağıtım — Demo"])]
    names = ["Yağ Filtresi", "Hava Filtresi", "Polen Filtresi", "Yakıt Filtresi", "Ön Fren Balatası", "Arka Fren Balatası", "Fren Diski", "Debriyaj Seti", "Triger Seti", "V Kayışı", "Amortisör", "Buji", "Motor Yağı 5W30", "Antifriz", "Silecek Takımı", "Rulman", "Su Pompası", "Termostat"]
    products = []
    for i, name in enumerate(names):
        product = card("products", "sku", f"DEMO-{i + 1:03}", name=name, brand="Atlas Demo", category="Sarf" if i < 4 else "Yedek Parça", purchase_price=100 + i * 50, sale_price=160 + i * 75, vat_rate=20, critical_stock_level=15 if i == 0 else 5, shelf_location=f"A-{i + 1:02}")
        products.append(product)
        card("product_oem_codes", "code", f"DEMO-OEM-{i + 1:04}", product_id=product)

    def item(i, quantity=2, purchase=False, discount=False):
        return {"product_id": products[i], "quantity": quantity, "unit_price": (100 + i * 50) if purchase else (160 + i * 75), "vat_rate": 20, "discount_rate": 5 if discount else 0, "discount_rate2": 3 if discount else 0, "discount_rate3": 2 if discount else 0, "discount_rate4": 1 if discount else 0}

    def doc(label, kind, partner, date, items, due=None, approve=True):
        return rpc("document_create", label, _company_id=cid, _type=kind, _business_partner_id=partner, _doc_date=date, _due_date=due, _description="DEMO — " + label, _items=items, _approve=approve)

    purchase = doc("initial-purchase", "purchase_invoice", partners[5], month_date(now, 5), [item(i, 100, True) for i in range(18)])
    rpc("document_pay", "supplier-partial", _document_id=purchase, _account_id=accounts[1], _amount=25000, _description="Demo tedarikçi EFT ödemesi")
    for m in range(5, -1, -1):
        for j in range(3):
            date = month_date(now, m)
            invoice = doc(f"sale-{m}-{j}", "sale_invoice", partners[j], date, [item(j + 1, 3 + j, discount=j == 0), item(j + 5, 2)], due=(datetime.fromisoformat(date) + timedelta(days=30)).isoformat())
            total = Decimal(str(request("GET", "documents?id=eq." + invoice)[0]["grand_total"]))
            if j < 2:
                rpc("document_pay", f"collection-{m}-{j}", _document_id=invoice, _account_id=accounts[j], _amount=float(total if j == 0 else total / 2), _description="Demo tam tahsilat" if j == 0 else "Demo kısmi tahsilat")
    for i in range(6):
        invoice = doc(f"instrument-invoice-{i}", "sale_invoice" if i < 4 else "purchase_invoice", partners[3] if i < 4 else partners[6], now.isoformat(), [item(8, 3, i >= 4)], due=(now + timedelta(days=10 + i * 5)).isoformat())
        instrument = rpc("instrument_create", f"instrument-{i}", _document_id=invoice, _kind="cheque" if i % 2 == 0 else "note", _reference=f"DEMO-{i + 1:06}", _bank="Demo Bankası", _amount=1000, _due_date=(now + timedelta(days=10 + i * 5)).date().isoformat())
        if i == 0:
            rpc("instrument_action", "cheque-settled", _id=instrument, _action="settle", _account_id=accounts[1])
    return_source = doc("return-source", "sale_invoice", partners[1], now.isoformat(), [item(4, 5)])
    lines = request("GET", "document_items?document_id=eq." + return_source)
    rpc("document_return_create", "partial-return", _source_id=return_source, _lines=[{"item_id": lines[0]["id"], "quantity": 1}], _description="Demo kısmi ürün iadesi")
    for kind, partner in [("offer", partners[0]), ("sale_order", partners[1]), ("purchase_order", partners[7])]:
        doc(kind, kind, partner, now.isoformat(), [item(2, 8), item(6, 4)], approve=False)
    rpc("pos_checkout", "pos-sale", _company_id=cid, _partner_id=partners[4], _account_id=accounts[0], _items=[item(12), item(14)])
    warehouse = card("warehouses", "name", "Şube Deposu — Demo", address="Hayali şube adresi")
    rpc("warehouse_transfer", "warehouse-transfer", _product_id=products[1], _from=None, _to=warehouse, _quantity=10, _description="Demo şube sevki")
    if not request("GET", "inventory_counts?company_id=eq." + cid + "&operation_key=eq.pilot-v1:count"):
        current = request("GET", "products?id=eq." + products[0])[0]["quantity"]
        rpc("inventory_count_post", "count", _company_id=cid, _name="Demo stok sayımı", _description="Demo fiziksel sayım", _items=[{"product_id": products[0], "expected_quantity": current, "counted_quantity": 8}])
    rpc("delivery_note_create", "delivery", _document_id=return_source, _recipient="Anadolu Servis — Demo", _address="Hayali teslimat adresi", _date=now.date().isoformat(), _description="Demo sevk belgesi")
    for i, (name, title) in enumerate([("Deniz Örnek", "Satış temsilcisi"), ("Ece Örnek", "Ön muhasebe"), ("Can Örnek", "Depo sorumlusu")]):
        employee = card("employees", "name", name, title=title, hire_date="2025-01-06")
        card("employee_private", "employee_id", employee, salary=30000 + i * 5000)
        for kind, amount, date in [("salary", 30000 + i * 5000, month_date(now, 1)), ("advance", 3000, now.isoformat()), ("bonus", 1500, now.isoformat())]:
            rpc("employee_pay", f"employee-{i}-{kind}", _employee_id=employee, _account_id=accounts[1], _kind=kind, _amount=amount, _date=date, _description="Demo gerçekleşmiş personel ödemesi")
    for i, (text, amount) in enumerate([("Kira", 15000), ("Elektrik", 2400), ("Kargo", 850)]):
        rpc("account_post", f"expense-{i}", _account_id=accounts[1], _type="expense", _amount=amount, _description="Demo " + text, _transaction_date=now.isoformat())
    for table in ["products", "business_partners", "documents", "payment_instruments", "employee_payments", "accounts"]:
        print(table, len(rows(table)))
    print("Pilot verileri hazırlandı; bakiyeler ve stoklar yalnızca normal işlem kurallarıyla oluştu.")


if __name__ == "__main__":
    seed(sys.argv[1])