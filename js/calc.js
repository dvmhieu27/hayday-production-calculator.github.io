// Hay Day Production Calculator – calculations.
//   Per hour / Per run: for every production building, the product with the highest profit per hour / per run,
//                       each building on its own (it may use any amount of ingredients and of other buildings' time).
//   Recommend:          what to queue every time the player comes back (countdown T), the highest profit (HiGHS).
//   Table:              every product with exact numbers.
// Money rules: every price = max price of a stack of 10 ÷ 10. Ingredients cost their max price (they could be sold instead).
// Newspaper (from the level it opens): items the player is willing to buy there, with an amount per return and a price;
// such an item is also worth that price when it is sold. Diamonds, lobsters, ducks and vouchers count 0.
(function (root) {
'use strict';
const DIAMOND = 'Diamonds';
const R1 = v => Math.round(v * 10 + (v >= 0 ? 1e-9 : -1e-9)) / 10;

function makeCalc(G, highs) {
  const I = G.I;
  // newspaper list, as the player sees it there: { k: item, n: items in the stack (1–10), s: price of the stack };
  // 1 item costs s ÷ n, without limit (the newspaper refills); used only from the level the newspaper opens
  let NEWS = new Map();
  // the highest price the game lets a stack of n items be put on sale for (1 to 10 items): the stack's default value
  // n × DumbValue × RoadsideShopMaxPricePercentage / 100, rounded down (1 wheat 3, 10 wheat 36)
  const stackMax = (k, n) => { const it = I[k]; if (!it || it.nosell || !(it.price > 0)) return 0;
    const dv = Math.round(it.price * 100 / G.pct); return Math.floor(Math.round(n) * dv * G.pct / 100 + 1e-9); };
  // a newspaper stack: 1–10 items, a whole number of coins from 1 to the stack's highest price
  const newsFix = e => { const n = Math.max(1, Math.min(10, Math.round(+e.n) || 1)), mx = stackMax(e.k, n);
    return { k: e.k, n, s: Math.max(1, Math.min(mx, Math.round(+e.s) || 1)) }; };
  const setNews = list => { NEWS = new Map((list || []).filter(e => e && (e.k in I) && stackMax(e.k, 1) > 0 && Number.isFinite(+e.s))
    .map(newsFix).map(e => [e.k, { p: e.s / e.n }])); };
  const newsOn = L => L != null && L >= G.newsLevel;
  const newsPrice = (k, L) => newsOn(L) && NEWS.has(k) ? NEWS.get(k).p : null;
  const val = (k, L) => { if (!(k in I)) return 0; const n = newsPrice(k, L); return n != null ? n : I[k].nosell ? 0 : I[k].price; };   // value of 1 item (chain tabs)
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

  // ---------- Recommend: what to queue every time the player comes back ----------
  // T = minutes until the player comes back (the countdown). A cycle has 2 phases of T each: what a phase makes is
  // collected when the player comes back and used in the next phase, so every ingredient a phase queues must be in
  // stock when it starts (the line is already running; nothing is made from the start of the line).
  // - Nobody can change a queue while the player is away: in each phase every building (each copy, e.g. each of
  //   2 Sugar Mills) makes ONE product; the Feed Mill(s) and the Smelter may queue several products.
  // - A building finishes at most its queue slots of products per phase, and its queue runs past the player's return
  //   by at most one product, so a building is never idle: at most T ÷ time products per phase (a product longer than
  //   T: its machines keep it in the queue, busy in both phases).
  // - Fields: each field gives at most 1 harvest per phase; a crop is harvested at the first return after it is ripe
  //   (every(t) returns after it is sown, in either phase), and its field stays busy until then; the fields are split
  //   between crops; nothing is harvested or sown between two returns.
  // - Animals are always fed, at the first return after their goods are ready (every every(t) returns: n ÷ every(t) goods
  //   per return); the feed they need comes first, and only the rest of the Feed Mill's and the fields' capacity is left.
  // - What a building makes goes into stock: the line uses what it needs (leftovers serve later cycles), the rest is
  //   sold, like the crops and animal goods the line does not use.
  // - Extra production: buildings that use only steady things (outside the line, the newspaper, the animals' goods,
  //   other extra production), the same every time the player comes back; their products are sold or used by the line.
  // - Feeding the animals (the feed they eat and the fields behind it) takes capacity but is not shown.
  // - Newspaper: the items the player listed, without limit, at the price they set (stack price ÷ items).
  // Mixed-integer programme (HiGHS): the animals fed first, then the highest profit, then with that profit the least
  // building time (time is a resource too). The phase that makes more ingredients for the line is the main phase.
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
  // Q: { building: { s: queue slots of 1 building (1 to slotMax), m: number of buildings used } }, kept by the page
  // queue slots of 1 building: at most 9 bought with diamonds (Supercell support; the game data has no such number), plus the
  // Farm Pass perk for the buildings it lists (farm_pass_perks.csv: +2), which players can take twice for the same building (13)
  const SLOTS = 9, PERK_TIMES = 2;
  const slotMax = u => SLOTS + PERK_TIMES * ((G.PERKSLOT || {})[u] || 0);
  const slotsOf = (Q, u) => { const v = Q && Q[u] && Q[u].s; return Number.isFinite(+v) && v != null ? Math.max(1, Math.min(slotMax(u), Math.round(+v))) : SLOTS; };
  const machOf = (Q, u, L) => { const n = G.count(u, L), v = Q && Q[u] && Q[u].m; return v == null || !Number.isFinite(+v) ? n : Math.max(0, Math.min(n, Math.round(+v))); };
  // production buildings the player can set (queue slots, number of buildings)
  const buildings = L => Object.keys(G.PB).filter(u => G.PB[u] <= L && G.count(u, L) > 0 && !(G.SRC[u] && G.SRC[u].nosell))
    .sort((a, b) => G.PB[a] - G.PB[b] || (a < b ? -1 : 1)).map(u => ({ u, n: G.count(u, L) }));
  const Z_EPS = 1e-3, Y_EPS = 1e-3, BAL_W = 1e3;   // tiny preference for extra production; BAL_W: 1 field more in one phase weighs like 1000 building minutes
  function phases(L, T, Q = {}) {
    const F = G.fields(L), out = { T };
    if (!(T > 0)) return Object.assign(out, { bad: true });
    const inNews = k => newsPrice(k, L) != null, np = k => newsPrice(k, L) || 0;
    const ext = a => !(a in I) || I[a].kind === 'tree' || I[a].kind === 'other';   // collected outside the line, valued at its price
    const every = t => Math.max(1, Math.ceil(t / T - 1e-9));
    // a building with a queue never waits for the player: each return the player adds what keeps it busy until the next
    // one (at most one product running past it), so a product takes its own time, whatever T is
    const w = k => I[k].t;
    const lv = a => !(a in I) || I[a].level <= L;
    // candidates: crops, animal goods, the products of the buildings in use
    let V = [];
    for (const k in I) { const it = I[k]; if (!okAt(k, L) || it.t <= 0) continue;
      if (it.kind === 'crop') { if (F > 0) V.push({ k, u: 'Field', kind: 'crop', ev: every(it.t) }); }   // harvested ev returns after it is sown
      else if (it.kind === 'animal') { const n = G.animals(it.src, L), A = G.ANIMAL[it.src]; if (n > 0) V.push({ k, u: it.src, kind: 'animal', n, cap: A.cap, H: Math.round(n / A.cap), hab: A.hab }); }   // H habitats of cap animals
      else if (it.kind === 'building' && !it.nosell && machOf(Q, it.src, L) > 0) V.push({ k, u: it.src, kind: 'building' }); }
    for (;;) { const mk = new Set(V.map(v => v.k));
      const ok = V.filter(v => I[v.k].ing.every(([a]) => lv(a) && (ext(a) || inNews(a) || mk.has(a))));
      if (ok.length === V.length) break; V = ok; }
    const usedBy = new Set(); for (const v of V) for (const [a] of I[v.k].ing) usedBy.add(a);
    const byU = {}; V.forEach((v, i) => (byU[v.u] = byU[v.u] || []).push(i));
    const cap = v => Math.min(slotsOf(Q, v.u), T / w(v.k));
    const extCost = k => I[k].ing.reduce((s, [a, q]) => s + (ext(a) ? q * val(a, L) : 0), 0);
    const long = v => v.kind === 'building' && !FLEX.has(v.u) && I[v.k].t > T;
    // fields sown in one phase stay busy ev returns: of every 2 returns, busy(ev, d) fall d phases after the sowing one
    const busy = (ev, d) => d === 0 ? Math.ceil(ev / 2) : Math.floor(ev / 2);   // a product longer than T keeps its machines busy in both phases
    // Extra production (Z): buildings that use only steady things — things from outside the line, the newspaper, the
    // animals' goods (the animals are always fed) and other extra production — the same every time the player comes back.
    // A building whose product the line uses in the plan belongs to the line instead (it may then do something else in
    // the other phase): the plan is worked out again without it, until no extra production feeds the line.
    const animalGood = new Set(V.filter(v => v.kind === 'animal').map(v => v.k)), lineOnly = new Set();
    const setZ = () => { V.forEach(v => { v.Z = false; });
      const zk = new Set(), steady = a => ext(a) || inNews(a) || animalGood.has(a) || zk.has(a);
      for (let more = true; more;) { more = false;
        for (const v of V) if (v.kind === 'building' && !v.Z && !lineOnly.has(v.k) && I[v.k].ing.every(([a]) => steady(a))) { v.Z = true; zk.add(v.k); more = true; } }
      V.forEach(v => { if (v.kind === 'building') { v.S = !v.Z; v.X = false; } }); };   // the line: made into stock, used by the line or sold
    let st, sid, names, ints, ub, rows, obj, pr, tm, fed, yOf, bal, R, x;
    const solve = () => {
      // kept in stock: crops, animal goods, products for the line, extra production, newspaper items that are used
      st = new Set([...V.filter(v => v.kind !== 'building' || v.S || v.Z).map(v => v.k), ...[...usedBy].filter(inNews)]);
      const SID = new Map([...st].map((k, j) => [k, j])); sid = k => SID.get(k);
      names = []; ints = []; ub = {}; rows = []; obj = {}; pr = {}; tm = {}; fed = {}; yOf = {};
      const has = new Set(), add = (n, u, int) => { names.push(n); has.add(n); if (u != null) ub[n] = u; if (int) ints.push(n); };
      // a machine (not the Feed Mill or Smelter) gets one product each return: at most its slots of it, and no more than keeps
      // it busy until the next return plus one product running past it (what runs past is taken from the next phase, and
      // over the cycle a machine works at most 2T: a product longer than T simply runs on, no machine waits for the player)
      const machRows = (r, y, v) => { const t = w(v.k); rows.push({ a: { [r]: 1, [y]: -slotsOf(Q, v.u) }, s: '<=', b: 0 }, { a: { [r]: t, [y]: -(T + t) }, s: '<=', b: 0 }); };
      const plus = (o, n, q) => { if (q) o[n] = (o[n] || 0) + q; };
      // extra production: one run count for both phases
      V.forEach((v, i) => { if (!v.Z) return; add(`z${i}`, null, I[v.k].t <= T);   // whole runs each return (a product longer than T: see below)
        if (!FLEX.has(v.u)) { add(`yz${i}`, machOf(Q, v.u, L), true); yOf[`z${i}`] = `yz${i}`; machRows(`z${i}`, `yz${i}`, v); }
        plus(pr, `z${i}`, -2 * extCost(v.k)); plus(tm, `z${i}`, 2 * w(v.k)); plus(obj, `z${i}`, Z_EPS); });
      for (let p = 0; p < 2; p++) {
        V.forEach((v, i) => {
          if (v.kind === 'crop') { add(`h${p}_${i}`, F, true); return; }   // fields sown at this return (whole fields)
          if (v.kind === 'animal') {   // whole habitats fed (fa: how many; a long one: fed every every(t) returns, fa × cap ÷ every(t) per phase on average)
            const lg = I[v.k].t > T, fa = lg ? `fa_${i}` : `fa${p}_${i}`; add(`a${p}_${i}`, v.n); if (!has.has(fa)) add(fa, v.H, true); plus(fed, `a${p}_${i}`, 1);
            rows.push({ a: { [`a${p}_${i}`]: 1, [fa]: -v.cap / every(I[v.k].t) }, s: '=', b: 0 }); return; }
          if (v.Z) return;
          for (const md of ['s', 'x']) { if (!v[md.toUpperCase()]) continue; const r = `${md}${p}_${i}`; add(r, null, I[v.k].t <= 2 * T);   // whole runs queued at this return
            if (!FLEX.has(v.u)) { const y = `y${r}`; add(y, machOf(Q, v.u, L), true); yOf[r] = y; machRows(r, y, v); }
            plus(pr, r, (md === 'x' ? I[v.k].y * val(v.k, L) : 0) - extCost(v.k)); plus(tm, r, w(v.k)); } });
        // buildings: one product per building (Feed Mill / Smelter: slots and time shared), extra production included
        for (const u in byU) { const ids = byU[u], kind = V[ids[0]].kind;
          if (kind === 'building') { const m = machOf(Q, u, L), rs = [];
            for (const i of ids) for (const r of [`s${p}_${i}`, `x${p}_${i}`, `z${i}`]) if (has.has(r)) rs.push([r, i]);
            if (FLEX.has(u)) { rows.push({ a: Object.fromEntries(rs.map(([r]) => [r, 1])), s: '<=', b: m * slotsOf(Q, u) });          // queue slots
              rows.push({ a: Object.fromEntries(rs.map(([r, i]) => [r, w(V[i].k)])), s: '<=', b: m * T });                            // time
              for (const [r, i] of rs) rows.push({ a: { [r]: 1 }, s: '<=', b: m * cap(V[i]) }); }                                    // long products
            else { rows.push({ a: Object.fromEntries(rs.map(([r]) => [yOf[r], 1])), s: '<=', b: m });                              // one product per machine and phase
              if (p === 1) { const a = {}; for (const i of ids) { for (const q0 of [0, 1]) if (has.has(`s${q0}_${i}`)) plus(a, `s${q0}_${i}`, w(V[i].k));
                  if (has.has(`z${i}`)) plus(a, `z${i}`, 2 * w(V[i].k)); }
                rows.push({ a, s: '<=', b: 2 * m * T }); } } }                                                                     // its time over the cycle
          else if (kind === 'crop') { const a = {}; for (const i of ids) for (let q0 = 0; q0 < 2; q0++) plus(a, `h${q0}_${i}`, busy(V[i].ev, (p - q0 + 2) % 2));
            rows.push({ a, s: '<=', b: F }); } }   // fields taken in this phase: sown now or at an earlier return, not harvested yet
        // stock: what a phase queues must be in stock when it starts; what it makes is there for the next phase
        const q = 1 - p;
        for (const k of st) { const use = {}, made = {}, i0 = V.findIndex(v => v.k === k), v0 = V[i0];
          V.forEach((v, j) => { for (const [a, qq] of I[v.k].ing) if (a === k) {
            if (v.kind === 'crop') plus(use, `h${p}_${j}`, qq);   // the seed, when sown
            else if (v.kind === 'animal') plus(use, `a${p}_${j}`, qq);
            else if (v.Z) plus(use, `z${j}`, qq); else { if (v.S) plus(use, `s${p}_${j}`, qq); plus(use, `x${p}_${j}`, qq); } } });
          if (v0) { if (v0.kind === 'crop') { for (let q0 = 0; q0 < 2; q0++) if ((q0 + v0.ev - 1) % 2 === p) plus(made, `h${q0}_${i0}`, I[k].y); }   // harvested at the end of this phase
            else if (v0.kind === 'animal') plus(made, `a${p}_${i0}`, 1);
            else if (v0.Z) plus(made, `z${i0}`, I[k].y); else if (v0.S) plus(made, `s${(p + 2 - (I[k].t > T && I[k].t <= 2 * T ? 1 : 0)) % 2}_${i0}`, I[k].y); }   // a run queued at a return is ready 1 phase later when longer than T
          const K = `k${p}_${sid(k)}`, Kq = `k${q}_${sid(k)}`, B = `b${p}_${sid(k)}`, O = `o${p}_${sid(k)}`;
          const hasB = inNews(k), hasO = !!v0 && (v0.kind !== 'building' || v0.Z || v0.S);   // bought in the newspaper / sold from stock
          add(K); if (hasB) { add(B); plus(pr, B, -np(k)); } if (hasO) { add(O); plus(pr, O, val(k, L)); }
          rows.push({ a: Object.assign({}, use, { [Kq]: -1 }, hasB ? { [B]: -1 } : {}), s: '<=', b: 0 });                 // queued ≤ in stock at the start
          const bal = Object.assign({ [K]: 1, [Kq]: -1 }, hasB ? { [B]: -1 } : {}, hasO ? { [O]: 1 } : {});
          for (const n in use) plus(bal, n, use[n]); for (const n in made) plus(bal, n, -made[n]);
          rows.push({ a: bal, s: '=', b: 0 }); }
      }
      // whole products: what is queued at a return is a whole number of runs. A product longer than T that the plan
      // cannot queue at one return of the cycle (extra production: the same every return; a line product longer than 2T)
      // is queued c at a time, c whole, each batch ready k = ⌈t ÷ T⌉ returns later: its runs per return × k is whole
      const batch = {};
      V.forEach((v, i) => { if (v.kind !== 'building') return; const t = I[v.k].t, k = Math.ceil(t / T - 1e-9), a = {};
        if (v.Z) { if (t <= T) return; a[`z${i}`] = k; }
        else { if (t <= 2 * T) return; for (let p = 0; p < 2; p++) for (const md of ['s', 'x']) if (has.has(`${md}${p}_${i}`)) a[`${md}${p}_${i}`] = k / 2; }
        if (!Object.keys(a).length) return; add(`n_${i}`, null, true); a[`n_${i}`] = -1; rows.push({ a, s: '=', b: 0 });
        (batch[v.u] = batch[v.u] || []).push(i); if (v.Z && yOf[`z${i}`]) rows.push({ a: { [`n_${i}`]: 1, [yOf[`z${i}`]]: -1 }, s: '<=', b: 0 }); });
      // a batch is one run per machine (2 runs one after the other on a machine would not be ready k returns later)
      for (const u in batch) rows.push({ a: Object.fromEntries(batch[u].map(i => [`n_${i}`, 1])), s: '<=', b: machOf(Q, u, L) });
      // the fields of each crop are split evenly between the 2 phases where the profit allows it (d…: how far apart the
      // phases are), so every phase sows for the line and for the animals instead of one phase doing all of one
      // (the runs of a building's product too, with less weight: a queue spread over both returns rather than piled on one)
      bal = {}; V.forEach((v, i) => { const r = v.kind === 'crop' ? 'h' : v.kind === 'building' && !v.Z ? 's' : null; if (!r) return;
        const d = `d${i}`; add(d); bal[d] = r === 'h' ? BAL_W : BAL_W / 10;
        rows.push({ a: { [d]: 1, [`${r}0_${i}`]: -1, [`${r}1_${i}`]: 1 }, s: '>=', b: 0 }, { a: { [d]: 1, [`${r}0_${i}`]: 1, [`${r}1_${i}`]: -1 }, s: '>=', b: 0 }); });
      // step 1: the highest profit (an animal kind is fed only when that adds to it); step 2: with that, fields split evenly first, then the least building time
      const opt = { presolve: 'on', mip_rel_gap: 1e-4, time_limit: 60 };
      const o1 = {}; for (const n in pr) plus(o1, n, pr[n]); for (const n in obj) plus(o1, n, obj[n]);
      const r1 = highs.solve(milpText(names, ints, ub, rows, o1), opt);
      if (!/Optimal|Time limit/.test(r1.Status)) throw new Error('MILP ' + r1.Status);
      R = r1; x = n => { const c = R.Columns[n]; return c ? Math.max(0, c.Primal) : 0; };
    };
    // step 2 (once the extra production is settled): with the animals fed and the profit of step 1 kept, fields and runs
    // split evenly, then the least building time; a step 2 stopped by its time limit without a plan keeps step 1's
    const refine = () => {
      const plus = (o, n, q) => { if (q) o[n] = (o[n] || 0) + q; }, r1 = R;
      const v1 = n => { const c = r1.Columns[n]; return c ? c.Primal : 0; };
      const fedN = Object.keys(fed).reduce((s, n) => s + v1(n), 0), prof1 = Object.keys(pr).reduce((s, n) => s + pr[n] * v1(n), 0);
      rows.push({ a: fed, s: '>=', b: fedN - 1e-6 });
      rows.push({ a: pr, s: '>=', b: prof1 - Math.abs(prof1) * 1e-7 - 1e-4 });
      // (a machine count is only bounded from below by its runs: without a cost the solver may keep idle machines; each one
      //  kept costs a little, so machines with nothing to do stay free)
      const o2 = {}; for (const n in tm) plus(o2, n, tm[n]); for (const n in obj) plus(o2, n, -obj[n]); for (const n of ints) if (/^y/.test(n)) plus(o2, n, Y_EPS); for (const n in bal) plus(o2, n, bal[n]);
      const res = highs.solve(milpText(names, ints, ub, rows, o2, 'Minimize'), { presolve: 'on', mip_rel_gap: 1e-4, time_limit: 20 });
      const ok = /Optimal|Time limit/.test(res.Status) && names.every(n => res.Columns[n] && Number.isFinite(res.Columns[n].Primal));
      if (ok) R = res;
    };
    const lineRuns = (v, i) => [0, 1].reduce((s, p) => s + x(`s${p}_${i}`) + x(`x${p}_${i}`), 0);
    for (let round = 0; ; round++) {
      setZ(); solve();
      const feeds = V.filter((v, i) => v.Z && V.some((o, j) => o.kind === 'building' && !o.Z && lineRuns(o, j) > 1e-6 && I[o.k].ing.some(([a]) => a === v.k)));
      if (!feeds.length || round >= 8) break;
      for (const v of feeds) lineOnly.add(v.k);
    }
    refine();

    // ---------- results ----------
    // machines a product takes in phase p (a product longer than T: the machines kept for it, busy in both phases); only
    // products with runs count
    const machRun = (v, i, p) => ['s', 'x'].reduce((n, md) => { const r = `${md}${p}_${i}`, y = yOf[r]; return n + (y && x(r) > 1e-6 ? Math.round(x(y)) : 0); }, 0);
    const runsOf = (v, i, p) => v.kind === 'crop' ? x(`h${p}_${i}`) : v.kind === 'animal' ? x(`a${p}_${i}`) : v.Z ? x(`z${i}`) : x(`s${p}_${i}`) + x(`x${p}_${i}`);
    const cyc = f => f(0) + f(1);
    // the animals are not shown; the feed they eat is shown on its own product card (with what is sold of it), marked
    // "animals first". Feed made only to be sold has no mark.
    const feedOf = {}; V.forEach((v, i) => { if (v.kind === 'animal') for (const [a, qq] of I[v.k].ing) (feedOf[a] = feedOf[a] || []).push([i, qq]); });
    const eaten = k => cyc(p => (feedOf[k] || []).reduce((s, [i, qq]) => s + qq * x(`a${p}_${i}`), 0));             // per cycle
    const eatF = {};   // part of a feed's runs the animals eat
    V.forEach((v, i) => { if (v.kind !== 'building' || !feedOf[v.k]) return;
      const made = v.Z ? 2 * x(`z${i}`) * I[v.k].y : cyc(p => x(`s${p}_${i}`)) * I[v.k].y; if (made > 1e-9 && eaten(v.k) > 1e-9) eatF[i] = Math.min(1, eaten(v.k) / made); });
    const soldF = (v, i) => { const made = cyc(p => x(`s${p}_${i}`)) * I[v.k].y; return made > 1e-9 ? Math.min(1, cyc(p => x(`o${p}_${sid(v.k)}`)) / made) : 0; };   // share sold
    const cropSold = (v, i) => { const net = (I[v.k].y - 1) * cyc(p => runsOf(v, i, p)), sold = cyc(p => x(`o${p}_${sid(v.k)}`)); return net > 1e-9 && sold >= net - 1e-6; };
    const shownRuns = (v, i, p) => runsOf(v, i, p);
    const ingOf = (k, p) => I[k].ing.filter(([a]) => !(I[k].kind === 'crop' && a === k)).map(([a, q]) => ({ k: a, q, kind: (a in I) ? I[a].kind : null,
      news: inNews(a) && st.has(a) && (p == null ? x(`b0_${sid(a)}`) + x(`b1_${sid(a)}`) : x(`b${p}_${sid(a)}`)) > 1e-6 }));   // "bought in the newspaper": only what the plan buys (extra production: bought at a return)
    const node = (v, i, r, p) => { const it = I[v.k], flex = FLEX.has(v.u), real = runsOf(v, i, p);
      if (v.kind === 'crop') { const c = { k: v.k, u: 'Field', kind: 'crop', runs: r, cnt: F, v: perRunProfit(v.k, L), t: it.t, y: it.y, ing: [], sale: cropSold(v, i) };
        if (v.ev > 1) c.every = v.ev;   // ripe after ev returns (whole)
        return c; }   // runs: fields sown at this return (harvested ev returns later)
      const m = flex ? machOf(Q, v.u, L) : v.Z ? Math.round(x(`yz${i}`)) : machRun(v, i, p), sl = slotsOf(Q, v.u);
      const n = { k: v.k, u: v.u, kind: 'building', runs: r, cnt: machOf(Q, v.u, L), mach: m, slots: sl, v: perRunProfit(v.k, L), t: it.t, y: it.y, dia: hasDia(v.k), ing: ingOf(v.k, v.Z ? null : p) };
      if (eatF[i]) n.pri = true;   // feed the animals eat (first)
      if (v.Z) n.extra = true;
      else { n.line = x(`s${p}_${i}`) * Math.max(0, 1 - (eatF[i] || 0) - soldF(v, i)); n.sale = !(n.line > 1e-6) && !n.pri; }   // for the line (what is sold and the feed eaten left out), or only sold
      if (!flex && it.t <= T && sl * it.t < T - 1e-9 && real >= m * sl - 1e-6) n.qEnd = sl * it.t;   // too few slots: the queue ends before the player is back
      if (it.t > T) n.keep = Math.ceil(it.t / T - 1e-9);   // longer than T: the returns until a run started at a return is ready (whole)
      // what to queue (whole): the runs queued at this return; a product queued c at a time (see "whole products"): c
      if (v.Z ? it.t > T : it.t > 2 * T) { n.q = Math.round((v.Z ? x(`z${i}`) : (x(`s0_${i}`) + x(`s1_${i}`)) / 2) * n.keep); n.prep = n.q; }   // what the batch needs when queued
      return n; };
    // profit of a section: the value each step adds (its products at their price − its ingredients at theirs), so the
    // phases and the extra production add up to the plan's profit
    const ph = [0, 1].map(p => {
      const nodes = []; let profit = 0, supply = 0;
      V.forEach((v, i) => { if (v.Z) return; const real = runsOf(v, i, p); profit += real * perRunProfit(v.k, L);
        if (v.S) supply += x(`s${p}_${i}`) * Math.max(0, 1 - (eatF[i] || 0) - soldF(v, i)) * I[v.k].t;   // what it makes for the line (what is sold and the feed eaten left out)
        if (v.kind === 'animal') return; const r = shownRuns(v, i, p); if (!(r >= 0.02)) return;   // less than 1 run in 50 phases: not shown
        // a line batch (longer than 2T) is queued in one phase: the one with more of its runs
        if (v.kind === 'building' && !v.Z && I[v.k].t > 2 * T) { const o = x(`s${1 - p}_${i}`); if (o > r + 1e-6 || (Math.abs(o - r) <= 1e-6 && p === 1)) return; }
        nodes.push(node(v, i, r, p)); });
      // buildings (or some of their copies) with nothing to do in the phase (a long product keeps them busy); animals not fed
      const usedM = {}, flexOn = new Set();
      V.forEach((v, i) => { if (v.kind !== 'building' || v.Z) return;
        if (FLEX.has(v.u)) { if (runsOf(v, i, p) > 1e-6) flexOn.add(v.u); return; }
        usedM[v.u] = (usedM[v.u] || 0) + machRun(v, i, p); });
      // habitats not fed in the phase (and their animals)
      const notFed = V.map((v, i) => { if (v.kind !== 'animal') return null; const fa = Math.round(x(I[v.k].t > T ? `fa_${i}` : `fa${p}_${i}`)), free = v.H - fa;
        return free > 0 ? { u: v.u, k: v.k, hab: v.hab, free, n: free * v.cap } : null; }).filter(Boolean);
      // fields really free in the phase (shown under the extra production)
      let taken = 0; V.forEach((v, i) => { if (v.kind === 'crop') taken += x(`h${p}_${i}`) * busy(v.ev, 0) + x(`h${1 - p}_${i}`) * busy(v.ev, 1); });
      const idleF = F - taken > 0.05 ? F - taken : 0;
      return { nodes, profit, supply, usedM, flexOn, notFed, idleF };
    });
    // a machine running a product longer than T is still busy with it in the other phase
    // (and one whose queue from the other phase runs past the return: more than T of work for its machines)
    const longM = {}; V.forEach((v, i) => { if (long(v) && !v.Z) longM[v.u] = (longM[v.u] || 0) + Math.max(machRun(v, i, 0), machRun(v, i, 1)); });
    for (const P of ph) for (const u in longM) P.usedM[u] = Math.max(P.usedM[u] || 0, longM[u]);
    V.forEach((v, i) => { if (v.kind !== 'building' || v.Z || FLEX.has(v.u)) return;
      for (const p of [0, 1]) { const m = machRun(v, i, p); if (m && x(`s${p}_${i}`) * w(v.k) > m * T + 1e-6) ph[1 - p].usedM[v.u] = Math.max(ph[1 - p].usedM[v.u] || 0, m); } });
    // extra production (per return)
    const extra = []; let extraProfit = 0; const zM = {}, zFlex = new Set();
    V.forEach((v, i) => { if (!v.Z) return; const real = x(`z${i}`); if (real < 1e-6) return; extraProfit += real * perRunProfit(v.k, L);
      if (FLEX.has(v.u)) zFlex.add(v.u); else zM[v.u] = (zM[v.u] || 0) + Math.round(x(`yz${i}`));
      const r = shownRuns(v, i, 0); if (r >= 0.02) extra.push(node(v, i, r, null)); });
    for (const P of ph) {
      P.unused = buildings(L).map(({ u }) => { const m = machOf(Q, u, L); if (m <= 0) return null;
        if (FLEX.has(u)) return P.flexOn.has(u) || zFlex.has(u) ? null : { u, free: m, m };
        const free = m - (P.usedM[u] || 0) - (zM[u] || 0); return free > 0 ? { u, free, m } : null; }).filter(Boolean);
      delete P.usedM; delete P.flexOn;
    }
    const swap = ph[1].supply > ph[0].supply + 1e-6; if (swap) ph.reverse();   // the phase that makes more for the line is the main phase
    // what to prepare when a phase starts: the ingredients of what is shown (from stock, the newspaper or outside the line)
    const prepOf = nodes => { const need = {}; for (const n of nodes) for (const [a, qq] of I[n.k].ing) if ((a in I) && (val(a, L) > 0 || st.has(a))) need[a] = (need[a] || 0) + qq * (n.prep != null ? n.prep : n.runs);
      return Object.entries(need).filter(([, n]) => n > 1e-3).map(([k, n]) => ({ k, n })); };
    for (const P of ph) P.prep = prepOf(P.nodes);
    const extraPrep = prepOf(extra);
    // fruit trees (not limited): the minimum number, per section that uses their fruit
    const fruitUse = nodes => { const u = {}; for (const n of nodes) for (const i of n.ing) if (i.kind === 'tree') u[i.k] = (u[i.k] || 0) + n.runs * i.q; return u; };
    const treesOf = u => Object.entries(u).filter(([, n]) => n > 1e-6).map(([k, n]) => ({ k, u: I[k].src, cnt: Math.ceil(n * every(I[k].t) / I[k].y - 1e-9) }))
      .sort((a, b) => b.cnt - a.cnt || (a.u < b.u ? -1 : 1));
    for (const P of ph) P.trees = treesOf(fruitUse(P.nodes));
    const extraTrees = treesOf(fruitUse(extra));
    // the longest time the queues can last: the longest product a building can make here × its queue slots
    const lim = [];
    for (const { u } of buildings(L)) { if (machOf(Q, u, L) <= 0 || !byU[u]) continue;
      lim.push({ u, q: slotsOf(Q, u) * Math.max(...byU[u].map(i => I[V[i].k].t)) }); }
    const tMax = lim.length ? Math.min(...lim.map(x => x.q)) : Infinity;
    const short = lim.filter(x => x.q < T - 1e-9).sort((x, y) => x.q - y.q);
    // everything the plan does, hidden parts included (animals, their feed): for checking, not shown
    const work = [0, 1].map(p => V.map((v, i) => v.Z ? null : { k: v.k, u: v.u, kind: v.kind, runs: runsOf(v, i, p), occ: v.kind === 'crop' ? x(`h0_${i}`) * busy(v.ev, p) + x(`h1_${i}`) * busy(v.ev, (p + 1) % 2) : undefined, ev: v.ev, mach: v.kind === 'building' && !FLEX.has(v.u) ? machRun(v, i, p) : null, long: long(v), line: v.S ? x(`s${p}_${i}`) : 0 }).filter(w => w && (w.runs > 1e-9 || w.occ > 1e-9)));
    const zwork = V.map((v, i) => v.Z && x(`z${i}`) > 1e-9 ? { k: v.k, u: v.u, runs: x(`z${i}`), mach: FLEX.has(v.u) ? null : Math.round(x(`yz${i}`)) } : null).filter(Boolean);
    if (swap) work.reverse();
    const profit = Object.keys(pr).reduce((s, n) => s + pr[n] * x(n), 0);
    return Object.assign(out, { phases: ph, extra, extraProfit, extraTrees, extraPrep, fields: F, tMax, short, status: R.Status, profit, work, zwork });
  }

  // ---------- Per hour: the chain behind a product (the buildings and fields that make its ingredients) ----------
  function chainOf(k, L) {
    const seen = new Map(), st = [k];
    while (st.length) { const x = st.pop(); if (seen.has(x)) continue;
      seen.set(x, { k: x, u: I[x].src, kind: I[x].kind, t: I[x].t, y: I[x].y, dia: hasDia(x), ing: I[x].kind === 'crop' ? [] : ingl(x) });
      if (I[x].kind === 'crop') continue;   // a field: its seed is the crop itself
      for (const [a] of I[x].ing) if (a !== x && (a in I) && (I[a].kind === 'building' || I[a].kind === 'crop') && newsPrice(a, L) == null && I[a].level <= L) st.push(a); }
    return [...seen.values()];
  }

  // ---------- Table: exact numbers (wheat and corn at their real price here) ----------
  function tableRows() {
    const rp = k => (k in I) && !I[k].nosell ? I[k].price : 0;
    const rows = [];
    for (const k in I) { const it = I[k];
      const iv = it.ing.reduce((s, [a, q]) => s + q * rp(a), 0), xl = it.y * rp(k) - iv;
      rows.push({ k, u: it.src, lv: it.level, t: it.t || null, p: it.p1, p10: it.nosell ? 0 : R1(it.price * 10), y: it.y,   // p10: max price of a stack of 10
        ing: it.ing.map(([a, q]) => ({ k: a, q })),
        iv: R1(iv), xl: R1(xl), xh: it.t > 0 ? R1(xl * 60 / it.t) : null }); }
    return rows;
  }
  const flex = () => [...FLEX].sort((a, b) => (a === 'Smelter') - (b === 'Smelter'));
  return { perHour, perRun, phases, chainOf, table: tableRows, perRunProfit, perHourProfit, val, newsPrice, setNews, stackMax, newsFix, flex, buildings, SLOTS, slotMax };
}
const API = { makeCalc, DIAMOND };
if (typeof module !== 'undefined') module.exports = API; else root.HDCalc = API;
})(typeof window !== 'undefined' ? window : globalThis);
