"""Remaining phases: retry binding, credit, count, conversion and trusted backup."""
import json, os, uuid, requests
from pathlib import Path
env=dict(line.strip().split('=',1) for line in Path('/dev-server/.env').read_text().splitlines() if line.startswith('VITE_SUPABASE'))
url=env['VITE_SUPABASE_URL'].strip('"')
session=json.loads(os.environ['LOVABLE_BROWSER_SUPABASE_SESSION_JSON']) if os.environ.get('LOVABLE_BROWSER_AUTH_STATUS')=='injected' else json.loads(Path(os.path.expanduser('~/.cache/lovable-auth/session.json')).read_text())['session']
h={'apikey':env['VITE_SUPABASE_PUBLISHABLE_KEY'].strip('"'),'Authorization':'Bearer '+session['access_token'],'Prefer':'return=representation'}
def key(): return uuid.uuid4().hex
def rpc(name,**args):
    r=requests.post(url+'/rest/v1/rpc/'+name,headers=h,json=args);return r.status_code,r.json() if r.text else None
def insert(table,data):
    r=requests.post(url+'/rest/v1/'+table,headers=h,json=data);assert r.ok,table;return r.json()[0]['id']
def row(table,id):
    r=requests.get(url+'/rest/v1/'+table+'?id=eq.'+id,headers=h);assert r.ok,table;return r.json()[0]
def check(name,ok):
    assert ok,name
    print('PASS',name)
status,cid=rpc('create_company',_name='QA Tamamlama '+key()[:6]);assert status==200
account=insert('accounts',{'company_id':cid,'name':'QA Nakit'})
partner=insert('business_partners',{'company_id':cid,'name':'QA Müşteri','credit_limit':200})
product=insert('products',{'company_id':cid,'sku':'QA-ALL','barcode':'8691234567890','name':'QA Test Ürün','purchase_price':50,'sale_price':100})
rpc('stock_adjust',_product_id=product,_type='manual_in',_quantity=10,_description='QA',_operation_key=key())
items=[{'product_id':product,'quantity':1,'unit_price':100,'vat_rate':20,'discount_rate':10}]
k=key();args=dict(_company_id=cid,_partner_id=partner,_account_id=None,_items=items,_operation_key=k,_description='QA')
s,pos=rpc('pos_sale_post',**args);s2,p2=rpc('pos_sale_post',**args)
check('credit POS posts 108 receivable stock 9 and cash 0 once',s==200 and p2==pos and row('business_partners',partner)['balance']==108 and row('products',product)['quantity']==9 and row('accounts',account)['balance']==0)
check('changed retry payload rejected',rpc('pos_sale_post',**{**args,'_description':'changed'})[0]>=400)
check('credit limit 200 blocks next 108 sale atomically',rpc('pos_sale_post',**{**args,'_operation_key':key()})[0]>=400 and row('products',product)['quantity']==9)
k=key();opening=dict(_partner_id=partner,_amount=25,_date='2026-10-21T00:00:00Z',_description='QA',_operation_key=k)
s,o=rpc('partner_opening_post',**opening);rpc('partner_opening_post',**opening)
check('opening 25 posts once balance 133',s==200 and row('business_partners',partner)['balance']==133)
k=key();count=dict(_company_id=cid,_name='QA Sayım',_description='',_items=[{'product_id':product,'expected_quantity':9,'counted_quantity':7}],_operation_key=k)
s,countid=rpc('inventory_count_post',**count);rpc('inventory_count_post',**count)
check('count 9 to 7 posts once',s==200 and row('products',product)['quantity']==7)
check('stale count blocked',rpc('inventory_count_post',**{**count,'_operation_key':key()})[0]>=400)
s,offer=rpc('document_create',_company_id=cid,_type='offer',_business_partner_id=partner,_doc_date=None,_due_date=None,_description='QA',_items=items,_operation_key=key())
k=key();s,invoice=rpc('document_convert',_source_id=offer,_target_type='sale_invoice',_operation_key=k)
s2,i2=rpc('document_convert',_source_id=offer,_target_type='sale_invoice',_operation_key=k)
check('offer conversion stock once and linked source',s==200 and invoice==i2 and row('products',product)['quantity']==6 and row('documents',invoice)['source_document_id']==offer)
check('second conversion blocked',rpc('document_convert',_source_id=offer,_target_type='sale_invoice',_operation_key=key())[0]>=400)
s,delivery=rpc('delivery_note_create',_document_id=invoice,_recipient='QA',_address='QA',_date='2026-10-21',_description='',_operation_key=key())
check('delivery does not move stock twice',s==200 and row('products',product)['quantity']==6)
s,backup=rpc('company_backup_create',_company_id=cid,_name='QA Backup');check('trusted snapshot created',s==200)
rpc('stock_adjust',_product_id=product,_type='manual_in',_quantity=1,_description='QA',_operation_key=key())
restore_key=key()
s,restored=rpc('company_backup_restore',_backup_id=backup,_name='QA Geri Yüklenen',_operation_key=restore_key)
if s!=200: print('Restore error',restored)
check('restore succeeds in separate company',s==200 and restored!=cid)
r=requests.get(url+'/rest/v1/products?company_id=eq.'+restored,headers=h);check('restored stock 6 original stock 7',r.ok and r.json()[0]['quantity']==6 and row('products',product)['quantity']==7)
check('restore retry returns same company',rpc('company_backup_restore',_backup_id=backup,_name='QA Geri Yüklenen',_operation_key=restore_key)[1]==restored)
lines=requests.get(url+'/rest/v1/document_items?company_id=eq.'+restored,headers=h)
check('restore preserves frozen cost 50',lines.ok and all(line['cost_unit_try']==50 for line in lines.json()))
check('direct snapshot insertion blocked',requests.post(url+'/rest/v1/company_backups',headers=h,json={'company_id':cid,'name':'tampered','payload':{}}).status_code==403)
check('audit direct insert blocked',requests.post(url+'/rest/v1/audit_events',headers=h,json={'company_id':cid,'entity':'QA','action':'fake'}).status_code==403)
Path('/tmp/browser/expansion').mkdir(parents=True,exist_ok=True)
Path('/tmp/browser/expansion/state.json').write_text(json.dumps({'company':cid,'partner':partner,'product':product,'invoice':invoice,'backup':backup,'restored':restored}))