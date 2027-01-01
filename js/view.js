// Hay Day Production Calculator – what is shown on the page: cards, diagrams with arrows, automatic layout, search, table.
(function (root) {
'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = x => String(x).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().trim();
const ink = c => { const m = String(c).match(/^#([0-9a-f]{6})$/i); if (!m) return '#fff'; const n = parseInt(m[1], 16); return (0.299 * (n >> 16 & 255) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)) > 165 ? '#1d1a16' : '#fff'; };
let C = null;            // context: { S, item(k), src(k), link(k, isSrc), color(k), L, view }
const fmt = n => (+n).toLocaleString(C.S.loc, { maximumFractionDigits: 1 });
const fmtR = n => (+n).toLocaleString(C.S.loc, { maximumFractionDigits: Math.abs(n) < 1 ? 2 : 1 });
const pct = x => (x * 100).toLocaleString(C.S.loc, { maximumFractionDigits: 0 }) + '%';
const ft = m => { if (m == null || !m) return '—'; m = Math.round(m * 100) / 100; const h = Math.floor(m / 60), r = Math.round((m - h * 60) * 100) / 100;
  return h ? (r ? `${h} ${C.S.h} ${r} ${C.S.min}` : `${h} ${C.S.h}`) : `${r} ${C.S.min}`; };
const T = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k]);
const wl = (k, isSrc) => { const n = isSrc ? C.src(k) : C.item(k); return `<a class="wk" href="${esc(C.link(k, isSrc))}" target="_blank" rel="noopener">${esc(n)}</a>`; };
const note = t => ` <span class="qq">· ${t}</span>`;
const coin = (v, unit) => v != null ? ` <span class="xu">${fmt(v)} ${unit}</span>` : '';
const ingDesc = k => { const p = C.newsP(k); return p != null ? T(C.S.newsAt, { p: fmt(p) }) : ''; };   // a newspaper item counts the player's price
const ingLi = (i, fk) => { const f = fk && fk.has(i.k);
  return `<li${f ? ' class="fk"' : ''}><span class="${f ? 'fkc' : 'in'}" data-r="${esc(i.k)}">${wl(i.k)}</span>${i.q !== 1 ? ` <span class="qq">×${esc(i.q)}</span>` : ''}${ingDesc(i.k) ? note(ingDesc(i.k)) : ''}</li>`; };
const ingUl = (ing, fk) => (ing || []).length ? `<ul class="ing">${ing.map(i => ingLi(i, fk)).join('')}</ul>` : '';
const mhead = (u, cnt, extra) => { const c = C.color(u);
  return `<div class="th"><span class="mch" style="background:${c};color:${ink(c)}">${wl(u, true)}</span>${cnt > 1 ? ` <span class="q">×${fmt(cnt)}</span>` : ''}${extra || ''}</div>`; };

// ---------- cards of the Per hour / Per run tabs ----------
function bestCard(x, unit) {
  const p = q => `<div class="pblk"><div><span class="pc pk">${wl(q.k)}</span>${q.y > 1 ? ` <span class="qq">×${q.y}</span>` : ''}${note(ft(q.t))}${coin(q.v, unit)}${q.dia ? note(C.S.dia) : ''}</div>${ingUl(q.ing)}</div>`;
  const nd = (x.nd || []).map(q => `<div class="pblk"><div><span class="pc sup">${wl(q.k)}</span>${q.y > 1 ? ` <span class="qq">×${q.y}</span>` : ''}${note(ft(q.t))}${coin(q.v, unit)}${note(C.S.nodia)}</div>${ingUl(q.ing)}</div>`).join('');
  return `<div class="tb">${mhead(x.u, x.c)}${x.ps.map(p).join('')}${nd}</div>`;
}
function renderBest(d, legend, unit) {
  return `<p class="legend">${legend}</p>` + newsPanel() + (d.length ? seg(C.S.viewC, 'c') + (C.recView === 't' ? `<div class="ptab"></div>` : `<div class="tbls">${d.map(x => bestCard(x, unit)).join('')}</div>`) : `<p class="note">${C.S.none}</p>`);
}

// ---------- diagrams: an arrow from the building that makes an ingredient to the one that uses it ----------
function stableSort(arr, key) { return arr.map((v, i) => [key(v), i, v]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[2]); }
function graphs(nodes) {      // nodes: [{k, ing:[{k}] , ...}] -> connected chains laid out in columns
  const S = new Map(); nodes.forEach(n => S.set(n.k, n));
  const E = []; for (const n of nodes) for (const i of n.ing) if (S.has(i.k) && i.k !== n.k) E.push([i.k, n.k]);
  const comp = {}; for (const k of S.keys()) comp[k] = k; const f = x => { while (comp[x] !== x) x = comp[x]; return x; };
  for (const [a, b] of E) comp[f(a)] = f(b);
  const G = new Map(); for (const k of S.keys()) { const r = f(k); if (!G.has(r)) G.set(r, []); G.get(r).push(k); }
  const out = [];
  for (const ks of G.values()) {
    const ns = new Set(ks), par = {}, ch = {};
    for (const n of ns) { par[n] = E.filter(e => e[1] === n).map(e => e[0]); ch[n] = E.filter(e => e[0] === n).map(e => e[1]); }
    const lay = {}; const lv = n => { if (!(n in lay)) { lay[n] = 0; lay[n] = 1 + Math.max(-1, ...par[n].map(lv)); } return lay[n]; };
    for (const n of ns) lv(n);
    for (const n of [...ns].sort((a, b) => lay[b] - lay[a])) if (ch[n].length) lay[n] = Math.min(...ch[n].map(c => lay[c])) - 1;
    const nr = Math.max(...Object.values(lay)) + 1, rows = Array.from({ length: nr }, () => []);
    for (const n of [...ns].sort((a, b) => C.item(a).localeCompare(C.item(b)))) rows[lay[n]].push(n);
    for (let it = 0; it < 4; it++) {
      for (let r = 1; r < rows.length; r++) { const pos = {}; rows[r - 1].forEach((n, i) => pos[n] = i);
        rows[r] = stableSort(rows[r], n => { const ps = par[n].filter(a => a in pos); return ps.length ? ps.reduce((s, a) => s + pos[a], 0) / ps.length : 99; }); }
      for (let r = rows.length - 2; r >= 0; r--) { const pos = {}; rows[r + 1].forEach((n, i) => pos[n] = i);
        rows[r] = stableSort(rows[r], n => { const cs = ch[n].filter(c => c in pos); return cs.length ? cs.reduce((s, c) => s + pos[c], 0) / cs.length : 99; }); }
    }
    const val = [...ns].reduce((s, k) => s + (S.get(k).runs || 0) * (S.get(k).v || 0), 0);
    out.push({ n: Object.fromEntries([...ns].map(k => [k, S.get(k)])), r: rows.filter(r => r.length), e: E.filter(([a]) => ns.has(a)), val });
  }
  return out.sort((a, b) => Object.keys(b.n).length - Object.keys(a.n).length || b.val - a.val);
}
const er = (g, card) => { const fk = {}; g.e.forEach(([a, b]) => (fk[b] = fk[b] || new Set()).add(a));
  return `<div class="er" data-e='${esc(JSON.stringify(g.e.map(([a, b]) => [a, b, a])))}'><svg></svg>${g.r.map(r => `<div class="col">${r.map(k => card(g.n[k], fk[k])).join('')}</div>`).join('')}</div>`; };

// ---------- Recommend: the line for each countdown ----------
// sources that make only one thing (a fruit tree, an animal, a bee hive…) are not drawn and not named: nobody forgets where they come from
const srcNote = i => { if (i.news) return '← ' + esc(C.S.newsSrc); if (!i.from || C.single(i.k)) return ''; return '← ' + esc(i.kind === 'crop' ? C.src('Field') : C.src(i.from)); };
const ONE = n => C.single(n.k);
const planIng = (ing, fk) => (ing || []).length ? `<ul class="ing">${ing.map(i => { const f = fk && fk.has(i.k);
  return `<li${f ? ' class="fk"' : ''}><span class="${f ? 'fkc' : 'in'}" data-r="${esc(i.k)}">${wl(i.k)}</span>${i.q !== 1 ? ` <span class="qq">×${esc(i.q)}</span>` : ''}${f ? '' : (srcNote(i) ? note(srcNote(i)) : '')}</li>`; }).join('')}</ul>` : '';
// queue slots (for all buildings of a kind: slots of 1 building × buildings) and number of buildings, kept in the browser
function qctl(u) {
  const q = C.queue(u); if (!q) return ''; const S = C.S, m = Math.max(1, q.m), id = esc(u);
  return `<span class="qc"><label>${esc(S.qSlot)} <input type="number" class="qi" data-u="${id}" data-f="s" min="${m}" max="${m * C.slotMax}" step="${m}" value="${q.s * m}"${q.m ? '' : ' disabled'}></label>`
    + `<label>${esc(S.qMach)} <input type="number" class="qi" data-u="${id}" data-f="m" min="0" max="${q.n}" step="1" value="${q.m}"><span class="q">/${q.n}</span></label></span>`;
}
function qPanel() {
  const S = C.S; if (!C.buildings.length) return '';
  return `<details class="qset"${C.qOpen ? ' open' : ''}><summary>${esc(S.qSet)}</summary><div class="qlist">${C.buildings.map(({ u }) => { const c = C.color(u);
    return `<div class="qr"><span class="mch" style="background:${c};color:${ink(c)}">${wl(u, true)}</span>${qctl(u)}</div>`; }).join('')}</div></details>`;
}
function recCard(n, fk) {
  const S = C.S;
  if (n.kind === 'tree') return `<div class="tb" data-id="${esc(n.k)}">${mhead(n.u, 0)}<div class="pcs"><div><span class="pc pk" data-r="__pk">${wl(n.k)}</span> <span class="xu">${T(S.treesN, { n: fmt(n.cnt) })}</span>${note(ft(n.t))}</div></div></div>`;
  const runs = n.kind === 'crop' ? T(S.fieldsN, { n: fmtR(n.runs) }) : '×' + fmtR(n.runs);
  const info = [n.every > 1 ? T(S.everyK, { k: n.every }) : null, n.qEnd ? T(S.qEnd, { t: ft(n.qEnd) }) : null,
    n.kind !== 'crop' && n.share < 0.9995 ? T(S.time, { p: pct(n.share) }) : null].filter(Boolean).join(' · ');
  const alt = (n.alt || []).map(a => `<div class="pblk alt"><div><span class="pc pk">${wl(a.k)}</span>${note(ft(a.t))}${coin(a.v, S.perrun)}${note(S.alt)}${a.dia ? note(S.dia) : ''}</div>${planIng(a.ing)}</div>`).join('');
  return `<div class="tb" data-id="${esc(n.k)}">${mhead(n.u, n.kind === 'crop' ? 0 : n.mach != null ? n.mach : n.cnt, n.kind === 'building' ? qctl(n.u) : '')}<div class="pcs"><div><span class="pc pk" data-r="__pk">${wl(n.k)}</span> <span class="qq">${runs}</span>${note(ft(n.t))}${coin(n.v, S.perrun)}${n.dia ? note(S.dia) : ''}</div>${info ? `<div class="qq sh">${info}</div>` : ''}</div>${planIng(n.ing, fk)}${alt}</div>`;
}
// diagram (or cards) / table switch, shared by Recommend, Per hour and Per run
// icons, kept in the bottom-right corner of the screen; the name is in the tooltip and for screen readers
const ICO = {
  d: '<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="1.5" y="3" width="6" height="4.5" rx="1"/><rect x="12.5" y="3" width="6" height="4.5" rx="1"/><rect x="12.5" y="12.5" width="6" height="4.5" rx="1"/><path d="M7.5 5.25h5M10 5.25v9.5h2.5" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>',
  c: '<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="2" y="2" width="7" height="7" rx="1.5"/><rect x="11" y="2" width="7" height="7" rx="1.5"/><rect x="2" y="11" width="7" height="7" rx="1.5"/><rect x="11" y="11" width="7" height="7" rx="1.5"/></svg>',
  t: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M2.5 3.5h15v13h-15zM2.5 7.5h15M2.5 12h15M8 7.5v9" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>' };
const seg = (d, ic) => { const m = C.recView, t = C.S.viewT;
  return `<div class="seg2 fab" role="group"><button type="button" class="pill" data-rv="d" aria-pressed="${m === 'd'}" aria-label="${esc(d)}" title="${esc(d)}">${ICO[ic || 'd']}</button><button type="button" class="pill" data-rv="t" aria-pressed="${m === 't'}" aria-label="${esc(t)}" title="${esc(t)}">${ICO.t}</button></div>`; };
// rows of the Per hour / Per run table: the product(s) each building would run, by the tab's profit
function bestRows(data, rows, by) {
  const byK = new Map(rows.map(r => [r.k, r])), keys = [...new Set(data.flatMap(x => x.ps.concat(x.nd || []).map(q => q.k)))];
  return keys.map(k => byK.get(k)).filter(Boolean).sort((a, b) => (b[by] ?? -Infinity) - (a[by] ?? -Infinity) || C.item(a.k).localeCompare(C.item(b.k)));
}
// rows of a phase table: one group per chain
function phaseRows(nodes, rows) {
  const byK = new Map(rows.map(r => [r.k, r])), loc = C.S.loc, out = [], done = new Set();
  // one group per chain: a product that is sold, with everything the line makes for it (ingredients before what uses
  // them); the chain that earns the most in the phase comes first; a product shared by chains shows in the first one
  // animals link a feed to what is made from their goods, so they join the chains, though they get no row
  const N = new Map(nodes.filter(n => n.kind !== 'tree').map(n => [n.k, n]));
  const ins = k => N.get(k).ing.map(i => i.k).filter(a => a !== k && N.has(a));
  const fed = new Set(); for (const k of N.keys()) for (const a of ins(k)) fed.add(a);
  const byName = (a, b) => C.src(N.get(a).u).localeCompare(C.src(N.get(b).u), loc) || C.item(a).localeCompare(C.item(b), loc);
  const up = (k, seen = new Set()) => { if (seen.has(k)) return seen; seen.add(k); for (const a of ins(k)) up(a, seen); return seen; };
  const earn = ks => [...ks].reduce((s, k) => s + (N.get(k).runs || 0) * (N.get(k).v || 0), 0);
  const ends = [...N.keys()].filter(k => !fed.has(k)).map(k => ({ k, v: earn(up(k)) })).sort((a, b) => b.v - a.v || byName(a.k, b.k));
  const emit = k => { if (done.has(k)) return; done.add(k); for (const a of ins(k).sort(byName)) emit(a); if (byK.has(k) && !ONE(N.get(k))) out.push(byK.get(k)); };
  for (const e of ends) emit(e.k);
  for (const k of [...N.keys()].sort(byName)) emit(k);   // a loop with no product sold outside it
  return out;
}
// short lists under a section title (stock to have, newspaper to buy, buildings not used, animals not fed) as chips,
// so a long list wraps into a compact block instead of one long line
const chipRow = (label, items) => items.length ? `<div class="prow"><span class="pl">${esc(label)}</span><span class="chips">${items.join('')}</span></div>` : '';
const chip = (name, n, title, more) => `<span class="chip"${title ? ` title="${esc(title)}"` : ''}>${name}${n != null ? ` <b>${esc(n)}</b>` : ''}${more || ''}</span>`;
const up = n => fmt(Math.ceil(n - 1e-6));
// fruit: the fruit to have, with the minimum number of its trees, e.g. "Cherry ×12 (at least 5 Cherry Trees)"
function prepRow(items, trees) {
  const loc = C.S.loc, tr = new Map(trees.map(t => [t.k, t]));
  return chipRow(C.S.prep, items.slice().sort((a, b) => C.item(a.k).localeCompare(C.item(b.k), loc)).map(x => { const t = tr.get(x.k);
    return chip(wl(x.k), '×' + up(x.n), null, t ? ` <span class="q">(${T(esc(C.S.treeAt), { n: fmt(t.cnt), tree: wl(t.u, true) })})</span>` : ''); }));
}
function phaseInfo(p) {
  const S = C.S;
  const rows = prepRow(p.prep, p.trees)
    + chipRow(S.unused, p.unused.map(x => chip(wl(x.u, true), x.m > 1 && x.free < x.m ? '×' + x.free : null))
      .concat(p.notFed.map(a => chip(wl(a.u, true), null, a.long ? S.longT : null))));
  return rows ? `<div class="pinfo">${rows}</div>` : '';
}
const extraInfo = d => { const r = prepRow(d.extraPrep || [], d.extraTrees || []); return r ? `<div class="pinfo">${r}</div>` : ''; };
function renderRec(d) {
  const S = C.S, mode = C.recView;
  // the countdown sits to the right of the description (below it on a narrow screen)
  // the queues run out before the player comes back: warned under the countdown
  const warn = !d.bad && d.short && d.short.length ? `<p class="twarn" role="status">${T(esc(S.warnT), { t: esc(ft(d.tMax)), list: d.short.map(x => `${wl(x.u, true)} (${esc(ft(x.q))})`).join(', ') })} <button type="button" class="pill lite" data-tab="p">${esc(S.tP)}</button></p>` : '';
  let h = `<div class="rhead"><div class="rmain"><p class="legend">${esc(S.legendM)}</p>${qPanel()}${newsPanel()}</div><div class="rside"><div id="tmr" class="tmr" role="group" aria-label="${esc(S.tAway)}"></div>${warn}</div></div>`;
  if (d.bad) return h + `<p class="note">${S.badT}</p>`;
  h += `<div class="rtop"><div class="total"><span class="tl">${S.cyc}</span> <b>${fmt(d.total)}</b> <small>${S.coins}</small></div></div>${seg(S.viewD)}`;
  const sec = (key, title, nodes, info, draw) => {
    const head = `<h2 class="phh">${title}</h2>`;
    // table: the title sits on the table's left edge, both centred on the screen
    if (mode === 't') return `<section class="pwrap">${head}${info}<div class="ptab" data-ph="${key}"></div></section>`;
    return head + info + draw(nodes);
  };
  const chains = nodes => { const gs = graphs(nodes.filter(n => !ONE(n)));
    return `<div class="chains">${gs.map(g => Object.keys(g.n).length > 1 ? `<div class="grp"><div class="comps">${er(g, recCard)}</div></div>` : recCard(Object.values(g.n)[0])).join('')}</div>`; };
  d.phases.forEach((p, i) => { h += sec(i, `${i ? S.phSup : S.phMain} <span class="q">· ${fmt(p.profit)} ${S.coins}</span>`, p.nodes, phaseInfo(p), chains); });
  if (d.extra.length) h += sec('x', `${S.extra} <span class="q">· ${fmt(d.extraProfit)} ${S.coins} ${esc(S.perRet)}</span>`, d.extra, extraInfo(d),
    nodes => `<div class="chains">${nodes.map(n => recCard(n)).join('')}</div>`);
  return h;
}
// newspaper list (from the level the newspaper opens): item, amount per return, price; kept in the browser
let NOPEN = (() => { try { return localStorage.getItem('hdpc_nopen') === '1'; } catch (e) { return false; } })();
function newsPanel() {
  const S = C.S;
  if (C.L == null || C.L < C.newsLevel) return `<p class="qq nlow">${esc(T(S.newsLow, { news: C.newsLevel }))}</p>`;
  const num = (cls, j, f, v, min, max, step) => `<input type="number" class="${cls}"${j != null ? ` data-i="${j}" data-f="${f}"` : ''} min="${min}"${max != null ? ` max="${max}"` : ''} step="${step}" value="${v == null ? '' : esc(v)}">`;
  const rows = C.news.map((e, j) => `<span class="nname">${wl(e.k)}</span>${num('ni', j, 'n', e.n, 1, 10, 1)}${num('ni', j, 's', e.s, 0, null, 1)}`
    + `<button type="button" class="pill lite ndel" data-i="${j}" aria-label="${esc(S.del)}" title="${esc(S.del)}">×</button>`).join('');
  const opts = C.allItems().map(k => C.item(k)).sort((a, b) => a.localeCompare(b, C.S.loc)).map(n => `<option value="${esc(n)}">`).join('');
  return `<details class="qset nset"${NOPEN ? ' open' : ''}><summary>${esc(S.news)}${C.news.length ? ` <span class="q">(${C.news.length})</span>` : ''}</summary>`
    + `<p class="qq nhint">${esc(S.newsHint)}</p>`
    + `<div class="ngrid"><span class="nh">${esc(S.newsItem)}</span><span class="nh">${esc(S.newsQty)}</span><span class="nh">${esc(S.newsPrice)}</span><span></span>${rows}`
    + `<input class="nin" list="nitems" placeholder="${esc(S.newsItem)}" aria-label="${esc(S.newsItem)}">${num('nq', null, null, 10, 1, 10, 1)}${num('np', null, null, null, 0, null, 1)}`
    + `<button type="button" class="pill lite nbtn">${esc(S.newsAdd)}</button></div><datalist id="nitems">${opts}</datalist></details>`;
}
function bindNews(out) {
  const box = out.querySelector('.nset'); if (!box) return;
  box.addEventListener('toggle', () => { NOPEN = box.open; try { localStorage.setItem('hdpc_nopen', NOPEN ? '1' : '0'); } catch (e) {} });
  const list = () => C.news.map(e => Object.assign({}, e));
  const stack = v => Math.max(1, Math.min(10, Math.round(+v) || 1));
  for (const i of box.querySelectorAll('input.ni')) i.addEventListener('change', () => { const l = list(), e = l[+i.dataset.i]; if (!e || i.value === '') return;
    if (i.dataset.f === 'n') e.n = stack(i.value); else { if (!(+i.value >= 0)) return; e.s = +i.value; }
    C.setNews(l); });
  for (const b of box.querySelectorAll('.ndel')) b.addEventListener('click', () => { const l = list(); l.splice(+b.dataset.i, 1); C.setNews(l); });
  const nin = box.querySelector('.nin'), nq = box.querySelector('.nq'), npr = box.querySelector('.np');
  // the name typed (in the page's language or in English) → the item
  const find = v => { const t = norm(v); if (!t) return null; return C.allItems().find(k => norm(C.item(k)) === t || norm(k) === t) || null; };
  nin.addEventListener('change', () => { nin.classList.toggle('bad', !!nin.value && !find(nin.value)); });
  box.querySelector('.nbtn').addEventListener('click', () => { const k = find(nin.value); if (!k) { nin.classList.add('bad'); nin.focus(); return; }
    if (npr.value === '' || !(+npr.value >= 0)) { npr.focus(); return; }
    const l = list().filter(e => e.k !== k); l.push({ k, n: stack(nq.value), s: +npr.value }); C.setNews(l); });
}
// rows of a section table, grouped by chain (see phaseRows); extra production: by profit per return
function extraRows(nodes, rows) { const byK = new Map(rows.map(r => [r.k, r]));
  return nodes.slice().sort((a, b) => b.pv - a.pv).map(n => byK.get(n.k)).filter(Boolean); }

// Per hour: one list for the whole farm, every building running its best product at the same time (all its copies):
// ingredients × 60 ÷ production time; a product that needs diamonds gives way to the one without them, if any.
// Fields are left out (the seed comes from the harvest). Fruit with the minimum number of its trees.
function hourPrepAll(data) {
  const S = C.S, need = {};
  for (const x of data) { if (x.u === 'Field') continue;
    const q = x.ps[0].dia && x.nd && x.nd.length ? x.nd[0] : x.ps[0]; if (!(q.t > 0)) continue;
    for (const i of q.ing || []) if (i.k !== q.k) need[i.k] = (need[i.k] || 0) + i.q * 60 / q.t * (x.c || 1); }
  const chips = Object.entries(need).filter(([, n]) => n > 1e-6).sort((a, b) => C.item(a[0]).localeCompare(C.item(b[0]), S.loc)).map(([k, n]) => { const tr = C.tree(k);
    const more = tr ? ` <span class="q">(${T(esc(S.treeAt), { n: fmt(Math.ceil(n * tr.t / (60 * tr.y) - 1e-9)), tree: wl(tr.u, true) })})</span>` : '';
    return chip(wl(k), '×' + up(n), null, more); });
  const row = chipRow(S.prepH, chips);
  return row ? `<div class="pinfo">${row}</div>` : '';
}
// ---------- Per hour: each building's best product with the chain of buildings behind it ----------
function hourCard(x) {
  const S = C.S, unit = S.perh;
  const roots = x.ps.map(p => Object.assign({}, p, { root: true })).concat((x.nd || []).map(p => Object.assign({}, p, { root: true, ndia: true })));
  const all = new Map(); for (const r of roots) for (const c of (r.chain || [])) if (!all.has(c.k)) all.set(c.k, c);
  for (const r of roots) all.set(r.k, Object.assign({}, all.get(r.k) || {}, r));
  const nodes = [...all.values()];
  const card = (n, fk) => `<div class="tb" data-id="${esc(n.k)}">${mhead(n.u, n.root ? x.c : 0)}<div class="pcs"><div><span class="pc ${n.ndia ? 'sup' : 'pk'}" data-r="__pk">${wl(n.k)}</span>${n.y > 1 ? ` <span class="qq">×${n.y}</span>` : ''}${note(ft(n.t))}${n.root ? coin(n.v, unit) : ''}${n.dia ? note(S.dia) : ''}${n.ndia ? note(S.nodia) : ''}</div></div>${ingUl(n.ing, fk)}</div>`;
  if (nodes.length === 1) return card(nodes[0]);
  const gs = graphs(nodes);
  return `<div class="grp"><div class="comps">${gs.map(g => Object.keys(g.n).length > 1 ? er(g, card) : card(Object.values(g.n)[0])).join('')}</div></div>`;
}

// ---------- arrows and automatic layout (skyline packing) ----------
function arrows() {
  const col = getComputedStyle(document.documentElement).getPropertyValue('--mute').trim() || '#888';
  for (const d of document.querySelectorAll('.er')) {
    const E = JSON.parse(d.dataset.e), R = d.getBoundingClientRect(), sv = d.querySelector('svg');
    sv.setAttribute('width', R.width); sv.setAttribute('height', R.height);
    const pos = (id, r) => { const t = d.querySelector(`[data-id="${CSS.escape(id)}"]`); if (!t) return null; const K = t.closest('.col').getBoundingClientRect(), el = t.querySelector(`[data-r="${CSS.escape(r)}"]`); if (!el) return null;
      let e = el.getBoundingClientRect(); if (r === '__pk') { const g = document.createRange(); g.selectNodeContents(el.parentElement); const w = g.getBoundingClientRect(); e = { left: e.left, right: w.right, top: e.top, height: e.height }; }
      return { cr: K.right - R.left, l: e.left - R.left, r: e.right - R.left, y: e.top - R.top + e.height / 2 }; };
    const lane = {}, cnt = {};
    sv.innerHTML = E.map(([a, b, n]) => { const p = pos(a, '__pk'), q = pos(b, n); if (!p || !q) return ''; const k = Math.round(p.cr); cnt[k] = cnt[k] || 0; const ln = lane[a] ?? (lane[a] = cnt[k]++);
      const x1 = p.r + 5, xm = p.cr + 18 + (ln % 6) * 9, x2 = q.l - 5;
      // one group per arrow: a wide invisible stroke catches the mouse, the arrow lights up on hover
      const d0 = `M${x1} ${p.y}H${xm}V${q.y}H${x2 - 6}`;
      return `<g class="ar" data-a="${esc(a)}" data-b="${esc(b)}" data-n="${esc(n)}"><path class="hit" d="${d0}"/><circle cx="${x1}" cy="${p.y}" r="2.5"/><path class="ln" d="${d0}"/><path class="hd" d="M${x2 - 7} ${q.y - 4.5}L${x2} ${q.y}L${x2 - 7} ${q.y + 4.5}Z"/></g>`; }).join('');
    // hover an arrow, the product it starts from or an ingredient it goes to: every branch from that product lights up
    const key = el => { if (!el || !el.closest) return null; const g = el.closest('.ar'); if (g) return g.dataset.a;
      const r = el.closest('[data-r]'), t = r && r.closest('.tb[data-id]'); if (!t) return null;
      if (r.dataset.r === '__pk') return t.dataset.id;
      const g2 = [...sv.querySelectorAll('.ar')].find(x => x.dataset.b === t.dataset.id && x.dataset.n === r.dataset.r); return g2 ? g2.dataset.a : null; };
    if (d.dataset.hov) continue; d.dataset.hov = '1';   // arrows are redrawn on every layout; the listeners are added once
    let cur = null;
    const end = (id, r) => d.querySelector(`.tb[data-id="${CSS.escape(id)}"] [data-r="${CSS.escape(r)}"]`);
    const show = k => { cur = k; for (const e of d.querySelectorAll('[data-r].lit')) e.classList.remove('lit');
      for (const g of sv.querySelectorAll('.ar')) { const on = k != null && g.dataset.a === k; g.classList.toggle('lit', on);
        if (on) for (const e of [end(g.dataset.a, '__pk'), end(g.dataset.b, g.dataset.n)]) if (e) e.classList.add('lit'); } };
    d.addEventListener('mouseover', e => { const k = key(e.target); if (k != null) show(k); });
    d.addEventListener('mouseout', e => { if (key(e.relatedTarget) !== cur) show(null); });
  }
}
const GX = 80, GY = 44;
function sky(W, mono) { let S = [[0, W, 0]], minY = 0;
  const top = (a, b) => { let m = 0; for (const [x0, x1, y] of S) if (x1 > a + .5 && x0 < b - .5) m = Math.max(m, y); return m; };
  const set = (a, b, y) => { if (b - a < .5) return; const o = []; for (const s of S) { const [x0, x1, yy] = s; if (x1 <= a || x0 >= b) { o.push(s); continue; } if (x0 < a) o.push([x0, a, yy]); if (x1 > b) o.push([b, x1, yy]); } o.push([a, b, y]); o.sort((p, q) => p[0] - q[0]); S = o; };
  const find = it => { const w = Math.min(it.w, W), cs = new Set([0]); for (const [x0, x1] of S) { cs.add(x0); cs.add(x1 - w); cs.add(x1 - w - GX); }
    let best = null; for (const x of cs) { if (x < -.5 || x + w > W + .5) continue; const y = Math.max(top(x, Math.min(W, x + w + GX)), mono ? minY : 0); if (!best || y < best.y - .5 || (Math.abs(y - best.y) <= .5 && x < best.x)) best = { x: Math.max(0, x), y }; }
    return best || { x: 0, y: Math.max(top(0, W), mono ? minY : 0) }; };
  const commit = (it, best) => { const w = Math.min(it.w, W); minY = best.y;
    for (const [p0, p1, h] of it.prof) set(best.x + p0, Math.min(W, best.x + p1), best.y + h + GY);
    const lh = it.prof.length ? it.prof[it.prof.length - 1][2] : 0; set(best.x + w, Math.min(W, best.x + w + GX), best.y + lh + GY); return best; };
  return { find, commit, get S() { return S; } }; }
const rel = (el, base) => { const a = el.getBoundingClientRect(), b = base.getBoundingClientRect(); return { l: a.left - b.left, r: a.right - b.left, t: a.top - b.top, b: a.bottom - b.top, w: a.width, h: a.height }; };
function profEr(er) { const R = er.getBoundingClientRect(), cols = [...er.children].filter(c => c.classList.contains('col')).map(c => rel(c, er));
  if (!cols.length) return [[0, R.width, R.height]]; const p = []; let x = 0;
  cols.forEach((c, i) => { if (c.l > x) p.push([x, c.l, i ? Math.max(cols[i - 1].b, c.b) : c.b]); p.push([c.l, c.r, c.b]); x = c.r; });
  if (R.width > x) p.push([x, R.width, cols[cols.length - 1].b]); return p; }
function resetPack(c) { c.style.position = c.style.height = c.style.width = ''; for (const e of c.querySelectorAll('[data-pk]')) { e.style.position = e.style.left = e.style.top = e.style.width = ''; delete e.dataset.pk; } }
function packItems(box, items, W, mono, best) {
  const k = sky(W, mono); let used = 0, H = 0; const rest = [...items];
  const put = (it, p) => { it.el.dataset.pk = 1; it.el.style.position = 'absolute'; it.el.style.left = p.x + 'px'; it.el.style.top = p.y + 'px';
    used = Math.max(used, p.x + it.w); H = Math.max(H, p.y + Math.max(...it.prof.map(q => q[2]))); };
  const area = it => it.w * Math.max(...it.prof.map(z => z[2]));
  while (rest.length) {
    let j = 0, p = k.find(rest[0]);
    if (best) for (let i = 1; i < rest.length; i++) { const q = k.find(rest[i]); if (q.y < p.y - .5 || (Math.abs(q.y - p.y) <= .5 && area(rest[i]) > area(rest[j]) + 1)) { j = i; p = q; } }
    const it = rest.splice(j, 1)[0]; k.commit(it, p); put(it, p); }
  box.style.position = 'relative';
  for (const it of items) H = Math.max(H, it.el.offsetTop + it.el.offsetHeight);   // real height, so nothing spills out of the box
  box.style.height = H + 'px'; return { w: used, h: H, S: k.S }; }
const boxItem = e => { const r = e.getBoundingClientRect(); return { el: e, w: r.width, prof: [[0, r.width, r.height]] }; };
function splitWide(er, W) {
  if (er.getBoundingClientRect().width <= W + .5) return;
  const cols = [...er.children].filter(c => c.classList.contains('col'));
  const gap = parseFloat(getComputedStyle(er).columnGap) || 96;
  const chunks = []; let cur = [], w = 0;
  for (const c of cols) { const cw = c.getBoundingClientRect().width;
    if (cur.length && w + gap + cw > W) { chunks.push(cur); cur = []; w = 0; }
    w += (cur.length ? gap : 0) + cw; cur.push(c); }
  if (cur.length) chunks.push(cur);
  let prev = er;
  for (const ch of chunks.slice(1)) { const n = document.createElement('div'); n.className = 'er'; n.dataset.e = er.dataset.e;
    n.innerHTML = '<svg></svg>'; for (const c of ch) n.appendChild(c); prev.after(n); prev = n; }
}
function groupItem(g, Wmax) {
  const box = g.querySelector('.comps');
  for (const e of [...box.children]) if (e.classList.contains('er')) splitWide(e, Wmax);
  const items = [...box.children].filter(e => !e.hidden).map(e => e.classList.contains('er') ? { el: e, w: e.getBoundingClientRect().width, prof: profEr(e) } : boxItem(e));
  const one = items.reduce((s, i) => s + i.w, 0) + GX * Math.max(0, items.length - 1);
  const res = packItems(box, items, Math.max(1, Math.min(Wmax, one)), false, true);
  box.style.width = res.w + 'px'; const W = Math.max(res.w, 1); g.style.width = W + 'px';
  const head = rel(box, g).t;
  const prof = res.S.filter(([a]) => a < W).map(([a, b, y]) => [a, Math.min(b, W), head + (y > 0 ? y - GY : 0)]);
  return { el: g, w: W, prof: prof.length ? prof : [[0, W, head + res.h]] }; }
function layout() {
  const out = $('out'); if (!out) return;
  const cs = [...out.querySelectorAll('.chains,.low,.tbls')].filter((c, i, a) => !a.some(o => o !== c && o.contains(c)));
  for (const c of cs) resetPack(c);
  for (const c of cs) { const W = c.clientWidth; if (!W) continue;
    const items = [...c.children].filter(e => !e.hidden && (e.classList.contains('grp') || e.classList.contains('tb'))).map(e => e.classList.contains('grp') ? groupItem(e, W) : boxItem(e));
    packItems(c, items, W, c.classList.contains('tbls') && !c.classList.contains('sup')); }
  arrows(); }

// ---------- search (tabs other than the table) ----------
let MQ = '';
function search() {
  const out = $('out');
  const units = [...new Set(out.querySelectorAll('.chains>*,.low>*,.tbls>*,.idl>li'))];
  let bar = out.querySelector('.mf');
  if (!bar) { bar = document.createElement('div'); bar.className = 'mf'; const top = [...out.querySelectorAll(':scope>.legend,:scope>.nset,:scope>.nlow,:scope>.pinfo')].pop();   // after the description, the newspaper and the list to prepare
    const lg = out.querySelector('.rtop') || out.querySelector('.total') || top; lg ? lg.after(bar) : out.prepend(bar); }
  bar.innerHTML = `<label class="q" for="msq">${C.S.search}</label><input id="msq" type="search" autocomplete="off" spellcheck="false" placeholder="${esc(C.S.searchPh)}" value="${esc(MQ)}"><span class="q" id="mfn"></span>`;
  const nameEls = u => u.querySelectorAll('.mch,.pc,.in,.fkc,b');
  const apply = () => {
    const terms = MQ.split(',').map(norm).filter(Boolean); const hit = el => terms.some(t => norm(el.textContent).includes(t));
    for (const u of units) { u.hidden = false; for (const t of [u, ...u.querySelectorAll('.tb')]) t.classList.remove('dim', 'hit'); for (const e of u.querySelectorAll('.hl')) e.classList.remove('hl'); }
    $('mfn').textContent = '';
    if (terms.length) { let n = 0;
      for (const u of units) {
        if (u.matches('.idl>li')) { u.hidden = !hit(u); continue; }
        let any = false;
        for (const t of [...(u.matches('.tb') ? [u] : []), ...u.querySelectorAll('.tb')]) { const els = [...nameEls(t)].filter(hit); els.forEach(e => e.classList.add('hl'));
          const ok = els.length > 0; t.classList.toggle('hit', ok); t.classList.toggle('dim', !ok); any = any || ok; n += ok; }
        u.hidden = !any; }
      for (const p of out.querySelectorAll('p.idle')) { const ul = p.nextElementSibling; if (ul && ul.matches('.idl')) p.hidden = ![...ul.children].some(li => !li.hidden); }
      if (!n && !units.some(u => !u.hidden)) $('mfn').textContent = C.S.mnone; }
    layout(); };
  $('msq').addEventListener('input', e => { MQ = e.target.value; apply(); });
  apply();
}

// ---------- the lookup table ----------
const TST = {};      // sort and filters of each table, kept while the page is open
const FUN = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 3h11l-4.2 5.2v4.3l-2.6 1.2V8.2z" fill="currentColor"/></svg>';
let POP = null, POPcur = null;
function popup() {
  if (POP) return POP;
  POP = document.createElement('div'); POP.id = 'ddp'; POP.hidden = true; document.body.appendChild(POP);
  POP.addEventListener('click', e => e.stopPropagation());
  const close = () => { POP.hidden = true; POPcur = null; };
  document.addEventListener('click', close); addEventListener('scroll', e => { if (!POP.contains(e.target)) close(); }, true);
  addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  return POP;
}
// host: element; rows0: calc table rows; opt: { key, level (show level column and keep rows ≤ L), order (default row order) }
function mountTable(host, rows0, opt) {
  const S = C.S, L = C.L, st = TST[opt.key] || (TST[opt.key] = { sort: opt.lookup ? ['lv', 1] : null, fil: {}, ing: '' });
  const T0 = rows0.filter(r => L == null || r.lv <= L).map((r, i) => Object.assign({}, r, { i: C.item(r.k), m: C.src(r.u), ingN: r.ing.map(x => [C.item(x.k), x.q, x.k]), _o: i }));
  const cols = [['lv', S.cL, 'n', null], ['i', S.cI, 's', 'sel'], ['m', S.cM, 's', 'sel'], ['t', S.cT, 'n', null], ['p', S.cP, 'n', null], ['ing', S.cIng, 'x', 'txt'], ['iv', S.cIV, 'n', null], ['xh', S.cXH, 'n', null], ['xl', S.cXL, 'n', null]];
  { const a = cols.findIndex(c => c[0] === 'i'), b = cols.findIndex(c => c[0] === 'm'); [cols[a], cols[b]] = [cols[b], cols[a]]; }   // building before product, in every table
  const ALLING = new Set(T0.flatMap(r => r.ingN.map(([n]) => norm(n))));
  const show = (c, v) => v == null ? '—' : c === 't' ? ft(v) : ['p', 'iv', 'xl', 'xh'].includes(c) ? fmt(v) : v;
  const cell = (r, c) => c === 'i' ? `<b>${wl(r.k)}</b>${r.y > 1 ? ` <span class="qq">×${r.y}</span>` : ''}` : c === 'ing' ? (r.ingN.length ? r.ingN.map(([n, q, k]) => `<div>${wl(k)}${q !== 1 ? ` <span class="qq">×${esc(q)}</span>` : ''}</div>`).join('') : '—') : c === 'm' ? wl(r.u, true) : esc(show(c, r[c]));
  const opts = {}; for (const [c, , t, f] of cols) { if (f !== 'sel') continue; opts[c] = [...new Set(T0.map(r => r[c]).filter(v => v != null))].sort((a, b) => String(a).localeCompare(String(b), S.loc)); }
  for (const c in st.fil) if (st.fil[c] && opts[c]) for (const v of [...st.fil[c]]) if (!opts[c].includes(v)) st.fil[c].delete(v);
  const active = c => c === 'ing' ? !!st.ing.split(',').map(norm).filter(Boolean).length : !!(st.fil[c] && st.fil[c].size);
  const keep = r => { const toks = st.ing.split(',').map(norm).filter(Boolean);
    if (toks.length) { const names = r.ingN.map(([n]) => norm(n)); if (!toks.every(k => ALLING.has(k) ? names.includes(k) : names.some(n => n.includes(k)))) return false; }
    for (const [c, , , f] of cols) { if (f !== 'sel') continue; const s_ = st.fil[c]; if (s_ && s_.size && !s_.has(r[c])) return false; }
    return true; };
  host.innerHTML = `${opt.lookup ? `<p class="legend cnt"></p>` : ''}<div class="tw"><table class="pt"><thead><tr>${cols.map(([c, n, t, f]) => `<th${c !== 'ing' ? ` data-c="${c}"` : ''} class="${t === 'n' ? 'n' : ''}${c === 'ing' ? ' ns' : ''}"><span class="hc">${n}${c !== 'ing' ? '<i></i>' : ''}${f ? `<button type="button" class="fb" data-f="${c}" aria-label="${esc(S.filterBy)} ${esc(n)}" title="${esc(S.filterBy)} ${esc(n)}">${FUN}</button>` : ''}</span></th>`).join('')}</tr></thead><tbody></tbody></table></div>`;
  const body = () => { const so = st.sort;
    const rows = T0.filter(keep).sort((a, b) => { if (!so) return a._o - b._o; const [k, dir] = so; const x = a[k], y = b[k]; if (x == null && y == null) return a._o - b._o; if (x == null) return 1; if (y == null) return -1; return (typeof x === 'string' ? x.localeCompare(y, S.loc) : x - y) * dir || a._o - b._o; });
    host.querySelector('tbody').innerHTML = rows.map(r => `<tr>${cols.map(([c, , t]) => `<td class="${t === 'n' ? 'n' : ''}${c === 'ing' ? ' ig' : ''}">${cell(r, c)}</td>`).join('')}</tr>`).join('');
    const cnt = host.querySelector('.cnt'); if (cnt) cnt.textContent = `${rows.length} / ${T0.length} ${S.items}`;
    for (const th of host.querySelectorAll('th[data-c]')) { const c = th.dataset.c, on = !!so && c === so[0]; th.classList.toggle('on', on); const i = th.querySelector('i'); if (i) i.textContent = on ? (so[1] < 0 ? ' ▼' : ' ▲') : ''; }
    for (const b of host.querySelectorAll('.fb')) b.classList.toggle('act', active(b.dataset.f)); };
  for (const th of host.querySelectorAll('th[data-c]')) th.addEventListener('click', () => { const c = th.dataset.c;
    st.sort = st.sort && st.sort[0] === c ? (opt.lookup || st.sort[1] < 0 ? [c, -st.sort[1]] : null) : [c, ['i', 'm'].includes(c) ? 1 : -1]; body(); });
  const P = popup();
  const fill = (c, q) => { const f = st.fil[c] || (st.fil[c] = new Set()); const list = opts[c].filter(v => !q || norm(show(c, v)).includes(norm(q)));
    P.querySelector('.ol').innerHTML = list.map(v => `<label><input type="checkbox" data-j="${opts[c].indexOf(v)}"${f.has(v) ? ' checked' : ''}> ${esc(show(c, v))}</label>`).join('') || `<p class="legend">—</p>`; };
  for (const bt of host.querySelectorAll('.fb')) bt.addEventListener('click', e => { e.stopPropagation(); const c = bt.dataset.f, id = opt.key + c;
    if (POPcur === id && !P.hidden) { P.hidden = true; POPcur = null; return; } POPcur = id; const f = cols.find(x => x[0] === c)[3];
    if (f === 'txt') {
      P.innerHTML = `<p class="legend">${S.ingHint}</p><input class="q" type="search" placeholder="${esc(S.ingPh)}" value="${esc(st.ing)}"><button class="clr">${S.clear}</button>`;
      const q = P.querySelector('.q'); q.addEventListener('input', ev => { st.ing = ev.target.value; body(); });
      P.querySelector('.clr').addEventListener('click', () => { st.ing = ''; q.value = ''; body(); });
    } else {
      P.innerHTML = `<input class="q" type="search" placeholder="${esc(S.find)}"><div class="ol"></div><button class="clr">${S.clear}</button>`;
      fill(c, ''); P.querySelector('.q').addEventListener('input', ev => fill(c, ev.target.value));
      P.querySelector('.ol').addEventListener('change', ev => { const v = opts[c][+ev.target.dataset.j]; const s_ = st.fil[c]; ev.target.checked ? s_.add(v) : s_.delete(v); body(); });
      P.querySelector('.clr').addEventListener('click', () => { st.fil[c] = new Set(); fill(c, P.querySelector('.q').value); body(); });
    }
    const r = bt.getBoundingClientRect(); P.style.left = Math.max(8, Math.min(r.left - 8, innerWidth - 270)) + 'px'; P.style.top = (r.bottom + 6) + 'px'; P.hidden = false; P.querySelector('.q').focus(); });
  body();
  if (!opt.lookup) syncCols(host);
}
// the other tables take the lookup table's column widths: the lookup table of this level is laid out once, out of
// sight, at the same width, and its widths are copied (the lookup table itself keeps its own layout)
let COLW = null;
function syncCols(host) {
  const table = host.querySelector('table.pt'); if (!table) return; const W = host.clientWidth; if (!W) return;
  const id = `${W}|${C.L}|${C.S.loc}`;
  if (!COLW || COLW.id !== id) {
    const box = document.createElement('div'); box.className = 'ptab'; box.style.cssText = `position:absolute;left:0;top:0;width:${W}px;visibility:hidden;pointer-events:none`;
    $('out').appendChild(box);
    const keep = TST.__m; mountTable(box, C.lookup(), { key: '__m', level: true, lookup: true, measure: true }); delete TST.__m; if (keep) TST.__m = keep;
    const ths = [...box.querySelectorAll('thead th')], tw = box.querySelector('table').getBoundingClientRect().width;
    COLW = { id, w: ths.map(th => th.getBoundingClientRect().width / tw * 100) }; box.remove();
  }
  table.classList.add('fixw');
  table.insertAdjacentHTML('afterbegin', `<colgroup>${COLW.w.map(w => `<col style="width:${w.toFixed(3)}%">`).join('')}</colgroup>`);
}

// ---------- entry ----------
function render(ctx, data) {
  C = ctx; LAST = [ctx, data]; const out = $('out');
  if (ctx.view === 'b') { out.innerHTML = `<p class="legend">${ctx.S.legendT}</p><div id="lt"></div>`; mountTable($('lt'), data, { key: 'lookup', level: true, lookup: true }); return; }
  if (ctx.view === 'r') {
    out.innerHTML = renderRec(data);
    for (const b of out.querySelectorAll('[data-rv]')) b.addEventListener('click', () => ctx.setRecView(b.dataset.rv));
    for (const b of out.querySelectorAll('[data-tab]')) b.addEventListener('click', () => { const t = document.querySelector(`.pill[data-v="${b.dataset.tab}"]`); if (t) t.click(); });
    for (const i of out.querySelectorAll('input.qi')) i.addEventListener('change', () => { const q = ctx.queue(i.dataset.u); if (!q || i.value === '') return;
      ctx.setQueue(i.dataset.u, i.dataset.f, i.dataset.f === 's' ? +i.value / Math.max(1, q.m) : +i.value); });
    const qs = out.querySelector('.qset'); if (qs) qs.addEventListener('toggle', () => ctx.setQOpen(qs.open));
    if (ctx.after) ctx.after();
    bindNews(out);
    if (ctx.recView === 't' && !data.bad) { const rows = ctx.lookup();
      for (const host of out.querySelectorAll('.ptab')) { const k = host.dataset.ph;
        mountTable(host, k === 'x' ? extraRows(data.extra, rows) : phaseRows(data.phases[+k].nodes, rows), { key: 'ph' + k }); }
      return; }
  } else {
    if (ctx.view === 'h') out.innerHTML = `<p class="legend">${ctx.S.legendH} ${ctx.S.arrH}</p>` + newsPanel() + hourPrepAll(data) + (data.length ? seg(ctx.S.viewD) + (ctx.recView === 't' ? `<div class="ptab"></div>` : `<div class="tbls">${data.map(hourCard).join('')}</div>`) : `<p class="note">${ctx.S.none}</p>`);
    else out.innerHTML = renderBest(data, ctx.S.legendP, ctx.S.perrun);
    for (const b of out.querySelectorAll('[data-rv]')) b.addEventListener('click', () => ctx.setRecView(b.dataset.rv));
    bindNews(out);
    const host = out.querySelector('.ptab');
    if (host) { mountTable(host, bestRows(data, ctx.lookup(), ctx.view === 'h' ? 'xh' : 'xl'), { key: 'best' + ctx.view }); return; }
  }
  search(); (document.fonts ? document.fonts.ready : Promise.resolve()).then(layout);
}
function resetFilters() { MQ = ''; for (const k in TST) delete TST[k]; }
let LT, LAST = null, LW = innerWidth; addEventListener('resize', () => { clearTimeout(LT); LT = setTimeout(() => { if (!LAST || LAST[0].view === 'b' || innerWidth === LW) return; LW = innerWidth; render(LAST[0], LAST[1]); }, 150); });
root.HDView = { render, resetFilters, esc };
})(window);
