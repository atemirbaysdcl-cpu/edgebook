// Pieces shared between pages: filters, the display mode, the trades table.
import { html, raw, money, moneyShort, timeIn, ALMATY } from './util.js';
import * as store from './store.js';
import { computeTrade, analyze, grade } from './stats.js';

// Only the account picked at the top, so Demo and Live never mix.
export const allComputed = () => store.list('trades').filter(t => store.isLive(t) === (store.account() === 'live'))
  .map(computeTrade).filter(c => c.valid);

// The base for drawdown %.
export const startBalance = () => store.settings()[store.account() + 'Balance'] || 0;

export function filtered() {
  const [from, to] = store.dateRange();
  return allComputed().filter(c => (!from || c.date >= from) && (!to || c.date <= to));
}

export const summary = (list = filtered()) => analyze(list, { startBalance: startBalance() });

// ---- Display mode: dollars or R ----
export const metric = c => (store.pref('view') === 'r' ? c.r : c.net);
export function fmtV(v, short = false) {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  if (store.pref('view') === 'r') return v.toFixed(2) + 'R';
  return short ? moneyShort(v) : money(v);
}
export const sumMetric = list => list.reduce((a, c) => a + (metric(c) ?? 0), 0);
export const pnlCls = v => (v > 0 ? 'pos' : v < 0 ? 'neg' : '');

// ---- Filters ----
const opt = (value, label, cur) => html`<option value="${value}" ${value === cur ? raw('selected') : ''}>${label}</option>`;

export function filterBar() {
  const p = store.pref;
  return html`
  <div class="filters">
    <select data-filter="preset" aria-label="Date range">
      ${[['all', 'All time'], ['7d', 'Last 7 days'], ['30d', 'Last 30 days'], ['90d', 'Last 90 days'], ['month', 'This month'], ['lastMonth', 'Last month'], ['year', 'This year'], ['custom', 'Custom dates']].map(([v, l]) => opt(v, l, p('preset')))}
    </select>
    ${p('preset') === 'custom' && html`
      <input type="date" data-filter="from" value="${p('from')}" aria-label="From">
      <input type="date" data-filter="to" value="${p('to')}" aria-label="To">`}
    <select data-filter="view" aria-label="Show values as">${opt('dollars', 'Dollars', p('view'))}${opt('r', 'R-multiple', p('view'))}</select>
  </div>`;
}

// ---- Small components ----
export const empty = (title, text, action = '') => html`
  <div class="empty card"><h3>${title}</h3><p class="muted">${text}</p>${action}</div>`;

export const noTrades = () => empty('No trades here yet', 'Add a trade to see your stats, or change the date range.',
  html`<div class="row center"><a class="btn primary" href="#/trade/new">Add trade</a></div>`);

const GRADE_CLS = { 'A+': 'pos-bg', Valid: 'valid', 'Semi-valid': 'be-bg', 'Not valid': 'neg-bg' };
export const gradeBadge = t => { const g = grade(t); return g ? html`<span class="badge ${GRADE_CLS[g]}">${g}</span>` : html`<span class="muted">—</span>`; };

export function sideBadge(side) { return html`<span class="badge ${side}">${side === 'long' ? 'Long' : 'Short'}</span>`; }

export function outcomeBadge(c) {
  const map = { win: ['WIN', 'pos-bg'], loss: ['LOSS', 'neg-bg'], be: ['BE', 'be-bg'], open: ['OPEN', 'be-bg'] };
  const [l, cls] = map[c.outcome];
  return html`<span class="badge ${cls}">${l}</span>`;
}

export function tradesTable(list, { limit = 0, showDate = true } = {}) {
  const sorted = [...list].sort((a, b) => (b.exitTime || b.entryTime).localeCompare(a.exitTime || a.entryTime));
  const rows = limit ? sorted.slice(0, limit) : sorted;
  return html`
  <div class="table-wrap"><table class="tbl trades">
    <thead><tr>${showDate && html`<th>Date</th>`}<th>Instrument</th><th>Side</th><th>Grade</th><th class="num">Result</th></tr></thead>
    <tbody>${rows.map(c => html`<tr data-href="#/trade/${c.id}">
        ${showDate && html`<td class="nowrap"><b>${c.date.slice(5)}</b> <span class="muted small">${timeIn(c.entryTime)}</span></td>`}
        <td><b>${c.symbol}</b></td><td>${sideBadge(c.side)}</td><td>${gradeBadge(c.t)}</td>
        <td class="num ${pnlCls(c.closed ? c.net : 0)}"><b>${c.closed ? fmtV(metric(c)) : 'Open'}</b></td>
      </tr>`)}</tbody>
  </table></div>`;
}

export const bothTimes = iso => `${timeIn(iso)} New York · ${timeIn(iso, ALMATY)} Almaty`;
