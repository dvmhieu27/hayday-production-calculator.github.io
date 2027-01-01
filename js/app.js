// Hay Day Production Calculator – start-up, language, level and tabs.
(async function () {
'use strict';
const VER = ((document.currentScript && document.currentScript.src || '').match(/\?v=[^&#]*/) || [''])[0];   // same version for the worker
const $ = id => document.getElementById(id);
const esc = HDView.esc;
const HIGHS_CDN = 'https://cdn.jsdelivr.net/npm/highs@1.16.1/build/';
const VIEWS = { r: 'recommend', h: 'hour', p: 'run', b: 'table' };
let S = HDI18n.ui(localStorage.getItem('hdpc_lang') || 'EN');
let G, calc, LANGS = [], LANG = 'EN', N, NE, L = null, V = 'r', files;
const cache = {}, texts = {};
let LT = null;   // Recommend: a plan waiting to be worked out (see go())
const get = async p => { const r = await fetch('database/' + p, { cache: 'no-cache' }); if (!r.ok) throw new Error(p + ' ' + r.status); return r.text(); };
const say = t => { $('out').innerHTML = `<p class="note">${esc(t)}</p>`; };
const labels = () => {
  document.querySelectorAll('.pill[data-v]').forEach(b => b.textContent = S[{ r: 'tR', h: 'tH', p: 'tP', b: 'tB' }[b.dataset.v]]);
  $('lvw').textContent = S.lv;
  document.querySelector('#gd .vl').textContent = S.ver;
  $('msq').placeholder = S.searchPh; $('msq').setAttribute('aria-label', S.search);
};
// version number: at the left edge of the navbar, in the free space beside the title (the title stays where it is);
// when the window is too narrow for that, it goes back in front of the title
function placeVer() { const v = $('gd'), h = $('h'); v.classList.add('edge');
  const fits = v.getBoundingClientRect().right + 12 <= h.getBoundingClientRect().left; v.classList.toggle('edge', fits); }
addEventListener('resize', placeVer);
labels(); placeVer(); say(S.loading);

// ---- game data ----
let fp, RAW;
try { const r = await HDData.loadData(get); fp = r.fp; files = r.files; RAW = r.D; G = HDData.readGame(r.D); LANGS = HDData.languages(r.D, files); }
catch (e) { say(location.protocol === 'file:' ? S.noServer : S.noDb); console.error(e); return; }
if (!Object.keys(G.I).length) { say(S.noDb); return; }
async function textsOf(code) {
  if (texts[code]) return texts[code];
  const lg = LANGS.find(l => l.code === code); const patch = files.has('localization/texts_patch.csv') ? await get('localization/texts_patch.csv') : null;
  texts[code] = HDData.readTexts(await get(lg.file), patch, code); return texts[code];
}
const pickLang = () => { const s = localStorage.getItem('hdpc_lang'); if (s && LANGS.some(l => l.code === s)) return s;
  const nav = (navigator.languages || [navigator.language || 'en']).map(x => x.toLowerCase());
  for (const n of nav) { const l = LANGS.find(l => n === l.html.toLowerCase() || n.split('-')[0] === l.html.toLowerCase().split('-')[0]); if (l) return l.code; }
  return LANGS.some(l => l.code === 'EN') ? 'EN' : LANGS[0].code; };
// ---- Recommend solver: HiGHS in a worker (js/solver.js), started now so it loads while the texts load ----
// only one plan is worked out at a time: a new one stops the old at once (the worker is ended and started again)
let W = null, WID = 0, JOB = null, WFAIL = null;
function worker() {
  if (W) return W;
  W = new Worker('js/solver.js' + VER);
  W.onmessage = ({ data: m }) => {
    if (m.fail) { WFAIL = m.fail; console.error(m.fail); JOB = null; if (V === 'r') go(); return; }
    if (m.ready || !JOB || m.id !== JOB.id) return;
    const key = JOB.key; JOB = null;
    if (m.err) { ERR[key] = m.err; console.error(m.err); } else { cache[key] = m.r; keep(key, m.r); }
    if (V === 'r') go();
  };
  W.onerror = e => { e.preventDefault(); WFAIL = e.message || 'worker'; W = null; JOB = null; if (V === 'r') go(); };
  W.postMessage({ init: RAW, highs: HIGHS_CDN });
  return W;
}
const stop = () => { if (JOB) { W.terminate(); W = null; JOB = null; } };
const solve = (key, a) => { if (JOB && JOB.key === key) return; stop(); JOB = { id: ++WID, key }; worker().postMessage(Object.assign({ id: JOB.id }, a)); };
try { worker(); } catch (e) { WFAIL = String(e.message || e); }
// plans worked out before are kept in the browser (same game data and same page version), so they show at once
const ERR = {}, PKEY = 'hdpc_plans', PVER = VER + '|' + (fp.version || ''), PMAX = 8;
let KEPT = (() => { try { const v = JSON.parse(localStorage.getItem(PKEY) || 'null'); return v && v.v === PVER && Array.isArray(v.list) ? v.list : []; } catch (e) { return []; } })();
for (const [k, r] of KEPT) cache[k] = r;
function keep(k, r) { KEPT = KEPT.filter(e => e[0] !== k); KEPT.push([k, r]);
  while (KEPT.length > PMAX) KEPT.shift();
  for (;;) { try { localStorage.setItem(PKEY, JSON.stringify({ v: PVER, list: KEPT })); return; } catch (e) { if (KEPT.length <= 1) return; KEPT.shift(); } } }

const [txEN] = await Promise.all([textsOf('EN'), textsOf(pickLang())]); NE = HDData.names(G, txEN, txEN);
calc = HDCalc.makeCalc(G, null);   // Per hour, Per run, the table and prices (no solver needed)
// sources that make only one thing (a fruit tree, an animal, a bee hive…)
const NSRC = {}; for (const k in G.I) NSRC[G.I[k].src] = (NSRC[G.I[k].src] || 0) + 1;
const single = k => !!G.I[k] && ['tree', 'animal', 'other'].includes(G.I[k].kind) && NSRC[G.I[k].src] === 1;

// ---- language menu (the game's languages) ----
const flag = c => HDI18n.FLAG[c] ? `<img class="flg" src="https://flagcdn.com/${HDI18n.FLAG[c]}.svg" alt="" width="24" height="16" loading="lazy">` : `<span class="flg nof">${esc(c)}</span>`;
$('langm').innerHTML = LANGS.map(l => `<li role="option" id="lo-${l.code}" data-l="${l.code}" lang="${esc(l.html)}" translate="no" aria-selected="false">${flag(l.code)}<span class="ln">${esc(l.name)}</span><svg class="ck" viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></li>`).join('');
async function setLang(code) {
  LANG = code; S = HDI18n.ui(code); N = HDData.names(G, await textsOf(code), txEN);
  const lg = LANGS.find(l => l.code === code);
  document.documentElement.lang = lg.html; document.body.classList.toggle('rtl', HDI18n.RTL.has(code));
  $('langb').innerHTML = `${flag(code)}<span class="ln">${esc(lg.name)}</span><svg class="chev" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 4.5L6 8l3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  $('langb').setAttribute('aria-label', S.lang + ': ' + lg.name); $('langm').setAttribute('aria-label', S.lang);
  document.querySelectorAll('#langm li').forEach(o => o.setAttribute('aria-selected', o.dataset.l === code));
  try { localStorage.setItem('hdpc_lang', code); } catch (e) {}
  labels(); document.querySelector('#gd .vv').textContent = fp.version || ''; placeVer();
  HDView.resetFilters(); go();
}
{ const LB = $('langb'), LM = $('langm'), OP = () => [...LM.querySelectorAll('li')]; let ai = 0;
  const mark = i => { const o = OP(); ai = (i + o.length) % o.length; o.forEach((x, j) => x.classList.toggle('act', j === ai)); LM.setAttribute('aria-activedescendant', o[ai].id); o[ai].scrollIntoView({ block: 'nearest' }); };
  const open = () => { LM.hidden = false; LB.setAttribute('aria-expanded', 'true'); mark(Math.max(0, OP().findIndex(o => o.dataset.l === LANG))); LM.focus(); };
  const close = f => { LM.hidden = true; LB.setAttribute('aria-expanded', 'false'); if (f) LB.focus(); };
  const pick = i => { const l = OP()[i].dataset.l; close(true); if (l !== LANG) setLang(l); };
  LB.addEventListener('click', e => { e.stopPropagation(); LM.hidden ? open() : close(true); });
  LB.addEventListener('keydown', e => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); open(); } });
  LM.addEventListener('keydown', e => { const k = e.key, n = OP().length;
    if (k === 'ArrowDown') { e.preventDefault(); mark(ai + 1); } else if (k === 'ArrowUp') { e.preventDefault(); mark(ai - 1); }
    else if (k === 'Home') { e.preventDefault(); mark(0); } else if (k === 'End') { e.preventDefault(); mark(n - 1); }
    else if (k === 'Enter' || k === ' ') { e.preventDefault(); pick(ai); } else if (k === 'Escape') { e.preventDefault(); close(true); } else if (k === 'Tab') close(false); });
  LM.addEventListener('click', e => { const li = e.target.closest('li'); if (li) { e.stopPropagation(); pick(OP().indexOf(li)); } });
  LM.addEventListener('mousemove', e => { const li = e.target.closest('li'); if (li) mark(OP().indexOf(li)); });
  document.addEventListener('click', e => { if (!LM.hidden && !$('lang').contains(e.target)) close(false); }); }

// ---- Recommend: time until the player comes back, T minutes (kept in the browser) ----
let RV = (() => { try { return localStorage.getItem('hdpc_rview') === 't' ? 't' : 'd'; } catch (e) { return 'd'; } })();   // Recommend / Per hour / Per run: diagram (cards) or table
let PH = { T: 240 };
try { const v = JSON.parse(localStorage.getItem('hdpc_phase') || 'null'); if (v && +v.T > 0) PH = { T: +v.T }; } catch (e) {}
const savePH = () => { try { localStorage.setItem('hdpc_phase', JSON.stringify(PH)); } catch (e) {} };
// Recommend: queue slots of 1 building (s) and number of buildings used (m) per production building; only changed values are kept
let QS = (() => { try { const v = JSON.parse(localStorage.getItem('hdpc_queue') || '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch (e) { return {}; } })();
let QOPEN = (() => { try { return localStorage.getItem('hdpc_qopen') === '1'; } catch (e) { return false; } })();
const queueOf = u => { const n = G.count(u, L); if (!(n > 0)) return null; const q = QS[u] || {};
  const s = Number.isFinite(+q.s) && q.s != null ? Math.max(1, Math.min(calc.slotMax(u), Math.round(+q.s))) : calc.SLOTS;
  const m = Number.isFinite(+q.m) && q.m != null ? Math.max(0, Math.min(n, Math.round(+q.m))) : n;
  return { s, m, n }; };
const setQueue = (u, f, v) => { const q = Object.assign({}, QS[u]), n = G.count(u, L);
  if (f === 's') { v = Math.max(1, Math.min(calc.slotMax(u), Math.round(v))); if (v === calc.SLOTS) delete q.s; else q.s = v; }
  else { v = Math.max(0, Math.min(n, Math.round(v))); if (v >= n) delete q.m; else q.m = v; }   // the default is all buildings of the level
  if (Object.keys(q).length) QS[u] = q; else delete QS[u];
  try { localStorage.setItem('hdpc_queue', JSON.stringify(QS)); } catch (e) {}
  go(WAIT); };
// newspaper (from the level it opens), shared by the 3 chain tabs: [{ k: item, n: items in the stack (1–10), s: stack price }],
// kept in the browser; a first visit starts with wheat and corn, 10 for 1 coin
const NEWS0 = [{ k: 'Wheat', n: 10, s: 1 }, { k: 'Corn', n: 10, s: 1 }].filter(e => G.I[e.k]);
// every stack is kept within what the game allows (1–10 items, 1 coin to the stack's highest price)
const fixNews = l => l.filter(e => e && G.I[e.k] && calc.stackMax(e.k, 1) > 0).map(calc.newsFix);
let NEWS = fixNews((() => { try { const r = localStorage.getItem('hdpc_news2'); if (r == null) return NEWS0; const v = JSON.parse(r); return Array.isArray(v) ? v : NEWS0; } catch (e) { return NEWS0; } })());
calc.setNews(NEWS);
const setNews = list => { NEWS = fixNews(list); calc.setNews(NEWS); try { localStorage.setItem('hdpc_news2', JSON.stringify(NEWS)); } catch (e) {} go(WAIT); };
// ---- level and tabs ----
$('num').max = G.maxL; $('num').placeholder = '1–' + G.maxL;
const clamp = x => Math.max(1, Math.min(G.maxL, Math.round(+x)));
const ctx = () => ({ S, L, view: V, item: k => N.item(k), src: k => N.src(k), color: HDColor.color, newsP: k => calc.newsPrice(k, L), itemPrice: k => G.I[k] ? Math.round(G.I[k].price * 100) / 100 : 0, newsLevel: G.newsLevel, news: NEWS, setNews, stackMax: calc.stackMax, allItems: () => Object.keys(G.I).filter(k => !G.I[k].nosell && G.I[k].price > 0 && G.I[k].level <= (L || G.maxL)),
  itemKind: k => G.I[k] ? G.I[k].kind : null, tree: k => G.I[k] && G.I[k].kind === 'tree' ? { u: G.I[k].src, t: G.I[k].t, y: G.I[k].y } : null, single, flex: calc.flex(),
  queue: queueOf, setQueue, slotMax: calc.slotMax, buildings: L != null ? calc.buildings(L) : [], qOpen: QOPEN,
  setQOpen: v => { QOPEN = v; try { localStorage.setItem('hdpc_qopen', v ? '1' : '0'); } catch (e) {} },
  recView: RV, setRecView: v => { RV = v; try { localStorage.setItem('hdpc_rview', v); } catch (e) {} go(); },
  lookup: () => cache.b || (cache.b = calc.table()), after: V === 'r' ? () => HDTimer.mount(S, PH, v => { PH = Object.assign(PH, v); savePH(); go(WAIT, true); }) : null,
  busy: V === 'r' && !!(LT || JOB),
  link: (k, isSrc) => HDWiki.link(isSrc ? NE.src(k) : NE.item(k)) });   // always the English wiki
// Recommend: a change (level, newspaper, queue slots, countdown) shows at once in the page (the old plan dimmed),
// the new plan is worked out WAIT ms after the last change; a plan still being worked out is stopped at once.
// The other tabs take a few milliseconds: they are worked out at once (a plan being worked out for Recommend goes on meanwhile).
const WAIT = 2000;
let LASTR = null;   // the last Recommend plan shown
let LTKEY = null;
function go(wait, quiet) {
  for (const b of document.querySelectorAll('.pill')) b.setAttribute('aria-pressed', b.dataset.v === V);
  if (L == null && V !== 'b') { clearTimeout(LT); LT = null; stop(); $('out').classList.remove('stale'); document.title = 'Hay Day Production Calculator'; HDTimer.title(); say(S.enter); return; }
  if (document.activeElement !== $('num')) $('num').value = L;
  document.title = `Hay Day Production Calculator · ${S.lv} ${L}`; HDTimer.title();   // the countdown is shown in the tab title
  try { history.replaceState(null, '', `#l${L}-${VIEWS[V]}`); } catch (e) {}
  if (L != null) try { localStorage.setItem('hdpc_level', String(L)); } catch (e) {}   // remembered for the next visit
  const nkey = L >= G.newsLevel ? JSON.stringify(NEWS) : '';   // the newspaper list changes prices and supply
  if (V !== 'r') {
    const key = V === 'b' ? 'b' : V + L + '|' + nkey;
    if (!cache[key]) { try { cache[key] = V === 'h' ? calc.perHour(L) : V === 'p' ? calc.perRun(L) : calc.table(); } catch (e) { console.error(e); say(String(e.message || e)); return; } }
    $('out').classList.remove('stale'); HDView.render(ctx(), cache[key]); return;
  }
  const Q = Object.fromEntries(calc.buildings(L).map(({ u }) => [u, queueOf(u)]));
  const key = `r${L}|${PH.T}|${JSON.stringify(Object.entries(Q).map(([u, q]) => [u, q.s, q.m]))}|${nkey}`;
  const show = d => { $('out').classList.toggle('stale', d !== cache[key]); HDView.render(ctx(), d); };
  if (cache[key]) { clearTimeout(LT); LT = null; stop(); LASTR = cache[key]; show(cache[key]); return; }
  if (WFAIL) { say(S.noSolver); return; }
  if (ERR[key]) { stop(); say(ERR[key]); return; }
  const start = () => { LT = null; solve(key, { L, T: PH.T, Q, news: L >= G.newsLevel ? NEWS : [] }); };
  // a redraw with nothing changed (language, diagram/table, wiki list) keeps the wait that is running
  if (wait > 0) { clearTimeout(LT); stop(); LTKEY = key; LT = setTimeout(start, wait); }
  else if (!(LT && LTKEY === key)) { clearTimeout(LT); start(); }
  // the countdown keeps its own state while the player changes it: the page is not redrawn under it, only dimmed
  if (quiet && $('tmr')) { $('out').classList.add('stale'); const t = document.querySelector('#out .rhead');   // the note goes where the page puts it
    if (t && !document.querySelector('#out .busy')) t.insertAdjacentHTML('afterend', `<p class="note busy" role="status"><span class="spin" aria-hidden="true"></span>${esc(S.calc)}</p>`); return; }
  show(LASTR || { pending: true });
}
function setL(x) { L = (x === '' || x == null || isNaN(+x)) ? null : clamp(x); go(WAIT); }
function fromHash() { const m = location.hash.match(/^#l(\d+)-(\w+)/); if (m) { L = clamp(m[1]); const v = Object.keys(VIEWS).find(k => VIEWS[k] === m[2]); if (v) V = v; } }
$('num').addEventListener('input', e => setL(e.target.value));
$('up').addEventListener('click', () => { setL(L == null ? 1 : L + 1); $('num').value = L; });
$('dn').addEventListener('click', () => { setL(L == null ? 1 : L - 1); $('num').value = L; });
$('num').addEventListener('change', e => { if (L != null) e.target.value = L; });
for (const b of document.querySelectorAll('.pill')) b.addEventListener('click', () => { V = b.dataset.v; go(); });
addEventListener('hashchange', () => { fromHash(); go(); });
// level: the address (#l…) first, then the one remembered in this browser, else the level that unlocks everything
L = (() => { try { const v = localStorage.getItem('hdpc_level'); return v != null && v !== '' && !isNaN(+v) ? clamp(v) : G.maxUnlock; } catch (e) { return G.maxUnlock; } })();
fromHash();
await setLang(pickLang());
// wiki page lists (live); links are redrawn once they arrive
HDWiki.loadTitles().then(() => go(), () => {});
})();
