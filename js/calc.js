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
const BUFFER = 5;   // minutes kept free before the bell (time to get back into the game)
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
  const perHour = L => best(L, perHourProfit).map(c => { for (const q of c.ps.concat(c.nd || [])) q.chain = chainOf(q.k, L); return c; });
  const perRun = L => best(L, perRunProfit);

  function lpText(vars, rows, obj) {
    const f = q => { let s = (+q).toPrecision(15); if (s.includes('e')) return s; s = s.replace(/\.?0+$/, ''); return s === '-0' ? '0' : s; };
    const term = a => Object.entries(a).filter(([, q]) => q).map(([i, q]) => (q < 0 ? ' - ' : ' + ') + f(Math.abs(q)) + ' x' + i).join('');
    let s = 'Maximize\n obj:' + (term(obj) || ' 0 x0') + '\nSubject To\n';
    rows.forEach((r, j) => { const t = term(r.a); if (t) s += ` r${j}:${t} ${r.s} ${f(r.b)}\n`; });
    s += 'Bounds\n'; vars.forEach((v, i) => { s += v.ub < Infinity ? ` 0 <= x${i} <= ${f(v.ub)}\n` : ` x${i} >= 0\n`; });
    return s + 'End\n';
  }
  // ---------- Recommend: what to queue each time the player comes back (countdown) ----------
  // T = minutes until the player comes back; the queues fill P = T − BUFFER (time to get back into the game).
  // Every countdown is the same (steady state): what one countdown uses was made in the countdown before,
  // so for every item made in the line: made per countdown ≥ used per countdown; what is left over is sold.
  // Products that need something made with the real capacity of a building, a field or an animal ("chain" products)
  // are queued only if they take at most P; each building has P minutes for them per countdown,
  // each field gives 1 harvest and each animal 1 product per countdown (nobody replants or feeds while away).
  // Products whose ingredients are all free or not limited (wheat and corn from the newspaper, fruit, mine, fishing…)
  // are not tied to the countdown: any length, the building may run them all the time (T minutes per countdown in all).
  // Profit per countdown = Σ runs × profit per run. Step 1: buildings as busy as possible; step 2: highest profit.
  function plan(L, T, b = BUFFER) {
    const P = T - b, F = G.fields(L), out = { T, b, P };
    if (P <= 0) return Object.assign(out, { bad: true });
    const rawFree = a => !(a in I) || FREE.has(a) || I[a].kind === 'tree' || I[a].kind === 'other';
    const chain = k => I[k].ing.some(([a]) => a !== k && !rawFree(a));
    const V = [];
    for (const k in I) { const it = I[k]; if (!okAt(k, L) || it.t <= 0) continue;
      if (it.kind === 'crop') { if (!FREE.has(k) && F > 0 && it.t <= P) V.push({ k, u: 'Field', kind: 'crop', ph: true }); }
      else if (it.kind === 'animal') { if (G.animals(it.src, L) > 0 && it.t <= P) V.push({ k, u: it.src, kind: 'animal', ph: true }); }
      else if (it.kind === 'building' && !it.nosell && G.count(it.src, L) > 0) { const c = chain(k); if (!c || it.t <= P) V.push({ k, u: it.src, kind: 'building', ph: c }); } }
    let live = V; for (;;) { const made = new Set(live.map(v => v.k));
      const ok = live.filter(v => I[v.k].ing.every(([a]) => (!(a in I) || I[a].level <= L) && (rawFree(a) || made.has(a))));
      if (ok.length === live.length) break; live = ok; }
    const made = new Set(live.map(v => v.k));
    const rows = [], byU = {}; live.forEach((v, i) => (byU[v.u] = byU[v.u] || []).push(i));
    const cntOf = (u, kind) => kind === 'crop' ? F : kind === 'animal' ? G.animals(u, L) : G.count(u, L);
    for (const u in byU) { const ids = byU[u], kind = live[ids[0]].kind, n = cntOf(u, kind);
      if (kind !== 'building') rows.push({ a: Object.fromEntries(ids.map(i => [i, 1])), s: '<=', b: n, tag: 'u:' + u });
      else { rows.push({ a: Object.fromEntries(ids.map(i => [i, I[live[i].k].t])), s: '<=', b: n * T, tag: 'u:' + u });
        const ch = ids.filter(i => live[i].ph); if (ch.length) rows.push({ a: Object.fromEntries(ch.map(i => [i, I[live[i].k].t])), s: '<=', b: n * P, tag: 'p:' + u }); } }
    const bal = {}; for (const k of made) bal[k] = {};
    live.forEach((v, i) => { const it = I[v.k]; bal[v.k][i] = (bal[v.k][i] || 0) + it.y; for (const [a, q] of it.ing) if (bal[a]) bal[a][i] = (bal[a][i] || 0) - q; });
    for (const k in bal) rows.push({ a: bal[k], s: '>=', b: 0, tag: 'b:' + k });
    const busy = {}; live.forEach((v, i) => { if (v.kind === 'building') busy[i] = I[v.k].t; });
    const r1 = highs.solve(lpText(live, rows, busy), { presolve: 'on' }); if (r1.Status !== 'Optimal') throw new Error('LP ' + r1.Status);
    const full = [];
    rows.forEach((r, j) => { const R = (r1.Rows || []).find(x => x.Name === 'r' + j); if (!R || !/^[up]:/.test(r.tag)) return;
      const u = r.tag.slice(2), own = (G.SRC[u] && G.SRC[u].kind === 'building') ? 1 : 0;   // a building's own minute is worth 1
      if (Math.abs(R.Dual || 0) > own + 1e-6 && !full.includes(u)) full.push(u); });
    rows.push({ a: busy, s: '>=', b: r1.ObjectiveValue * (1 - 1e-9) - 1e-6, tag: 'busy' });
    const obj = {}; live.forEach((v, i) => obj[i] = perRunProfit(v.k));
    const res = highs.solve(lpText(live, rows, obj), { presolve: 'on' }); if (res.Status !== 'Optimal') throw new Error('LP ' + res.Status);
    const R = live.map((v, i) => { const c = res.Columns['x' + i]; return c ? Math.max(0, c.Primal) : 0; });
    const rc = live.map((v, i) => { const c = res.Columns['x' + i]; return c ? (c.Dual || 0) : 0; });
    const prod = {}, use = {}; live.forEach((v, i) => { if (R[i] <= 1e-9) return; const it = I[v.k];
      prod[v.k] = (prod[v.k] || 0) + R[i] * it.y; for (const [a, q] of it.ing) use[a] = (use[a] || 0) + R[i] * q; });
    const ingOf = k => I[k].ing.filter(([a]) => !(I[k].kind === 'crop' && a === k)).map(([a, q]) => ({ k: a, q, from: (a in I) ? I[a].src : null, kind: (a in I) ? I[a].kind : null }));
    const nodes = [], byNode = {};
    live.forEach((v, i) => { if (R[i] <= 1e-7) return; const it = I[v.k], n = cntOf(v.u, v.kind);
      const node = { k: v.k, u: v.u, kind: v.kind, solo: !v.ph, runs: R[i], cnt: n, v: perRunProfit(v.k), t: it.t, y: it.y, dia: hasDia(v.k), ing: ingOf(v.k),
        share: v.kind === 'building' ? R[i] * it.t / (n * T) : R[i] / n, made: prod[v.k] || 0, used: use[v.k] || 0 };
      node.sold = node.made > 0 ? Math.max(0, 1 - node.used / node.made) : 0; if (node.sold < 0.005) node.sold = 0;
      nodes.push(node); (byNode[v.u] = byNode[v.u] || []).push(node); });
    // products that would earn exactly as much (zero reduced cost) on a building already in the line
    live.forEach((v, i) => { if (R[i] > 1e-7 || Math.abs(rc[i]) > 1e-7 || !byNode[v.u] || v.kind === 'crop') return;
      const host = byNode[v.u].find(n => Math.abs(n.v - perRunProfit(v.k)) < 1e-9); if (!host) return;
      (host.alt = host.alt || []).push({ k: v.k, v: perRunProfit(v.k), t: I[v.k].t, dia: hasDia(v.k), ing: ingOf(v.k) }); });
    const trees = [], other = [];
    for (const a in use) { if (!(a in I)) continue; const it = I[a];
      if (it.kind === 'tree') { const every = Math.max(1, Math.ceil(it.t / T - 1e-9)); trees.push({ k: a, u: it.src, n: Math.ceil(use[a] * every / it.y - 1e-9) }); }
      else if (it.kind === 'other') other.push({ k: a, u: it.src }); }
    const idle = [];
    for (const u of Object.keys(G.PB).filter(x => G.PB[x] <= L && G.count(x, L) > 0)) {
      const ids = live.map((v, i) => i).filter(i => live[i].u === u), n = G.count(u, L), cap = n * (ids.some(i => !live[i].ph) ? T : P);
      const t = ids.reduce((s, i) => s + R[i] * I[live[i].k].t, 0);
      if (cap - t > 1e-3 * cap) idle.push({ u, free: 1 - t / cap, cnt: n, nosell: !!(G.SRC[u] && G.SRC[u].nosell) }); }
    const animalsAll = Object.keys(G.ANIMAL).filter(a => G.animals(a, L) > 0).map(a => ({ u: a, c: G.animals(a, L) }));
    let total = 0; nodes.forEach(n => total += n.runs * n.v);
    const part = f => nodes.filter(f).reduce((s, n) => s + n.runs * n.v, 0);
    return Object.assign(out, { total, parts: { b: part(n => n.kind === 'building' && !n.solo), s: part(n => n.solo), f: part(n => n.kind === 'crop'), a: part(n => n.kind === 'animal') },
      nodes, trees: trees.sort((x, y) => y.n - x.n), other, idle, full, fields: F, animalsAll });
  }

  // ---------- Recommend: the 2 phases of a cycle (2 countdowns of the same length) ----------
  // The cycle repeats the best countdown plan twice (same profit, steady state). Each building's work is then placed:
  //   main phase: the main chain runs, and every building that supplies it makes the ingredients (for both phases);
  //   supplementary phase: those buildings no longer need to make ingredients, so they make goods to sell
  //   (or ingredients for each other); the buildings that sell run in both phases.
  // Per phase: chain products at most P = T − 5 minutes per building, all products at most T; 1 harvest per field, 1 product per animal.
  function phases(L, T) {
    const p = plan(L, T); if (p.bad) return p;
    const P = p.P, ph = [[], []];
    const units = {}; for (const n of p.nodes) (units[n.u] = units[n.u] || []).push(n);
    for (const u in units) {
      const ns = units[u], kind = ns[0].kind, cnt = ns[0].cnt, bld = kind === 'building';
      const w = n => bld ? n.t : 1;                                        // capacity used by one run
      const capChain = bld ? cnt * P : cnt, capAll = bld ? cnt * T : cnt;
      const left = [{ chain: capChain, all: capAll }, { chain: capChain, all: capAll }];
      const out = [new Map(), new Map()];
      const put = (n, i, runs) => { if (runs <= 1e-9) return; out[i].set(n, (out[i].get(n) || 0) + runs);
        const t = runs * w(n); left[i].all -= t; if (!n.solo) left[i].chain -= t; };
      const room = (n, i) => Math.max(0, Math.min(left[i].all, n.solo ? Infinity : left[i].chain)) / w(n);
      const supply = ns.filter(n => n.used > 1e-9), sell = ns.filter(n => n.used <= 1e-9);
      for (const n of supply.sort((a, b) => b.t - a.t)) { let r = 2 * n.runs; const a = Math.min(r, room(n, 0)); put(n, 0, a); r -= a; put(n, 1, Math.min(r, room(n, 1))); }
      for (const n of sell.sort((a, b) => b.t - a.t)) { let r = 2 * n.runs;
        const a = Math.min(r / 2, room(n, 0)); put(n, 0, a); r -= a; const b = Math.min(r, room(n, 1)); put(n, 1, b); r -= b; put(n, 0, Math.min(r, room(n, 0))); }
      for (const i of [0, 1]) for (const [n, runs] of out[i]) ph[i].push(Object.assign({}, n, { runs, share: runs * w(n) / capAll, long: n.t > P }));
    }
    // fruit trees: shown where their fruit is used; the number is for the whole farm
    const tree = k => p.trees.find(t => t.k === k);
    const out = ph.map(list => {
      const used = new Set(); for (const n of list) for (const i of n.ing) if (i.kind === 'tree') used.add(i.k);
      const trees = [...used].map(k => { const t = tree(k), it = I[k]; return { k, u: it.src, kind: 'tree', runs: t ? t.n : 0, cnt: t ? t.n : 0, v: perRunProfit(k), t: it.t, y: it.y, ing: [], share: 1, sold: 0, made: 1, used: 1 }; });
      const nodes = list.concat(trees);
      return { nodes, profit: list.reduce((s, n) => s + n.runs * n.v, 0) };
    });
    return Object.assign({}, p, { phases: out, total: out[0].profit + out[1].profit });
  }

  // ---------- Per hour: the chain behind a product (the buildings that make its ingredients) ----------
  function chainOf(k, L) {
    const seen = new Map(), st = [k];
    while (st.length) { const x = st.pop(); if (seen.has(x)) continue;
      seen.set(x, { k: x, u: I[x].src, kind: I[x].kind, t: I[x].t, y: I[x].y, dia: hasDia(x), ing: ingl(x) });
      for (const [a] of I[x].ing) if (a !== x && (a in I) && I[a].kind === 'building' && !FREE.has(a) && I[a].level <= L) st.push(a); }
    return [...seen.values()];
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
  return { perHour, perRun, plan, phases, chainOf, table: tableRows, perRunProfit, perHourProfit, val };
}
const API = { makeCalc, FREE, DIAMOND, BUFFER };
if (typeof module !== 'undefined') module.exports = API; else root.HDCalc = API;
})(typeof window !== 'undefined' ? window : globalThis);
