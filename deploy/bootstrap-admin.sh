#!/usr/bin/env bash
# Local privileged first-admin bootstrap. Does not alter volumes or store a password.
set -euo pipefail
cd "$(dirname "$0")/.."
set -a; . ./.env.production; set +a
read -rp 'Yönetici e-posta: ' EMAIL
read -rsp 'Yönetici şifre (en az 8 karakter): ' PASSWORD; printf '\n'
export EMAIL PASSWORD
python3 - <<'PY'
import os,json,urllib.request,subprocess
email=os.environ['EMAIL'].strip().lower(); password=os.environ['PASSWORD']
if len(password)<8 or '@' not in email: raise SystemExit('Geçerli e-posta ve en az 8 karakter şifre gerekli')
req=urllib.request.Request('http://127.0.0.1:'+os.environ.get('AUTH_PORT','9910')+'/admin/users',data=json.dumps({'email':email,'password':password,'email_confirm':True}).encode(),headers={'Authorization':'Bearer '+os.environ['SERVICE_ROLE_KEY'],'Content-Type':'application/json'},method='POST')
with urllib.request.urlopen(req) as r: uid=json.load(r)['id']
import uuid
uid=str(uuid.UUID(uid))
subprocess.run(['docker','exec','-i','noxcloud_db','psql','-U','supabase_admin','-v','ON_ERROR_STOP=1'],input=f"INSERT INTO public.user_roles(user_id,role) VALUES('{uid}','platform_admin') ON CONFLICT DO NOTHING;",text=True,check=True)
print('Platform yöneticisi hazır; /admin/giris adresinden giriş yapın.')
PY
unset PASSWORD EMAIL
