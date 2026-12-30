// Links to the Hay Day wiki (Fandom). The list of page titles is read live from the wiki's API, so a link points to the
// page that exists today; a name the wiki has no page for yet gets the wiki's title pattern (Title Case, spaces → _).
(function (root) {
'use strict';
const WIKI = { en: 'https://hayday.fandom.com/wiki/', de: 'https://hayday.fandom.com/de/wiki/' };
const API_URL = { en: 'https://hayday.fandom.com/api.php', de: 'https://hayday.fandom.com/de/api.php' };
const SMALL = new Set(['and', 'of', 'the', 'with', 'di', 'de', 'du', 'en', 'a', 'la', 'mit', 'und', 'am', 'im', 'auf']);
const T = { en: null, de: null };
const low = s => String(s).trim().toLowerCase().replace(/_/g, ' ');
async function loadTitles(w) {
  const key = 'hdpc_wiki_' + w;
  try { const c = JSON.parse(sessionStorage.getItem(key) || 'null'); if (c && c.length) { T[w] = index(c); return; } } catch (e) {}
  const out = []; let cont = null;
  for (let i = 0; i < 20; i++) {
    const u = `${API_URL[w]}?action=query&list=allpages&aplimit=max&apfilterredir=all&format=json&origin=*` + (cont ? '&apcontinue=' + encodeURIComponent(cont) : '');
    const j = await (await fetch(u)).json();
    for (const p of (j.query && j.query.allpages) || []) out.push(p.title);
    cont = j.continue && j.continue.apcontinue; if (!cont) break;
  }
  if (out.length) { T[w] = index(out); try { sessionStorage.setItem(key, JSON.stringify(out)); } catch (e) {} }
}
function index(list) { const m = new Map(); for (const t of list) m.set(low(t), t); return m; }
const pattern = n => { const w = String(n).trim().split(/\s+/); return w.map((x, i) => i && SMALL.has(x.toLowerCase()) ? x : x.charAt(0).toUpperCase() + x.slice(1)).join('_'); };
const url = (w, t) => WIKI[w] + encodeURIComponent(String(t).replace(/ /g, '_')).replace(/%2C/g, ',').replace(/%28/g, '(').replace(/%29/g, ')').replace(/%27/g, "'");
function find(w, name) {
  const m = T[w]; if (!m || !name) return null; const l = low(name);
  for (const c of [l, l.replace(/colorful/g, 'colourful'), l.replace(/s$/, ''), l.replace(/es$/, ''), l + 's']) if (m.has(c)) return m.get(c);
  return null;
}
// en: the game's English name; de: the German name (only when the page is shown in German)
function link(en, de, lang) {
  if (lang === 'DE' && de) { const t = find('de', de); if (t) return url('de', t); const e = find('en', en); if (e) return url('en', e); return url('de', pattern(de)); }
  const t = find('en', en); return url('en', t || pattern(en));
}
const API = { loadTitles, link };
if (typeof module !== 'undefined') module.exports = API; else root.HDWiki = API;
})(typeof window !== 'undefined' ? window : globalThis);
