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
const ft = m => { if (m == null || !m) return '—'; m = Math.round(m * 100) / 100; const h = Math.floor(m / 60), r = Math.round((m - h * 60) * 100) / 100;
  return h ? (r ? `${h} ${C.S.h} ${r} ${C.S.min}` : `${h} ${C.S.h}`) : `${r} ${C.S.min}`; };
const T = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k]);
const wl = (k, isSrc) => { const n = isSrc ? C.src(k) : C.item(k); return `<a class="wk" href="${esc(C.link(k, isSrc))}" target="_blank" rel="noopener">${esc(n)}</a>`; };
const note = t => ` <span class="qq">· ${t}</span>`;
const coin = (v, unit) => v != null ? ` <span class="xu">${fmt(v)} ${unit}</span>` : '';
const ingDesc = k => C.newsP(k) != null ? esc(C.S.newsSrc) : '';   // only a note for the items in the newspaper list (no price, no source)
const ingLi = (i, fk) => { const f = fk && fk.has(i.k);
  return `<li${f ? ' class="fk"' : ''}><span class="${f ? 'fkc' : 'in'}" data-r="${esc(i.k)}">${wl(i.k)}</span>${i.q !== 1 ? ` <span class="qq">×${esc(i.q)}</span>` : ''}${ingDesc(i.k) ? note(ingDesc(i.k)) : ''}</li>`; };
