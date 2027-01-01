// SPDX-License-Identifier: AGPL-3.0-only
import {DurableObject} from 'cloudflare:workers';
const origin='https://baoqi-smart.github.io';
const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'content-type','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
const id=()=>crypto.randomUUID();
const token=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(v);
const error=(message='無法開啟，請核對連結或期限。',status=400)=>Response.json({error:message},{status,headers});
const json=data=>Response.json(data,{headers});
const okText=(s,min,max)=>typeof s==='string'&&s.trim().length>=min&&s.length<=max&&!/[\x00-\x09\x0b\x0c\x0e-\x1f\u202a-\u202e\u2066-\u2069]|https?:|@|09\d{8}|處方|藥品|成藥|用藥|管制藥|健保卡/.test(s.normalize('NFKC'));
export default {
 async fetch(req,env){
  if(req.headers.get('Origin')!==origin||new URL(req.url).pathname!=='/')return error('請使用官方比價頁面。',403);
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(req.method!=='POST'||!/^application\/json(?:;|$)/i.test(req.headers.get('Content-Type')||''))return error();
  const key=req.headers.get('CF-Connecting-IP')||'unknown';
  if(!(await env.FLOW.limit({key})).success)return error('請稍後再試。',429);
  const size=Number(req.headers.get('content-length'));
  if(!size||size>6000)return error('請縮短內容。',413);
  const p=await req.json().catch(()=>null);
  if(!p||!['retail','build'].includes(p.kind))return error();
  if(p.action==='create'){
    if(!(await env.CREATES.limit({key})).success)return error('請稍後再開新案。',429);
    if(!okText(p.scope,5,400)||![24,48,72,168].includes(p.hours)||!Number.isInteger(p.count)||p.count<2||p.count>8)return error('請填 5 至 400 字的需求，排除藥品、網址及個資。');
    p.room=id();
  } else if(!token(p.room)||!token(p.key))return error();
  return env.ROOMS.getByName(p.kind+'-'+p.room).fetch('https://room/',{method:'POST',body:JSON.stringify(p)});
 }
};
export class Auction extends DurableObject {
 async alarm(){await this.ctx.storage.deleteAll()}
 async fetch(req){
  const p=await req.json(),db=this.ctx.storage;
  return this.ctx.blockConcurrencyWhile(async()=>{
   const now=Date.now(), a=p.action;
   let s=await db.get('state');
   if(a==='create'&&!s){
    s={owner:id(),scope:p.scope.trim(),round:1,closed:false,deadline:now+p.hours*3600000,slots:Array.from({length:p.count},()=>({key:id(),offer:null}))};
    await db.setAlarm(s.deadline+86400000);await db.put('state',s);return json({room:p.room,key:s.owner});
   }
   if(!s||now>=s.deadline+86400000)return error();
   const buyer=p.key===s.owner,i=s.slots.findIndex(slot=>slot.key===p.key);
   if(!buyer&&i<0)return error();
   const locked=s.closed||now>=s.deadline;
   if(a==='delete'&&buyer){await db.deleteAlarm();await db.deleteAll();return json({deleted:true})}
   if(a!=='read'){
    if(a==='check'&&buyer&&Number.isInteger(p.index)&&typeof p.ok==='boolean'){
      let o=s.slots[p.index]?.offer;
      if(!o||o.updated!==p.updated)return error('報價已改變，請更新後再確認。',409);
      o.ok=p.ok;
    }else if(locked)return error('本輪已截止。',409);
    else if(a==='close'&&buyer)s.closed=true;
    else if(a==='second'&&buyer&&s.round===1&&s.slots.filter(x=>x.offer).length>=2)s.round=2;
    else if(a==='withdraw'&&!buyer)s.slots[i].offer=null;
    else if(a==='bid'&&!buyer){
     const slot=s.slots[i],prev=slot.offer;
     if(!okText(p.note,1,180)||!Number.isSafeInteger(p.price)||p.price<1||p.price>999999999)return error('請核對價格和條件，勿填個資、網址或藥品。');
     if(slot.low!==undefined&&p.price>=slot.low)return error('更新只能降價。原金額與條件相同時請保留原報價。',409);
     slot.low=p.price;slot.offer={price:p.price,note:p.note.trim(),ok:false,round:s.round,updated:Math.max(now,(prev?.updated||0)+1)};
    } else return error('無法進行此操作，第二輪須先收到至少兩份報價。',409);
    await db.put('state',s);
   }
   const view={scope:s.scope,deadline:s.deadline,closed:s.closed||now>=s.deadline,round:s.round};
   return json(buyer?{...view,role:'buyer',slots:s.slots.map(({key,offer})=>({key,offer}))}:{...view,role:'seller',index:i,offer:s.slots[i].offer});
  });
 }
}
