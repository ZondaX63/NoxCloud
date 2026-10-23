import { useDeferredValue, useMemo, useState } from "react";
import { ListPagination, usePagination } from "@/components/ListPagination";
import {createFileRoute} from "@tanstack/react-router";
import {useQuery} from "@tanstack/react-query";
import {Printer} from "lucide-react";
import {AppShell} from "@/components/AppShell";
import {Barcode} from "@/components/Barcode";
import {useCompanyId} from "@/lib/company";
import {companyRows} from "@/lib/operations";
import {financeHead} from "@/lib/finance";
import {productPricing} from "@/lib/product-pricing";
import {useLatestRates} from "@/lib/fx";
import {errMsg,money} from "@/lib/format";
import {Button} from "@/components/ui/button";
import {Checkbox} from "@/components/ui/checkbox";
import {Input} from "@/components/ui/input";
import {Tabs,TabsList,TabsTrigger} from "@/components/ui/tabs";
export const Route=createFileRoute("/etiketler")({head:()=>financeHead("Barkod ve Raf Etiketleri","Ürün barkodları ve fiyatlı raf etiketlerini yazdırın."),component:()=> <AppShell title="Barkod & Raf Etiketi"><Page/></AppShell>});
function Page(){const cid=useCompanyId();const rates=useLatestRates();const [selected,setSelected]=useState<string[]>([]);const [copies,setCopies]=useState(1);const [mode,setMode]=useState("shelf");const [search,setSearch]=useState("");const q=useQuery({queryKey:["label-products",cid],queryFn:()=>companyRows("products",cid)});const ds=useDeferredValue(search);const filtered=useMemo(()=>(q.data??[]).filter(p=>p.is_active&&`${p.name} ${p.sku}`.toLocaleLowerCase("tr").includes(ds.toLocaleLowerCase("tr"))),[q.data,ds]);const pg=usePagination(filtered,ds,25);return <div className="space-y-5"><div className="flex flex-wrap items-center gap-3 print:hidden"><Tabs value={mode} onValueChange={setMode}><TabsList><TabsTrigger value="shelf">Raf etiketi</TabsTrigger><TabsTrigger value="barcode">Barkod</TabsTrigger></TabsList></Tabs><Input aria-label="Kopya sayısı" type="number" min="1" max="100" className="w-20" value={copies} onChange={e=>setCopies(Math.min(100,Math.max(1,Number(e.target.value)||1)))}/><Button disabled={!selected.length} onClick={()=>window.print()}><Printer className="mr-2 size-4"/>Yazdır</Button></div>{q.error&&<p className="text-destructive">{errMsg(q.error)}</p>}<div className="grid gap-6 lg:grid-cols-[300px_1fr]"><div className="space-y-3 print:hidden"><Input placeholder="Ürün ara" value={search} onChange={e=>setSearch(e.target.value)}/>{pg.rows.map(p=><label key={p.id} className="flex items-center gap-3 border-b py-2 text-sm"><Checkbox checked={selected.includes(p.id)} onCheckedChange={v=>setSelected(s=>v?[...s,p.id]:s.filter(id=>id!==p.id))}/><span className="min-w-0 break-words">{p.name}<span className="num block text-xs text-muted-foreground">{p.sku}</span></span></label>)}<ListPagination {...pg}/></div><div className="label-sheet grid content-start gap-3 sm:grid-cols-2 xl:grid-cols-3">{q.data?.filter(p=>selected.includes(p.id)).flatMap(p=>Array.from({length:copies},(_,i)=><div key={`${p.id}-${i}`} className="label-item flex min-h-40 flex-col items-center justify-center rounded-md border bg-card p-3 text-center"><div className="text-sm font-medium">{p.name}</div>{mode==="shelf"&&<div className="num my-2 text-xl font-semibold">{money(productPricing(p,rates.data).final)}</div>}<Barcode value={p.barcode||p.sku}/>{mode==="shelf"&&<div className="text-xs text-muted-foreground">{p.shelf_location||p.sku} · KDV dahil {money(productPricing(p,rates.data).final)}</div>}</div>))}</div></div></div>;}