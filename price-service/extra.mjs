// SPDX-License-Identifier: AGPL-3.0-only
// Fetch the trusted feed row's probeUrl, never a URL supplied by the visitor.
// A changed range or a stale amount in the notes needs a full feed refresh.
function extraProbe(html, row) {
  if (!row || row.check !== 'extra' || typeof html !== 'string' || !html.length || html.length > 2500000) return null;
  const {key, name, unit, spec, group, url, probeUrl, price, notes} = row;
  if (![key, name, unit, spec, url, probeUrl, notes].every(s => typeof s === 'string' && s.length) ||
      group !== [key, name, unit, spec].join('|') || !Number.isSafeInteger(price) || price <= 1) return null;
  const page = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, '');
  const entities = {amp:'&', lt:'<', gt:'>', quot:'"', apos:"'", nbsp:' ', times:'×', ndash:'–', mdash:'—'};
  const clean = str => str.replace(/<[^>]+>/g, ' ').replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (s, k) => {
    if (k[0] !== '#') return Object.hasOwn(entities, k) ? entities[k] : s;
    const n = k[1].toLowerCase() === 'x' ? parseInt(k.slice(2),16) : Number(k.slice(1));
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : s;
  }).replace(/\s+/g,' ').trim();
  function money(s) {
    return /^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(s) ? Number(s.replaceAll(',','')) : NaN;
  }
  function quote(raw) {
    const m = /^(?:NT\$?|約)?\s*([\d,]+)\s*(?:[～~–-]\s*([\d,]+))?\s*(萬)?\s*(?:元起?|起|\.-)?$/.exec(raw);
    if (!m) return null;
    const scale = m[3] ? 10000 : 1;
    const low = money(m[1])*scale, high = money(m[2] || m[1])*scale;
    if (!(1 < low && low <= high && high < 1000000000)) return null;
    if (m[2] || row.max != null) return m[2] && low === price && high === row.max && low < high ? low : null;
    return low !== price && /\d/.test(notes) ? null : low;
  }
  const hits = [];
  const result = () => hits.length === 1 ? hits[0] : null;
  const unavailable = /needMember|缺貨|完售|已售完|售罄|無庫存|暫停供應|已下架/;
  if (/^wa[A-Za-z0-9]+$/.test(key)) {
    if (unit !== '件' || spec !== '衛浴廚具型錄' || !/^https:\/\/156booyz\.waca\.tw\/category\/\d+$/.test(probeUrl) ||
        !/^https:\/\/156booyz\.waca\.tw\/product\/detail\/\d+(?:\/[A-Za-z0-9.%_/-]+)?$/.test(url)) return null;
    for (const [,link,body] of page.matchAll(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)) {
      if (link !== url) continue;
      const titles = [...body.matchAll(/<h4\b[^>]*>([\s\S]*?)<\/h4>/g)];
      const sales = [...body.matchAll(/<h5[^>]*class="[^"]*\bjs_pt_sale\b[^"]*"[^>]*>([\s\S]*?)<\/h5>/g)];
      if (titles.length !== 1 || sales.length !== 1 || clean(titles[0][1]) !== name || unavailable.test(body)) return null;
      const amount = /^\s*\$([\d,]+)\s*$/.exec(sales[0][1]);
      if (!amount) return null;
      hits.push(quote(amount[1]));
    }
    return result();
  }
  if (/^jc[A-Za-z]+$/.test(key) || key === 'wc17') {
    const root = 'https://www.29754356.tw/';
    if (unit !== '件' || !/^https:\/\/www\.29754356\.tw\/category\.php\?c=\d+&dep=\d+(?:&pid=\d+)?$/.test(probeUrl)) return null;
    for (const [,body] of page.matchAll(/<li class="ajax_block_product[^>]+>([\s\S]*?)<\/li>/g)) {
      const links = [...body.matchAll(/<a class="product-name"[^>]+href="(pdtdetail\.php\?c=\d+&id=\d+)"[^>]*>([^<]+)<\/a>/g)];
      if (!links.some(m => root + m[1] === url)) continue;
      const amounts = [...body.matchAll(/<span itemprop="price"[^>]*>([\s\S]*?)<\/span>/g)];
      if (links.length !== 1 || amounts.length !== 1 || unavailable.test(body)) return null;
      let title = clean(links[0][2]);
      if (key === 'wc17') {
        if (spec !== '衛浴材料' || !title.includes('無安裝服務') || !title.includes('和成')) return null;
        title = title.replaceAll('-無安裝服務','');
      } else {
        const full = / class="product_img_link"[^>]+title="([^"]+)"/.exec(body);
        if (title.includes('...') && full && full[1].startsWith(title.slice(0,-3))) title = clean(full[1]);
        if (spec !== (/\.\.\.|…/.test(title) ? '目錄節錄，請核對完整規格' : '廚具衛浴型錄')) return null;
      }
      const amount = /^\s*\$([\d,]+)\s*$/.exec(amounts[0][1]);
      if (!amount || title !== name) return null;
      hits.push(quote(amount[1]));
    }
    return result();
  }
  if (probeUrl !== url) return null;
  if (key === 'floor1') {
    const text = clean(page);
    const pair = text.split('單片尺寸／厚度 每坪 ');
    if (pair.length !== 2 || !pair[0].includes('含工帶料的每坪價格') || !pair[1].includes('估價試算')) return null;
    const block = page.slice(page.indexOf('單片尺寸／厚度'),page.indexOf('估價試算',page.indexOf('單片尺寸／厚度')));
    for (const [,label,size,value] of block.matchAll(/<p\b[^>]*>([^<]*)<\/p>\s*<p\b[^>]*>(\d+×\d+mm／[\d.]+mm)<\/p>\s*<p\b[^>]*>([^<]*)<\/p>\s*<\/div>/gi)) {
      if ('地板｜'+clean(label) !== name || size+' 含工帶料' !== spec || unit !== '坪') continue;
      const amount = /^\$([\d,]+)$/.exec(value.trim());
      if (!amount) return null;
      hits.push(quote(amount[1]));
    }
    return result();
  }
  const rows = Array.from(page.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi), r =>
    Array.from(r[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi), c => clean(c[1])));
  const head = rows.shift();
  if (!head || rows.some(r => r.join('|') === head.join('|'))) return null;
  const add = (item,scope,u,value) => {
    if (name === item && spec === scope && unit === u) hits.push(quote(value));
  };
  if (key === 'work0' && head.join('|') === '施工|單位|每單位價格|備註') {
    let last = '';
    for (const r of rows) {
      const pos = r.findIndex(s => /^1\s*[坪米片個組]$/.test(s));
      if (pos < 0 || pos+1 >= r.length) { last = ''; continue; }
      last = r.slice(0,pos).join(' ') || last;
      add('油漆｜'+last, r.slice(pos+2).join('，') || '施工項目', r[pos].slice(-1), r[pos+1]);
    }
  } else if (key === 'work7' && head[0] === '施工項目' && head[1] === '計價單位' && /單價區間$/.test(head[2]) && head[3] === '含不含料') {
    for (const r of rows) {
      if (r.length !== 4 || !['牆面坪','尺','件','式','次'].includes(r[1])) break;
      add('油漆｜'+r[0], r[3] === '—' ? '含料範圍待核' : r[3], r[1], r[2]);
    }
  } else if (key === 'work6' && head.slice(1,4).join('|') === '基礎工程|含系統櫃|全案設計＋施工') {
    let details = false;
    for (const r of rows) {
      if (r.join('|') === '工程項目|參考單價') { details = true; continue; }
      if (!details && r.length === 5) {
        for (let i=1; i<=3; i++) if (r[i].endsWith('／坪')) add(r[0]+'｜'+head[i], '裝潢概算', '坪', r[i].slice(0,-2));
      } else if (details && r.length === 2) {
        const m = /^每([間坪尺才樘])(室內面積)?約?\s*([\d,.–~～]+\s*(?:萬|元)起?)(.*)$/.exec(r[1]);
        if (m && notes.endsWith('雙北參考。'+m[3]+m[4])) add(r[0], m[2] ? '室內面積' : '工項參考', m[1], m[3]);
      }
    }
  } else if (key === 'floor0' && head.join('|') === '級距|代表系列|材料售價/坪') {
    for (const r of rows) if (r.length === 3 && ['入門','中階','頂級'].includes(r[0])) add('木地板｜'+r[0], r[1], '坪', r[2]);
  } else if ((key === 'floor8' && head.join('|') === '木地板材質|費用／坪|適合對象' && page.includes('材料＋基本施工')) ||
             (key === 'floor13' && head.join('|') === '地板種類|每坪|10 坪|20 坪|30 坪' && page.includes('單位：元，含工帶料'))) {
    for (const r of rows) {
      if (r.length !== head.length || !r[0].includes('地板')) break;
      add(r[0], '含工帶料參考', '坪', r[1]);
    }
  }
  return result();
}

export {extraProbe};
