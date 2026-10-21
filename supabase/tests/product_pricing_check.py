"""Discounted frozen cost and tenant-safe product metadata."""
import json,os,uuid,requests
from pathlib import Path
cfg=dict(line.strip().split('=',1) for line in Path('/dev-server/.env').read_text().splitlines() if line.startswith('VITE_SUPABASE'))
url=cfg['VITE_SUPABASE_URL'].strip('"')
session=json.loads(os.environ['LOVABLE_BROWSER_SUPABASE_SESSION_JSON']) if os.environ.get('LOVABLE_BROWSER_AUTH_STATUS')=='injected' else json.loads(Path(os.path.expanduser('~/.cache/lovable-auth/session.json')).read_text())['session']
h={'apikey':cfg['VITE_SUPABASE_PUBLISHABLE_KEY'].strip('"'),'Authorization':'Bearer '+session['access_token'],'Prefer':'return=representation'}
def rpc(name,data):
 r=requests.post(url+'/rest/v1/rpc/'+name,headers=h,json=data);assert r.ok,name;return r.json() if r.text else None
def create(table,data):
 r=requests.post(url+'/rest/v1/'+table,headers=h,json=data);assert r.ok,table;return r.json()[0]['id']
cid=rpc('create_company',{'_name':'QA Fiyat '+uuid.uuid4().hex[:6]})
pid=create('products',{'company_id':cid,'sku':'DISC','name':'QA İskonto','purchase_price':100,'purchase_discount1':10,'purchase_discount2':20,'pricing_mode':'auto','target_profit_percent':30,'sale_price':93.6})
partner=create('business_partners',{'company_id':cid,'name':'QA Müşteri'})
rpc('stock_adjust',{'_product_id':pid,'_type':'manual_in','_quantity':3,'_description':'QA','_operation_key':uuid.uuid4().hex})
doc=rpc('document_create',{'_company_id':cid,'_type':'sale_invoice','_business_partner_id':partner,'_doc_date':None,'_due_date':None,'_description':'QA','_items':[{'product_id':pid,'quantity':1,'unit_price':93.6,'vat_rate':20,'discount_rate':0}],'_operation_key':uuid.uuid4().hex})
items=requests.get(url+'/rest/v1/document_items?document_id=eq.'+doc,headers=h).json()
assert items[0]['cost_unit_try']==72
requests.patch(url+'/rest/v1/products?id=eq.'+pid,headers=h,json={'purchase_price':200})
assert requests.get(url+'/rest/v1/document_items?document_id=eq.'+doc,headers=h).json()[0]['cost_unit_try']==72
print('PASS discounts freeze 72 TRY cost; later edit leaves document unchanged')
create('product_cross_codes',{'company_id':cid,'product_id':pid,'kind':'equivalent','code':'12-34 AB'})
result=rpc('search_products',{'_company_id':cid,'_q':'1234ab'})
assert result[0]['id']==pid
print('PASS cross-reference normalized search')
foreign=str(uuid.uuid4())
for table,data in [('product_cross_codes',{'company_id':foreign,'product_id':pid,'kind':'original','code':'X'}),('product_catalog_options',{'company_id':foreign,'kind':'brand','name':'X'}),('product_images',{'company_id':cid,'product_id':pid,'storage_path':foreign+'/x.png'})]:
 r=requests.post(url+'/rest/v1/'+table,headers=h,json=data);assert r.status_code==403,table
print('PASS tenant metadata and private image path checks')
