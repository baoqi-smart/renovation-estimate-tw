// SPDX-License-Identifier: AGPL-3.0-only
(function () {
  'use strict';
  let rows = [], host, changed, context = {}, loaded = true;
  const field = k => host.querySelector('[data-of="'+k+'"]');
  const money = n => 'NT$' + n.toLocaleString('zh-TW', {maximumFractionDigits:2});
  const cents = n => Math.round(n*100);
  const valid = n => Number.isFinite(n) && n>=0 && n<1e12 && cents(n)/100===n;
  const limit = 100;
  function validate(input) {
    if(!Array.isArray(input) || input.length>limit) throw Error('每案最多收錄 100 筆報價。');
    return Array.from(input,(r,i)=>{
      const bad = msg => {throw Error('報價第 '+(i+1)+' 筆，'+msg);};
      if (!r || typeof r!=='object' || Array.isArray(r)) bad('格式有誤。');
      const {alias,price,extra,confirmed} = r;
      const qty = r.qty===undefined?1:r.qty;
      if(typeof alias!=='string'||!alias.trim()||alias.length>60||/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/u.test(alias))bad('請填寫 1 至 60 字的代稱。');
      if(qty!==1)bad('工程報價以全案一式計。');
      if(!valid(price)||price===0||!valid(extra))bad('報價須為正數，另計費用可為零，金額最多兩位小數。');
      if(typeof confirmed!=='boolean')bad('請核對是否能以相同條件比較。');
      return {alias:alias.trim(),qty,price,extra,confirmed};
    });
  }
  function reset() {
    field('alias').value='';field('price').value='';field('extra').value='0';
    field('confirmed').checked=false;
    field('error').textContent='';
  }
  function add() {
    const number = k => field(k).value.trim()===''? NaN:Number(field(k).value);
    try {
      rows=validate([...rows,{alias:field('alias').value,qty:1,price:number('price'),
        extra:number('extra'),confirmed:field('confirmed').checked}]);
    } catch(e) {field('error').textContent=e.message; return;}
    reset(); display(); changed(); field('alias').focus();
  }
  function node(parent,tag,text,style) {
    const el=document.createElement(tag);el.textContent=text;
    if(style)el.className=style;
    parent.appendChild(el);return el;
  }
  function display() {
    if(!host)return;
    
    const sort=[], pending=[];
    rows.forEach((r,i)=>{
      const count=1;
      const total=count===null?null:cents(r.price)*count+cents(r.extra);
      const ok=Number.isSafeInteger(total);
      (r.confirmed&&ok?sort:pending).push({r,i,total:ok?total:null,count});
    });
    sort.sort((a,b)=>a.total-b.total);
    const list=field('list');list.replaceChildren();
    const summary=field('summary');
    const first=sort[0], second=sort[1];
    let status='按全案報價加另計費用排序，請統一稅金及保固範圍。';
    if(first)status+=' 已確認 '+sort.length+' 筆，'+(second?'最低合計 ':'合計 ')+money(first.total/100)+'。';
    if(second) {
      const diff=second.total-first.total;
      if(diff===0)status+=' 前兩筆同價，請核對材料規格與工期。';
      else if(diff/first.total<=0.03)status+=' 前兩筆相差 '+money(diff/100)+'（最低價的 3% 以內），可再比較工期與保固。';
      else status+=' 前兩筆相差 '+money(diff/100)+'。';
    }
    summary.textContent=status;
    for(const group of [sort,pending]) {
      if(group.length===0)continue;
      node(list,'h3',group===sort?'已確認同範圍':'暫不排名','spaced');
      for(const {r,i,total,count} of group) {
        const row=node(list,'div','','tile');
        const heading=node(row,'div','','row');
        node(heading,'strong',r.alias);
        node(heading,'strong',total===null?'待核對':money(total/100));
        node(row,'div','全案 '+money(r.price)+' ＋ 另計 '+money(r.extra),'muted');
        if(total===null&&count!==null)node(row,'small','總額超出可精確計算範圍，請核對數字。','warn');
        const actions=node(row,'div','','row');
        const label=node(actions,'label','','check');
        const box=node(label,'input','');box.type='checkbox';box.checked=r.confirmed;
        label.appendChild(document.createTextNode('已核對同範圍'));
        box.onchange=()=>{rows[i].confirmed=box.checked; display(); changed();};
        const del=node(actions,'button','刪除','compact clean');del.type='button';
        del.setAttribute('aria-label','刪除 '+r.alias);del.onclick=()=>{rows.splice(i,1);display();changed();};
      }
    }
    // No quotations, contact details or vendor names are copied to the enquiry.
    const safeText=(s,fallback)=>{
      if(typeof s!=='string'||!s.trim()||s.length>180||/[\r\n\u202a-\u202e\u2066-\u2069$＄¥￥@]|價|元|折扣|費用|金額|成本|實付|預算|新臺幣|新台幣|NTD?|TWD|[0-9０-９]{4,}|[0-9０-９][,，][0-9０-９]{3}/iu.test(s))return fallback;
      return s.trim();
    };
    const title=safeText(context.title,'【請填寫工程名稱】');
    const spec=safeText(context.spec,'【請補充材料型號、工法、數量與施工範圍】');
    const template='您好，想請您就「'+title+'」提供分項報價。\n需求：'+spec+'\n請列明材料品牌型號、數量、單位、工資、稅金、搬運與清運、保護及復原，並註明未含項目、工期、驗收、保固及追加減計價方式。謝謝。';
    const box=field('rfq');
    if(box.dataset.template!==template){box.dataset.template=template;box.value=template;field('copied').textContent='';}
  }
  function refresh(next={}) {
    if(!next || typeof next!=='object')next={};
    if(!loaded && (context.title!==next.title || context.spec!==next.spec)){
      rows.forEach(r=>{r.confirmed=false;});
      if(host)field('confirmed').checked=false;
    }
    context={title:next.title,spec:next.spec};
    loaded=false;
    display();
  }
  function set(input) {
    rows=validate(input);loaded=true;
    if(host){delete field('rfq').dataset.template;reset();display();}
  }
  function mount(el,onChange) {
    changed=typeof onChange==='function'?onChange:()=>{};
    host=document.createElement('div');
    host.setAttribute('data-ignore','');
    host.innerHTML=`
      <p class="hint">每家填一筆全案金額。另計費用只填未含在原報價中的必要支出。 規格變更時，請重新確認既有報價。</p>
      <div class="noprint">
        <div class="fields" style="grid-template-columns:repeat(auto-fit,minmax(min(140px,100%),1fr))">
          <label>廠商代稱<input data-of="alias" maxlength="60" placeholder="例如 A 家"></label>
          
          <label>全案報價（元）<input data-of="price" type="number" inputmode="decimal" min="0.01" step="0.01"></label>
          <label>另計費用（元）<input data-of="extra" type="number" inputmode="decimal" min="0" step="0.01" value="0"></label>
        </div>
        <div class="row"><label class="check"><input type="checkbox" data-of="confirmed">已核對同工法、範圍、稅基與缺項費用</label><button type="button" class="primary" data-of="add">加入報價</button></div>
        <div data-of="error" class="warn" role="alert"></div>
      </div>
      <p class="hint" aria-live="polite" data-of="summary"></p>
      <div data-of="list"></div>
      <details class="spaced noprint"><summary>取得空白詢價文字</summary>
      <label>可自行修改，送出前請核對內容。<textarea rows="5" data-of="rfq"></textarea></label>
      <button type="button" data-of="copy" class="compact spaced">複製詢價文字</button> <small role="status" data-of="copied"></small></details>`;
    el.replaceChildren(host);
    field('add').onclick=add;
    field('copy').onclick=async()=>{
      const box=field('rfq');
      try{await navigator.clipboard.writeText(box.value); field('copied').textContent='已複製';}
      catch {box.focus();box.select();field('copied').textContent='已選取，請手動複製';}
    };
    field('rfq').oninput=()=>{field('copied').textContent='';};
    display();
  }
  window.offers={mount,set,get:()=>rows.map(r=>({...r})),validate,refresh};
})();

