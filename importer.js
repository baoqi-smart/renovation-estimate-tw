'use strict';
// Each row supplies the consumer's estimated unit costs. Never assume complete scope.
function parseQuote(text) {
  if(typeof text!=='string' || text.length>100000) return [];
  const source=text.split(/\r\n?|\n/).filter(row=>row.trim());
  if(source.length>201) return [];
  const num='(?:[0-9]{1,3}(?:,[0-9]{3}){1,3}|[0-9]{1,12})(?:\\.[0-9]{1,6})?';
  const currency='(?:NT *\\$|TWD|NTD|\\$|新台幣|新臺幣)?';
  const measure='(?:平方公尺|平方公分|立方公尺|平方米|立方米|公尺|公分|公升|公斤|台尺|臺尺|公噸|工日|人日|小時|延米|m2|m3|cm|kg|mm|m|㎡|坪|尺|才|米|支|個|座|組|包|片|件|工|處|戶|趟|扇|套|桶|式|台|臺|箱|樘|天|日|車|間|條|噸|批|張|次|組|幅|盞|點)';
  const quantity=new RegExp('^('+num+') *('+measure+')?$','iu');
  const amount=new RegExp('^'+currency+' *('+num+') *元?$','iu');
  const line=new RegExp('^(.{1,200}?) +('+num+') *('+measure+') +'+currency+' *('+num+') *元?(?: *(?:~|-|–|—|至) *'+currency+' *('+num+') *元?)?$','iu');
  const decode=x=>Number(x.replace(/,/g,''));
  const rows=[];
  let total=0;
  for(const raw of source){
    if(raw.length>512) continue;
    const s=raw.normalize('NFKC').trim().replace(/[^\S\t]+/g,' ');
    if(s.length>512 || /[\x00-\x08\x0b-\x1f\u202a-\u202e\u2066-\u2069]/u.test(s)) continue;
    let label,qty,unit,low,high;
    if(s.includes('\t')){
      const fields=s.split('\t').map(x=>x.trim());
      if(fields.length!==4) continue;
      const count=quantity.exec(fields[1]),a=amount.exec(fields[2]),b=amount.exec(fields[3]);
      if(!count || !a || !b) continue;
      label=fields[0]; qty=decode(count[1]); unit=count[2]; low=decode(a[1]); high=decode(b[1]);
    } else {
      const m=line.exec(s);
      if(!m) continue;
      label=m[1].trim(); qty=decode(m[2]); unit=m[3]; low=decode(m[4]); high=decode(m[5]||m[4]);
    }
    if(!label || /^[=+\-@]|[<>]|^(?:總計|小計|合計|總價|合約總額|總報價)/u.test(label)) continue;
    const name=unit?label+'（'+unit+'）':label;
    if(name.length>200 || qty<=0 || low>high || Math.max(qty,high)>=1e12 || qty*high>=1e12) continue;
    total+=qty*high;
    if(total>=1e12 || rows.length>=200) return [];
    rows.push({name,qty,low,high});
  }
  return rows;
}
if(typeof module!=='undefined') module.exports={parseQuote};
