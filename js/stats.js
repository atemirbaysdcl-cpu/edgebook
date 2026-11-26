// All trading maths lives here. No DOM and no storage, so it can be tested on its own.
import { NY, dateIn, hourIn, weekdayOf } from './util.js';

export const INSTRUMENTS = {
  NQ: { pv: 20, tick: 0.25 }, MNQ: { pv: 2, tick: 0.25 },
  ES: { pv: 50, tick: 0.25 }, MES: { pv: 5, tick: 0.25 },
  YM: { pv: 5, tick: 1 }, MYM: { pv: 0.5, tick: 1 },
  RTY: { pv: 50, tick: 0.1 }, M2K: { pv: 5, tick: 0.1 },
  CL: { pv: 1000, tick: 0.01 }, MCL: { pv: 100, tick: 0.01 },
  GC: { pv: 100, tick: 0.1 }, MGC: { pv: 10, tick: 0.1 },
};

// "CME_MINI:NQ1!", "NQZ2026" and "NQ" all mean NQ.
export function rootSymbol(symbol) {
  let s = String(symbol || '').toUpperCase().trim().split(':').pop().replace(/\d!$/, '');
  const m = s.match(/^([A-Z0-9]+?)[FGHJKMNQUVXZ]\d{1,4}$/);
  if (m && INSTRUMENTS[m[1]]) s = m[1];
  return s;
}
export const specOf = symbol => INSTRUMENTS[rootSymbol(symbol)] || { pv: 1, tick: 0.01 };

export const SESSIONS = ['Asia', 'London', 'NY AM', 'NY Lunch', 'NY PM'];
export function sessionOf(nyHour) {
  if (nyHour >= 18 || nyHour < 2) return 'Asia';
  if (nyHour < 7) return 'London';
  if (nyHour < 12) return 'NY AM';
  if (nyHour < 13) return 'NY Lunch';
  return 'NY PM';
}

const EPS = 1e-9;

export function computeTrade(t) {
  const fills = (t.executions || [])
    .filter(e => e && e.qty > 0 && Number.isFinite(e.price) && e.time)
    .sort((a, b) => a.time.localeCompare(b.time));
  const spec = specOf(t.symbol);
  const base = { id: t.id, t, symbol: rootSymbol(t.symbol), spec, valid: false, closed: false };
  if (!fills.length) return base;

  const dir = fills[0].action === 'buy' ? 1 : -1;
  let entryQty = 0, entryVal = 0, exitQty = 0, exitVal = 0, pos = 0, flipped = false;
  for (const f of fills) {
    if ((f.action === 'buy' ? 1 : -1) === dir) { entryQty += f.qty; entryVal += f.qty * f.price; pos += f.qty; }
    else { exitQty += f.qty; exitVal += f.qty * f.price; pos -= f.qty; }
    if (pos < -EPS) flipped = true;
  }
  const closed = !flipped && Math.abs(pos) < EPS && exitQty > 0;
  const avgEntry = entryVal / entryQty;
  const avgExit = exitQty ? exitVal / exitQty : null;
  const points = exitQty ? (avgExit - avgEntry) * dir : 0;
  const net = points * Math.min(exitQty, entryQty) * spec.pv;

  // Stop and target are typed in points; the prices follow from the entry.
  const stopPts = t.stopPts > 0 ? t.stopPts : null, targetPts = t.targetPts > 0 ? t.targetPts : null;
  const risk = stopPts ? stopPts * entryQty * spec.pv : null;
  const entryTime = fills[0].time;
  const exitTime = closed ? fills[fills.length - 1].time : null;
  const hour = hourIn(entryTime, NY);
  const date = dateIn(exitTime || entryTime, NY);

  return {
    ...base, valid: !flipped, flipped, closed, dir, side: dir > 0 ? 'long' : 'short',
    qty: entryQty, avgEntry, avgExit, points, net, stopPts, targetPts,
    stop: stopPts && avgEntry - dir * stopPts, target: targetPts && avgEntry + dir * targetPts, risk, r: risk ? net / risk : null,
    plannedRR: stopPts && targetPts ? targetPts / stopPts : null,
    entryTime, exitTime, hour, date, weekday: weekdayOf(date), session: sessionOf(hour),
    duration: closed ? (Date.parse(exitTime) - Date.parse(entryTime)) / 1000 : null,
    outcome: !closed ? 'open' : Math.abs(net) < EPS ? 'be' : net > 0 ? 'win' : 'loss',
  };
}

function piecewise(x, table) {
  if (x <= table[0][0]) return table[0][1];
  for (let i = 1; i < table.length; i++) {
    if (x <= table[i][0]) {
      const [x0, y0] = table[i - 1], [x1, y1] = table[i];
      return y0 + (y1 - y0) * (x - x0) / (x1 - x0);
    }
  }
  return table[table.length - 1][1];
}

