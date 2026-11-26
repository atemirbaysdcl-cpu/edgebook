// Page shell and routing.
import { html, raw } from './util.js';
import * as store from './store.js';
import { mountCharts, initTips } from './charts.js';
import dashboard from './views/dashboard.js';
import reports from './views/reports.js';
import settings from './views/settings.js';
import * as trades from './views/trades.js';
import * as journal from './views/journal.js';

const ROUTES = [
  [/^\/$|^\/dashboard$/, dashboard, []],
  [/^\/trades$/, trades.log, []],
  [/^\/trade\/new$/, trades.form, []],
  [/^\/trade\/([^/]+)\/edit$/, trades.form, ['id']],
  [/^\/trade\/([^/]+)$/, trades.page, ['id']],
  [/^\/journal$/, journal.list, []],
  [/^\/journal\/(\d{4}-\d{2}-\d{2})$/, journal.day, ['date']],
  [/^\/reports(?:\/([a-z]+))?$/, reports, ['tab']],
  [/^\/settings$/, settings, []],
];

const ICONS = {
  dashboard: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
  journal: '<path d="M5 4h12a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2V4Z"/><path d="M9 9h6M9 13h6"/>',
  trades: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  reports: '<path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
};
const icon = n => raw(`<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n]}</svg>`);

const NAV = [
  ['dashboard', 'Dashboard', '#/dashboard'], ['trades', 'Trade log', '#/trades'], ['journal', 'Daily journal', '#/journal'],
  ['reports', 'Reports', '#/reports'], ['settings', 'Settings', '#/settings'],
];
const BOTTOM = [['dashboard', 'Home', '#/dashboard'], ['trades', 'Trades', '#/trades'], ['plus', 'Add', '#/trade/new'], ['journal', 'Journal', '#/journal'], ['settings', 'Settings', '#/settings']];
const accountSwitch = () => html`<div class="seg">${[['demo', 'Demo'], ['live', 'Live']].map(([k, l]) => html`<button data-account="${k}" class="${store.account() === k ? 'on' : ''}">${l}</button>`)}</div>`;

const LOGO = raw('<svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true"><rect width="32" height="32" rx="8" fill="#7c5cfc"/><path d="M8 22V10h12M8 16h9M8 22h14" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>');

function shell() {
  document.getElementById('app').innerHTML = html`
    <aside class="side">
      <a class="brand" href="#/dashboard">${LOGO}<span>Edgebook</span></a>
      <a class="btn add" href="#/trade/new">${icon('plus')} Add trade</a>
      <nav>${NAV.map(([i, l, h]) => html`<a href="${h}" data-nav="${h.slice(2).split('/')[0]}">${icon(i)}<span>${l}</span></a>`)}</nav>
      <button class="sync" id="sync" data-sync-now></button>
    </aside>
    <div class="content">
      <header class="top"><h1 id="title"></h1><span id="account">${accountSwitch()}</span><button class="sync mobile" id="sync-m" data-sync-now></button></header>
      <main id="main"></main>
    </div>
    <nav class="bottom">${BOTTOM.map(([i, l, h]) => html`<a href="${h}" data-nav="${h.slice(2).split('/')[0]}" class="${i === 'plus' ? 'plus' : ''}">${icon(i)}<span>${l}</span></a>`)}</nav>
  `.s;
}

const SYNC_TEXT = { local: 'On this device only', syncing: 'Syncing…', synced: 'Synced', offline: 'Offline', error: 'Sync problem' };
function showStatus() {
  const { status, statusText } = store.syncStatus();
  for (const id of ['sync', 'sync-m']) {
    const el = document.getElementById(id);
    if (!el) continue;
    el.className = `sync s-${status}${id === 'sync-m' ? ' mobile' : ''}`;
    el.textContent = SYNC_TEXT[status];
    el.title = statusText || SYNC_TEXT[status];
  }
}

let current = null;
function route() {
  const path = location.hash.replace(/^#/, '') || '/dashboard';
  current?.view.unmount?.();
  let view = null, params = {};
  for (const [re, v, names] of ROUTES) {
    const m = path.match(re);
    if (m) { view = v; names.forEach((n, i) => { params[n] = m[i + 1]; }); break; }
  }
  if (!view) { location.hash = '#/dashboard'; return; }
  current = { view, params };
  document.getElementById('title').textContent = view.title;
  document.title = `${view.title} · Edgebook`;
  const top = path.split('/')[1];
  const section = { trade: 'trades' }[top] || top || 'dashboard';
  document.querySelectorAll('[data-nav]').forEach(a => a.classList.toggle('on', a.dataset.nav === section));
  draw();
}

function draw() {
  const { view, params } = current;
  const main = document.getElementById('main');
  main.innerHTML = view.render(params).s;
  view.mount?.(main, params, redraw);
  mountCharts(main);
}
function redraw() { current.view.unmount?.(); const y = scrollY; draw(); scrollTo(0, y); }

function bindGlobal() {
  window.addEventListener('hashchange', () => { route(); scrollTo(0, 0); });
  document.addEventListener('change', e => {
    const k = e.target.dataset?.filter;
    if (!k) return;
    store.setPref(k, e.target.value);
    redraw();
  });
  document.addEventListener('click', e => {
    const acc = e.target.closest('[data-account]');
    if (acc) { // the add-trade form keeps what is typed and saves into the account picked here
      store.setPref('accountId', acc.dataset.account);
      document.getElementById('account').innerHTML = accountSwitch().s;
      if (current.view !== trades.form) redraw();
    }
    if (e.target.closest('[data-sync-now]')) store.sync();
    const row = e.target.closest('tr[data-href]');
    if (row && !e.target.closest('a,button')) location.hash = row.dataset.href;
  });
  // Don't redraw under someone who is typing; their next visit shows the merged data.
  store.onRemoteChange(() => {
    const a = document.activeElement;
    if (current && !(a && /INPUT|TEXTAREA|SELECT/.test(a.tagName))) redraw();
  });
  store.onStatus(showStatus);
  window.addEventListener('online', () => store.sync());
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') store.sync(); });
}

shell();
initTips();
bindGlobal();
showStatus();
route();
store.sync();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
