import { html, fixed, pct, money } from '../util.js';
import * as store from '../store.js';
import { chart, bars, area, radar, gauge } from '../charts.js';
import { filtered, summary, filterBar, fmtV, metric, sumMetric, pnlCls, tradesTable, noTrades } from '../ui.js';
import { calendarCard, bindCalendar } from './calendar.js';

function stat(label, value, cls, extra = '', sub = '') {
  return html`<section class="card stat">
    <div class="stat-l">${label}</div>
    <div class="stat-v ${cls}">${value}</div>
    ${extra && html`<div class="stat-x">${extra}</div>`}
    ${sub && html`<div class="stat-s muted small">${sub}</div>`}
  </section>`;
}

export function scoreCard(s) {
  if (!s.score) return '';
  const total = s.score.total;
  return html`<section class="card score">
    <h3 data-tip="Six stats weighted like TradeZella's score. The way each stat turns into points is Edgebook's own.">Trader score</h3>
    ${chart(250, radar(s.score.parts))}
    <div class="score-foot">
      <div><div class="muted small">Your score</div><div class="score-n">${total.toFixed(1)}</div></div>
      <div class="score-bar"><div class="score-track"><span style="left:${total}%"></span></div>
        <div class="score-axis"><span>0</span><span>20</span><span>40</span><span>60</span><span>80</span><span>100</span></div></div>
    </div>
    <p class="small muted">Weakest area: <b>${s.score.weakest.label}</b> (${s.score.weakest.pts.toFixed(0)}/100).
      ${s.total < 20 ? ` Based on only ${s.total} trade${s.total === 1 ? '' : 's'}, so treat it as a rough guide.` : ''}</p>
  </section>`;
}

const keyNumbers = s => html`<section class="card">
  <h3>Key numbers</h3>
  <dl class="kv">
    <dt>Expectancy per trade</dt><dd class="${pnlCls(s.expectancy)}">${money(s.expectancy)}</dd>
    <dt>Average day</dt><dd class="${pnlCls(s.avgDay)}">${money(s.avgDay)}</dd>
    <dt>Best trade</dt><dd class="pos">${money(s.best)}</dd>
    <dt>Worst trade</dt><dd class="neg">${money(s.worst)}</dd>
    <dt>Max drawdown</dt><dd class="neg">${money(-s.maxDD)} <span class="muted">(${pct(s.maxDrawdownPct)})</span></dd>
    <dt>Average drawdown</dt><dd>${money(-s.avgDD)}</dd>
    <dt>Recovery factor</dt><dd>${fixed(s.recovery)}</dd>
    <dt>Average R</dt><dd>${s.avgR === null ? '—' : s.avgR.toFixed(2) + 'R'}</dd>
    <dt>Win / loss streak</dt><dd>${s.maxWinStreak} / ${s.maxLossStreak}</dd>
  </dl>
</section>`;

function equityPoints(s) {
  let cum = 0;
  return s.trades.map(c => {
    cum += metric(c) ?? 0;
    return { label: c.date.slice(5), value: cum, tip: `${c.date}: ${fmtV(cum)}` };
  });
}
const dailyPoints = s => s.days.map(d => {
  const v = sumMetric(d.list);
  return { label: d.date.slice(5), value: v, tip: `${d.date}: ${fmtV(v)} (${d.trades} trades)` };
});
const axisFmt = v => fmtV(v, true);

export default {
  title: 'Dashboard',
  render() {
    const list = filtered();
    if (!store.hasData()) {
      return html`<div class="empty card welcome">
        <h2>Welcome to Edgebook</h2>
        <p class="muted">Pick Demo or Live at the top, then add your first trade.</p>
        <div class="row center"><a class="btn primary" href="#/trade/new">Add first trade</a></div>
      </div>`;
    }
    const s = summary(list);
    if (!s.total) return html`${filterBar()}${noTrades()}`;
    return html`
      ${filterBar()}
      <a class="btn" style="justify-self:start" href="#/reports">Reports →</a>
      <div class="stats">
        ${stat('Net P&L', fmtV(sumMetric(s.trades)), pnlCls(s.net), '', `${s.total} trades`)}
        ${stat('Trade win %', pct(s.winRate), '', gauge([{ value: s.wins, cls: 'g-pos' }, { value: s.be, cls: 'g-be' }, { value: s.losses, cls: 'g-neg' }]), `${s.wins} won · ${s.be} even · ${s.losses} lost`)}
        ${stat('Profit factor', fixed(s.profitFactor), '', gauge([{ value: s.grossWin, cls: 'g-pos' }, { value: s.grossLoss, cls: 'g-neg' }]))}
        ${stat('Day win %', pct(s.dayWinRate), '', gauge([{ value: s.winDays, cls: 'g-pos' }, { value: s.days.length - s.winDays - s.lossDays, cls: 'g-be' }, { value: s.lossDays, cls: 'g-neg' }]), `${s.winDays} up · ${s.lossDays} down`)}
        ${stat('Avg win / loss', fixed(s.winLoss), '', html`<div class="wl"><span style="flex:${s.avgWin || 0.001}"></span><span style="flex:${s.avgLoss || 0.001}"></span></div>`, html`<span class="pos">${money(s.avgWin)}</span> · <span class="neg">-${money(s.avgLoss)}</span>`)}
      </div>
      <div class="dash">
        ${scoreCard(s)}
        <section class="card"><h3>Cumulative P&L</h3>${chart(250, area(equityPoints(s), axisFmt))}</section>
        <section class="card"><h3>Daily P&L</h3>${chart(250, bars(dailyPoints(s), axisFmt))}</section>
      </div>
      <div class="dash-2">
        ${calendarCard(list)}
        ${keyNumbers(s)}
      </div>
      <section class="card"><div class="card-h"><h3>Recent trades</h3><a href="#/trades" class="small">View all</a></div>
        ${tradesTable(list, { limit: 6 })}</section>`;
  },
  mount(root, _p, redraw) { bindCalendar(root, redraw); },
};
