// SPDX-License-Identifier: AGPL-3.0-only
// Public listings only. The browser supplies an index and version, never a URL.
const hosts=new Set('www.shds.com.tw shengchiapharmacy.com www.hellopharmacy.com.tw dachangpharmacy.cyberbiz.co shop.fu-kang.com grand-kitchen.com.tw www.soto.com.tw 156booyz.waca.tw 24h.pchome.com.tw www.wmg2.com.tw www.fs-bathroom.com xinminchang.tw www.twsdi.com.tw'.split(' '));
const headers={'Access-Control-Allow-Origin':'*','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Type':'application/json; charset=utf-8'};
const reply=(data,status=200)=>Response.json(data,{status,headers});
const val=t=>{
 const n=String(t??'').replace(/[\s,$元]/g,'').replace(/^(NT|TWD)/i,'');
 return /^\d{1,10}(\.\d{1,2})?$/.test(n)&&Number(n)>0?Number(n):null;
};
const clean=t=>String(t??'').normalize('NFKC').replace(/\s+/g,'').toLowerCase();
function ld(s,entry,prices){
 let root;try{root=JSON.parse(s)}catch{return}
 for(const item of (Array.isArray(root)?root:[root]).flatMap(t=>t?.['@graph']??[t])){
  if(![item?.['@type']].flat().includes('Product'))continue;
  const off=[item.offers].flat();
  for(const o of off){
   if(!o||o.priceCurrency!=='TWD'||!/\bInStock$/i.test(o.availability??''))continue;
   if(entry.key&&/^[A-Za-z0-9-]{5,}$/.test(entry.key)&&!clean([item.name,item.sku,item.mpn,item.model,entry.url].join(' ')).includes(clean(entry.key)))continue;
   prices.push(val(o.price));
  }
 }
}
function variant(text,row,prices){
 const m=/\b(?:var|let|const)\s+productData\s*=\s*(\[.*?\])\s*;/s.exec(text);
 if(!m||!row.variantId)return;
 try{for(const v of JSON.parse(m[1]))if(String(v.variant_id)===String(row.variantId)&&(!v.currency||v.currency==='TWD')&&v.available!==false&&['warning','safety'].includes(v.inventory_quantity_status))prices.push(val(v.price))}catch{}
}
async function probe(row){
 const url=new URL(row.url);
 if(!hosts.has(url.hostname)||url.protocol!=='https:'||url.port||url.username||url.password)return null;
 const sel={shds:'.pd-price',sheng:'p.special-price span.price',discounted:'.price h4 ins span.discounted-price',jsonld:'script[type="application/ld+json"]',variant:'script',labor:'tr',twsdi:'tr'};
 if(!Object.hasOwn(sel,row.check))return null;
 const res=await fetch(url.href,{redirect:'manual',headers:{Accept:'text/html','Accept-Language':'zh-TW,zh;q=0.9'},signal:AbortSignal.timeout(6000)});
 if(!res.ok||!res.headers.get('content-type')?.includes('html')||Number(res.headers.get('content-length'))>3500000)return null;
 const prices=[];let buf='',cells=[],inside=false;
 let parser=new HTMLRewriter().on(sel[row.check],{
  element(e){
   buf='';cells=[];inside=true;
   if(row.check==='shds'&&e.getAttribute('content'))prices.push(val(e.getAttribute('content')));
   e.onEndTag(()=>{inside=false;switch(row.check){
    case 'shds':prices.push(val(buf.match(/優惠價\s*[:：]?\s*(?:NT)?\s*[$＄]?\s*([\d,]+)/)?.[1]));break;
    case 'variant':variant(buf,row,prices);break;
    case 'jsonld':ld(buf,row,prices);break;
    case 'labor':case 'twsdi':
      if(row.key&&clean(cells[0])===clean(row.key))prices.push(val(cells[row.check==='labor'?1:7]));break;
    default:prices.push(val(buf));
   }});
  }, text(t){if(inside&&buf.length<600000)buf+=t.text}
 });
 if(['labor','twsdi'].includes(row.check))parser=parser.on('tr td',{element(){cells.push('')},text(t){if(cells.length)cells[cells.length-1]+=t.text}});
 const reader=parser.transform(res).body.getReader();let bytes=0;
 while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>3500000){await reader.cancel();return null}}
 const unique=[...new Set(prices.filter(Boolean))];
 return unique.length===1?unique[0]:null;
}
export default {async fetch(req,env,ctx){
 const u=new URL(req.url);
 const path=/^\/(retail|build)(?:\/check\/(\d{1,6}))?$/.exec(u.pathname);
 if(!path||req.method!=='GET')return reply({error:'not found'},404);
 const [,kind,n]=path;
 if(n===undefined){
  const raw=await env.PRICES.get(kind,{cacheTtl:60});
  if(!raw)return reply({error:'updating'},503);
  return new Response(raw,{headers:{...headers,'Cache-Control':'public,max-age=30'}});
 }
 const version=u.searchParams.get('rev');
 if(!version||version.length>40)return reply({ok:false},400);
 if(!(await env.LOOKUP.limit({key:req.headers.get('CF-Connecting-IP')||'none'})).success)return reply({ok:false},429);
 const feed=await env.PRICES.get(kind,{type:'json',cacheTtl:60});
 const row=feed?.rows?.[Number(n)];
 if(!row||feed.updated!==version||!row.check)return reply({ok:false},409);
 const key=new Request(u.origin+u.pathname+'?rev='+encodeURIComponent(version));
 const cached=await caches.default.match(key);
 if(cached)return cached;
 let price=null;
 try{price=await probe(row)}catch{}
 const data=price?{ok:true,price,at:new Date().toISOString(),url:row.url}:{ok:false};
 const out=Response.json(data,{headers:{...headers,'Cache-Control':'public,max-age='+(price?75:35)}});
 ctx.waitUntil(caches.default.put(key,out.clone()).catch(()=>{}));
 return out;
}};
