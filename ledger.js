// SPDX-License-Identifier: AGPL-3.0-only
(function () {
  'use strict';

  const kinds = Object.freeze({ increase: '核准追加', decrease: '核准追減', pending: '待確認追加', paid: '實際付款' });
  const limit = 500;
  const money = new Intl.NumberFormat('zh-TW', { maximumFractionDigits: 2 });
  let rows = [], root, notify, base = null, editing = -1, undo = null;
  const q = selector => root.querySelector(selector);
  const today = () => {
    const now = new Date();
    return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  };
  const show = cents => cents === null ? '—' : money.format(cents / 100);
  const cents = amount => Math.round(amount * 100);
  const validAmount = value => Number.isFinite(value) && value > 0 && value < 1e12 && cents(value) / 100 === value;

  function validate(input) {
    if (!Array.isArray(input) || input.length > limit) throw Error('工程帳本請提供陣列，最多 500 筆。');
    let total = 0;
    return Array.from(input, (r, i) => {
      const bad = reason => { throw Error('工程帳本第 ' + (i + 1) + ' 筆：' + reason); };
      if (!r || typeof r !== 'object' || Array.isArray(r)) bad('資料格式錯誤。');
      const { date, description, type, amount } = r;
      if (typeof date !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(date) ||
          !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date) bad('日期須為有效的年-月-日。');
      if (typeof description !== 'string' || !description.trim() || description.length > 160) bad('請填寫 1 至 160 字的摘要。');
      if (typeof type !== 'string' || !Object.prototype.hasOwnProperty.call(kinds, type)) bad('類型無效。');
      if (!validAmount(amount)) bad('金額須為小於一兆的正數，最多兩位小數。');
      total += cents(amount);
      if (!Number.isSafeInteger(total + 100000000000000)) bad('累計金額超出精確計算範圍。');
      return { date, description: description.trim(), type, amount };
    });
  }

  function reset() {
    editing = -1;
    q('[data-entry=date]').value = today();
    q('[data-entry=type]').value = 'paid';
    q('[data-entry=description]').value = '';
    q('[data-entry=amount]').value = '';
    q('[data-action=save]').textContent = '新增紀錄';
    q('[data-action=cancel]').hidden = true;
    q('[role=alert]').textContent = '';
  }
  function refresh(quote) {
    const amount = typeof quote === 'string' ? Number(quote.trim()) : quote;
    base = validAmount(amount) ? cents(amount) : null;
    if (!root) return;
    const sums = { increase: 0, decrease: 0, pending: 0, paid: 0 };
    rows.forEach(r => { sums[r.type] += cents(r.amount); });
    const updated = base === null ? null : base + sums.increase - sums.decrease;
    const balance = updated === null || updated < 0 ? null : updated - sums.paid;
    q('[data-total=base]').textContent = '原約 ' + show(base) + ' ＋ 追加 ' + show(sums.increase) + ' − 追減 ' + show(sums.decrease);
    q('[data-total=updated]').textContent = show(updated);
    q('[data-total=pending]').textContent = show(sums.pending);
    q('[data-total=paid]').textContent = show(sums.paid);
    q('[data-total=label]').textContent = balance < 0 ? '已超付' : '尚未支付';
    q('[data-total=balance]').textContent = show(balance === null ? null : Math.abs(balance));
    q('[data-total=balance]').classList.toggle('lg-warn', balance < 0);
    q('[data-total=warning]').textContent = base === null ? '請先填寫有效的原約總額。' :
      updated < 0 ? '追減超過原約和核准追加合計，請核對紀錄。' : '';
  }
  function render() {
    const list = q('.lg-list');
    list.replaceChildren();
    const ordered = rows.map((r, i) => ({ r, i })).sort((a, b) => b.r.date.localeCompare(a.r.date) || b.i - a.i);
    for (const { r, i } of ordered) {
      const line = document.createElement('div');
      line.className = 'lg-row';
      for (const text of [r.date, kinds[r.type], r.description, (r.type === 'decrease' ? '−' : '') + show(cents(r.amount))]) {
        const span = document.createElement('span');
        span.textContent = text;
        line.append(span);
      }
      const actions = document.createElement('div');
      for (const [key, label] of [['edit', '編輯'], ['remove', '刪除']]) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.dataset.action = key;
        btn.dataset.idx = String(i);
        btn.textContent = label;
        btn.setAttribute('aria-label', label + ' ' + r.date + ' ' + r.description);
        actions.append(btn);
      }
      line.append(actions);
      list.append(line);
    }
    q('[data-count]').textContent = rows.length + ' 筆';
    q('[data-action=undo]').hidden = !undo;
    refresh(base === null ? null : base / 100);
  }
  function change(event) {
    const button = event.target.closest('button[data-action]');
    if (!button || !root.contains(button)) return;
    event.preventDefault();
    const action = button.dataset.action, index = Number(button.dataset.idx);
    if (action === 'cancel') return reset();
    if (action === 'edit') {
      reset();
      editing = index;
      for (const field of root.querySelectorAll('[data-entry]')) field.value = rows[index][field.dataset.entry];
      q('[data-action=save]').textContent = '儲存修改';
      q('[data-action=cancel]').hidden = false;
      q('[data-entry=description]').focus();
      return;
    }
    const next = rows.slice();
    if (action === 'save') {
      const entry = {};
      for (const field of root.querySelectorAll('[data-entry]')) entry[field.dataset.entry] = field.value;
      entry.amount = Number(entry.amount);
      next[editing < 0 ? rows.length : editing] = entry;
      try { rows = validate(next); }
      catch (e) { q('[role=alert]').textContent = e.message; return; }
      undo = null;
    } else if (action === 'remove') {
      undo = rows;
      next.splice(index, 1);
      rows = next;
    } else if (action === 'undo' && undo) {
      rows = undo;
      undo = null;
    } else return;
    reset();
    render();
    notify();
  }

  function mount(el, onChange) {
    if (root) root.remove();
    root = document.createElement('section');
    root.className = 'ledger';
    root.setAttribute('aria-label', '工程帳本');
    notify = typeof onChange === 'function' ? onChange : () => {};
    root.innerHTML = `
      <style>
      .ledger{container-type:inline-size;color:#1d3449;background:#fff;font-size:14px;line-height:1.5;min-width:0;font-variant-numeric:tabular-nums}
      .ledger *{box-sizing:border-box}
      .ledger [hidden]{display:none!important}
      .ledger .lg-title,.ledger .lg-actions{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
      .ledger .lg-title strong{font-size:18px;font-weight:700}
      .ledger .lg-title span,.ledger .lg-info{color:#4c6274;font-size:14px}
      .ledger .lg-info{margin:6px 0 12px;overflow-wrap:anywhere}
      .ledger .lg-stats,.ledger .lg-entry,.ledger .lg-row{display:grid;align-items:end;gap:10px}
      .ledger .lg-stats{grid-template-columns:repeat(4,minmax(0,1fr));padding:12px;background:#f2f6f8;border-radius:9px;align-items:start}
      .ledger .lg-stats b{display:block;font-size:clamp(16px,2.5cqw,21px);overflow-wrap:anywhere}
      .ledger .lg-warn,.ledger [role=alert],.ledger [data-total=warning]{color:#ad541f}
      .ledger .lg-entry{grid-template-columns:1.25fr 1.15fr 2fr 1.15fr auto;margin:16px 0 8px}
      .ledger label{display:block;font-size:14px;color:#1d3449;min-width:0;margin:0}
      .ledger input,.ledger select,.ledger button{font:inherit;min-width:0;border-radius:7px;border:1px solid #b9c6ce;background:#fff;color:#1d3449;margin:0;padding:8px;min-height:42px}
      .ledger input,.ledger select{display:block;width:100%;margin-top:4px}
      .ledger button{width:auto;cursor:pointer;font-weight:600;white-space:nowrap}
      .ledger button:hover{background:#edf2f6}
      .ledger button[data-action=save]{color:#fff;background:#1d3449;border-color:#1d3449;padding:8px 14px}
      .ledger button[data-action=save]:hover{background:#2c4f6f}
      .ledger button[data-action=remove]{color:#ad541f}
      .ledger :focus-visible{outline:2px solid #ad541f;outline-offset:2px}
      .ledger .lg-list{max-height:390px;overflow:auto;margin-top:8px}
      .ledger .lg-row{grid-template-columns:100px 84px minmax(0,1fr) minmax(90px,auto) auto;align-items:center;border-top:1px solid #e0e7ec;padding:8px 2px;overflow-wrap:anywhere}
      .ledger .lg-row span:nth-child(4){text-align:right;font-weight:700}
      .ledger .lg-row>div{display:flex;justify-content:end;gap:4px}
      .ledger .lg-row button{border-color:transparent;min-height:36px;padding:5px 8px}
      @container (max-width:780px){
        .ledger .lg-stats,.ledger .lg-entry{grid-template-columns:repeat(2,minmax(0,1fr))}
        .ledger .lg-entry label:nth-child(3){grid-column:1/-1}
        .ledger .lg-entry input,.ledger .lg-entry select{font-size:16px}
        .ledger .lg-row{grid-template-columns:auto 1fr minmax(0,auto);gap:4px 8px}
        .ledger .lg-row span:nth-child(3){grid-area:2/1/3/3}
        .ledger .lg-row span:nth-child(4){grid-area:1/3}
        .ledger .lg-row>div{grid-area:2/3}
      }
      @container (max-width:375px){
        .ledger .lg-entry label:first-child,.ledger .lg-entry label:nth-child(2){grid-column:1/-1}
        .ledger .lg-row{grid-template-columns:1fr auto}
        .ledger .lg-row span:nth-child(3){grid-area:2/1/3/3}
        .ledger .lg-row span:nth-child(4){grid-area:3/1;text-align:left}
        .ledger .lg-row>div{grid-area:3/2}
      }
      </style>
      <div class="lg-title"><strong>工程帳本</strong><span data-count></span><span>新台幣</span></div>
      <div class="lg-info" data-total="base"></div>
      <div class="lg-stats" aria-live="polite">
        <div>核定總價<b data-total="updated"></b></div>
        <div>待確認追加<b data-total="pending"></b></div>
        <div>已付款<b data-total="paid"></b></div>
        <div><span data-total="label"></span><b data-total="balance"></b></div>
      </div>
      <div data-total="warning"></div>
      <div class="lg-info">待確認金額不列入核定總價。核准後請編輯原紀錄，改為「核准追加」。</div>
      <div class="lg-entry">
        <label>日期<input type="date" data-entry="date"></label>
        <label>類型<select data-entry="type"><option value="paid">實際付款</option><option value="increase">核准追加</option><option value="decrease">核准追減</option><option value="pending">待確認追加</option></select></label>
        <label>摘要<input type="text" data-entry="description" maxlength="160" placeholder="例：浴室防水追加"></label>
        <label>金額<input type="number" data-entry="amount" min="0.01" step="0.01" inputmode="decimal" placeholder="正數"></label>
        <button type="button" data-action="save">新增紀錄</button>
      </div>
      <div class="lg-actions"><button type="button" data-action="cancel" hidden>取消修改</button><button type="button" data-action="undo" hidden>復原刪除</button><span role="alert"></span></div>
      <div class="lg-list"></div>`;
    root.addEventListener('click', change);
    root.addEventListener('keydown', e => {
      if (e.key === 'Enter' && !e.isComposing && e.target.matches('input[data-entry]')) {
        e.preventDefault();
        q('[data-action=save]').click();
      }
    });
    el.replaceChildren(root);
    reset();
    render();
  }
  function set(input) {
    rows = validate(input);
    undo = null;
    if (root) { reset(); render(); }
  }
  window.ledger = { mount, set, get: () => rows.map(r => ({ ...r })), refresh };
})();
