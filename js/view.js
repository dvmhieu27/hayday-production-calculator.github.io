// Hay Day Production Calculator – what is shown on the page: cards, diagrams with arrows, automatic layout, search, table.
(function (root) {
'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = x => String(x).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().trim();
const ink = c => { const m = String(c).match(/^#([0-9a-f]{6})$/i); if (!m) return '#fff'; const n = parseInt(m[1], 16); return (0.299 * (n >> 16 & 255) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)) > 165 ? '#1d1a16' : '#fff'; };
let C = null;            // context: { S, item(k), src(k), link(k, isSrc), color(k), L, view }
const fmt = n => (+n).toLocaleString(C.S.loc, { maximumFractionDigits: 1 });
const pct = x => (x * 100).toLocaleString(C.S.loc, { maximumFractionDigits: 0 }) + '%';
const ft = m => { if (m == null || !m) return '—'; m = Math.round(m * 100) / 100; const h = Math.floor(m / 60), r = Math.round((m - h * 60) * 100) / 100;
  return h ? (r ? `${h} ${C.S.h} ${r} ${C.S.min}` : `${h} ${C.S.h}`) : `${r} ${C.S.min}`; };
const T = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k]);
const wl = (k, isSrc) => { const n = isSrc ? C.src(k) : C.item(k); return `<a class="wk" href="${esc(C.link(k, isSrc))}" target="_blank" rel="noopener">${esc(n)}</a>`; };
const note = t => ` <span class="qq">· ${t}</span>`;
const coin = (v, unit) => v != null ? ` <span class="xu">${fmt(v)} ${unit}</span>` : '';
const ingDesc = k => C.free(k) ? C.S.free : '';
const ingLi = (i, fk) => { const f = (fk && fk.has(i.k)) || (C.made && C.made.has(i.k));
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
  return `<p class="legend">${legend}</p>` + (d.length ? `<div class="tbls">${d.map(x => bestCard(x, unit)).join('')}</div>` : `<p class="note">${C.S.none}</p>`);
}

// ---------- Recommend: diagram of the line ----------
function stableSort(arr, key) { return arr.map((v, i) => [key(v), i, v]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[2]); }
function graphs(nodes) {            // connected chains: arrow a -> b when b uses a product made in the line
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
    const val = [...ns].reduce((s, k) => s + S.get(k).z * S.get(k).v, 0);
    out.push({ n: Object.fromEntries([...ns].map(k => [k, S.get(k)])), r: rows.filter(r => r.length), e: E.filter(([a]) => ns.has(a)), val });
  }
  return out.sort((a, b) => Object.keys(b.n).length - Object.keys(a.n).length || b.val - a.val);
}
function lineCard(n, fk) {
  const unit = C.S.perrun;
  const info = [n.share < 0.9995 ? T(C.S.time, { p: pct(n.share) }) : null, n.sold > 0.005 ? T(C.S.sold, { p: pct(n.sold) }) : C.S.used].filter(Boolean).join(' · ');
  const head = n.kind === 'crop' ? '' : mhead(n.u, n.cnt);
  const alt = (n.alt || []).map(a => `<div class="pblk alt"><div><span class="pc pk">${wl(a.k)}</span>${note(ft(a.t))}${coin(a.v, unit)}${note(C.S.alt)}${a.dia ? note(C.S.dia) : ''}</div>${ingUl(a.ing)}</div>`).join('');
  return `<div class="tb" data-id="${esc(n.k)}">${head}<div class="pcs"><div><span class="pc pk" data-r="__pk">${wl(n.k)}</span>${n.y > 1 ? ` <span class="qq">×${n.y}</span>` : ''}${note(ft(n.t))}${coin(n.v, unit)}${n.dia ? note(C.S.dia) : ''}</div><div class="qq sh">${info}</div></div>${ingUl(n.ing, fk)}${alt}</div>`;
}
const er = g => { const fk = {}; g.e.forEach(([a, b]) => (fk[b] = fk[b] || new Set()).add(a));
  return `<div class="er" data-e='${esc(JSON.stringify(g.e.map(([a, b]) => [a, b, a])))}'><svg></svg>${g.r.map(r => `<div class="col">${r.map(k => lineCard(g.n[k], fk[k])).join('')}</div>`).join('')}</div>`; };
function renderLine(d) {
  const S = C.S, unit = S.perrun;
  const bn = d.nodes.filter(n => n.kind === 'building' || n.kind === 'animal');
  C.made = new Set(bn.map(n => n.k));
  // feeds eaten only by animals go with the animals, so the main diagram is not two columns deeper
  const users = {}; for (const n of bn) for (const i of n.ing) (users[i.k] = users[i.k] || []).push(n);
  const isAnimalSide = n => n.kind === 'animal' || ((users[n.k] || []).length > 0 && users[n.k].every(u => u.kind === 'animal') && n.sold === 0);
  const farm = bn.filter(isAnimalSide), rest = bn.filter(n => !isAnimalSide(n));
  const gs = graphs(rest), multi = gs.filter(g => Object.keys(g.n).length > 1), single = gs.filter(g => Object.keys(g.n).length === 1);
  const fg = graphs(farm);
  let h = `<p class="legend">${S.legendR}</p>`;
  h += `<div class="total"><span class="tl">${S.total}</span> <b>${fmt(d.total)}</b> <small>${unit}</small><div class="parts">${S.pB}: ${fmt(d.parts.b)} · ${S.pF}: ${fmt(d.parts.f)} · ${S.pA}: ${fmt(d.parts.a)}</div></div>`;
  const grp = (g, head) => `<div class="grp">${head ? `<div class="bh">${head}</div>` : ''}<div class="comps">${Object.keys(g.n).length > 1 ? er(g) : lineCard(Object.values(g.n)[0])}</div></div>`;
  if (multi.length || fg.length) h += `<div class="chains">${fg.length ? `<div class="grp"><div class="bh">${S.animalsT}</div><div class="comps">${fg.map(g => Object.keys(g.n).length > 1 ? er(g) : lineCard(Object.values(g.n)[0])).join('')}</div></div>` : ''}${multi.map(g => grp(g)).join('')}</div>`;
  if (single.length) h += `<div class="lowh">${S.bonus}</div><div class="low">${single.map(g => lineCard(Object.values(g.n)[0])).join('')}</div>`;
  // supplies: fields, animals, trees, other sources
  const crops = d.nodes.filter(n => n.kind === 'crop').sort((a, b) => b.z - a.z);
  const cards = [];
  if (crops.length) cards.push(`<div class="tb">${mhead('Field', d.fields)}<ul class="ing">${crops.map(n => `<li><span class="in">${wl(n.k)}</span> <span class="xu">${T(S.fieldsN, { n: fmt(n.z) })}</span>${note(n.sold > 0.005 ? T(S.sold, { p: pct(n.sold) }) : S.used)}${note(fmt(n.v) + ' ' + unit + ' ' + S.perField)}</li>`).join('')}</ul></div>`);
  const an = d.nodes.filter(n => n.kind === 'animal');
  const allA = (d.animalsAll || []);
  if (allA.length) cards.push(`<div class="tb"><div class="th">${S.animalsT}</div><ul class="ing">${allA.map(a => { const n = an.find(x => x.u === a.u);
    return `<li><span class="in">${wl(a.u, true)}</span> <span class="xu">${T(S.animalsN, { n: fmt(n ? n.z : 0), c: fmt(a.c) })}</span></li>`; }).join('')}</ul></div>`);
  if (d.trees.length) cards.push(`<div class="tb"><div class="th">${S.treesT}</div><ul class="ing">${d.trees.map(t => `<li><span class="in">${wl(t.u, true)}</span> <span class="xu">${T(S.treesN, { n: fmt(t.n) })}</span>${note(C.item(t.k))}</li>`).join('')}</ul></div>`);
  if (d.other.length) cards.push(`<div class="tb"><div class="th">${S.otherT}</div><ul class="ing">${d.other.map(o => `<li><span class="in">${wl(o.k)}</span>${note(C.src(o.u))}</li>`).join('')}</ul></div>`);
  if (cards.length) h += `<div class="tbls sup">${cards.join('')}</div>`;
  const idle = d.idle.filter(i => i.u !== 'Field' && !d.animalsAll.some(a => a.u === i.u));
  if (idle.length) h += `<p class="idle">${S.idleT}:</p><ul class="idl">${idle.map(i => `<li><b>${wl(i.u, true)}</b>${i.cnt > 1 ? ` ×${fmt(i.cnt)}` : ''} — ${i.nosell ? S.nosell : T(S.idleN, { p: pct(i.free / i.cnt) })}</li>`).join('')}</ul>`;
  if (d.full.length) h += `<p class="idle">${S.fullT}: <b>${d.full.map(u => wl(u, true)).join(', ')}</b></p>`;
  if (d.nodia) h += `<div class="lowh">${S.nodiaT}</div><div class="total sm"><span class="tl">${S.total}</span> <b>${fmt(d.nodia.total)}</b> <small>${unit}</small></div><div class="low">${d.nodia.nodes.map(n => lineCard(n)).join('')}</div>`;
  return h;
}

// ---------- 2 phases on a countdown ----------
function phaseIng(i) {
  const src = i.from ? (C.itemKind(i.k) === 'crop' ? C.src('Field') : C.src(i.from)) : '';
  return `<li><span class="in">${wl(i.k)}</span>${i.q !== 1 ? ` <span class="qq">×${esc(i.q)}</span>` : ''}${i.free ? note(C.S.free) : src ? note('← ' + esc(src)) : ''}</li>`;
}
function phaseCard(x, unitWord) {
  const S = C.S, unit = S.perrun;
  const busy = x.busy != null && x.busy < 0.9995 ? note(T(S.busy, { p: pct(x.busy) })) : '';
  if (x.kind === 'crop') return `<div class="tb">${mhead('Field', x.cnt, busy)}<ul class="ing">${x.items.map(it => `<li><span class="in">${wl(it.k)}</span> <span class="xu">${T(S.fieldsN, { n: fmt(it.runs) })}</span>${note(fmt(it.v) + ' ' + unit + ' ' + S.perField)}${note(it.sold > 0.005 ? T(S.sold, { p: pct(it.sold) }) : S.used)}</li>`).join('')}</ul></div>`;
  const items = x.items.map(it => `<div class="pblk"><div><span class="pc pk">${wl(it.k)}</span> <span class="qq">×${fmt(it.runs)}${unitWord ? ' ' + unitWord : ''}</span>${note(ft(it.t))}${coin(it.v, unit)}${it.dia ? note(S.dia) : ''}</div><div class="qq sh">${it.made > 0 ? (it.sold > 0.005 ? T(S.sold, { p: pct(it.sold) }) : S.used) : ''}</div>${it.ing.length ? `<ul class="ing">${it.ing.map(phaseIng).join('')}</ul>` : ''}</div>`).join('');
  return `<div class="tb">${mhead(x.u, x.cnt, busy)}${items}</div>`;
}
function renderPhases(d) {
  const S = C.S, unit = S.perrun;
  let h = `<p class="legend">${S.legendF}</p>`;
  h += `<div id="tmr" class="tmr"></div>`;
  if (d.bad) return h + `<p class="note">${S.badT}</p>`;
  h += `<div class="total"><span class="tl">${S.cyc}</span> <b>${fmt(d.total)}</b> <small>${S.coins}</small><div class="parts">${T(S.ph, { n: 1 })}: ${fmt(d.phases[0].profit)} · ${T(S.ph, { n: 2 })}: ${fmt(d.phases[1].profit)} · ${S.soloS}: ${fmt(d.solo.profit)} · ${T(S.fit, { t: ft(d.P) })}</div></div>`;
  d.phases.forEach((p, i) => { h += `<div class="lowh phh" data-ph="${i + 1}">${T(S.ph, { n: i + 1 })} <span class="q">· ${fmt(p.profit)} ${S.coins}</span></div>` +
    (p.units.length ? `<div class="tbls sup2">${p.units.map(x => phaseCard(x)).join('')}</div>` : `<p class="note">${S.phaseNone}</p>`); });
  if (d.solo.units.length) h += `<div class="lowh">${S.solo} <span class="q">· ${fmt(d.solo.profit)} ${S.coins}</span></div><p class="note">${S.soloN}</p><div class="tbls sup2">${d.solo.units.map(x => phaseCard(x, S.perCycle)).join('')}</div>`;
  const cards = [];
  if (d.trees.length) cards.push(`<div class="tb"><div class="th">${S.treesT}</div><ul class="ing">${d.trees.map(t => `<li><span class="in">${wl(t.u, true)}</span> <span class="xu">${T(S.treesN, { n: fmt(t.n) })}</span>${note(C.item(t.k))}</li>`).join('')}</ul></div>`);
  if (d.other.length) cards.push(`<div class="tb"><div class="th">${S.otherT}</div><ul class="ing">${d.other.map(o => `<li><span class="in">${wl(o.k)}</span>${note(C.src(o.u))}</li>`).join('')}</ul></div>`);
  if (cards.length) h += `<div class="tbls sup">${cards.join('')}</div>`;
  if (d.idle.length) h += `<p class="idle">${S.idleT}:</p><ul class="idl">${d.idle.map(i => `<li><b>${wl(i.u, true)}</b>${i.cnt > 1 ? ` ×${fmt(i.cnt)}` : ''} — ${i.nosell ? S.nosell : T(S.idleN, { p: pct(i.free) })}</li>`).join('')}</ul>`;
  if (d.full.length) h += `<p class="idle">${S.fullT}: <b>${d.full.map(u => wl(u, true)).join(', ')}</b></p>`;
  return h;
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
      return `<circle cx="${x1}" cy="${p.y}" r="2.5" fill="${col}"/><path d="M${x1} ${p.y}H${xm}V${q.y}H${x2 - 6}" fill="none" stroke="${col}" stroke-width="1.5"/><path d="M${x2 - 7} ${q.y - 4.5}L${x2} ${q.y}L${x2 - 7} ${q.y + 4.5}Z" fill="${col}"/>`; }).join('');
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
  if (!bar) { bar = document.createElement('div'); bar.className = 'mf'; const lg = out.querySelector('.total') || out.querySelector('.legend'); lg ? lg.after(bar) : out.prepend(bar); }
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
let SORT = ['lv', 1], FIL = {}, ING = '';
const FUN = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 3h11l-4.2 5.2v4.3l-2.6 1.2V8.2z" fill="currentColor"/></svg>';
function table(rows0) {
  const S = C.S, L = C.L;
  const T0 = rows0.filter(r => L == null || r.lv <= L).map(r => Object.assign({}, r, { i: C.item(r.k), m: C.src(r.u), ingN: r.ing.map(x => [C.item(x.k), x.q, x.k]) }));
  const cols = [['lv', S.cL, 'n', null], ['i', S.cI, 's', 'sel'], ['m', S.cM, 's', 'sel'], ['t', S.cT, 'n', null], ['p', S.cP, 'n', null], ['ing', S.cIng, 'x', 'txt'], ['iv', S.cIV, 'n', null], ['xh', S.cXH, 'n', null], ['xl', S.cXL, 'n', null]];
  const ALLING = new Set(T0.flatMap(r => r.ingN.map(([n]) => norm(n))));
  const show = (c, v) => v == null ? '—' : c === 't' ? ft(v) : ['p', 'iv', 'xl', 'xh'].includes(c) ? fmt(v) : v;
  const cell = (r, c) => c === 'i' ? `<b>${wl(r.k)}</b>${r.y > 1 ? ` <span class="qq">×${r.y}</span>` : ''}` : c === 'ing' ? (r.ingN.length ? r.ingN.map(([n, q, k]) => `<div>${wl(k)}${q !== 1 ? ` <span class="qq">×${esc(q)}</span>` : ''}</div>`).join('') : '—') : c === 'm' ? wl(r.u, true) : esc(show(c, r[c]));
  const opts = {}; for (const [c, , t, f] of cols) { if (f !== 'sel') continue; opts[c] = [...new Set(T0.map(r => r[c]).filter(v => v != null))].sort((a, b) => String(a).localeCompare(String(b), S.loc)); }
  for (const c in FIL) if (FIL[c] && opts[c]) for (const v of [...FIL[c]]) if (!opts[c].includes(v)) FIL[c].delete(v);
  const active = c => c === 'ing' ? !!ING.split(',').map(norm).filter(Boolean).length : !!(FIL[c] && FIL[c].size);
  const keep = r => { const toks = ING.split(',').map(norm).filter(Boolean);
    if (toks.length) { const names = r.ingN.map(([n]) => norm(n)); if (!toks.every(k => ALLING.has(k) ? names.includes(k) : names.some(n => n.includes(k)))) return false; }
    for (const [c, , , f] of cols) { if (f !== 'sel') continue; const s = FIL[c]; if (s && s.size && !s.has(r[c])) return false; }
    return true; };
  const body = () => { const [k, dir] = SORT;
    const rows = T0.filter(keep).sort((a, b) => { const x = a[k], y = b[k]; if (x == null && y == null) return 0; if (x == null) return 1; if (y == null) return -1; return (typeof x === 'string' ? x.localeCompare(y, S.loc) : x - y) * dir; });
    document.querySelector('.pt tbody').innerHTML = rows.map(r => `<tr>${cols.map(([c, , t]) => `<td class="${t === 'n' ? 'n' : ''}${c === 'ing' ? ' ig' : ''}">${cell(r, c)}</td>`).join('')}</tr>`).join('');
    $('cnt').textContent = `${rows.length} / ${T0.length} ${S.items}`;
    for (const th of document.querySelectorAll('.pt th[data-c]')) { const c = th.dataset.c; th.classList.toggle('on', c === k); const i = th.querySelector('i'); if (i) i.textContent = c === k ? (dir < 0 ? ' ▼' : ' ▲') : ''; }
    for (const b of document.querySelectorAll('.pt .fb')) b.classList.toggle('act', active(b.dataset.f)); };
  $('out').innerHTML = `<p class="legend">${S.legendT}</p><p class="legend" id="cnt"></p><div class="tw"><table class="pt"><thead><tr>${cols.map(([c, n, t, f]) => `<th${c !== 'ing' ? ` data-c="${c}"` : ''} class="${t === 'n' ? 'n' : ''}${c === 'ing' ? ' ns' : ''}"><span class="hc">${n}${c !== 'ing' ? '<i></i>' : ''}${f ? `<button type="button" class="fb" data-f="${c}" aria-label="${esc(S.filterBy)} ${esc(n)}" title="${esc(S.filterBy)} ${esc(n)}">${FUN}</button>` : ''}</span></th>`).join('')}</tr></thead><tbody></tbody></table></div><div id="ddp" hidden></div>`;
  for (const th of document.querySelectorAll('.pt th[data-c]')) th.addEventListener('click', () => { const c = th.dataset.c; SORT = [c, SORT[0] === c ? -SORT[1] : (['i', 'm'].includes(c) ? 1 : -1)]; body(); });
  const P = $('ddp'); let cur = null;
  const close = () => { P.hidden = true; cur = null; };
  const fill = (c, q) => { const f = FIL[c] || (FIL[c] = new Set()); const list = opts[c].filter(v => !q || norm(show(c, v)).includes(norm(q)));
    P.querySelector('.ol').innerHTML = list.map(v => `<label><input type="checkbox" data-j="${opts[c].indexOf(v)}"${f.has(v) ? ' checked' : ''}> ${esc(show(c, v))}</label>`).join('') || `<p class="legend">—</p>`; };
  for (const bt of document.querySelectorAll('.pt .fb')) bt.addEventListener('click', e => { e.stopPropagation(); const c = bt.dataset.f; if (cur === c) { close(); return; } cur = c; const f = cols.find(x => x[0] === c)[3];
    if (f === 'txt') {
      P.innerHTML = `<p class="legend">${S.ingHint}</p><input class="q" type="search" placeholder="${esc(S.ingPh)}" value="${esc(ING)}"><button class="clr">${S.clear}</button>`;
      const q = P.querySelector('.q'); q.addEventListener('input', ev => { ING = ev.target.value; body(); });
      P.querySelector('.clr').addEventListener('click', () => { ING = ''; q.value = ''; body(); });
    } else {
      P.innerHTML = `<input class="q" type="search" placeholder="${esc(S.find)}"><div class="ol"></div><button class="clr">${S.clear}</button>`;
      fill(c, ''); P.querySelector('.q').addEventListener('input', ev => fill(c, ev.target.value));
      P.querySelector('.ol').addEventListener('change', ev => { const v = opts[c][+ev.target.dataset.j]; const s = FIL[c]; ev.target.checked ? s.add(v) : s.delete(v); body(); });
      P.querySelector('.clr').addEventListener('click', () => { FIL[c] = new Set(); fill(c, P.querySelector('.q').value); body(); });
    }
    const r = bt.getBoundingClientRect(); P.style.left = Math.max(8, Math.min(r.left - 8, innerWidth - 270)) + 'px'; P.style.top = (r.bottom + 6) + 'px'; P.hidden = false; P.querySelector('.q').focus(); });
  P.addEventListener('click', e => e.stopPropagation());
  document.addEventListener('click', close); addEventListener('scroll', e => { if (!P.contains(e.target)) close(); }, true);
  addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  body();
}

// ---------- entry ----------
function render(ctx, data) {
  C = ctx; LAST = [ctx, data]; const out = $('out'); C.made = null;
  if (ctx.view === 'b') { table(data); return; }
  if (ctx.view === 'r') out.innerHTML = renderLine(data);
  else if (ctx.view === 'f') out.innerHTML = renderPhases(data);
  else if (ctx.view === 'h') out.innerHTML = renderBest(data, ctx.S.legendH, ctx.S.perh);
  else out.innerHTML = renderBest(data, ctx.S.legendP, ctx.S.perrun);
  if (ctx.after) ctx.after();
  search(); (document.fonts ? document.fonts.ready : Promise.resolve()).then(layout);
}
function resetFilters() { MQ = ''; FIL = {}; ING = ''; }
let LT, LAST = null, LW = innerWidth; addEventListener('resize', () => { clearTimeout(LT); LT = setTimeout(() => { if (!LAST || LAST[0].view === 'b' || innerWidth === LW) return; LW = innerWidth; render(LAST[0], LAST[1]); }, 150); });
root.HDView = { render, resetFilters, esc };
})(window);