const ingUl = (ing, fk) => (ing || []).length ? `<ul class="ing">${ing.map(i => ingLi(i, fk)).join('')}</ul>` : '';
const mhead = (u, cnt, extra) => { const c = C.color(u);
  return `<div class="th"><span class="mch" style="background:${c};color:${ink(c)}">${wl(u, true)}</span>${cnt > 1 && !extra ? ` <span class="q">×${fmt(cnt)}</span>` : ''}${extra || ''}</div>`; };   // with the slot / machine fields beside it, no ×n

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
function graphs(nodes, joinCrops) {      // joinCrops: all the fields in one chain (Recommend); nodes: [{k, ing:[{k}] , ...}] -> connected chains laid out in columns
  const S = new Map(); nodes.forEach(n => S.set(n.k, n));
  // an arrow: the producer makes the ingredient for the line (a Recommend card that only makes something to sell has none)
  const E = []; for (const n of nodes) for (const i of n.ing) if (S.has(i.k) && i.k !== n.k && S.get(i.k).sale !== true) E.push([i.k, n.k]);
  const comp = {}; for (const k of S.keys()) comp[k] = k; const f = x => { while (comp[x] !== x) x = comp[x]; return x; };
  for (const [a, b] of E) comp[f(a)] = f(b);
  if (joinCrops) { const cr = nodes.filter(n => n.kind === 'crop').map(n => n.k); for (const k of cr.slice(1)) comp[f(k)] = f(cr[0]); }
  const G = new Map(); for (const k of S.keys()) { const r = f(k); if (!G.has(r)) G.set(r, []); G.get(r).push(k); }
  const out = [];
  for (const ks of G.values()) {
    const ns = new Set(ks), par = {}, ch = {};
    for (const n of ns) { par[n] = E.filter(e => e[1] === n).map(e => e[0]); ch[n] = E.filter(e => e[0] === n).map(e => e[1]); }
    const lay = {}; const lv = n => { if (!(n in lay)) { lay[n] = 0; lay[n] = 1 + Math.max(-1, ...par[n].map(lv)); } return lay[n]; };
    for (const n of ns) lv(n);
    for (const n of [...ns].sort((a, b) => lay[b] - lay[a])) if (ch[n].length) lay[n] = Math.min(...ch[n].map(c => lay[c])) - 1;
    if (joinCrops) for (const n of ns) if (S.get(n).kind === 'crop') lay[n] = 0;   // all the fields in the first column, one card
    // the products of one building: one column, one card (unless one is made from another there); what they make for
    // moves right when needed
    if (joinCrops) { const byU = {}; for (const n of ns) { const x = S.get(n); if (x.kind === 'building') (byU[x.u] = byU[x.u] || []).push(n); }
      for (const u in byU) { const g = byU[u]; if (g.length < 2 || g.some(a => ch[a].some(b => g.includes(b)))) continue;
        const m = Math.max(...g.map(n => lay[n])); for (const n of g) lay[n] = m; }
      for (let it = 0, moved = true; moved && it < 50; it++) { moved = false;
        for (const n of ns) for (const c of ch[n]) if (lay[c] <= lay[n]) { lay[c] = lay[n] + 1; moved = true; }
        for (const u in byU) { const g = byU[u]; if (g.length < 2 || g.some(a => ch[a].some(b => g.includes(b)))) continue;
          const m = Math.max(...g.map(n => lay[n])); for (const n of g) if (lay[n] !== m) { lay[n] = m; moved = true; } } } }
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
const er = (g, card, fields) => { const fk = {}; g.e.forEach(([a, b]) => (fk[b] = fk[b] || new Set()).add(a));
  // fields: the crops of a column go first, in one Field card
  const col = r => { if (!fields) return r.map(k => card(g.n[k], fk[k])).join('');
    const cr = r.filter(k => g.n[k].kind === 'crop'), rest = r.filter(k => g.n[k].kind !== 'crop'), done = new Set(); let h = cr.length ? fields(cr.map(k => g.n[k])) : '';
    for (const k of rest) { if (done.has(k)) continue; const n = g.n[k], same = n.kind === 'building' ? rest.filter(j => g.n[j].u === n.u && g.n[j].kind === 'building') : [k];
      same.forEach(j => done.add(j)); h += same.length > 1 ? shareCard(same.map(j => g.n[j]), same.map(j => fk[j])) : card(n, fk[k]); }
    return h; };
  return `<div class="er" data-e='${esc(JSON.stringify(g.e.map(([a, b]) => [a, b, a])))}'><svg></svg>${g.r.map(r => `<div class="col">${col(r)}</div>`).join('')}</div>`; };

// ---------- Recommend: the line for each countdown ----------
// sources that make only one thing (a fruit tree, an animal, a bee hive…) are not drawn and not named: nobody forgets where they come from
const srcNote = i => i.news ? esc(C.S.newsSrc) : '';   // only a note for what is bought in the newspaper (from the list)
const ONE = n => C.single(n.k);
const planIng = (ing, fk) => (ing || []).length ? `<ul class="ing">${ing.map(i => { const f = fk && fk.has(i.k);
  return `<li${f ? ' class="fk"' : ''}><span class="${f ? 'fkc' : 'in'}" data-r="${esc(i.k)}">${wl(i.k)}</span>${i.q !== 1 ? ` <span class="qq">×${esc(i.q)}</span>` : ''}${f ? '' : (srcNote(i) ? note(srcNote(i)) : '')}</li>`; }).join('')}</ul>` : '';
// queue slots (for all buildings of a kind: slots of 1 building × buildings) and number of buildings, kept in the browser
function qctl(u) {
  const q = C.queue(u); if (!q) return ''; const S = C.S, m = Math.max(1, q.m), id = esc(u);
  return `<span class="qc"><label>${esc(S.qSlot)} <input type="number" class="qi" data-u="${id}" data-f="s" min="${m}" max="${m * C.slotMax(u)}" step="${m}" value="${q.s * m}"${q.m ? '' : ' disabled'}></label>`
    + `<label>${esc(S.qMach)} <input type="number" class="qi" data-u="${id}" data-f="m" min="0" max="${q.n}" step="1" value="${q.m}"></label></span>`;
}
function qPanel() {
  const S = C.S; if (!C.buildings.length) return '';
  return `<details class="qset"${C.qOpen ? ' open' : ''}><summary>${esc(S.qSet)}</summary><div class="qlist">${C.buildings.map(({ u }) => { const c = C.color(u);
    return `<div class="qr"><span class="mch" style="background:${c};color:${ink(c)}">${wl(u, true)}</span>${qctl(u)}</div>`; }).join('')}</div></details>`;
}
// queue panel: as many columns as fit, each column as wide as the longest name and fields in it (row by row)
function qLayout(box) {
  const list = box && box.querySelector('.qlist'); if (!list || !box.open) return;
  const rows = [...list.children], W = list.clientWidth; if (!rows.length || !W) return;
  const GAP = 10, COL = 48;   // name to fields, column to column
  const nw = rows.map(r => r.children[0].getBoundingClientRect().width), fw = rows.map(r => r.children[1] ? r.children[1].getBoundingClientRect().width : 0);
  let N = 1;
  for (let n = rows.length; n >= 1; n--) { const a = Array(n).fill(0), b = Array(n).fill(0);
    rows.forEach((r, i) => { a[i % n] = Math.max(a[i % n], nw[i]); b[i % n] = Math.max(b[i % n], fw[i]); });
    const tot = a.reduce((s, x, j) => s + x + GAP + b[j], 0) + COL * (n - 1); if (tot <= W + 0.5) { N = n; break; } }
  list.style.gridTemplateColumns = Array(N).fill('max-content max-content').join(' ');
  rows.forEach((r, i) => r.classList.toggle('qc0', i % N === 0));
}
// secondary phase: a main-phase product the phase makes an ingredient for (only that ingredient), drawn like any card and
// linked to what uses it here
const ghostCard = (n, fk) => `<div class="tb" data-id="${esc(n.k)}">${mhead(n.u, 0)}<div class="pcs"><div><span class="pc pk" data-r="__pk">${wl(n.k)}</span>${note(ft(n.t))}</div></div>${planIng(n.ing, fk)}</div>`;
// what a phase shows: in the secondary phase, what it makes for the main phase goes to the main-phase products that use it
// (those products alone, not their whole chain); "only made to sell in this phase" marks a building (or the fields) that
// works for the line in the plan but only makes something to sell on this card — not a building that only makes end products
function phaseNodes(d, i) {
  let list = d.phases[i].nodes.map(n => Object.assign({}, n)); const other = d.phases[1 - i].nodes;
  if (i === 1) { const sup = new Set(list.filter(n => n.kind === 'crop' ? !n.sale : n.line > 1e-6).map(n => n.k)), here = new Set(list.map(n => n.k));
    list = list.concat(other.filter(c => !here.has(c.k) && c.ing.some(g => sup.has(g.k)))
      .map(c => ({ ghost: true, k: c.k, u: c.u, kind: c.kind, t: c.t, ing: c.ing.filter(g => sup.has(g.k)) }))); }
  const all = list.concat(other), lineRole = u => all.some(m => !m.ghost && m.u === u && (m.kind === 'crop' ? !m.sale : m.line > 1e-6));
  for (const n of list) if (!n.ghost && n.sale && lineRole(n.u)) n.onlySell = true;
  return list;
}
function recCard(n, fk) {
  const S = C.S;
  const runs = '×' + fmtR(n.q != null ? n.q : n.runs);   // runs queued at this return (a crop: fields sown; a batch: its runs)
  const info = [n.pri ? esc(S.feedPri) : null, n.onlySell ? esc(S.onlySell) : null, n.every > 1 ? T(S.ripeK, { k: n.every }) : null, n.keep ? T(S.doneK, { k: n.keep }) : null, n.qEnd ? T(S.qEnd, { t: ft(n.qEnd) }) : null].filter(Boolean).join(' · ');
  const alt = (n.alt || []).map(a => `<div class="pblk alt"><div><span class="pc pk">${wl(a.k)}</span>${note(ft(a.t))}${coin(a.v, S.perrun)}${note(S.alt)}${a.dia ? note(S.dia) : ''}</div>${planIng(a.ing)}</div>`).join('');
  const body = `<div class="pcs"><div><span class="pc pk" data-r="__pk">${wl(n.k)}</span> <span class="qq">${runs}</span>${note(ft(qTime(n)))}${coin(n.v, S.perrun)}${n.dia ? note(S.dia) : ''}</div>${info ? `<div class="qq sh">${info}</div>` : ''}</div>`;
  if (n.kind === 'crop' && fk === ROW) return `<div class="frow" data-id="${esc(n.k)}">${body}</div>`;
  if (fk && fk.row) return `<div class="frow" data-id="${esc(n.k)}">${body}${planIng(n.ing, fk.fk)}${alt}</div>`;   // a product row of a shared card
  return `<div class="tb" data-id="${esc(n.k)}">${mhead(n.u, n.kind === 'crop' ? 0 : n.mach != null ? n.mach : n.cnt, n.kind === 'building' ? qctl(n.u) : '')}${body}${planIng(n.ing, fk)}${alt}</div>`;
}
// the fields of a column: one card, one row per crop (each row its own arrow end)
const ROW = {};
// the rows of a card with several products: shortest first
const byT = (a, b) => (a.t || 0) - (b.t || 0);
const fieldCard = ns => `<div class="tb fld">${mhead('Field', 0)}${ns.slice().sort(byT).map(n => recCard(n, ROW)).join('')}</div>`;
// the products of one building in a column: one card, one block per product (a secondary-phase reference without a count)
const shareCard = (ns, fks) => { const h = ns.find(n => !n.ghost) || ns[0];
  return `<div class="tb fld">${mhead(h.u, 0, h.ghost ? '' : qctl(h.u))}${ns.map((n, j) => [n, fks[j]]).sort((a, b) => byT(a[0], b[0]))
    .map(([n, fk]) => n.ghost ? `<div class="frow" data-id="${esc(n.k)}"><div class="pcs"><div><span class="pc pk" data-r="__pk">${wl(n.k)}</span>${note(ft(n.t))}</div></div>${planIng(n.ing, fk)}</div>` : recCard(n, { row: true, fk })).join('')}</div>`; };
// diagram (or cards) / table switch, shared by Recommend, Per hour and Per run
// icons, kept in the bottom-right corner of the screen; the name is in the tooltip and for screen readers
const ICO = {
  d: '<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="1.5" y="3" width="6" height="4.5" rx="1"/><rect x="12.5" y="3" width="6" height="4.5" rx="1"/><rect x="12.5" y="12.5" width="6" height="4.5" rx="1"/><path d="M7.5 5.25h5M10 5.25v9.5h2.5" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>',
  c: '<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="2" y="2" width="7" height="7" rx="1.5"/><rect x="11" y="2" width="7" height="7" rx="1.5"/><rect x="2" y="11" width="7" height="7" rx="1.5"/><rect x="11" y="11" width="7" height="7" rx="1.5"/></svg>',
  t: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M2.5 3.5h15v13h-15zM2.5 7.5h15M2.5 12h15M8 7.5v9" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>' };
const seg = (d, ic) => { const m = C.recView, t = C.S.viewT;
  return `<div class="seg2 fab" role="group"><button type="button" class="pill" data-rv="d" aria-pressed="${m === 'd'}" aria-label="${esc(d)}" title="${esc(d)}">${ICO[ic || 'd']}</button><button type="button" class="pill" data-rv="t" aria-pressed="${m === 't'}" aria-label="${esc(t)}" title="${esc(t)}">${ICO.t}</button></div>`; };
// rows of the Per hour / Per run table: the product(s) each building would run, by the tab's profit
// rows of a table of the other tabs: the products shown there, sorted like the lookup table
function rowsOf(keys, rows) { const K = new Set(keys); return rows.filter(r => K.has(r.k)); }
// Recommend table: one row per card, for what is queued at that return: the count (a crop: fields), the time of the whole
// queue, the ingredients and their value for the whole queue
const qCnt = n => n.q != null ? n.q : n.runs;
const qTime = n => n.kind === 'crop' || n.q != null ? n.t : qCnt(n) * n.t;   // fields grow side by side; a batch: one run per machine
function recRows(nodes, rows) { const by = new Map(rows.map(r => [r.k, r]));
  return nodes.filter(n => by.has(n.k)).map(n => { const r = by.get(n.k), c = qCnt(n);
    return Object.assign({}, r, { cnt: c, t: qTime(n), ing: r.ing.map(x => ({ k: x.k, q: Math.round(x.q * c * 100) / 100 })), iv: r.iv == null ? null : Math.round(r.iv * c * 10) / 10 }); }); }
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
      .concat(p.notFed.map(a => chip(`<span>${T(esc(S.habN), { n: fmt(a.free), hab: wl(a.hab, true), m: fmt(a.n), ani: wl(a.u, true) })}</span>`))));   // habitats not fed, with their animals
  return rows ? `<div class="pinfo">${rows}</div>` : '';
}
// extra production: also the fields that are really free in each phase (spare capacity)
const extraInfo = d => { const S = C.S;
  const r = prepRow(d.extraPrep || [], d.extraTrees || []) + chipRow(S.idleFL, d.phases.map((p, i) => p.idleF ? chip(esc(i ? S.phSup : S.phMain), T(S.fieldsN, { n: fmtR(p.idleF) })) : null).filter(Boolean));
  return r ? `<div class="pinfo">${r}</div>` : ''; };
const busyNote = S => `<p class="note busy" role="status"><span class="spin" aria-hidden="true"></span>${esc(S.calc)}</p>`;
function renderRec(d) {
  const S = C.S, mode = C.recView;
  // the countdown sits to the right of the description (below it on a narrow screen)
  // the queues run out before the player comes back: warned under the countdown
  const warn = !d.bad && !d.pending && d.short && d.short.length ? `<p class="twarn" role="status">${T(esc(S.warnT), { t: esc(ft(d.tMax)), list: d.short.map(x => `${wl(x.u, true)} (${esc(ft(x.q))})`).join(', ') })} <button type="button" class="pill lite" data-tab="p">${esc(S.tP)}</button></p>` : '';
  let h = `<div class="rhead"><div class="rmain"><p class="legend">${esc(S.legendM)}</p>${qPanel()}${newsPanel()}</div><div class="rside"><div id="tmr" class="tmr" role="group" aria-label="${esc(S.tAway)}"></div>${warn}</div></div>`;
  // "working out the plan": always right under the head, whether an old plan is shown (dimmed) or none yet
  if (d.pending || C.busy) h += busyNote(S);
  if (d.pending) return h;
  if (d.bad) return h + `<p class="note">${S.badT}</p>`;
  h += seg(S.viewD);
  const sec = (key, title, nodes, info, draw) => {
    const head = `<h2 class="phh">${title}</h2>`;
    // table: the title sits on the table's left edge, both centred on the screen
    if (mode === 't') return `<section class="pwrap">${head}${info}<div class="ptab" data-ph="${key}"></div></section>`;
    return head + info + draw(nodes);
  };
  const chains = nodes => { const gs = graphs(nodes.filter(n => !ONE(n)), true);
    return `<div class="chains">${gs.map(g => Object.keys(g.n).length > 1 ? `<div class="grp"><div class="comps">${er(g, (n, fk) => n.ghost ? ghostCard(n, fk) : recCard(n, fk), fieldCard)}</div></div>`
      : (n => n.kind === 'crop' ? fieldCard([n]) : recCard(n))(Object.values(g.n)[0])).join('')}</div>`; };
  d.phases.forEach((p, i) => { h += sec(i, `${i ? S.phSup : S.phMain} <span class="q">· ${fmt(p.profit)} ${S.coins}</span>`, phaseNodes(d, i), phaseInfo(p), chains); });
  if (d.extra.length || d.phases.some(p => p.idleF)) h += sec('x', `${S.extra} <span class="q">· ${fmt(d.extraProfit)} ${S.coins}</span>`, d.extra, extraInfo(d), chains);
  return h;
}
// newspaper list (from the level the newspaper opens): item, amount per return, price; kept in the browser
let NOPEN = (() => { try { return localStorage.getItem('hdpc_nopen') === '1'; } catch (e) { return false; } })();
// the row being added is kept while the page is redrawn (a plan arriving, the wiki list…)
const ND = { name: '', n: 10, s: '', k: null, auto: true };   // auto: the price follows the stack's highest price until the player changes it
let NFOCUS = null;   // what to focus once the list is redrawn
const MINUS = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8h9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
const PLUS = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8h9M8 3.5v9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
// a number field with a hard upper limit (its max): going above it puts the limit back and a small tooltip says so
let TIP = null, TIPT = 0;
function limitTip(el, max) {
  if (!TIP) { TIP = document.createElement('div'); TIP.className = 'ltip'; TIP.setAttribute('role', 'status'); TIP.setAttribute('aria-live', 'polite'); document.body.appendChild(TIP); }
  TIP.textContent = T(C.S.atMax, { n: fmt(max) });
  const r = el.getBoundingClientRect(); TIP.hidden = false;
  TIP.style.left = Math.round(r.left + r.width / 2 + scrollX) + 'px'; TIP.style.top = Math.round(r.top + scrollY - 6) + 'px';
  clearTimeout(TIPT); TIPT = setTimeout(() => { TIP.hidden = true; }, 1800);
}
function capField(el) {
  const max = () => el.max === '' ? Infinity : +el.max;
  el.addEventListener('input', () => { const m = max(); if (el.value !== '' && +el.value > m) { el.value = m; limitTip(el, m); } });
  el.addEventListener('keydown', e => { const m = max(); if ((e.key === 'ArrowUp' || e.key === 'PageUp') && el.value !== '' && +el.value + (+el.step || 1) > m) { if (+el.value >= m) e.preventDefault(); el.value = m; limitTip(el, m); } });
}
const newsFind = v => { const t = norm(v); if (!t) return null; return C.allItems().find(k => norm(C.item(k)) === t || norm(k) === t) || null; };
function newsPanel() {
  const S = C.S;
  if (C.L == null || C.L < C.newsLevel) return `<p class="qq nlow">${esc(T(S.newsLow, { news: C.newsLevel }))}</p>`;
  const num = (cls, j, f, v, max, lab) => `<input type="number" class="${cls}"${j != null ? ` data-i="${j}" data-f="${f}"` : ''} min="1"${max ? ` max="${max}"` : ''} step="1" value="${v == null ? '' : esc(v)}" aria-label="${esc(lab)}">`;
  const rows = C.news.map((e, j) => { const nm = C.item(e.k);
    return `<span class="nname">${wl(e.k)}</span>${num('ni', j, 'n', e.n, 10, nm + ' · ' + S.newsQty)}${num('ni', j, 's', e.s, C.stackMax(e.k, e.n), nm + ' · ' + S.newsPrice)}`
      + `<button type="button" class="nic ndel" data-i="${j}" aria-label="${esc(T(S.delA, { item: nm }))}" title="${esc(T(S.delA, { item: nm }))}">${MINUS}</button>`; }).join('');
  const k0 = newsFind(ND.name);
  return `<details class="qset nset"${NOPEN ? ' open' : ''}><summary>${esc(S.news)}${C.news.length ? ` <span class="q">(${C.news.length})</span>` : ''}</summary>`
    + `<p class="qq nhint">${esc(S.newsHint)}</p>`
    + `<div class="ngrid"><span class="nh">${esc(S.cI)}</span><span class="nh nr">${esc(S.newsQty)}</span><span class="nh nr">${esc(S.newsPrice)}</span><span></span>${rows}`
    + `<div class="ncb"><input class="nin" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="nlist" autocomplete="off" spellcheck="false" placeholder="${esc(S.find)}" aria-label="${esc(S.cI)}" value="${esc(ND.name)}">`
    + `<ul id="nlist" class="nlist" role="listbox" aria-label="${esc(S.cI)}" hidden></ul></div>`
    + `${num('nq', null, null, ND.n, 10, S.newsQty)}${num('np', null, null, ND.s, k0 ? C.stackMax(k0, ND.n) : 0, S.newsPrice)}`
    + `<button type="button" class="nic nbtn" aria-label="${esc(S.newsAddA)}" title="${esc(S.newsAddA)}">${PLUS}</button></div></details>`;
}
function bindNews(out) {
  const box = out.querySelector('.nset'); if (!box) return;
  box.addEventListener('toggle', () => { NOPEN = box.open; try { localStorage.setItem('hdpc_nopen', NOPEN ? '1' : '0'); } catch (e) {} });
  const list = () => C.news.map(e => Object.assign({}, e));
  // a change is saved after the event, so the focus has already moved on and is put back after the redraw
  const save = l => setTimeout(() => C.setNews(l));
  for (const i of box.querySelectorAll('input.ni')) { capField(i);
    i.addEventListener('change', () => { const l = list(), e = l[+i.dataset.i]; if (!e || i.value === '') return;
      e[i.dataset.f] = +i.value; save(l); }); }   // kept within 1–10 items and the stack's highest price by the page
  for (const b of box.querySelectorAll('.ndel')) b.addEventListener('click', () => { const l = list(), j = +b.dataset.i; l.splice(j, 1);
    NFOCUS = l.length ? `.ndel[data-i="${Math.min(j, l.length - 1)}"]` : '.nin'; C.setNews(l); });
  const nin = box.querySelector('.nin'), ul = box.querySelector('.nlist'), nq = box.querySelector('.nq'), npr = box.querySelector('.np');
  capField(nq); capField(npr);
  // the row being added: the price is the stack's highest price (for that product and amount) until the player changes it,
  // and never above it
  const upMax = () => { const k = newsFind(nin.value), n = Math.max(1, Math.min(10, Math.round(+nq.value) || 1)), m = k ? C.stackMax(k, n) : 0;
    if (k !== ND.k) { ND.k = k; ND.auto = true; }
    if (m) npr.max = m; else npr.removeAttribute('max');
    if (m && (ND.auto || npr.value === '' || +npr.value > m)) { npr.value = ND.s = m; } };
  // the product list under the field: names in the page's language (or English), those starting with the text first
  let opts = [], act = -1;
  const show = () => { const t = norm(nin.value), all = C.allItems().map(k => ({ k, n: C.item(k) }));
    opts = (t ? all.filter(o => norm(o.n).includes(t) || norm(o.k).includes(t)) : all)
      .sort((a, b) => (t && !norm(b.n).startsWith(t)) - (t && !norm(a.n).startsWith(t)) || a.n.localeCompare(b.n, C.S.loc));
    act = opts.length ? 0 : -1;
    ul.innerHTML = opts.length ? opts.map((o, j) => `<li role="option" id="no-${j}" data-j="${j}" aria-selected="${j === act}">${esc(o.n)}</li>`).join('') : `<li class="none" aria-disabled="true">${esc(C.S.mnone)}</li>`;
    ul.hidden = false; nin.setAttribute('aria-expanded', 'true'); mark(act); };
  const hide = () => { ul.hidden = true; nin.setAttribute('aria-expanded', 'false'); nin.removeAttribute('aria-activedescendant'); };
  const mark = j => { act = j; const li = [...ul.querySelectorAll('[role=option]')]; li.forEach((x, i) => x.setAttribute('aria-selected', i === j));
    if (li[j]) { nin.setAttribute('aria-activedescendant', li[j].id); li[j].scrollIntoView({ block: 'nearest' }); } };
  const pick = j => { const o = opts[j]; if (!o) return; nin.value = ND.name = o.n; nin.classList.remove('bad'); hide(); upMax(); nq.focus(); nq.select(); };
  nin.addEventListener('input', () => { ND.name = nin.value; nin.classList.remove('bad'); show(); upMax(); });
  nin.addEventListener('focus', show);
  nin.addEventListener('blur', () => setTimeout(hide, 120));
  nin.addEventListener('keydown', e => { const k = e.key;
    if (k === 'ArrowDown' || k === 'ArrowUp') { e.preventDefault(); if (ul.hidden) show(); else if (opts.length) mark((act + (k === 'ArrowDown' ? 1 : -1) + opts.length) % opts.length); }
    else if (k === 'Enter') { e.preventDefault(); if (!ul.hidden && act >= 0) pick(act); else if (newsFind(nin.value)) { nq.focus(); nq.select(); } }
    else if (k === 'Escape') { if (!ul.hidden) { e.preventDefault(); hide(); } }
    else if (k === 'Tab') hide(); });
  ul.addEventListener('mousedown', e => e.preventDefault());   // the field keeps the focus
  ul.addEventListener('click', e => { const li = e.target.closest('[data-j]'); if (li) pick(+li.dataset.j); });
  nq.addEventListener('input', () => { ND.n = nq.value; upMax(); });
  npr.addEventListener('keydown', e => { if (/^[0-9]$|^Backspace$|^Delete$|^Arrow(Up|Down)$/.test(e.key)) ND.auto = false; });
  nq.addEventListener('change', () => { if (nq.value !== '') { nq.value = ND.n = Math.max(1, Math.min(10, Math.round(+nq.value) || 1)); upMax(); } });
  npr.addEventListener('input', () => { ND.s = npr.value; ND.auto = false; });
  npr.addEventListener('change', () => { if (npr.value !== '') { const m = +npr.max || Infinity; npr.value = ND.s = Math.max(1, Math.min(m, Math.round(+npr.value) || 1)); } });
  const add = () => { const k = newsFind(nin.value); if (!k) { nin.classList.add('bad'); nin.focus(); return; }
    if (npr.value === '' || !(+npr.value >= 1)) { npr.focus(); return; }
    const l = list().filter(e => e.k !== k); l.push({ k, n: +nq.value || 1, s: +npr.value });
    ND.name = ''; ND.s = ''; ND.k = null; ND.auto = true; NFOCUS = '.nin'; C.setNews(l); };
  box.querySelector('.nbtn').addEventListener('click', add);
  for (const i of [nq, npr]) i.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); i.dispatchEvent(new Event('change')); add(); } });
  if (NFOCUS) { const f = box.querySelector(NFOCUS); NFOCUS = null; if (f) f.focus({ preventScroll: true }); }
}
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
      const r = el.closest('[data-r]'), t = r && r.closest('[data-id]'); if (!t) return null;
      if (r.dataset.r === '__pk') return t.dataset.id;
      const g2 = [...sv.querySelectorAll('.ar')].find(x => x.dataset.b === t.dataset.id && x.dataset.n === r.dataset.r); return g2 ? g2.dataset.a : null; };
    if (d.dataset.hov) continue; d.dataset.hov = '1';   // arrows are redrawn on every layout; the listeners are added once
    let cur = null;
    const end = (id, r) => d.querySelector(`[data-id="${CSS.escape(id)}"] [data-r="${CSS.escape(r)}"]`);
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
// the search box sits in the navbar and stays there: it filters the diagrams and cards (what does not match is hidden)
// and the rows of every table (building, product or ingredient); several names, separated by commas, match any of them
const TBODIES = [];   // the tables on the page: their redraw functions
const terms = () => MQ.split(',').map(norm).filter(Boolean);
function search() {
  const out = $('out'), box = $('msq'); if (!box) return;
  if (!box.dataset.on) { box.dataset.on = '1'; box.value = MQ; box.addEventListener('input', e => { MQ = e.target.value; search(); }); }
  const units = [...new Set(out.querySelectorAll('.chains>*,.low>*,.tbls>*,.idl>li'))];
  const nameEls = u => u.querySelectorAll('.mch,.pc,.in,.fkc,b');
  const T = terms(), hit = el => T.some(t => norm(el.textContent).includes(t));
  for (const u of units) { u.hidden = false; for (const t of [u, ...u.querySelectorAll('.tb')]) t.classList.remove('dim', 'hit'); for (const e of u.querySelectorAll('.hl')) e.classList.remove('hl'); }
  let n = 0;
  if (T.length) for (const u of units) {
    if (u.matches('.idl>li')) { u.hidden = !hit(u); n += !u.hidden; continue; }
    let any = false;
    for (const t of [...(u.matches('.tb') ? [u] : []), ...u.querySelectorAll('.tb')]) { const els = [...nameEls(t)].filter(hit); els.forEach(e => e.classList.add('hl'));
      const ok = els.length > 0; t.classList.toggle('hit', ok); t.classList.toggle('dim', !ok); any = any || ok; n += ok; }
    u.hidden = !any; }
  for (const f of TBODIES) n += f();
  $('mfn').textContent = T.length && !n ? C.S.mnone : '';
  if (units.length) layout();
}
const rowHit = r => { const T = terms(); if (!T.length) return true;
  const names = [r.i, r.m, ...r.ingN.map(([n]) => n)].map(norm); return T.some(t => names.some(n => n.includes(t))); };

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
  const S = C.S, L = C.L, st = TST[opt.key] || (TST[opt.key] = { sort: ['lv', 1], fil: {}, ing: '' });
  const T0 = rows0.filter(r => L == null || r.lv <= L).map((r, i) => Object.assign({}, r, { i: C.item(r.k), m: C.src(r.u), ingN: r.ing.map(x => [C.item(x.k), x.q, x.k]), _o: i }));
  const cols = [['lv', S.cL, 'n', null], ['i', S.cI, 's', 'sel'], ['m', S.cM, 's', 'sel'], ['t', S.cT, 'n', null], ['p', S.cP, 'n', null], ['p10', S.cP10, 'n', null], ['ing', S.cIng, 'x', 'txt'], ['iv', S.cIV, 'n', null], ['xh', S.cXH, 'n', null], ['xl', S.cXL, 'n', null]];
  { const a = cols.findIndex(c => c[0] === 'i'), b = cols.findIndex(c => c[0] === 'm'); [cols[a], cols[b]] = [cols[b], cols[a]]; }   // building before product, in every table
  const ALLING = new Set(T0.flatMap(r => r.ingN.map(([n]) => norm(n))));
  const show = (c, v) => v == null ? '—' : c === 't' ? ft(v) : ['p', 'p10', 'iv', 'xl', 'xh'].includes(c) ? fmt(v) : v;
  const cell = (r, c) => c === 'i' ? `${wl(r.k)}${r.cnt != null ? ` <span class="qq">×${esc(fmtR(r.cnt))}</span>` : r.y > 1 ? ` <span class="qq">×${r.y}</span>` : ''}` : c === 'ing' ? (r.ingN.length ? r.ingN.map(([n, q, k]) => `<div>${wl(k)}${q !== 1 ? ` <span class="qq">×${esc(q)}</span>` : ''}</div>`).join('') : '—') : c === 'm' ? wl(r.u, true) : esc(show(c, r[c]));
  const opts = {}; for (const [c, , t, f] of cols) { if (f !== 'sel') continue; opts[c] = [...new Set(T0.map(r => r[c]).filter(v => v != null))].sort((a, b) => String(a).localeCompare(String(b), S.loc)); }
  for (const c in st.fil) if (st.fil[c] && opts[c]) for (const v of [...st.fil[c]]) if (!opts[c].includes(v)) st.fil[c].delete(v);
  const active = c => c === 'ing' ? !!st.ing.split(',').map(norm).filter(Boolean).length : !!(st.fil[c] && st.fil[c].size);
  const keep = r => { if (!rowHit(r)) return false; const toks = st.ing.split(',').map(norm).filter(Boolean);
    if (toks.length) { const names = r.ingN.map(([n]) => norm(n)); if (!toks.every(k => ALLING.has(k) ? names.includes(k) : names.some(n => n.includes(k)))) return false; }
    for (const [c, , , f] of cols) { if (f !== 'sel') continue; const s_ = st.fil[c]; if (s_ && s_.size && !s_.has(r[c])) return false; }
    return true; };
  host.innerHTML = `${opt.lookup ? `<p class="legend cnt"></p>` : ''}<div class="tw"><table class="pt"><thead><tr>${cols.map(([c, n, t, f]) => `<th${c !== 'ing' ? ` data-c="${c}"` : ''} class="${t === 'n' ? 'n' : ''}${c === 'ing' ? ' ns' : ''}"><span class="hc">${n}${c !== 'ing' ? '<i></i>' : ''}${f ? `<button type="button" class="fb" data-f="${c}" aria-label="${esc(S.filterBy)} ${esc(n)}" title="${esc(S.filterBy)} ${esc(n)}">${FUN}</button>` : ''}</span></th>`).join('')}</tr></thead><tbody></tbody></table></div>`;
  const body = () => { const so = st.sort;
    const rows = T0.filter(keep).sort((a, b) => { if (!so) return a._o - b._o; const [k, dir] = so; const x = a[k], y = b[k]; if (x == null && y == null) return a._o - b._o; if (x == null) return 1; if (y == null) return -1; return (typeof x === 'string' ? x.localeCompare(y, S.loc) : x - y) * dir || a._o - b._o; });
    host.querySelector('tbody').innerHTML = rows.map(r => `<tr>${cols.map(([c, , t]) => `<td class="${t === 'n' ? 'n' : ''}${c === 'ing' ? ' ig' : ''}">${cell(r, c)}</td>`).join('')}</tr>`).join('');
    const cnt = host.querySelector('.cnt'); if (cnt) cnt.textContent = `${rows.length} / ${T0.length} ${S.items}`;
    for (const th of host.querySelectorAll('th[data-c]')) { const c = th.dataset.c, on = !!so && c === so[0]; th.classList.toggle('on', on); const i = th.querySelector('i'); if (i) i.textContent = on ? (so[1] < 0 ? ' ▼' : ' ▲') : ''; }
    for (const b of host.querySelectorAll('.fb')) b.classList.toggle('act', active(b.dataset.f)); return rows.length; };
  if (!opt.measure) TBODIES.push(() => host.isConnected ? body() : 0);
  for (const th of host.querySelectorAll('th[data-c]')) th.addEventListener('click', () => { const c = th.dataset.c;
    st.sort = st.sort && st.sort[0] === c ? [c, -st.sort[1]] : [c, ['i', 'm'].includes(c) ? 1 : -1]; body(); });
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
// the page is redrawn while the player may be in a field (a plan arriving, a value saved): the focus goes back to it
function focusKey(out) { const a = document.activeElement; if (!a || !out.contains(a) || !a.matches('input,button,select')) return null;
  const sel = [...a.classList].map(c => '.' + CSS.escape(c)).join('') + ['i', 'f', 'u', 'rv'].map(d => a.dataset[d] != null ? `[data-${d}="${a.dataset[d]}"]` : '').join('');
  let c = null; try { c = [a.selectionStart, a.selectionEnd]; } catch (e) {}
  return { sel, c }; }
