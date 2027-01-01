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
  // wheat and corn are free (from the newspaper) only from the level the newspaper opens; below it they cost their price
  const isFree = (k, L) => FREE.has(k) && (L == null || L >= G.newsLevel);
  const val = (k, L) => (k in I) && !isFree(k, L) && !I[k].nosell ? I[k].price : 0;   // value of 1 item (chain tabs)
  const cost = (k, L) => I[k].ing.reduce((s, [a, q]) => s + q * val(a, L), 0);        // value of the ingredients of 1 run
  const perRunProfit = (k, L) => I[k].y * val(k, L) - cost(k, L);                      // coins per run
  const perHourProfit = (k, L) => I[k].t > 0 ? perRunProfit(k, L) * 60 / I[k].t : null;   // coins per hour, 1 building
  const hasDia = k => I[k].ing.some(([a]) => a === DIAMOND);
  const okAt = (k, L) => I[k].level <= L && I[k].ing.every(([a]) => !(a in I) || I[a].level <= L);
  const ingl = k => I[k].ing.map(([a, q]) => ({ k: a, q }));

  // ---------- Per hour / Per run ----------
  function best(L, f0) {
    const f = k => f0(k, L);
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
  // While the player is away nobody can change a queue, so in each phase every building (each one of a kind,
  // e.g. each of 2 Sugar Mills) makes ONE product; the Feed Mill(s) and the Smelter may queue several products.
  // Queue: a building finishes at most (its queue slots) products per phase (finished products wait in the slots),
  // and its queue keeps running past the bell, so it finishes at most T ÷ production time products per phase.
  // A queue may run past the player's return by at most one product: a product longer than T is queued alone and, once
  // done, the building waits for the player (1 run every ceil(time ÷ P) returns). Ingredients are in stock from the start
  // of phase 1 (the line is not rebuilt from scratch). Before the newspaper unlocks, wheat and corn are grown and paid for.
  // Fields: 1 harvest per field per phase; a crop longer than P keeps its field for ceil(time ÷ P) phases.
  // Animals: any number of them may be fed (0 to all); an animal whose product takes longer than P gives it every ceil(time ÷ P) returns.
  // Steady state over the cycle: for every product of the line, made in the 2 phases ≥ used in the 2 phases (the rest is sold).
  // Mixed-integer programme (HiGHS): step 1 the highest profit, step 2 with that profit the buildings as busy as possible.
  // The phase where more ingredients for other buildings are made is the main phase, the other the supplementary phase.
  function milpText(names, ints, ub, rows, obj, sense) {
    const f = q => { let s = (+q).toPrecision(15); if (s.includes('e')) return s; s = s.replace(/\.?0+$/, ''); return s === '-0' ? '0' : s; };
    const term = a => Object.entries(a).filter(([, q]) => q).map(([v, q]) => (q < 0 ? ' - ' : ' + ') + f(Math.abs(q)) + ' ' + v).join('');
    let s = (sense || 'Maximize') + '\n obj:' + (term(obj) || ' 0 ' + names[0]) + '\nSubject To\n';
    rows.forEach((r, j) => { const t = term(r.a); if (t) s += ` c${j}:${t} ${r.s} ${f(r.b)}\n`; });
    s += 'Bounds\n'; for (const v of names) s += ub[v] != null ? ` 0 <= ${v} <= ${f(ub[v])}\n` : ` ${v} >= 0\n`;
    if (ints.length) s += 'General\n ' + ints.join(' ') + '\n';
    return s + 'End\n';
  }
  // Feed Mills (they make the animals' feed) and the Smelter (very long products): they may queue several products
  const FLEX = new Set(['Smelter']);
  for (const k in I) if (I[k].kind === 'animal') for (const [a] of I[k].ing) if ((a in I) && I[a].kind === 'building') FLEX.add(I[a].src);
  // Q: { building: { s: queue slots of 1 building (1–11), m: number of buildings used } }, kept by the page
  const SLOTS = 9, SLOTMAX = 11;
  const slotsOf = (Q, u) => { const v = Q && Q[u] && Q[u].s; return Number.isFinite(+v) && v != null ? Math.max(1, Math.min(SLOTMAX, Math.round(+v))) : SLOTS; };
  const machOf = (Q, u, L) => { const n = G.count(u, L), v = Q && Q[u] && Q[u].m; return v == null || !Number.isFinite(+v) ? n : Math.max(0, Math.min(n, Math.round(+v))); };
  // production buildings the player can set (queue slots, number of buildings)
  const buildings = L => Object.keys(G.PB).filter(u => G.PB[u] <= L && G.count(u, L) > 0 && !(G.SRC[u] && G.SRC[u].nosell))
    .sort((a, b) => G.PB[a] - G.PB[b] || (a < b ? -1 : 1)).map(u => ({ u, n: G.count(u, L) }));
  function phases(L, T, Q = {}) {
    const b = BUFFER, P = T - b, F = G.fields(L), out = { T, b, P };
    if (P <= 0) return Object.assign(out, { bad: true });
    const rawFree = a => !(a in I) || isFree(a, L) || I[a].kind === 'tree' || I[a].kind === 'other';
    const chain = k => I[k].ing.some(([a]) => a !== k && !rawFree(a));
    const every = t => Math.max(1, Math.ceil(t / P - 1e-9));
    let V = [];
    for (const k in I) { const it = I[k]; if (!okAt(k, L) || it.t <= 0) continue;
      if (it.kind === 'crop') { if (!isFree(k, L) && F > 0) V.push({ k, u: 'Field', kind: 'crop', e: every(it.t) }); }
      else if (it.kind === 'animal') { if (G.animals(it.src, L) > 0) V.push({ k, u: it.src, kind: 'animal', e: every(it.t) }); }
      // only the product's own time counts (its ingredients are in stock): at most T
      else if (it.kind === 'building' && !it.nosell && machOf(Q, it.src, L) > 0) V.push({ k, u: it.src, kind: 'building' }); }
    for (;;) { const made = new Set(V.map(v => v.k));
      const ok = V.filter(v => I[v.k].ing.every(([a]) => (!(a in I) || I[a].level <= L) && (rawFree(a) || made.has(a))));
      if (ok.length === V.length) break; V = ok; }
    const made = new Set(V.map(v => v.k));
    const names = [], ints = [], ub = {}, rows = [], R = (p, i) => `r${p}_${i}`, Y = (p, i) => `y${p}_${i}`;
    const byU = {}; V.forEach((v, i) => (byU[v.u] = byU[v.u] || []).push(i));
    // The queue may run past the bell by at most 1 product. A product up to T: the queue never empties before the
    // player is back, so 1 building finishes T ÷ time of them per phase (at most its slots). A product longer than T:
    // only that 1 product is queued; the building then waits for the player, so it finishes 1 every ceil(time ÷ P) phases.
    const w = v => I[v.k].t <= T ? I[v.k].t : every(I[v.k].t) * T;   // minutes of a phase 1 run takes up
    const cap = v => Math.min(slotsOf(Q, v.u), T / w(v));           // products 1 building finishes per phase
    for (let p = 0; p < 2; p++) {
      V.forEach((v, i) => { names.push(R(p, i));
        if (v.kind === 'building' && !FLEX.has(v.u)) { names.push(Y(p, i)); ints.push(Y(p, i)); ub[Y(p, i)] = machOf(Q, v.u, L);
          rows.push({ a: { [R(p, i)]: 1, [Y(p, i)]: -cap(v) }, s: '<=', b: 0 }); } });   // runs ≤ (buildings on it) × what 1 building finishes
      for (const u in byU) { const ids = byU[u], kind = V[ids[0]].kind;
        if (kind === 'building' && FLEX.has(u)) { const m = machOf(Q, u, L);
          rows.push({ a: Object.fromEntries(ids.map(i => [R(p, i), 1])), s: '<=', b: m * slotsOf(Q, u) });          // queue slots
          rows.push({ a: Object.fromEntries(ids.map(i => [R(p, i), w(V[i])])), s: '<=', b: m * T });                   // time
          for (const i of ids) rows.push({ a: { [R(p, i)]: 1 }, s: '<=', b: m * cap(V[i]) }); }                         // long products
        else if (kind === 'building') rows.push({ a: Object.fromEntries(ids.map(i => [Y(p, i), 1])), s: '<=', b: machOf(Q, u, L) });   // one product per building
        else if (kind === 'crop') rows.push({ a: Object.fromEntries(ids.map(i => [R(p, i), V[i].e])), s: '<=', b: F });   // fields (a long crop keeps its field)
        else for (const i of ids) rows.push({ a: { [R(p, i)]: 1 }, s: '<=', b: G.animals(u, L) / V[i].e }); }      // animals fed (0 to all)
    }
    const bal = {}; for (const k of made) bal[k] = {};
    for (let p = 0; p < 2; p++) V.forEach((v, i) => { const it = I[v.k]; bal[v.k][R(p, i)] = (bal[v.k][R(p, i)] || 0) + it.y;
      for (const [a, q] of it.ing) if (bal[a]) bal[a][R(p, i)] = (bal[a][R(p, i)] || 0) - q; });
    for (const k in bal) rows.push({ a: bal[k], s: '>=', b: 0 });
    const busy = {}, prof = {};
    for (let p = 0; p < 2; p++) V.forEach((v, i) => { if (v.kind === 'building') busy[R(p, i)] = I[v.k].t; prof[R(p, i)] = perRunProfit(v.k, L); });
    const opt = { presolve: 'on', mip_rel_gap: 1e-6, time_limit: 60 };
    const r1 = highs.solve(milpText(names, ints, ub, rows, prof), opt);
    if (!/Optimal|Time limit/.test(r1.Status)) throw new Error('MILP ' + r1.Status);
    rows.push({ a: prof, s: '>=', b: r1.ObjectiveValue - Math.abs(r1.ObjectiveValue) * 1e-7 - 1e-4 });   // keep the highest profit
    const res = highs.solve(milpText(names, ints, ub, rows, busy), opt);
    if (!/Optimal|Time limit/.test(res.Status)) throw new Error('MILP ' + res.Status);
    const val = n => { const c = res.Columns[n]; return c ? Math.max(0, c.Primal) : 0; };
    // results per phase
    const prodC = {}, useC = {};
    for (let p = 0; p < 2; p++) V.forEach((v, i) => { const r = val(R(p, i)); if (r <= 1e-9) return; const it = I[v.k];
      prodC[v.k] = (prodC[v.k] || 0) + r * it.y; for (const [a, q] of it.ing) useC[a] = (useC[a] || 0) + r * q; });
    const ingOf = k => I[k].ing.filter(([a]) => !(I[k].kind === 'crop' && a === k)).map(([a, q]) => ({ k: a, q, from: (a in I) ? I[a].src : null, kind: (a in I) ? I[a].kind : null }));
    const ph = [0, 1].map(p => {
      const nodes = [];
      V.forEach((v, i) => { const r = val(R(p, i)); if (r <= 5e-3) return; /* solver noise */ const it = I[v.k];
        const flex = FLEX.has(v.u), bld = v.kind === 'building', sl = bld ? slotsOf(Q, v.u) : null;
        const n = bld ? machOf(Q, v.u, L) : v.kind === 'crop' ? F : G.animals(v.u, L);
        const m = bld ? (flex ? n : Math.round(val(Y(p, i)))) : null;
        const node = { k: v.k, u: v.u, kind: v.kind, runs: r, cnt: n, mach: m, slots: sl, v: perRunProfit(v.k, L), t: it.t, y: it.y, dia: hasDia(v.k), ing: ingOf(v.k), every: v.e || 1,
          share: bld ? r * w(v) / (m * T) : v.kind === 'crop' ? r * v.e / F : r * v.e / n, made: prodC[v.k] || 0, used: useC[v.k] || 0 };
        // the queue of a building runs out before the player comes back (too few slots for this product)
        if (bld && !flex && it.t <= T && sl * it.t < T - 1e-9 && r >= m * sl - 1e-6) node.qEnd = sl * it.t;
        node.sold = node.made > 0 ? Math.max(0, 1 - node.used / node.made) : 0; if (node.sold < 0.005) node.sold = 0;
        nodes.push(node); });
      // Feed Mill / Smelter: all slots used and the queue ends before the bell
      for (const u of FLEX) { const ns = nodes.filter(x => x.u === u); if (!ns.length) continue; const m = ns[0].mach, sl = ns[0].slots;
        const runs = ns.reduce((s, x) => s + x.runs, 0), min = ns.reduce((s, x) => s + x.runs * x.t, 0);
        if (runs >= m * sl - 1e-6 && min < m * T - 1e-6) for (const x of ns) x.qEnd = min / m; }
      const supply = nodes.reduce((s, n) => s + (n.kind === 'building' && n.used > 0 ? n.runs * n.t : 0), 0);
      return { nodes, profit: nodes.reduce((s, n) => s + n.runs * n.v, 0), supply };
    });
    if (ph[1].supply > ph[0].supply + 1e-6) ph.reverse();
    // fruit trees (not limited): minimum number per phase
    const trees = {};
    for (const a in useC) { if (!(a in I) || I[a].kind !== 'tree') continue; const ev = Math.max(1, Math.ceil(I[a].t / T - 1e-9));
      trees[a] = Math.ceil(useC[a] / 2 * ev / I[a].y - 1e-9); }
    for (const p of ph) { const used = new Set(); for (const n of p.nodes) for (const i of n.ing) if (i.kind === 'tree') used.add(i.k);
      for (const k of used) p.nodes.push({ k, u: I[k].src, kind: 'tree', runs: trees[k], cnt: trees[k], v: perRunProfit(k, L), t: I[k].t, y: I[k].y, ing: [], share: 1, sold: 0, made: 1, used: 1 }); }
    // the longest time the queues can last: the longest product a building can make here × its queue slots
    const lim = [];
    for (const { u } of buildings(L)) { if (machOf(Q, u, L) <= 0 || !byU[u]) continue;
      const q = slotsOf(Q, u) * Math.max(...byU[u].map(i => I[V[i].k].t)); lim.push({ u, q }); }
    const tMax = lim.length ? Math.min(...lim.map(x => x.q)) : Infinity;
    const short = lim.filter(x => x.q < T - 1e-9).sort((x, y) => x.q - y.q);
    return Object.assign(out, { phases: ph, total: ph[0].profit + ph[1].profit, fields: F, tMax, short, gap: res.Info && res.Info.mip_gap });
  }

  // ---------- Per hour: the chain behind a product (the buildings and fields that make its ingredients) ----------
  function chainOf(k, L) {
    const seen = new Map(), st = [k];
    while (st.length) { const x = st.pop(); if (seen.has(x)) continue;
      seen.set(x, { k: x, u: I[x].src, kind: I[x].kind, t: I[x].t, y: I[x].y, dia: hasDia(x), ing: I[x].kind === 'crop' ? [] : ingl(x) });
      if (I[x].kind === 'crop') continue;   // a field: its seed is the crop itself
      for (const [a] of I[x].ing) if (a !== x && (a in I) && (I[a].kind === 'building' || I[a].kind === 'crop') && !isFree(a, L) && I[a].level <= L) st.push(a); }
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
  const flex = () => [...FLEX].sort((a, b) => (a === 'Smelter') - (b === 'Smelter'));
  return { perHour, perRun, plan, phases, chainOf, table: tableRows, perRunProfit, perHourProfit, val, isFree, flex, buildings, SLOTS, SLOTMAX };
}
const API = { makeCalc, FREE, DIAMOND, BUFFER };
if (typeof module !== 'undefined') module.exports = API; else root.HDCalc = API;
})(typeof window !== 'undefined' ? window : globalThis);
