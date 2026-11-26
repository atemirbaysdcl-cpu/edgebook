import { html, fixed, pct, WEEKDAYS, money, duration } from '../util.js';
import { chart, bars } from '../charts.js';
import { analyze, groupBy, SESSIONS, GROUPS } from '../stats.js';
import { filtered, summary, filterBar, fmtV, sumMetric, pnlCls, noTrades } from '../ui.js';

const TABS = [['overview', 'Overview'], ['time', 'Time & day'], ['mistakes', 'Mistakes'], ['setup', 'By setup']];
const axis = v => fmtV(v, true);
const avgR = a => (a.avgR === null ? '—' : a.avgR.toFixed(2) + 'R');

// One row per group, plus a bar chart of the same numbers.
function groupTable(title, entries, firstCol, { chartIt = true, note = '' } = {}) {
  const rows = entries.map(([key, list]) => ({ key, a: analyze(list), v: sumMetric(list.filter(c => c.closed)) })).filter(r => r.a.total);
  if (!rows.length) return html`<section class="card"><h3>${title}</h3><p class="muted small">No data yet.</p></section>`;
  const pts = rows.map(r => ({ label: String(r.key), value: r.v, tip: `${r.key}: ${fmtV(r.v)}` }));
  return html`<section class="card"><h3>${title}</h3>
    ${note && html`<p class="small muted">${note}</p>`}
    ${chartIt && chart(200, bars(pts, axis))}
    <div class="table-wrap"><table class="tbl">
      <thead><tr><th>${firstCol}</th><th class="num">Trades</th><th class="num">Win %</th><th class="num">Avg R</th><th class="num">Net</th></tr></thead>
      <tbody>${rows.map(r => html`<tr><td><b>${r.key}</b></td><td class="num">${r.a.total}</td><td class="num">${pct(r.a.winRate)}</td>
        <td class="num">${avgR(r.a)}</td><td class="num ${pnlCls(r.v)}">${fmtV(r.v)}</td></tr>`)}</tbody>
    </table></div></section>`;
}

function overview(s) {
  const row = (l, v, cls = '') => html`<dt>${l}</dt><dd class="${cls}">${v}</dd>`;
  return html`<div class="two">
    <section class="card"><h3>Performance</h3><dl class="kv">
      ${row('Net P&L', money(s.net), pnlCls(s.net))}
      ${row('Profit factor', fixed(s.profitFactor))}${row('Expectancy per trade', money(s.expectancy), pnlCls(s.expectancy))}
      ${row('Average R', avgR(s))}${row('Trades with a stop', `${s.withR} of ${s.total}`)}
      ${row('Max drawdown', `${money(-s.maxDD)} (${pct(s.maxDrawdownPct)})`, 'neg')}${row('Average drawdown', money(-s.avgDD))}${row('Recovery factor', fixed(s.recovery))}
    </dl></section>
    <section class="card"><h3>Activity</h3><dl class="kv">
      ${row('Trades', s.total)}${row('Won / even / lost', `${s.wins} / ${s.be} / ${s.losses}`)}${row('Win %', pct(s.winRate))}
      ${row('Trading days', s.days.length)}${row('Up / down days', `${s.winDays} / ${s.lossDays}`)}${row('Day win %', pct(s.dayWinRate))}
      ${row('Average day', money(s.avgDay), pnlCls(s.avgDay))}${row('Average hold', duration(s.avgHold))}
      ${row('Longest win streak', s.maxWinStreak)}${row('Longest loss streak', s.maxLossStreak)}
    </dl></section></div>`;
}

function time(closed) {
  const hours = groupBy(closed, c => Math.floor(c.hour));
  const hourRows = [...hours.entries()].sort((a, b) => a[0] - b[0]).map(([h, l]) => [`${String(h).padStart(2, '0')}:00`, l]);
  const sess = groupBy(closed, c => c.session);
  const days = groupBy(closed, c => c.weekday);
  return html`
    ${groupTable('By session', SESSIONS.filter(x => sess.has(x)).map(x => [x, sess.get(x)]), 'Session', { note: 'Based on entry time. Asia 18:00, London 02:00, NY AM 07:00, Lunch 12:00, NY PM 13:00 (New York time).' })}
    ${groupTable('By hour', hourRows, 'New York hour')}
    ${groupTable('By weekday', [0, 1, 2, 3, 4, 5, 6].filter(d => days.has(d)).map(d => [WEEKDAYS[d], days.get(d)]), 'Weekday')}`;
}

function mistakes(closed) {
  const clean = closed.filter(c => !(c.t.mistakes || []).length);
  const cleanAvg = clean.length ? clean.reduce((a, c) => a + c.net, 0) / clean.length : null;
  const cost = [...groupBy(closed, c => c.t.mistakes || []).entries()].map(([k, l]) => {
    const a = analyze(l);
    return { k, n: a.total, net: a.net, avg: a.expectancy, gap: cleanAvg === null ? null : (cleanAvg - a.expectancy) * a.total };
  }).sort((x, y) => x.net - y.net);
  return html`<section class="card"><h3>What each mistake costs</h3>
    <p class="small muted">"Cost" compares these trades with your trades that had no mistakes.${cleanAvg === null ? ' Needs some mistake-free trades first.' : ''}
      Trades past your daily limit in Settings get "Over daily limit" by themselves.</p>
    ${cost.length ? html`<div class="table-wrap"><table class="tbl">
      <thead><tr><th>Mistake</th><th class="num">Trades</th><th class="num">Net</th><th class="num">Avg</th><th class="num">Cost</th></tr></thead>
      <tbody>${cost.map(c => html`<tr><td><b>${c.k}</b></td><td class="num">${c.n}</td><td class="num ${pnlCls(c.net)}">${money(c.net)}</td><td class="num">${money(c.avg)}</td><td class="num neg">${money(c.gap)}</td></tr>`)}</tbody>
    </table></div>` : html`<p class="muted small">No mistakes tagged yet.</p>`}
  </section>`;
}

// For every button group, how the trades with each button did. This is why the buttons exist.
const setup = closed => GROUPS.map(g => groupTable(g.label, g.buttons.map(b => [b, closed.filter(c => [].concat(c.t[g.key] || []).includes(b))]), 'Button', { chartIt: false }));

export default {
  title: 'Reports',
  render({ tab = 'overview' }) {
    const list = filtered(), s = summary(list), closed = list.filter(c => c.closed);
    const nav = html`<nav class="tabs">${TABS.map(([k, l]) => html`<a href="#/reports/${k}" class="${k === tab ? 'on' : ''}">${l}</a>`)}</nav>`;
    if (!s.total) return html`${filterBar()}${nav}${noTrades()}`;
    const body = { time: () => time(closed), mistakes: () => mistakes(closed), setup: () => setup(closed) }[tab] || (() => overview(s));
    return html`${filterBar()}${nav}<div class="stack">${body()}</div>`;
  },
};
