'use strict';
const $=id=>document.getElementById(id);
const safe=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const n=v=>v===''?NaN:Number(v), num=id=>n($(id).value), str=id=>$(id).value.trim(), set=(id,v)=>$(id).value=v??'';
const fmt=(v,d=2)=>Number(v).toLocaleString('zh-TW',{maximumFractionDigits:d});
const cash=v=>'$'+fmt(v,Math.abs(v)>0&&Math.abs(v)<0.01?6:2);
const pct=v=>fmt(v,2)+'%';
const line=(a,b)=>'<div class="line"><span>'+safe(a)+'</span><strong>'+safe(b)+'</strong></div>';
const range=(a,b,f=cash)=>f(a)+' ～ '+f(b);
function gross(s){return '<h2>毛利情境試算</h2>'+line('估計成本',range(s.costLow,s.costHigh))+line('毛利區間',range(s.grossLow,s.grossHigh))+line('毛利率',range(s.rateLowPct,s.rateHighPct,pct))+'<p class="hint">毛利率以售價為分母。試算依你輸入的成本，無法據此認定實際毛利或淨利。</p>'}
let timer;
function notify(message){$('notice').textContent=message;$('notice').hidden=false;clearTimeout(timer);timer=setTimeout(()=>$('notice').hidden=true,4400)}
function saveFile(file,content,type){const link=document.createElement('a');link.href=URL.createObjectURL(new Blob([content],{type}));link.download=file;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),3000)}
function csvCell(x){let v=String(x??'').replace(/[\r\n\t]/g,' ');if(/^[\s\uFEFF]*[+=@\-＝＋＠－]/.test(v))v="'"+v;return '"'+v.replaceAll('"','""')+'"'}
function csv(name,rows){saveFile(name,'\uFEFF'+rows.map(row=>row.map(csvCell).join(',')).join('\r\n'),'text/csv;charset=utf-8')}
let saved=[],isDemo=true,dirty=false;
function readLocal(k,otherwise){try{return JSON.parse(localStorage.getItem(appKey+k))??otherwise}catch{return otherwise}}
function writeLocal(k,data){try{localStorage.setItem(appKey+k,JSON.stringify(data));return true}catch{$('location').textContent='無法存入此瀏覽器，請匯出備份';return false}}
function change(){dirty=true;$('demoTag').hidden=!isDemo;render();writeLocal('draft',{data:capture(),isDemo});}
function reset(data,demo=false){loadForm(data);isDemo=demo;change();dirty=false}
function switchView(history){$('workspace').hidden=history;$('previous').hidden=!history;$('workTab').classList.toggle('active',!history);$('savedTab').classList.toggle('active',history);if(history)showHistory();window.scrollTo(0,0)}
function sync(){if(!writeLocal('saved',saved))return false;$('count').textContent=saved.length;return true}
function showHistory(){
  const term=str('filter').toLowerCase();
  $('history-list').innerHTML=saved.map((entry,i)=>{const [title,description]=describe(entry.data);if(![title,description].join(' ').toLowerCase().includes(term))return '';
    return '<div class="tile"><small>'+safe(new Date(entry.ts).toLocaleString('zh-TW',{hour12:false}))+(entry.demo?' ・ 範例試算':'')+'</small><h3>'+safe(title)+'</h3><p>'+safe(description)+'</p><div class="actions"><button class="compact" data-open="'+i+'">帶入試算</button><button class="compact clean" data-del="'+i+'">刪除</button></div></div>'
  }).join('')||'<p class="muted">找不到紀錄。試算後按「存入紀錄」，就能在這裡回看。</p>'
}
function replaceOK(){return !dirty||confirm('要取代目前尚未存入紀錄的內容嗎？')}
function boot(){
  const store=readLocal('saved',[]);if(Array.isArray(store))saved=store;
  $('count').textContent=saved.length;
  $('editor').addEventListener('input',e=>{if(e.target.closest('[data-ignore]'))return;beforeEdit(e);change()});
  $('workTab').onclick=()=>switchView(false);$('savedTab').onclick=()=>switchView(true);
  $('help').onclick=()=>$('guide').showModal();
  $('example').onclick=()=>{if(replaceOK())reset(sample(),true)};
  $('blank').onclick=()=>{if(replaceOK()){reset(blank(),false);$('editor').querySelector('input').focus()}};
  $('print').onclick=()=>window.print();
  $('save').onclick=()=>{try{
    const data=capture();validateSave(data);const demo=isDemo&&JSON.stringify(data)===JSON.stringify(sample());
    if(isDemo&&!demo&&!confirm('目前由範例修改，請確認已換成自己的資料。要存為個人紀錄嗎？'))return;
    saved.unshift({ts:Date.now(),data,demo});if(!sync()){saved.shift();return}isDemo=demo;change();dirty=false;notify('已存入本機紀錄')
  }catch(e){notify(e.message)}};
  $('filter').oninput=showHistory;
  $('history-list').onclick=e=>{let d=e.target.dataset;if(d.open!==undefined&&replaceOK()){const h=saved[+d.open];reset(h.data,h.demo);switchView(false)}
    if(d.del!==undefined&&confirm('確定刪除這筆紀錄？')){const old=saved.slice();saved.splice(+d.del,1);if(!sync())saved=old;showHistory()}};
  $('backup').onclick=()=>saveFile(appKey+'backup.json',JSON.stringify({app:appKey,records:saved,draft:{data:capture(),isDemo}},null,2),'application/json');
  $('restore').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{
    if(f.size>5000000)throw Error('檔案過大，請使用 5 MB 內的 JSON。');
    const bundle=JSON.parse(await f.text());
    if(bundle.app===appKey&&Array.isArray(bundle.records)){
      if(bundle.records.length>5000)throw Error('紀錄過多');for(const h of bundle.records){if(!Number.isFinite(h.ts)||typeof h.demo!=='boolean')throw Error('紀錄格式有誤');validateSave(h.data)}
      const data=bundle.draft.data;validateDraft(data);
      if(!confirm('這會將 '+bundle.records.length+' 筆資料合併到本機，並載入備份草稿。是否繼續？'))return;
      const old=saved;const ids=new Set(old.map(x=>x.ts));saved=old.concat(bundle.records.filter(x=>!ids.has(x.ts))).sort((a,b)=>b.ts-a.ts);
      if(!sync()){saved=old;return}reset(data,!!bundle.draft.isDemo);
    }else{const data=fromJSON(bundle);validateDraft(data);if(!replaceOK())return;reset(data,true)}
    switchView(false);notify('已匯入，請核對資料')
  }catch(err){notify('無法匯入，'+err.message)}finally{e.target.value=''}};
  const draft=readLocal('draft',null);
  try{if(!draft)throw Error();validateDraft(draft.data);reset(draft.data,!!draft.isDemo)}catch{reset(sample(),true)}
  if((location.protocol==='https:'||location.hostname==='127.0.0.1'||location.hostname==='localhost')&&'serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});
}
