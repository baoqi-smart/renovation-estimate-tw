// SPDX-License-Identifier: AGPL-3.0-only
'use strict';
(()=>{
const domain='https://baoqi-public-prices.areios-chang.workers.dev/';
const kind='build',ph=kind==='retail',api=domain+kind;
const $=id=>document.getElementById(id);
const put=(p,tag,s,cls)=>{const n=document.createElement(tag);n.textContent=s??'';if(cls)n.className=cls;p.append(n);return n};
const button=(p,s,fn)=>{const b=put(p,'button',s);b.type='button';b.onclick=fn;return b};
const link=(p,s,url,cls)=>{let a=put(p,'a',s,cls);a.href=url;a.rel='noopener noreferrer';a.target='_blank';return a};
function big(on){document.documentElement.classList.toggle('big-type',on);$('big').setAttribute('aria-pressed',String(on));$('big').textContent=on?'標準字':'大字'}
try{big(localStorage.getItem('baoqi:largeType')==='1')}catch{}
$('big').onclick=()=>{const on=!document.documentElement.classList.contains('big-type');big(on);try{localStorage.setItem('baoqi:largeType',on?'1':'0')}catch{}};
const norm=s=>String(s).normalize('NFKC').toLowerCase().replace(/毫升/g,'ml').replace(/公克/g,'g').replace(/臺/g,'台').replace(/[\s.，,\-｜|/()（）]/g,'');
const money=n=>n.toLocaleString('zh-TW',{maximumFractionDigits:2})+' 元';
const clock=s=>new Date(s).toLocaleString('zh-TW',{timeZone:'Asia/Taipei',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false});
const old=s=>Date.now()-Date.parse(s)>7200000;
const urlOK=s=>{try{const u=new URL(s);return u.protocol==='https:'&&!u.username&&!u.password}catch{return false}};
const good=f=>f&&Array.isArray(f.rows)&&f.rows.length&&Array.isArray(f.sources)&&Number.isFinite(Date.parse(f.updated))&&f.rows.every(r=>Number.isFinite(r.price)&&r.price>0&&r.store&&r.name&&r.unit&&Number.isFinite(Date.parse(r.at))&&urlOK(r.url));
const params=()=>new URLSearchParams(location.hash.slice(1)||location.search);
let feed=null,groups=[],shown=0,sequence=0,remote=false,query='',loading=false;
const cached='baoqi:public:'+kind;
function src(f){const el=$('sources');el.replaceChildren();for(const s of f.sources){if(!urlOK(s.url))continue;const row=put(el,'div','','line');link(row,s.name+' ↗',s.url,'source');put(row,'span',s.ok?s.count+' 筆':'本次未取得','meta')}}
async function fetchJSON(url,ms){
 const ctl=new AbortController(),t=setTimeout(()=>ctl.abort(),ms);
 try{const res=await fetch(url,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:ctl.signal});if(!res.ok)throw Error('unavailable');return await res.json()}finally{clearTimeout(t)}
}
function collect(){
 const terms=query.split(/[\s，,]+/).map(norm).filter(Boolean);
 const map=new Map();
 feed.rows.forEach((row,i)=>{
  const k=row.group?row.group+'|'+row.unit:'row'+i;
  if(!map.has(k))map.set(k,{rows:[],hit:false,score:0});
  const g=map.get(k);g.rows.push({...row,i});
  const label=norm(row.name),spec=norm([row.name,row.spec,row.store,row.area,row.key||''].join(' '));
  if(terms.every(t=>spec.includes(t))){g.hit=true;g.score=Math.max(g.score,terms.every(t=>label.includes(t))?2:1)}
 });
 groups=[...map.values()].filter(g=>g.hit).map(g=>{
  g.count=new Set(g.rows.map(r=>r.store)).size;return g;
 }).sort((a,b)=>b.score-a.score||b.count-a.count||Number(!!b.rows[0].check)-Number(!!a.rows[0].check));
}
function renderCard(g,card){
 card.replaceChildren();const rows=g.rows.slice().sort((a,b)=>a.price-b.price),r=rows[0];
 const canCheck=rows.some(x=>x.check);
 put(card,'h2',r.name);put(card,'p',r.spec,'spec');
 if(g.count>1&&rows.every(x=>!x.max&&!old(x.at))){
   const gap=rows[rows.length-1].price-r.price;
   put(card,'p',g.count+' 家同規格標價'+(gap?'，相差 '+money(gap):'，目前同價'),'best');
 }else if(g.count>1)put(card,'p',g.count+' 家參考資料，請看個別時間和範圍。','cap');
 const ul=put(card,'ul','','shops');
 for(const x of rows){
   const li=put(ul,'li','','shopline'),line=put(li,'div','','line');
   const title=x.store+(x.area&&!['全台','台灣','線上'].includes(x.area)?' · '+x.area:'');
   link(line,title+' ↗',x.url,'source');
   const amt=x.max&&x.max!==x.price?x.price.toLocaleString('zh-TW')+'～'+money(x.max):money(x.price);
   put(line,'strong',amt+'／'+x.unit,'price');
   if(x.spec!==r.spec)put(li,'p',x.spec);
   const timing=(old(x.at)?'舊資料 · ':x.live?'已回原站核價 · ':x.failed?'未能重查，沿用上次 · ':'查得 ')+clock(x.at);
   put(li,'small',timing,old(x.at)||x.failed?'old':'');
   if(x.notes)put(li,'small',x.notes);
 }
 const tools=put(card,'div','','tools');
 if(canCheck){const ctl=button(tools,g.busy?'正在查價…':'查現在價格',()=>check(g,card));ctl.disabled=!!g.busy;ctl.className='strong'}
 const ask=button(tools,'複製詢價',async()=>{
   const goal=r.price;const text='您好，我想確認「'+r.name+'」'+r.spec+'，每'+r.unit+'我的目標是 '+money(goal)+' 以內。請列必要費用和含稅總金額，不加購。若做不到我先不下單。';
   try{await navigator.clipboard.writeText(text);ask.textContent='已複製'}catch{const t=put(card,'textarea',text);t.style.width='100%';t.rows=5;t.setAttribute('aria-label','詢價文字');t.select()}
 });
 if('speechSynthesis' in window)button(tools,'念給我聽',()=>{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(r.name+'。'+r.spec+'。'+rows.map(x=>x.store+'，每'+x.unit+x.price+(x.max?'到'+x.max:'')+'元。'+x.notes).join('。'));u.lang='zh-TW';u.rate=.88;speechSynthesis.speak(u)});
 if(g.result)put(card,'p',g.result,'meta').setAttribute('role','status');
}
async function check(g,card){
 if(g.busy)return;
 if(!remote){await update(true);if(!remote)$('notice').textContent='目前無法連線核價，請先參考下方查價時間。';return}
 const seq=sequence,version=feed.updated;
 g.busy=true;renderCard(g,card);
 const list=g.rows.filter(r=>r.check).slice(0,8);
 let n=0;
 await Promise.all(list.map(async row=>{
  try{
   const info=await fetchJSON(api+'/check/'+row.i+'?rev='+encodeURIComponent(version),9200);
   if(!info.ok||info.url!==row.url||!Number.isFinite(info.price)||info.price<=0||!Number.isFinite(Date.parse(info.at)))throw Error();
   Object.assign(row,{price:info.price,at:info.at,live:true,failed:false});n++;
  }catch{row.failed=true;row.live=false}
 }));
 g.result=n?'原站核對成功 '+n+' 筆。'+(n<list.length?'其餘保留上次資料。':''):'這次未能確認最新售價，請查看來源與時間。';
 g.busy=false;if(seq===sequence)renderCard(g,card)
}
function more(auto=false){
 const end=Math.min(shown+8,groups.length);
 for(;shown<end;shown++){
  const g=groups[shown],card=put($('results'),'article');renderCard(g,card);
  if(shown===0&&auto&&remote&&g.rows.some(r=>r.check)&&(query||g.count>1))check(g,card)
 }
 $('more').hidden=shown>=groups.length;
}
function render(auto){
 if(!feed)return;
 sequence++;shown=0;collect();
 $('results').replaceChildren();
 const n=new Set(groups.flatMap(g=>g.rows.map(r=>new URL(r.url).hostname))).size;
 $('groups').textContent=groups.length+' 項 · '+n+' 個來源網站';
 if(!groups.length){
  const p=put($('results'),'div','','panel');put(p,'h2','還沒查到這個項目');put(p,'p','試試簡短品名或型號，或點上方常用項目。');
  button(p,'看全部公開價',()=>search(''));
  link(p,'上網找其他公開價 ↗','https://www.google.com/search?q='+encodeURIComponent(query+(ph?' 台灣 商品 價格':' 台灣 裝修 工料 單價')),'btn')
 }
 more(auto);
}
function status(){
 const notice=$('notice');notice.className=!remote||old(feed.updated)?'warn':'';
 notice.textContent=(!remote?'目前顯示離線資料。':old(feed.updated)?'資料較舊。':'')+'上次整理 '+clock(feed.updated)+'，共 '+feed.rows.length+' 筆。';
}
async function update(force){
 if(loading)return;loading=true;$('refresh').disabled=true;
 try{
  const data=await fetchJSON(api,8500);if(!good(data)||feed&&Date.parse(data.updated)<Date.parse(feed.updated))throw Error();
  feed=data;remote=true;try{localStorage.setItem(cached,JSON.stringify(data))}catch{}
  src(feed);render(true)
 }catch{
  remote=false;if(feed){if(force)render(false)}else $('notice').textContent='目前沒有可用資料，請稍後按更新價格。';
 }finally{if(feed)status();$('refresh').disabled=false;loading=false}
}
function search(s){query=s.trim().slice(0,90);$('kw').value=query;
 try{history.replaceState(null,'','#q='+encodeURIComponent(query))}catch{}
 render(true)
}
const examples=ph?['適樂膚','施巴','理膚寶水']:['油漆','地板','水電','馬桶'];
for(const t of ['全部',...examples])button($('quick'),t,()=>search(t==='全部'?'':t));
$('more').onclick=()=>more(false);$('refresh').onclick=()=>update(true);
$('search').onsubmit=e=>{e.preventDefault();search($('kw').value)};
query=(params().get('q')||'').trim().slice(0,90);$('kw').value=query;
if(good(window.BQ_SNAPSHOT))feed=window.BQ_SNAPSHOT;
try{const cache=JSON.parse(localStorage.getItem(cached));if(good(cache)&&(!feed||Date.parse(cache.updated)>Date.parse(feed.updated)))feed=cache}catch{}
if(feed){src(feed);render(false);status()}
window.addEventListener('hashchange',()=>{query=(params().get('q')||'').trim().slice(0,90);$('kw').value=query;render(true)});
update(false);
})();
