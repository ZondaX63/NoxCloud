"""Explicit, privileged pilot provisioning; never run automatically on deploy.
Needs Python 3.9+, no third-party packages. Credentials stay in memory/temp files.
"""
import getpass
import json
import os
import secrets
import sys
import tempfile
import uuid
from datetime import datetime, timezone
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.error import HTTPError
from urllib.parse import quote

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "supabase/tests"))
from pilot_seed import PILOT_NAME, PILOT_MARKER, seed


def main():
    url = os.environ["PILOT_API_URL"].rstrip("/")
    key = os.environ["PILOT_PUBLIC_KEY"]
    service = os.environ.get("SERVICE_ROLE_KEY") or os.environ["SUPABASE_SERVICE_ROLE_KEY"]
    site = os.environ.get("SITE_URL", "https://noxstock.lovable.app").rstrip("/")

    def call(path, data=None, bearer=None, admin=False, method=None):
        api_key = service if admin else key
        headers = {"apikey": api_key, "Content-Type": "application/json", "Prefer": "return=representation"}
        if bearer:
            headers["Authorization"] = "Bearer " + bearer
        elif admin and not service.startswith("sb_"):
            headers["Authorization"] = "Bearer " + service
        try:
            with urlopen(Request(url + path, data=json.dumps(data).encode() if data is not None else None, headers=headers, method=method or ("POST" if data is not None else "GET")), timeout=45) as response:
                body = response.read()
                return json.loads(body) if body else None
        except HTTPError as error:
            # Auth responses may contain secrets: never print their body.
            raise RuntimeError(f"İşlem başarısız: {path.split('?')[0]} ({error.code})") from None

    if os.environ.get("PILOT_ADMIN_SESSION_FILE"):
        admin_session = json.loads(Path(os.environ["PILOT_ADMIN_SESSION_FILE"]).read_text())["session"]
    else:
        admin_session = call("/auth/v1/token?grant_type=password", {"email": input("Platform yönetici e-posta: ").strip(), "password": getpass.getpass("Platform yönetici şifre: ")})
    actor = admin_session["user"]["id"]
    if call("/rest/v1/rpc/has_role", {"_user_id": actor, "_role": "platform_admin"}, bearer=admin_session["access_token"]) is not True:
        raise RuntimeError("Pilot kurulumu yalnızca platform yöneticisi yapabilir")
    email = (os.environ.get("PILOT_EMAIL") or input("Pilot giriş e-posta: ")).strip().lower()
    if "@" not in email or any(c in email for c in "\r\n"):
        raise ValueError("Geçerli e-posta gerekli")
    operation = str(uuid.uuid5(uuid.NAMESPACE_URL, "noxcloud-pilot-v1:" + email))
    apps = ["stock", "sales", "finance", "people"]
    modules = ["counts", "multi_warehouse", "labels", "purchase_suggestions", "pos", "documents", "returns", "partners", "cash_bank", "payments", "instruments", "vade_tracking", "reports", "staff", "salaries", "self_service"]
    registrations = call("/rest/v1/pre_registrations?operation_key=eq." + operation, admin=True)
    if not registrations:
        call("/rest/v1/rpc/pre_registration_submit", {"_payload": {"contact_name": "Pilot Yetkilisi", "email": email, "phone": "Demo", "company_name": PILOT_NAME, "tax_number": "0000000000", "tax_office": "Demo Vergi Dairesi", "city": "İstanbul", "district": "Demo", "address": "Hayali adres", "interested_apps": apps, "note": PILOT_MARKER}, "_operation_key": operation, "_request_hash": "authorized-pilot-setup:" + actor}, admin=True)
        registrations = call("/rest/v1/pre_registrations?operation_key=eq." + operation, admin=True)
    if len(registrations) != 1 or registrations[0]["company_name"] != PILOT_NAME:
        raise RuntimeError("E-posta başka başvuruda kullanılıyor; ayrı pilot e-posta seçin")
    registration = registrations[0]
    uid = registration["provision_user_id"]
    if registration["status"] == "pending":
        try:
            user = call("/auth/v1/admin/users/" + uid, admin=True)
        except RuntimeError:
            user = call("/auth/v1/admin/users", {"id": uid, "email": email, "password": secrets.token_urlsafe(40), "email_confirm": True, "user_metadata": {"name": "Pilot Yetkilisi", "company_name": PILOT_NAME, "license_plan": "Pilot — Tüm uygulamalar"}}, admin=True)
        if user.get("email", "").lower() != email:
            raise RuntimeError("Pilot hesap kimliği doğrulanamadı")
        cid = call("/rest/v1/rpc/pre_registration_approve", {"_id": registration["id"], "_actor": actor, "_plan": "Pilot — Tüm uygulamalar", "_apps": apps, "_modules": modules, "_max_products": 10000, "_max_users": 25, "_expires_at": None}, admin=True)
        call("/rest/v1/company_settings?company_id=eq." + cid, {"invoice_footer": PILOT_MARKER, "receipt_footer": PILOT_MARKER}, admin=True, method="PATCH")
    elif registration["status"] == "approved":
        cid = registration["company_id"]
    else:
        raise RuntimeError("Pilot başvurusu onaylanamaz")
    # Mint owner access without changing or exposing a password or sending mail yet.
    link = call("/auth/v1/admin/generate_link", {"type": "recovery", "email": email}, admin=True)
    properties = link.get("properties", link)
    token_hash = properties.get("hashed_token")
    if not token_hash:
        raise RuntimeError("Pilot erişimi hazırlanamadı")
    owner_session = call("/auth/v1/verify", {"type": "recovery", "token_hash": token_hash})
    if owner_session["user"]["id"] != uid:
        raise RuntimeError("Pilot oturumu eşleşmiyor")
    with tempfile.TemporaryDirectory(prefix="noxcloud-pilot-") as directory:
        file = Path(directory) / "session.json"
        file.write_text(json.dumps({"session": owner_session}))
        file.chmod(0o600)
        os.environ["PILOT_SESSION_FILE"] = str(file)
        seed(cid)
    try:
        call("/auth/v1/recover?redirect_to=" + quote(site + "/sifre-belirle", safe=""), {"email": email})
        call("/rest/v1/pre_registrations?id=eq." + registration["id"], {"access_mail_sent_at": datetime.now(timezone.utc).isoformat()}, admin=True, method="PATCH")
        print("Şifre belirleme e-postası gönderim için kabul edildi; teslimat ayrıca kontrol edilmeli.")
    except RuntimeError:
        print("Pilot hazır, ancak e-posta gönderilemedi; yönetici başvurudan yeniden gönderebilir.")
    print("Pilot şirket kimliği:", cid)


if __name__ == "__main__":
    main()