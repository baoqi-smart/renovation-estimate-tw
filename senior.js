// SPDX-License-Identifier: AGPL-3.0-only
// A single history-aware landing screen without resetting the calculator's saved draft.
(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const setting = 'baoqi:largeType';
  const root = document.documentElement;
  function typeMode(enabled) {
    root.classList.toggle('big-type', enabled);
    el('largeType').setAttribute('aria-pressed', String(enabled));
  }
  try { typeMode(localStorage.getItem(setting) === '1'); } catch { typeMode(false); }
  el('largeType').onclick = () => {
    const enabled = !root.classList.contains('big-type');
    typeMode(enabled);
    try { localStorage.setItem(setting, enabled ? '1' : '0'); } catch { /* Session-only mode */ }
    notify(enabled ? '字已放大，再按一次恢復原來大小。' : '已恢復原來的字體大小。');
  };
  window.addEventListener('storage', e => {
    if (e.key === setting) typeMode(e.newValue === '1');
  });

  el('priceForm').addEventListener('submit', event => {
    event.preventDefault();
    const term = el('priceSearch').value.trim();
    // Fragments remain in the browser, keeping entered search terms out of server access logs.
    location.assign(term ? 'live.html#q=' + encodeURIComponent(term) : 'live.html');
  });

  function route(focus) {
    const calculator = location.hash === '#calculator';
    const records = location.hash === '#records';
    const home = !calculator && !records;
    for (const id of ['home','commonTitle','homeTools']) el(id).hidden = !home;
    for (const id of ['homeTab','workTab']) el(id).hidden = home;
    el('allTools').hidden = records;
    el('allTools').open = false;
    el('workTab').setAttribute('aria-pressed', String(calculator));
    el('savedTab').setAttribute('aria-pressed', String(records));
    if (home) {
      el('workspace').hidden = true;
      el('previous').hidden = true;
      el('savedTab').classList.remove('active');
    } else {
      switchView(records);
    }
    if (focus) {
      const heading = home ? el('homeTitle') : el(records ? 'previous' : 'workspace').querySelector('h1');
      heading.focus({preventScroll:true});
      window.scrollTo(0,0);
    }
  }
  for (const [id,hash] of [['homeTab','#home'],['workTab','#calculator'],['savedTab','#records']]) {
    el(id).onclick = () => {
      if (location.hash === hash) route(true);
      else location.hash = hash;
    };
  }
  // Loading a stored record or a backup takes the old calculator from records into edit mode.
  new MutationObserver(() => {
    if (location.hash === '#records' && !el('workspace').hidden && el('previous').hidden)
      location.replace('#calculator');
  }).observe(el('previous'), {attributes:true, attributeFilter:['hidden']});
  window.addEventListener('hashchange', () => route(true));
  window.addEventListener('pageshow', e => {
    if (e.persisted) {
      try { typeMode(localStorage.getItem(setting) === '1'); } catch { /* No persistent storage */ }
    }
  });
  route(false);
})();
