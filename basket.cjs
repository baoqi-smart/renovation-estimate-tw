// SPDX-License-Identifier: AGPL-3.0-only
// NTD amounts are evaluated in cents. A future benefit never funds today's purchase.
function basket(p) {
 const {want,stock,limit,min}=p;
 for(const k of ['want','stock','limit','min'])if(!Number.isSafeInteger(p[k])||p[k]<0||p[k]>100000)throw Error('數量請填 0 到 100,000 的整數。');
 function cents(k){const v=p[k];if(!Number.isFinite(v)||v<0||v>1e8||Math.round(v*100)/100!==v)throw Error('金額請填非負數，最多兩位小數。');return Math.round(v*100)}
 const [other,deal,regular,forced,fee,gate,ship,free,later]=['other','deal','regular','forced','fee','gate','ship','free','later'].map(cents);
 const need=Math.max(0,want-stock);
 if(need&&(!other||!limit))throw Error('請填替代方案單價與可取得的優惠數量。');
 const alternative=need*other;
 const choices=[{n:0,bought:need,top:0,total:alternative,extra:0,other:need,shipping:0}];
 if(need)for(let n=Math.max(1,min);n<=Math.max(need,min);n++){
   if(n>limit&&!regular)break;
   const subtotal=Math.min(n,limit)*deal+Math.max(0,n-limit)*regular+forced;
   const top=Math.max(0,gate-subtotal);
   const shipping=free&&subtotal+top>=free?0:ship;
   const extra=forced+fee+top+shipping;
   const rest=Math.max(0,need-n);
   const total=subtotal+top+fee+shipping+rest*other;
   if(!Number.isSafeInteger(total))throw Error('金額過大，請分批試算。');
   choices.push({n,bought:n+rest,top,total,extra,other:rest,shipping});
 }
 const order=(a,b)=>a.total-b.total||a.bought-b.bought||a.extra-b.extra||a.n-b.n;
 const best=choices.reduce((a,b)=>order(a,b)<=0?a:b);
 const offer=choices.slice(1).sort(order)[0];
 return {need,alternative,best,offer,later,saved:alternative-best.total,
   gross:offer?alternative-(offer.total-offer.extra):0,loss:offer?offer.total-alternative:null};
}
if(typeof module==='object')module.exports=basket;
