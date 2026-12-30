// Links to the Hay Day wiki (Fandom), in the page's language when the wiki has that language.
// Whether a language edition exists, and its page titles, are read live from the wiki's API: a link points to a page
// that exists today. A name with no page in the language edition (or a language with no edition) links to the English
// wiki; a name the English wiki has no page for yet gets its title pattern (Title Case, spaces → _).
(function (root) {
'use strict';
const BASE = 'https://hayday.fandom.com';
// game language → Fandom language paths to try, in order (each one is checked live; none found → English)
const WL = { DE: ['de'], ES: ['es'], FR: ['fr'], IT: ['it'], NL: ['nl'], NO: ['no'], PT: ['pt-br', 'pt'], TR: ['tr'], DA: ['da'], SV: ['sv'],
  ID: ['id'], RU: ['ru'], CH: ['zh'], CHT: ['zh-tw', 'zh'], JP: ['ja'], FI: ['fi'], KR: ['ko'], AR: ['ar'], MS: ['ms'], VI: ['vi'], TH: ['th'] };
const SMALL = new Set(['and', 'of', 'the', 'with', 'di', 'de', 'du', 'en', 'a', 'la', 'mit', 'und', 'am', 'im', 'auf']);
const T = {};        // wiki path → Map of titles, or false when that edition does not exist
const ACT = {};      // game language → wiki path in use (null: English)
const pre = w => w === 'en' ? '' : '/' + w;
const low = s => String(s).trim().toLowerCase().replace(/_/g, ' ');
function index(list) { const m = new Map(); for (const t of list) m.set(low(t), t); return m; }
async function loadTitles(w) {
  if (w in T) return T[w];
  const key = 'hdpc_wiki2_' + w;
  try { const c = JSON.parse(sessionStorage.getItem(key) || 'null'); if (Array.isArray(c)) return (T[w] = c.length ? index(c) : false); } catch (e) {}
  const out = []; let cont = null;
  try {
    for (let i = 0; i < 40; i++) {
      const u = `${BASE}${pre(w)}/api.php?action=query&list=allpages&aplimit=max&apfilterredir=all&format=json&origin=*` + (cont ? '&apcontinue=' + encodeURIComponent(cont) : '');
      const r = await fetch(u); if (!r.ok) break;
      const j = await r.json();
      for (const p of (j.query && j.query.allpages) || []) out.push(p.title);
      cont = j.continue && j.continue.apcontinue; if (!cont) break;
    }
  } catch (e) { /* no such edition, or offline */ }
  T[w] = out.length ? index(out) : false;
  try { sessionStorage.setItem(key, JSON.stringify(out)); } catch (e) {}
  return T[w];
}
// find the wiki edition of a game language (resolves to its path, or null for English)
async function loadLang(code) {
  await loadTitles('en');
  if (code in ACT) return ACT[code];
  for (const w of WL[code] || []) if (await loadTitles(w)) return (ACT[code] = w);
  return (ACT[code] = null);
}
const pattern = n => { const w = String(n).trim().split(/\s+/); return w.map((x, i) => i && SMALL.has(x.toLowerCase()) ? x : x.charAt(0).toUpperCase() + x.slice(1)).join('_'); };
const url = (w, t) => BASE + pre(w) + '/wiki/' + encodeURIComponent(String(t).replace(/ /g, '_')).replace(/%2C/g, ',').replace(/%28/g, '(').replace(/%29/g, ')').replace(/%27/g, "'");
function find(w, name) {
  const m = T[w]; if (!m || !name) return null; const l = low(name);
  for (const c of [l, l.replace(/colorful/g, 'colourful'), l.replace(/s$/, ''), l.replace(/es$/, ''), l + 's']) if (m.has(c)) return m.get(c);
  return null;
}
// en: the game's English name; local: the name in the page's language; alt: another name to try in that edition
// (Traditional Chinese uses the Chinese wiki with its Simplified names, shown in Traditional script)
function link(en, local, lang, alt) {
  const w = ACT[lang];
  if (w && w !== 'en') { const t = find(w, local) || (alt ? find(w, alt) : null);
    if (t) return url(w, t) + (lang === 'CHT' && w === 'zh' ? '?variant=zh-tw' : ''); }
  const e = find('en', en); return url('en', e || pattern(en));
}
const API = { loadTitles, loadLang, link, edition: code => ACT[code] };
if (typeof module !== 'undefined') module.exports = API; else root.HDWiki = API;
})(typeof window !== 'undefined' ? window : globalThis);
