"""Cari virman, tenant document prefixes/sequences and license quotas."""
import json, os, uuid, requests, datetime
from pathlib import Path
env=dict(line.strip().split('=',1) for line in Path('/dev-server/.env').read_text().splitlines() if line.startswith('VITE_SUPABASE'))
url=env['VITE_SUPABASE_URL'].strip('"')
session=json.loads(os.environ['LOVABLE_BROWSER_SUPABASE_SESSION_JSON']) if os.environ.get('LOVABLE_BROWSER_AUTH_STATUS')=='injected' else json.loads(Path(os.path.expanduser('~/.cache/lovable-auth/session.json')).read_text())['session']
h={'apikey':env['VITE_SUPABASE_PUBLISHABLE_KEY'].strip('"'),'Authorization':'Bearer '+session['access_token'],'Prefer':'return=representation'}
def key(): return uuid.uuid4().hex
def rpc(name,**args):
    r=requests.post(url+'/rest/v1/rpc/'+name,headers=h,json=args);return r.status_code,r.json() if r.text else None
def insert(table,data):
    r=requests.post(url+'/rest/v1/'+table,headers=h,json=data);return r
def row(table,id):
    r=requests.get(url+'/rest/v1/'+table+'?id=eq.'+id,headers=h);assert r.ok,table;return r.json()[0]
def check(name,ok):
    assert ok,name
    print('PASS',name)
year=datetime.date.today().year
s,cid=rpc('create_company',_name='QA Virman '+key()[:6]);assert s==200
a=insert('business_partners',{'company_id':cid,'name':'QA Müşteri'}).json()[0]['id']
b=insert('business_partners',{'company_id':cid,'name':'QA Tedarikçi','type':'supplier'}).json()[0]['id']
rpc('partner_opening_post',_partner_id=a,_amount=100,_date='2026-10-01T00:00:00Z',_description='',_operation_key=key())
rpc('partner_opening_post',_partner_id=b,_amount=-100,_date='2026-10-01T00:00:00Z',_description='',_operation_key=key())
k=key();args=dict(_from_partner_id=a,_to_partner_id=b,_amount=100,_date=None,_description='mahsup',_operation_key=k)
s1,t1=rpc('partner_transfer',**args);s2,t2=rpc('partner_transfer',**args)
check('virman 100 zeroes customer +100 and supplier -100 once',s1==200 and t1==t2 and float(row('business_partners',a)['balance'])==0 and float(row('business_partners',b)['balance'])==0)
check('virman same partner blocked',rpc('partner_transfer',**{**args,'_to_partner_id':a,'_operation_key':key()})[0]>=400)
check('virman zero amount blocked',rpc('partner_transfer',**{**args,'_amount':0,'_operation_key':key()})[0]>=400)
check('virman changed retry payload blocked',rpc('partner_transfer',**{**args,'_amount':50})[0]>=400)
check('partner_transfers not directly insertable',not insert('partner_transfers',{'company_id':cid,'from_partner_id':a,'to_partner_id':b,'amount':1,'operation_key':key()}).ok)
r=requests.post(url+'/rest/v1/company_settings?on_conflict=company_id',headers={**h,'Prefer':'resolution=merge-duplicates,return=representation'},json={'company_id':cid,'document_prefixes':{'offer':'QTK'}});assert r.ok,r.text
items=[]
p=insert('products',{'company_id':cid,'sku':'QA-N','name':'QA','purchase_price':10,'sale_price':20}).json()[0]['id']
items=[{'product_id':p,'quantity':1,'unit_price':20,'vat_rate':20,'discount_rate':0}]
nums=[]
for _ in range(2):
    s,d=rpc('document_create',_company_id=cid,_type='offer',_business_partner_id=a,_doc_date=None,_due_date=None,_description='',_items=items,_operation_key=key(),_approve=False);assert s==200,d
    nums.append(row('documents',d)['doc_number'])
check('custom prefix QTK sequential numbers',nums==[f'QTK-{year}-00001',f'QTK-{year}-00002'])
s,d=rpc('document_create',_company_id=cid,_type='sale_order',_business_partner_id=a,_doc_date=None,_due_date=None,_description='',_items=items,_operation_key=key(),_approve=False)
check('default prefix SS starts at 00001',row('documents',d)['doc_number']==f'SS-{year}-00001')
check('license rows not client-writable',not requests.patch(url+f'/rest/v1/tenant_licenses?company_id=eq.{cid}',headers=h,json={'max_products':99999}).json() if requests.patch(url+f'/rest/v1/tenant_licenses?company_id=eq.{cid}',headers=h,json={'max_products':99999}).ok else True)
lic=requests.get(url+f'/rest/v1/tenant_licenses?company_id=eq.{cid}',headers=h).json()[0]
check('new company gets default license 500 products 3 users',lic['max_products']==500 and lic['max_users']==3)
s,_=rpc('platform_license_update',_company_id=cid,_plan='QA',_max_products=1,_max_users=3,_modules=['pos'],_expires_at=None)
if s==200:
    check('product quota 1 blocks second product',not insert('products',{'company_id':cid,'sku':'QA-N2','name':'QA2'}).ok)
    rpc('platform_license_update',_company_id=cid,_plan='QA',_max_products=10,_max_users=3,_modules=['pos'],_expires_at='2020-01-01T00:00:00Z')
    check('expired license blocks product insert',not insert('products',{'company_id':cid,'sku':'QA-N3','name':'QA3'}).ok)
else:
    print('SKIP quota checks: tester is not platform admin')