function focusBack(out, f) { if (!f) return; const el = out.querySelector(f.sel); if (!el || el === document.activeElement) return;
  el.focus({ preventScroll: true }); if (f.c && f.c[0] != null) try { el.setSelectionRange(f.c[0], f.c[1]); } catch (e) {} }
function render(ctx, data) {
  const out0 = $('out'), fk = ctx.view !== 'b' && !NFOCUS ? focusKey(out0) : null;   // a focus asked for by the list itself wins
  draw(ctx, data); focusBack(out0, fk);
}
function draw(ctx, data) {
  C = ctx; LAST = [ctx, data]; const out = $('out'); TBODIES.length = 0;
  if (ctx.view === 'b') { out.innerHTML = `<p class="legend">${ctx.S.legendT}</p><div id="lt"></div>`; mountTable($('lt'), data, { key: 'lookup', level: true, lookup: true }); search(); return; }
  if (ctx.view === 'r') {
    out.innerHTML = renderRec(data);
    for (const b of out.querySelectorAll('[data-rv]')) b.addEventListener('click', () => ctx.setRecView(b.dataset.rv));
    for (const b of out.querySelectorAll('[data-tab]')) b.addEventListener('click', () => { const t = document.querySelector(`.pill[data-v="${b.dataset.tab}"]`); if (t) t.click(); });
    for (const i of out.querySelectorAll('input.qi')) capField(i);
    const qb = out.querySelector('.qset:not(.nset)'); if (qb) { qLayout(qb); qb.addEventListener('toggle', () => qLayout(qb)); }
    for (const i of out.querySelectorAll('input.qi')) i.addEventListener('change', () => { const q = ctx.queue(i.dataset.u); if (!q || i.value === '') return;
      const v = i.dataset.f === 's' ? +i.value / Math.max(1, q.m) : +i.value;
      setTimeout(() => ctx.setQueue(i.dataset.u, i.dataset.f, v)); });   // saved once the focus has moved on (it is put back after the redraw)
    const qs = out.querySelector('.qset:not(.nset)'); if (qs) qs.addEventListener('toggle', () => ctx.setQOpen(qs.open));
    if (ctx.after) ctx.after();
    bindNews(out);
    if (ctx.recView === 't' && !data.bad && !data.pending) { const rows = ctx.lookup();
      for (const host of out.querySelectorAll('.ptab')) { const k = host.dataset.ph;
        mountTable(host, recRows((k === 'x' ? data.extra : data.phases[+k].nodes).filter(n => !ONE(n)), rows), { key: 'ph' + k }); }
      search(); return; }
  } else {
    if (ctx.view === 'h') out.innerHTML = `<p class="legend">${ctx.S.legendH} ${ctx.S.arrH}</p>` + newsPanel() + hourPrepAll(data) + (data.length ? seg(ctx.S.viewD) + (ctx.recView === 't' ? `<div class="ptab"></div>` : `<div class="tbls">${data.map(hourCard).join('')}</div>`) : `<p class="note">${ctx.S.none}</p>`);
    else out.innerHTML = renderBest(data, ctx.S.legendP, ctx.S.perrun);
    for (const b of out.querySelectorAll('[data-rv]')) b.addEventListener('click', () => ctx.setRecView(b.dataset.rv));
    bindNews(out);
    const host = out.querySelector('.ptab');
    if (host) { mountTable(host, rowsOf(data.flatMap(x => x.ps.concat(x.nd || []).map(q => q.k)), ctx.lookup()), { key: 'best' + ctx.view }); search(); return; }
  }
  search(); (document.fonts ? document.fonts.ready : Promise.resolve()).then(layout);
}
function resetFilters() { MQ = ''; const b = $('msq'); if (b) b.value = ''; for (const k in TST) delete TST[k]; }
let LT, LAST = null, LW = innerWidth; addEventListener('resize', () => { clearTimeout(LT); LT = setTimeout(() => { if (!LAST || LAST[0].view === 'b' || innerWidth === LW) return; LW = innerWidth; render(LAST[0], LAST[1]); }, 150); });
root.HDView = { render, resetFilters, esc };
})(window);
