import { html, today, longDate, addDays, debounce, fixed } from '../util.js';
import * as store from '../store.js';
import { chart, area } from '../charts.js';
import { allComputed, summary, tradesTable, fmtV, metric, sumMetric, pnlCls, empty } from '../ui.js';

const hasNotes = d => d && (d.plan || d.review);
const snippet = t => (t && t.length > 90 ? t.slice(0, 90) + '…' : t);

export const list = {
  title: 'Daily journal',
  render() {
    const s = summary(allComputed());
    const byDay = new Map(s.days.map(d => [d.date, d]));
    const notes = store.list('days').filter(hasNotes);
    const dates = [...new Set([...byDay.keys(), ...notes.map(n => n.id)])].sort().reverse();
    return html`
      <div class="row"><a class="btn primary" href="#/journal/${today()}">Open today</a></div>
      ${!dates.length && empty('Your journal is empty', 'Write a plan before the session and a review after it. Days with entries get a mark on the calendar.')}
      <div class="stack">${dates.map(date => {
        const d = byDay.get(date), n = store.get('days', date);
        return html`<a class="card day-row" href="#/journal/${date}">
          <div><b>${longDate(date)}</b>
            <div class="muted small">${snippet(n?.review || n?.plan) || 'No notes yet'}</div></div>
          ${d ? html`<div class="right"><b class="${pnlCls(d.net)}">${fmtV(sumMetric(d.list))}</b>
            <div class="muted small">${d.trades} trade${d.trades === 1 ? '' : 's'} · ${(d.wins / d.trades * 100).toFixed(0)}% won</div></div>` : ''}
        </a>`;
      })}</div>`;
  },
};

export const day = {
  title: 'Daily journal',
  render({ date }) {
    const all = allComputed().filter(c => c.closed && c.date === date);
    const s = summary(all);
    const n = store.get('days', date);
    let cum = 0;
    const curve = s.trades.map(c => { cum += metric(c) ?? 0; return { label: c.exitTime.slice(11, 16), value: cum, tip: fmtV(cum) }; });
    return html`
      <div class="day-nav card">
        <a class="btn icon" href="#/journal/${addDays(date, -1)}" aria-label="Previous day">‹</a>
        <b>${longDate(date)}</b>
        <a class="btn icon" href="#/journal/${addDays(date, 1)}" aria-label="Next day">›</a>
      </div>
      ${s.total > 0 && html`
      <div class="mini-stats">
        <div class="card"><span class="muted small">Net P&L</span><b class="${pnlCls(s.net)}">${fmtV(sumMetric(s.trades))}</b></div>
        <div class="card"><span class="muted small">Trades</span><b>${s.total}</b></div>
        <div class="card"><span class="muted small">Win %</span><b>${s.winRate.toFixed(0)}%</b></div>
        <div class="card"><span class="muted small">Profit factor</span><b>${fixed(s.profitFactor)}</b></div>
      </div>`}
      <div class="journal-grid">
        <section class="card">
          <h3>Morning plan</h3>
          <textarea data-day="plan" rows="9" placeholder="Bias, key levels, news, what you will and won't trade today.">${n?.plan || ''}</textarea>
        </section>
        <section class="card">
          <h3>End of day review</h3>
          <textarea data-day="review" rows="9" placeholder="Did you follow the plan? What did you learn? What changes tomorrow?">${n?.review || ''}</textarea>
        </section>
      </div>
      ${s.total > 0 && html`
      <section class="card"><h3>Intraday P&L</h3>${chart(190, area(curve, v => fmtV(v, true)))}</section>
      <section class="card"><h3>Trades</h3>${tradesTable(all, { showDate: false })}</section>`}
      <p class="small muted" id="saved"></p>`;
  },
  mount(root, { date }) {
    const persist = debounce(() => {
      const n = store.get('days', date) || { id: date };
      root.querySelectorAll('[data-day]').forEach(el => { n[el.dataset.day] = el.value; });
      store.save('days', n);
      root.querySelector('#saved').textContent = 'Saved';
    }, 500);
    root.querySelectorAll('[data-day]').forEach(el => el.addEventListener('input', persist));
  },
};