// TradeZella publishes the six weights but not how each stat becomes points.
// These curves are ours. Weights: 25 / 20 / 20 / 15 / 10 / 10.
const CURVES = {
  profitFactor: [[0, 0], [1, 40], [1.5, 70], [2, 85], [3, 100]],
  winLoss: [[0, 0], [1, 40], [1.5, 60], [2, 80], [3, 100]],
  winRate: [[0, 0], [30, 30], [40, 50], [50, 70], [60, 85], [70, 100]],
  maxDrawdownPct: [[0, 100], [2, 85], [5, 60], [10, 30], [20, 0]],
  recovery: [[0, 0], [1, 40], [2, 65], [3, 80], [5, 100]],
};

export function traderScore(s) {
  if (!s.total) return null;
  const pf = s.profitFactor === Infinity ? 100 : piecewise(s.profitFactor, CURVES.profitFactor);
  const wl = s.winLoss === Infinity ? 100 : piecewise(s.winLoss || 0, CURVES.winLoss);
  const rec = s.recovery === Infinity ? 100 : piecewise(s.recovery || 0, CURVES.recovery);
  const parts = [
    { key: 'profitFactor', label: 'Profit factor', weight: 25, pts: pf },
    { key: 'winLoss', label: 'Avg win/loss', weight: 20, pts: wl },
    { key: 'maxDrawdown', label: 'Max drawdown', weight: 20, pts: piecewise(s.maxDrawdownPct, CURVES.maxDrawdownPct) },
    { key: 'winRate', label: 'Win %', weight: 15, pts: piecewise(s.winRate, CURVES.winRate) },
    { key: 'recovery', label: 'Recovery factor', weight: 10, pts: rec },
    { key: 'consistency', label: 'Consistency', weight: 10, pts: s.consistency },
  ];
  const total = parts.reduce((a, p) => a + p.pts * p.weight / 100, 0);
  return { total, parts, weakest: parts.reduce((a, b) => (b.pts < a.pts ? b : a)) };
}

export function analyze(list, { startBalance = 0 } = {}) {
  const trades = list.filter(c => c.closed).sort((a, b) => a.exitTime.localeCompare(b.exitTime));
  const wins = trades.filter(c => c.outcome === 'win');
  const losses = trades.filter(c => c.outcome === 'loss');
  const be = trades.filter(c => c.outcome === 'be');
  const sum = (a, f) => a.reduce((x, c) => x + f(c), 0);

  const grossWin = sum(wins, c => c.net), grossLoss = Math.abs(sum(losses, c => c.net));
  const net = sum(trades, c => c.net), total = trades.length;
  const avgWin = wins.length ? grossWin / wins.length : 0;
  const avgLoss = losses.length ? grossLoss / losses.length : 0;

  const dayMap = new Map();
  for (const c of trades) {
    if (!dayMap.has(c.date)) dayMap.set(c.date, { date: c.date, net: 0, trades: 0, wins: 0, losses: 0, list: [] });
    const d = dayMap.get(c.date);
    d.net += c.net; d.trades++; d.list.push(c);
    if (c.outcome === 'win') d.wins++; else if (c.outcome === 'loss') d.losses++;
  }
  const days = [...dayMap.values()].sort((a, b) => a.date.localeCompare(b.date));
  const winDays = days.filter(d => d.net > 0), lossDays = days.filter(d => d.net < 0);

  // Equity and drawdown, trade by trade.
  let cum = 0, peak = 0, maxDD = 0, episode = 0;
  const episodes = [];
  const equity = trades.map(c => {
    cum += c.net;
    if (cum >= peak) { if (episode > 0) episodes.push(episode); episode = 0; peak = cum; }
    else { episode = Math.max(episode, peak - cum); maxDD = Math.max(maxDD, episode); }
    return { time: c.exitTime, date: c.date, cum, dd: cum - peak };
  });
  if (episode > 0) episodes.push(episode);

  // Streaks ignore breakeven trades.
  let run = 0, maxW = 0, maxL = 0;
  for (const c of trades) {
    if (c.outcome === 'be') continue;
    if (c.outcome === 'win') { run = run > 0 ? run + 1 : 1; maxW = Math.max(maxW, run); }
    else { run = run < 0 ? run - 1 : -1; maxL = Math.max(maxL, -run); }
  }

  // Consistency: 100 minus the share of winning-day profit that came from the best day.
  const winDayTotal = sum(winDays, d => d.net);
  const bestDay = winDays.length ? Math.max(...winDays.map(d => d.net)) : 0;
  const consistency = winDayTotal > 0 ? 100 - bestDay / winDayTotal * 100 : 0;

  const withR = trades.filter(c => c.r !== null);
  const s = {
    trades, total, net, wins: wins.length, losses: losses.length, be: be.length,
    grossWin, grossLoss,
    winRate: total ? wins.length / total * 100 : 0,
    profitFactor: grossLoss ? grossWin / grossLoss : grossWin ? Infinity : 0,
    avgWin, avgLoss, winLoss: avgLoss ? avgWin / avgLoss : avgWin ? Infinity : 0,
    expectancy: total ? net / total : 0,
    best: total ? Math.max(...trades.map(c => c.net)) : 0,
    worst: total ? Math.min(...trades.map(c => c.net)) : 0,
    days, winDays: winDays.length, lossDays: lossDays.length,
    dayWinRate: days.length ? winDays.length / days.length * 100 : 0,
    avgDay: days.length ? net / days.length : 0,
    equity, maxDD, avgDD: episodes.length ? sum(episodes, e => e) / episodes.length : 0,
    maxDrawdownPct: startBalance > 0 ? maxDD / startBalance * 100 : (grossWin ? maxDD / grossWin * 100 : 0),
    recovery: maxDD ? net / maxDD : net > 0 ? Infinity : 0,
    consistency, maxWinStreak: maxW, maxLossStreak: maxL,
    avgHold: total ? sum(trades, c => c.duration) / total : null,
    avgR: withR.length ? sum(withR, c => c.r) / withR.length : null, withR: withR.length,
    startBalance,
  };
  s.score = traderScore(s);
  return s;
}

