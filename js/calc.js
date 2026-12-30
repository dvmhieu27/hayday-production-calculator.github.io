// Hay Day Production Calculator – calculations.
//   Per hour / Per run: for every production building, the product with the highest profit per hour / per run,
//                       each building on its own (it may use any amount of ingredients and of other buildings' time).
//   Recommend:          one production line for the whole farm, every building, field and animal working all the time,
//                       chosen so that the line's total profit per run is the highest possible (linear programme, HiGHS).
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

  // ---------- Recommend: the production line ----------
  // Variables: z_k = number of buildings (or fields, or animals) busy with product k, on average (0 … count).
  // A building busy with k makes z_k / t_k runs per minute. Every run earns its profit per run (ingredients at max price,
  // so an ingredient made inside the line is paid to the building that made it).
  // Line profit per run = Σ z_k × profit per run of k = for every building, field and animal: profit per run of what it makes,
  // weighted by the share of its time spent on it.
  // Every building, field and animal works all the time: first the line is made as busy as the level allows (step 1),
  // then, keeping that, the profit per run is maximised (step 2).
  // Limits: each building's count, the number of fields, the number of animals (game data for the level); everything an
  // in-line product needs must be made in the line (made ≥ used). Fruit trees are not limited: the minimum number is reported.
  // Goods of the mine, fishing, lobster pool, duck salon, mussels, beehives and squirrels are not modelled (taken at max price).
  function lpText(vars, rows, obj) {
    const f = q => { let s = (+q).toPrecision(15); if (s.includes('e')) return s; s = s.replace(/\.?0+$/, ''); return s === '-0' ? '0' : s; };
    const term = a => Object.entries(a).filter(([, q]) => q).map(([i, q]) => (q < 0 ? ' - ' : ' + ') + f(Math.abs(q)) + ' x' + i).join('');
    let s = 'Maximize\n obj:' + (term(obj) || ' 0 x0') + '\nSubject To\n';
    rows.forEach((r, j) => { const t = term(r.a); if (t) s += ` r${j}:${t} ${r.s} ${f(r.b)}\n`; });
    s += 'Bounds\n'; vars.forEach((v, i) => { s += v.ub < Infinity ? ` 0 <= x${i} <= ${f(v.ub)}\n` : ` x${i} >= 0\n`; });
    return s + 'End\n';
  }
  function solveLine(L, noDia) {
    const fields = G.fields(L);
    const made = new Set();               // products made in the line at this level
    const vars = [];
    for (const k in I) {
      const it = I[k]; if (!okAt(k, L) || it.t <= 0) continue;
      if (noDia && hasDia(k)) continue;
      if (it.kind === 'crop' && fields > 0) vars.push({ k, unit: 'Field', ub: Infinity });
      else if (it.kind === 'animal' && G.animals(it.src, L) > 0) vars.push({ k, unit: it.src, ub: Infinity });
      else if (it.kind === 'building' && !it.nosell && G.count(it.src, L) > 0) vars.push({ k, unit: it.src, ub: Infinity });
      else continue;
      made.add(k);
    }
    // an ingredient must be made in the line, or come from a tree or another source that is unlocked
    const avail = a => !(a in I) || made.has(a) || ((I[a].kind === 'tree' || I[a].kind === 'other') && I[a].level <= L);
    let changed = true, live = vars.slice();
    while (changed) { changed = false; const ok = live.filter(v => I[v.k].ing.every(([a]) => avail(a)));
      if (ok.length !== live.length) { live = ok; made.clear(); for (const v of live) made.add(v.k); changed = true; } }
    const V = live, idx = {}; V.forEach((v, i) => idx[v.k] = i);
    const rows = [], obj = {};
    const units = {}; V.forEach((v, i) => (units[v.unit] = units[v.unit] || []).push(i));
    for (const u in units) { const a = Object.fromEntries(units[u].map(i => [i, 1])), kind = I[V[units[u][0]].k].kind;
      rows.push({ a, s: '<=', b: u === 'Field' ? fields : kind === 'animal' ? G.animals(u, L) : G.count(u, L), tag: 'u:' + u }); }
    // made >= used, for every product of the line (per minute ×1000 for scale)
    const bal = {}; for (const k of made) bal[k] = {};
    V.forEach((v, i) => { const it = I[v.k];
      bal[v.k][i] = (bal[v.k][i] || 0) + 1000 * it.y / it.t;
      for (const [a, q] of it.ing) if (bal[a]) bal[a][i] = (bal[a][i] || 0) - 1000 * q / it.t; });
    for (const k in bal) rows.push({ a: bal[k], s: '>=', b: 0, tag: 'b:' + k });
    // step 1 – production buildings never idle: as many building-hours as the level allows (each building counts 1)
    const busyObj = {}; V.forEach((v, i) => { if (I[v.k].kind === 'building') busyObj[i] = 1; });
    const r1 = highs.solve(lpText(V, rows, busyObj), { presolve: 'on' });
    if (r1.Status !== 'Optimal') throw new Error('LP ' + r1.Status);
    // what stops the buildings from running all the time: the capacities that are full in step 1
    const full = [];
    // (a building's own row is worth 1 – itself; above 1 it also holds other buildings back; fields and animals above 0)
    rows.forEach((r, j) => { const R = (r1.Rows || []).find(x => x.Name === 'r' + j); if (!R || !r.tag.startsWith('u:')) return;
      const u = r.tag.slice(2), own = G.SRC[u] && G.SRC[u].kind === 'building' ? 1 : 0;
      if (Math.abs(R.Dual || 0) > own + 1e-6) full.push(u); });
    rows.push({ a: busyObj, s: '>=', b: r1.ObjectiveValue * (1 - 1e-9) - 1e-7, tag: 'busy' });
    // step 2 – with that much work, the highest profit per run of the whole line
    V.forEach((v, i) => { obj[i] = perRunProfit(v.k); });
    const res = highs.solve(lpText(V, rows, obj), { presolve: 'on' });
    if (res.Status !== 'Optimal') throw new Error('LP ' + res.Status);
    const z = V.map((v, i) => { const c = res.Columns['x' + i]; return c ? Math.max(0, c.Primal) : 0; });
    const rc = V.map((v, i) => { const c = res.Columns['x' + i]; return c ? (c.Dual || 0) : 0; });
    return { V, z, rc, fields, full };
  }
  function recommend(L) {
    const S = solveLine(L, false);
    const out = view(L, S);
    if (out.nodes.some(n => n.dia)) {         // the same line without any product that needs diamonds
      const S2 = solveLine(L, true), o2 = view(L, S2);
      const diaUnits = new Set(out.nodes.filter(n => n.dia).map(n => n.u));
      out.nodia = { total: o2.total, nodes: o2.nodes.filter(n => diaUnits.has(n.u)) };
    }
    return out;
  }
  function view(L, { V, z, rc, full }) {
    const E = 1e-7;
    const rate = {}, use = {};
    V.forEach((v, i) => { if (z[i] <= E) return; const it = I[v.k], r = z[i] / it.t;
      rate[v.k] = (rate[v.k] || 0) + r * it.y;
      for (const [a, q] of it.ing) use[a] = (use[a] || 0) + r * q; });
    let total = 0; V.forEach((v, i) => total += z[i] * perRunProfit(v.k));
    // the building that made an ingredient, for the arrows of the diagram
    const nodes = [], byUnit = {};
    V.forEach((v, i) => { if (z[i] <= E) return; const it = I[v.k];
      const n = { k: v.k, u: v.unit, kind: it.kind, z: z[i], cnt: v.unit === 'Field' ? G.fields(L) : it.kind === 'animal' ? G.animals(v.unit, L) : G.count(v.unit, L),
        v: perRunProfit(v.k), t: it.t, y: it.y, dia: hasDia(v.k), ing: ingl(v.k),
        made: rate[v.k] || 0, used: use[v.k] || 0 };
      n.share = n.z / n.cnt; n.sold = n.made > 0 ? Math.max(0, 1 - n.used / n.made) : 0;
      if (n.sold < 1e-6) n.sold = 0;
      nodes.push(n); (byUnit[v.unit] = byUnit[v.unit] || []).push(n); });
    // products that would earn exactly as much (zero reduced cost, not used)
    V.forEach((v, i) => { if (z[i] > E || Math.abs(rc[i]) > 1e-7 || !byUnit[v.unit]) return;
      const host = byUnit[v.unit].find(n => Math.abs(n.v - perRunProfit(v.k)) < 1e-9); if (!host) return;
      (host.alt = host.alt || []).push({ k: v.k, v: perRunProfit(v.k), t: I[v.k].t, dia: hasDia(v.k), ing: ingl(v.k) }); });
    // idle capacity
    const idle = [];
    const busy = {}; for (const n of nodes) busy[n.u] = (busy[n.u] || 0) + n.z;
    const allUnits = Object.keys(G.PB).filter(b => G.PB[b] <= L && G.count(b, L) > 0).map(b => [b, G.count(b, L)]);
    allUnits.push(['Field', G.fields(L)]);
    for (const a in G.ANIMAL) if (G.animals(a, L) > 0) allUnits.push([a, G.animals(a, L)]);
    for (const [u, c] of allUnits) { const b = busy[u] || 0; if (c - b > 1e-6) idle.push({ u, free: c - b, cnt: c, nosell: !!(G.SRC[u] && G.SRC[u].nosell) }); }
    // fruit trees: minimum number = fruit used per minute × growing time ÷ fruit per harvest
    const trees = [], other = [];
    for (const a in use) { if (!(a in I)) continue; const it = I[a];
      if (it.kind === 'tree') trees.push({ k: a, u: it.src, n: Math.ceil(use[a] * it.t / it.y - 1e-9), exact: use[a] * it.t / it.y });
      else if (it.kind === 'other') other.push({ k: a, u: it.src }); }
    // total per group
    const sum = f => nodes.filter(f).reduce((s, n) => s + n.z * n.v, 0);
    const animalsAll = Object.keys(G.ANIMAL).filter(a => G.animals(a, L) > 0).map(a => ({ u: a, c: G.animals(a, L) }));
    return { total, fields: G.fields(L), animalsAll, parts: { b: sum(n => n.kind === 'building'), f: sum(n => n.kind === 'crop'), a: sum(n => n.kind === 'animal') },
      nodes, idle, full: full || [], trees: trees.sort((a, b) => b.n - a.n), other };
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
  return { perHour, perRun, recommend, table: tableRows, perRunProfit, perHourProfit, val };
}
const API = { makeCalc, FREE, DIAMOND };
if (typeof module !== 'undefined') module.exports = API; else root.HDCalc = API;
})(typeof window !== 'undefined' ? window : globalThis);
