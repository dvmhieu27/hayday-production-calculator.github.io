// Links to the English Hay Day wiki (Fandom). The list of page titles is read live from the wiki's API, so a link points
// to the page that exists today; a name the wiki has no page for yet gets the wiki's title pattern (Title Case, spaces → _).
(function (root) {
'use strict';
const BASE = 'https://hayday.fandom.com';
const SMALL = new Set(['and', 'of', 'the', 'with']);
let T = null;        // Map of lower-case title → title
const low = s => String(s).trim().toLowerCase().replace(/_/g, ' ');
function index(list) { const m = new Map(); for (const t of list) m.set(low(t), t); return m; }
async function loadTitles() {
  if (T) return T;
  const key = 'hdpc_wiki_en';
  try { const c = JSON.parse(sessionStorage.getItem(key) || 'null'); if (Array.isArray(c) && c.length) return (T = index(c)); } catch (e) {}
  const out = []; let cont = null;
  for (let i = 0; i < 40; i++) {
    const u = `${BASE}/api.php?action=query&list=allpages&aplimit=max&apfilterredir=all&format=json&origin=*` + (cont ? '&apcontinue=' + encodeURIComponent(cont) : '');
    const r = await fetch(u); if (!r.ok) break;
    const j = await r.json();
    for (const p of (j.query && j.query.allpages) || []) out.push(p.title);
    cont = j.continue && j.continue.apcontinue; if (!cont) break;
  }
  if (out.length) { T = index(out); try { sessionStorage.setItem(key, JSON.stringify(out)); } catch (e) {} }
  return T;
}
const pattern = n => { const w = String(n).trim().split(/\s+/); return w.map((x, i) => i && SMALL.has(x.toLowerCase()) ? x : x.charAt(0).toUpperCase() + x.slice(1)).join('_'); };
const url = t => BASE + '/wiki/' + encodeURIComponent(String(t).replace(/ /g, '_')).replace(/%2C/g, ',').replace(/%28/g, '(').replace(/%29/g, ')').replace(/%27/g, "'");
function find(name) {
  if (!T || !name) return null; const l = low(name);
  for (const c of [l, l.replace(/colorful/g, 'colourful'), l.replace(/s$/, ''), l.replace(/es$/, ''), l + 's']) if (T.has(c)) return T.get(c);
  return null;
}
// en: the game's English name (the page's language does not change the link)
const link = en => url(find(en) || pattern(en));
const API = { loadTitles, link };
if (typeof module !== 'undefined') module.exports = API; else root.HDWiki = API;
})(typeof window !== 'undefined' ? window : globalThis);