export const groupBy = (list, keyFn) => {
  const m = new Map();
  for (const c of list) for (const k of [].concat(keyFn(c))) {
    if (k === null || k === undefined || k === '') continue;
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(c);
  }
  return m;
};

// ---- Evan's model: the buttons on the add-trade form ----
// One list drives the form, the trade page and Reports > By setup. any: several buttons can be on.
const CONT = 'Continuation (PXH/PXL)', IFVG = 'PD array disrespect (iFVG)', REB = 'Rebalance + displacement';
export const GROUPS = [
  { key: 'setup', label: 'Setup', buttons: ['Reversal', CONT] },
  { key: 'rebalanced', label: 'Rebalanced into PXH/PXL?', buttons: ['Yes', 'No'], when: t => t.setup === CONT },
  { key: 'macro', label: 'Macro', buttons: ['9:40', '10:40', '11:40', '12:40', '1:40', 'Outside macro'] },
  { key: 'manip', label: 'Manipulation', buttons: ['Turtle soup', 'Liquidity sweep', 'None'] },
  { key: 'multi', label: 'Manipulated multiple times?', buttons: ['Yes', 'No'] },
  { key: 'smt', label: 'SMT', buttons: ['Yes', 'No'] },
  { key: 'entry', label: 'Entry', buttons: [IFVG, REB, 'Displacement only'] },
  { key: 'stopAt', label: 'Stop', pts: 'stopPts', buttons: ['Beyond manipulation', 'Beyond displacement candle', 'Beyond rebalance'] },
  { key: 'targetType', label: 'Target', pts: 'targetPts', buttons: ['First draw', '30–50 pts', '1:1', 'Std dev'] },
  { key: 'draw', label: 'Draw', buttons: ['Internal', 'External'] },
  { key: 'confluences', label: 'Extra confluences', any: true, buttons: ['Opening times aligned', 'Premium/discount aligned', 'Order block', 'Rejection block', 'Invalidation level', 'HTF narrative aligned', 'News day'] },
  { key: 'management', label: 'Management', any: true, buttons: ['Held to target', 'Breakeven', 'Trailed', 'Closed on opposing SMT'] },
];

// Evan's grading. '' means a button the grade needs is still blank.
export function grade(t) {
  const { setup, macro, manip, entry } = t;
  const rev = setup === 'Reversal', none = manip === 'None', fvg = entry === IFVG;
  const multi = t.multi || (none ? 'No' : ''); // with no manipulation it can't have happened twice
  if (rev && macro === '9:40' && manip === 'Turtle soup' && t.smt === 'Yes' && fvg && multi === 'No') return 'A+';
  if (macro === 'Outside macro' || entry === 'Displacement only' || (rev && none && fvg)) return 'Not valid';
  if (!setup || !macro || !manip || !entry) return '';
  // Reversal: price taking the same side again and again wants to continue, so that weakens it.
  if (rev) return !multi ? '' : !none && multi === 'No' ? 'Valid' : 'Semi-valid';
  // Continuation: multiple manipulations don't count against it. An iFVG alone needs the rebalance.
  if (entry === REB || !none) return 'Valid';
  return { Yes: 'Valid', No: 'Not valid' }[t.rebalanced] || '';
}
