"""Read-only security checks for controlled registration, using a minted test session.
Run: python3 supabase/tests/registration_rules_check.py <approved-test-registration-id>
The account must be platform admin for admin checks; optional --member checks admin-only reads after removing that test role.
"""
import json,os,sys,requests
from pathlib import Path
config=dict(line.strip().split('=',1) for line in Path('/dev-server/.env').read_text().splitlines() if line.startswith('VITE_SUPABASE'))
url=config['VITE_SUPABASE_URL'].strip('"');key=config['VITE_SUPABASE_PUBLISHABLE_KEY'].strip('"')
session=json.loads(Path(os.path.expanduser('~/.cache/lovable-auth/session.json')).read_text())['session']
headers={'apikey':key,'Authorization':'Bearer '+session['access_token']}
anon={'apikey':key}
def check(name,ok):
 assert ok,name
 print('OK',name)
def rpc(name,data,h=headers):return requests.post(url+'/rest/v1/rpc/'+name,headers=h,json=data)
check('direct company creation rejected',rpc('create_company',{'_name':'Not created'}).status_code>=400)
anonymous=requests.get(url+'/rest/v1/pre_registrations?select=id',headers=anon)
check('anonymous registration records cannot be read',anonymous.status_code>=400 or (anonymous.ok and anonymous.json()==[]))
check('anonymous submission RPC cannot be used',rpc('pre_registration_submit',{'_payload':{},'_operation_key':'11111111-1111-4111-8111-111111111111','_request_hash':'test'},anon).status_code>=400)
check('browser cannot approve directly',rpc('pre_registration_approve',{'_id':sys.argv[1],'_actor':session['user']['id'],'_plan':'Bad','_apps':['stock'],'_modules':['counts'],'_max_products':1,'_max_users':1,'_expires_at':None}).status_code>=400)
check('module without owning app rejected',rpc('platform_license_validate',{'_apps':['stock'],'_modules':['salaries'],'_max_products':500,'_max_users':3}).status_code>=400)
if '--member' in sys.argv:
 r=requests.get(url+'/rest/v1/pre_registrations?select=id',headers=headers)
 check('non-admin cannot read applications',r.ok and r.json()==[])
else:
 r=requests.get(url+'/rest/v1/pre_registrations?id=eq.'+sys.argv[1],headers=headers);check('admin can read approved request',r.ok and len(r.json())==1)
 row=r.json()[0];check('approved request has exact company identity',row['status']=='approved' and row['company_name']=='Nox Başvuru Akış Testi' and row['tax_number']=='1234567890')
print('Controlled registration checks passed')
