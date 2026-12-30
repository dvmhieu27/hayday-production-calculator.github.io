// Hay Day Production Calculator – calculations.
//   Per hour / Per run: for every production building, the product with the highest profit per hour / per run,
//                       each building on its own (it may use any amount of ingredients and of other buildings' time).
//   Recommend:          a plan for the whole farm in 2 phases of the player's time away (countdown), the highest profit
//                       per cycle (linear programme, HiGHS); 5 minutes before each bell are kept free.
//   Table:              every product with exact numbers.
// Money rules: every price = max price of a stack of 10 ÷ 10. Ingredients cost their max price (they could be sold instead).
// Wheat and corn count 0 coins in the chain tabs (nobody buys them); diamonds, lobsters, ducks and vouchers count 0.
(function (root) {
'use strict';
const FREE = new Set(['Wheat', 'Corn']);
const DIAMOND = 'Diamonds';
const R1 = v => Math.round(v * 10 + (v >= 0 ? 1e-9 : -1e-9)) / 10;

function makeCalc(G, highs) {
  const I = G.I;
  const val = k => (k in I) && !FREE.has(k) && !I[k].nosell ? I[k].price : 0;        // value of 1 item (chain tabs)
  const cost = k => I[k].ing.reduce((s, [a, q]) => s + q * val(a), 0);                // value of the ingredients of 1 run
  const perRunProfit = k => I[k].y * val(k) - cost(k);                                 // coins per run
  const perHourProfit = k => I[k].t > 0 ? perRunProfit(k) * 60 / I[k].t : null;       // coins per hour, 1 building
  const hasDia = k => I[k].ing.some(([a]) => a === DIAMOND);
  const okAt = (k, L) => I[k].level <= L && I[k].ing.every(([a]) => !(a in I) || I[a].level <= L);
  const ingl = k => I[k].ing.map(([a, q]) => ({ k: a, q }));

  // ---------- Per hour / Per run ----------
  function best(L, f) {
    const units = Object.keys(G.PB).filter(b => G.PB[b] <= L && !(G.SRC[b] && G.SRC[b].nosell) && G.count(b, L) > 0);
    const cards = [];
    const pick = (unit, cands, count) => {
      cands = cands.filter(k => f(k) !== null); if (!cands.length) return;
      const top = Math.max(...cands.map(f)), eq = v => Math.abs(v - top) < 1e-9;
      const tie = cands.filter(k => eq(f(k))).sort((a, b) => I[a].t - I[b].t || (a < b ? -1 : 1));
      const card = { u: unit, c: count, v: top, ps: tie.map(k => ({ k, v: f(k), t: I[k].t, y: I[k].y, dia: hasDia(k), ing: ingl(k) })) };
      if (tie.every(hasDia)) { const nd = cands.filter(k => !hasDia(k));
        if (nd.length) { const b2 = Math.max(...nd.map(f)); card.nd = nd.filter(k => Math.abs(f(k) - b2) < 1e-9).map(k => ({ k, v: f(k), t: I[k].t, y: I[k].y, ing: ingl(k) })); } }
      cards.push(card);
    };
    pick('Field', Object.keys(I).filter(k => I[k].kind === 'crop' && okAt(k, L)), G.fields(L));
    for (const b of units) pick(b, Object.keys(I).filter(k => I[k].src === b && okAt(k, L)), G.count(b, L));
    return cards.sort((a, b) => b.v - a.v || (G.PB[a.u] || 0) - (G.PB[b.u] || 0));
  }
  const perHour = L => best(L, perHourProfit);
  const perRun = L => best(L, perRunProfit);

  function lpText(vars, rows, obj) {
    const f = q => { let s = (+q).toPrecision(15); if (s.includes('e')) return s; s = s.replace(/\.?0+$/, ''); return s === '-0' ? '0' : s; };
    const term = a => Object.entries(a).filter(([, q]) => q).map(([i, q]) => (q < 0 ? ' - ' : ' + ') + f(Math.abs(q)) + ' x' + i).join('');
    let s = 'Maximize\n obj:' + (term(obj) || ' 0 x0') + '\nSubject To\n';
    rows.forEach((r, j) => { const t = term(r.a); if (t) s += ` r${j}:${t} ${r.s} ${f(r.b)}\n`; });
    s += 'Bounds\n'; vars.forEach((v, i) => { s += v.ub < Infinity ? ` 0 <= x${i} <= ${f(v.ub)}\n` : ` x${i} >= 0\n`; });
    return s + 'End\n';
  }
  // ---------- 2 phases on a countdown ----------
  // T = time away (minutes), b = minutes left free before the bell, P = T − b.
  // Chain products (they need something made with the real capacity of a building, a field or an animal):
  //   only products of at most P minutes, run inside a phase; each building has P minutes per phase,
  //   each field gives 1 harvest per phase, each animal makes 1 product per phase (nobody replants or feeds while away).
  // Products on their own (every ingredient is wheat, corn, fruit, or a good from the mine, fishing and so on):
  //   not tied to the phases, any length, the building can queue them whenever it is free.
  // Steady state: intermediates are kept in stock, so made ≥ used over the whole cycle (2 phases); what is left is sold.
  // Wheat and corn come from the newspaper: free and not limited. Fruit trees are not limited (minimum number shown).
  // Profit of the cycle = Σ runs × profit per run (step 1: buildings as busy as possible; step 2: highest profit).
  function twoPhase(L, T, b) {
    const P = T - b, F = G.fields(L), out = { T, b, P };
    if (P <= 0) return Object.assign(out, { bad: true });
    const isRawFree = a => !(a in I) || FREE.has(a) || I[a].kind === 'tree' || I[a].kind === 'other';
    const usable = a => !(a in I) || I[a].level <= L;
    const chain = k => I[k].ing.some(([a]) => a !== k && !isRawFree(a));
    const V = [];
    for (const k in I) { const it = I[k]; if (!okAt(k, L) || it.t <= 0) continue;
      if (it.kind === 'crop') { if (!FREE.has(k) && F > 0 && it.t <= P) V.push({ k, u: 'Field', kind: 'crop', ph: true }); }
      else if (it.kind === 'animal') { if (G.animals(it.src, L) > 0 && it.t <= P) V.push({ k, u: it.src, kind: 'animal', ph: true }); }
      else if (it.kind === 'building' && !it.nosell && G.count(it.src, L) > 0) { const c = chain(k); if (!c || it.t <= P) V.push({ k, u: it.src, kind: 'building', ph: c }); } }
    // drop products whose ingredients cannot be had at this level
    let live = V; for (;;) { const made = new Set(live.map(v => v.k));
      const ok = live.filter(v => I[v.k].ing.every(([a]) => usable(a) && (isRawFree(a) || made.has(a))));
      if (ok.length === live.length) break; live = ok; }
    const made = new Set(live.map(v => v.k));
    const rows = [], idx = {}; live.forEach((v, i) => idx[v.k] = i);
    const byU = {}; live.forEach((v, i) => (byU[v.u] = byU[v.u] || []).push(i));
    for (const u in byU) { const ids = byU[u], kind = live[ids[0]].kind;
      if (kind === 'crop') rows.push({ a: Object.fromEntries(ids.map(i => [i, 1])), s: '<=', b: 2 * F, tag: 'u:Field' });
      else if (kind === 'animal') rows.push({ a: Object.fromEntries(ids.map(i => [i, 1])), s: '<=', b: 2 * G.animals(u, L), tag: 'u:' + u });
      else { const n = G.count(u, L);
        rows.push({ a: Object.fromEntries(ids.map(i => [i, I[live[i].k].t])), s: '<=', b: 2 * n * T, tag: 'u:' + u });
        const ch = ids.filter(i => live[i].ph); if (ch.length) rows.push({ a: Object.fromEntries(ch.map(i => [i, I[live[i].k].t])), s: '<=', b: 2 * n * P, tag: 'p:' + u }); } }
    const bal = {}; for (const k of made) bal[k] = {};
    live.forEach((v, i) => { const it = I[v.k]; bal[v.k][i] = (bal[v.k][i] || 0) + it.y;
      for (const [a, q] of it.ing) if (bal[a]) bal[a][i] = (bal[a][i] || 0) - q; });
    for (const k in bal) rows.push({ a: bal[k], s: '>=', b: 0, tag: 'b:' + k });
    const busy = {}; live.forEach((v, i) => { if (v.kind === 'building') busy[i] = I[v.k].t; });
    const r1 = highs.solve(lpText(live, rows, busy), { presolve: 'on' }); if (r1.Status !== 'Optimal') throw new Error('LP ' + r1.Status);
    const full = [];
    rows.forEach((r, j) => { const R = (r1.Rows || []).find(x => x.Name === 'r' + j); if (!R || !/^[up]:/.test(r.tag)) return;
      const u = r.tag.slice(2), kind = G.SRC[u] && G.SRC[u].kind; if (r.tag[0] === 'p' || kind === 'building') { const n = G.count(u, L), own = 1;   // a minute of its own time is worth 1 minute
        if (Math.abs(R.Dual || 0) > own + 1e-6 && !full.includes(u)) full.push(u); } else if (Math.abs(R.Dual || 0) > 1e-9 && !full.includes(u)) full.push(u); });
    rows.push({ a: busy, s: '>=', b: r1.ObjectiveValue * (1 - 1e-9) - 1e-6, tag: 'busy' });
    const obj = {}; live.forEach((v, i) => obj[i] = perRunProfit(v.k));
    const res = highs.solve(lpText(live, rows, obj), { presolve: 'on' }); if (res.Status !== 'Optimal') throw new Error('LP ' + res.Status);
    const R = live.map((v, i) => { const c = res.Columns['x' + i]; return c ? Math.max(0, c.Primal) : 0; });
    // made and used per cycle
    const prod = {}, use = {}; live.forEach((v, i) => { if (R[i] <= 1e-9) return; const it = I[v.k];
      prod[v.k] = (prod[v.k] || 0) + R[i] * it.y; for (const [a, q] of it.ing) if (a !== v.k || it.kind !== 'crop') use[a] = (use[a] || 0) + R[i] * q; });
    for (const v of live) if (v.kind === 'crop' && prod[v.k]) use[v.k] = (use[v.k] || 0) + R[idx[v.k]];   // the seed
    const srcOf = a => !(a in I) ? null : made.has(a) && prod[a] ? I[a].src : I[a].src;
    const ingOf = k => I[k].ing.filter(([a]) => !(I[k].kind === 'crop' && a === k)).map(([a, q]) => ({ k: a, q, from: (a in I) ? I[a].src : null, free: FREE.has(a) }));
    const item = (k, runs) => ({ k, runs, v: perRunProfit(k), t: I[k].t, y: I[k].y, dia: hasDia(k), ing: ingOf(k),
      used: use[k] || 0, made: prod[k] || 0, sold: prod[k] ? Math.max(0, 1 - (use[k] || 0) / prod[k]) : 0 });
    // split each unit's chain work into the 2 phases: supplies first (phase 1), goods for sale after (phase 2)
    const phases = [{ units: [], profit: 0 }, { units: [], profit: 0 }], solo = { units: [], profit: 0 };
    const units = {}; live.forEach((v, i) => { if (R[i] > 1e-7) (units[v.u] = units[v.u] || []).push(i); });
    for (const u in units) {
      const ids = units[u], kind = live[ids[0]].kind;
      const cnt = kind === 'crop' ? F : kind === 'animal' ? G.animals(u, L) : G.count(u, L);
      const cap = kind === 'building' ? cnt * P : cnt;                    // per phase: minutes, fields or animals
      const w = i => kind === 'building' ? I[live[i].k].t : 1;
      const ph = ids.filter(i => live[i].ph), so = ids.filter(i => !live[i].ph);
      const supplyFirst = ph.sort((a, b_) => ((use[live[b_].k] || 0) > 1e-9) - ((use[live[a].k] || 0) > 1e-9) || I[live[b_].k].t - I[live[a].k].t);
      const p1 = [], p2 = []; let left = cap;
      for (const i of supplyFirst) { const need = R[i] * w(i), a = Math.min(need, Math.max(0, left)); left -= a;
        if (a > 1e-7) p1.push(item(live[i].k, a / w(i))); if (need - a > 1e-7) p2.push(item(live[i].k, (need - a) / w(i))); }
      const used1 = cap - Math.max(0, left), used2 = p2.reduce((s, x) => s + x.runs * (kind === 'building' ? x.t : 1), 0);
      if (p1.length) phases[0].units.push({ u, kind, cnt, cap, busy: used1 / cap, items: p1 });
      if (p2.length) phases[1].units.push({ u, kind, cnt, cap, busy: used2 / cap, items: p2 });
      if (so.length) solo.units.push({ u, kind, cnt, busy: so.reduce((s, i) => s + R[i] * I[live[i].k].t, 0) / (2 * cnt * T), items: so.map(i => item(live[i].k, R[i])) });
    }
    const sumP = us => us.reduce((s, x) => s + x.items.reduce((t, y) => t + y.runs * y.v, 0), 0);
    for (const p of phases) { p.profit = sumP(p.units); p.units.sort((a, b_) => (a.kind === 'building') - (b_.kind === 'building') || (G.PB[a.u] || 0) - (G.PB[b_.u] || 0)); }
    solo.profit = sumP(solo.units); solo.units.sort((a, b_) => (G.PB[a.u] || 0) - (G.PB[b_.u] || 0));
    // fruit trees: one harvest when ripe at a check-in, i.e. every ceil(ripening ÷ T) phases
    const trees = [], other = [];
    for (const a in use) { if (!(a in I)) continue; const it = I[a];
      if (it.kind === 'tree') { const every = Math.max(1, Math.ceil(it.t / T - 1e-9)); trees.push({ k: a, u: it.src, n: Math.ceil(use[a] / (2 * it.y / every) - 1e-9), every }); }
      else if (it.kind === 'other') other.push({ k: a, u: it.src }); }
    // buildings that cannot be kept busy
    const idle = [];
    for (const u of Object.keys(G.PB).filter(x => G.PB[x] <= L && G.count(x, L) > 0)) {
      const ids = live.map((v, i) => i).filter(i => live[i].u === u), n = G.count(u, L);
      const hasSolo = ids.some(i => !live[i].ph), cap = 2 * n * (hasSolo ? T : P);
      const t = ids.reduce((s, i) => s + R[i] * I[live[i].k].t, 0);
      if (cap - t > 1e-3 * cap) idle.push({ u, free: 1 - t / cap, cnt: n, nosell: !!(G.SRC[u] && G.SRC[u].nosell), none: !ids.length }); }
    return Object.assign(out, { total: phases[0].profit + phases[1].profit + solo.profit, phases, solo, trees: trees.sort((a, b_) => b_.n - a.n), other, idle, full, fields: F });
  }

  // ---------- Table: exact numbers (wheat and corn at their real price here) ----------
  function tableRows() {
    const rp = k => (k in I) && !I[k].nosell ? I[k].price : 0;
    const rows = [];
    for (const k in I) { const it = I[k];
      const iv = it.ing.reduce((s, [a, q]) => s + q * rp(a), 0), xl = it.y * rp(k) - iv;
      rows.push({ k, u: it.src, lv: it.level, t: it.t || null, p: it.p1, y: it.y, ing: it.ing.map(([a, q]) => ({ k: a, q })),
        iv: R1(iv), xl: R1(xl), xh: it.t > 0 ? R1(xl * 60 / it.t) : null }); }
    return rows;
  }
  return { perHour, perRun, twoPhase, table: tableRows, perRunProfit, perHourProfit, val };
}
const API = { makeCalc, FREE, DIAMOND };
if (typeof module !== 'undefined') module.exports = API; else root.HDCalc = API;
})(typeof window !== 'undefined' ? window : globalThis);
