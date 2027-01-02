// Hay Day Production Calculator – reads the game's own data tables from the database/ folder.
// database/ holds the content of the zip made by tools/hayday_fetch.py: fingerprint.json, data/*.csv, localization/*.csv
(function (root) {
'use strict';

function parseCSV(text) {            // RFC-4180 style: rows of strings
  const rows = []; let row = [], f = '', q = false, i = 0; const n = text.length;
  if (text.charCodeAt(0) === 0xFEFF) i = 1;
  for (; i < n; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; continue; }
    if (c === '"') q = true; else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
    else f += c;
  }
  if (f !== '' || row.length) { row.push(f); rows.push(row); }
  return rows;
}
// records; a row with an empty first cell continues the record above (extra ingredients and so on). Row 2 holds the column types.
function table(text) {
  const rows = parseCSV(text || ''); if (rows.length < 2) return [];
  const H = rows[0], out = [];
  for (let r = 2; r < rows.length; r++) {
    const row = rows[r]; if (!row.length || row.every(x => x === '')) continue;
    const o = {}; H.forEach((h, j) => o[h] = row[j] === undefined ? '' : row[j]);
    if (o[H[0]] === '' && out.length) out[out.length - 1]._more.push(o); else { o._more = []; out.push(o); }
  }
  return out;
}
const num = v => (v === '' || v === undefined || v === null) ? 0 : +v;
const yes = v => /^true$/i.test(String(v || '').trim());
const strip = s => String(s).replace(/\u00ad/g, '').replace(/\\n/g, ' ');

// the game files this calculator reads; goods of every production building are found through fingerprint.json
const FIXED = ['game_config', 'exp_levels', 'languages', 'processing_buildings', 'fields', 'fruit_trees', 'fruits', 'animals', 'animal_habitats',
  'animal_goods', 'animal_feed', 'mine_goods', 'fishing_goods', 'gatherer_nest_goods', 'squirrel_nest_goods', 'mollusc_goods', 'lobsters', 'ducks',
  'baits', 'nets', 'features', 'farm_pass_perks'];

async function listFiles(get) {
  const fp = JSON.parse(await get('fingerprint.json'));
  const files = new Set((fp.files || []).map(f => f.file || f));
  return { fp, files };
}
async function loadData(get) {           // get(path) -> text (throws if missing)
  const { fp, files } = await listFiles(get);
  const want = new Set(FIXED.map(n => `data/${n}.csv`));
  for (const f of files) if (/^data\/[a-z0-9_]+_goods\.csv$/.test(f)) want.add(f);
  const D = {};
  await Promise.all([...want].filter(f => files.has(f)).map(async f => { D[f] = await get(f); }));
  return { fp, files, D };
}
function languages(D, files) {            // the game's languages that have a text file in database/localization
  const out = [];
  for (const r of table(D['data/languages.csv'])) {
    if (!r.FileName || (r.Enabled && !yes(r.Enabled))) continue;
    if (files && !files.has(r.FileName)) continue;
    out.push({ code: r.Name, name: r.LocalizedName || r.Name, file: r.FileName, html: r.HelpshiftSDKLanguage || r.Name.toLowerCase() });
  }
  return out;
}
function readTexts(text, patch, code) {     // TID -> text
  const tx = {};
  const rows = parseCSV(text || '');
  for (let r = 1; r < rows.length; r++) { const a = rows[r]; if (a[0] && a[0].startsWith('TID_') && a[1]) tx[a[0]] = strip(a[1]); }
  if (patch) { const p = parseCSV(patch), H = p[0] || [], j = H.indexOf(code);
    if (j > 0) for (let r = 1; r < p.length; r++) if (p[r][0] && p[r][j]) tx[p[r][0]] = strip(p[r][j]); }
  return tx;
}

// ---- the game model ----
function readGame(D) {
  const T = n => table(D[`data/${n}.csv`]);
  let pct = 360;
  for (const a of parseCSV(D['data/game_config.csv'] || '')) if (a[0] === 'RoadsideShopMaxPricePercentage' && a[1]) pct = +a[1];
  const price = dv => num(dv) * pct / 100;                 // max price of 1 item inside a stack of 10 (= stack price / 10)
  const price1 = dv => Math.floor(num(dv) * pct / 100 + 1e-9); // max price of a single item, as the game shows it
  // levels
  const LV = {}; let maxL = 1;
  for (const r of T('exp_levels')) if (r.Level !== '' && !isNaN(+r.Level)) { LV[+r.Level] = r; maxL = Math.max(maxL, +r.Level); }
  const lvCol = (col, L) => { for (let l = Math.min(L, maxL); l >= 1; l--) if (LV[l] && LV[l][col] !== undefined && LV[l][col] !== '') return num(LV[l][col]); return 0; };
  const FEAT = {}; for (const a of parseCSV(D['data/features.csv'] || '')) if (a[0] && a[2] && !isNaN(+a[2])) FEAT[a[0]] = +a[2];
  // production buildings
  const PB = {}, SRC = {}, COUNTCOL = {}, SLOTS = {};
  for (const r of T('processing_buildings')) {
    if (yes(r.SeasonalObject) || yes(r.Deprecated) || yes(r.PendingRelease)) continue;
    PB[r.Name] = num(r.UnlockLevel); SRC[r.Name] = { tid: r.TID, kind: 'building' };
    if (r.MaxHabitatsColumnName) COUNTCOL[r.Name] = r.MaxHabitatsColumnName;
  }
  const FEED_MILL = Object.keys(SRC).find(b => SRC[b].tid === 'TID_FEED_MILL') || null;
  const I = {};
  const reqs = r => { const out = []; for (const x of [r].concat(r._more || [])) if (x.Requirement) out.push([x.Requirement, num(x.RequirementAmount) || 1]); return out; };
  const minutes = r => num(r.TimeMin) + num(r.TimeSec) / 60;
  const add = (k, o) => { if (!I[k]) I[k] = o; };
  // crops: plant 1, harvest `Harvest`
  SRC.Field = { tid: 'TID_EMPTY_FIELD', kind: 'field' };
  for (const r of T('fields')) { if (!r.UnlockLevel || yes(r.PendingRelease)) continue;
    add(r.Name, { kind: 'crop', src: 'Field', level: num(r.UnlockLevel), t: minutes(r), y: num(r.Harvest) || 2, price: price(r.DumbValue), p1: price1(r.DumbValue), ing: [[r.Name, 1]], tid: r.TID }); }
  // fruit trees and bushes
  const TREE = {};
  for (const r of T('fruit_trees')) { TREE[r.Name] = { t: num(r.TimeMin), n: num(r.FruitCount) || 1 }; SRC[r.Name] = { tid: r.TID, kind: 'tree' }; }
  for (const r of T('fruits')) { if (yes(r.PendingRelease) || !TREE[r.ProcessingBuilding]) continue; const tr = TREE[r.ProcessingBuilding];
    add(r.Name, { kind: 'tree', src: r.ProcessingBuilding, level: num(r.UnlockLevel), t: tr.t, y: tr.n, price: price(r.DumbValue), p1: price1(r.DumbValue), ing: [], tid: r.TID }); }
  // animals: habitats x capacity per level
  const ANIMAL = {};
  for (const r of T('animals')) { if (!r.Good || yes(r.PendingRelease)) continue; ANIMAL[r.Name] = { level: num(r.UnlockLevel), feed: r.Feed, good: r.Good, cap: 0, col: null }; SRC[r.Name] = { tid: r.TID, kind: 'animal' }; }
  // the habitat of each animal: how many animals one holds (Capacity), how many habitats a level allows, its name
  for (const r of T('animal_habitats')) if (ANIMAL[r.Animal]) { ANIMAL[r.Animal].cap = num(r.Capacity); ANIMAL[r.Animal].col = r.MaxHabitatsColumnName; ANIMAL[r.Animal].hab = r.Name; SRC[r.Name] = { tid: r.TID, kind: 'habitat' }; }
  const GOODOF = {}; for (const a in ANIMAL) GOODOF[ANIMAL[a].good] = a;
  for (const r of T('animal_goods')) { if (yes(r.PendingRelease) || !GOODOF[r.Name]) continue; const a = ANIMAL[GOODOF[r.Name]];
    add(r.Name, { kind: 'animal', src: GOODOF[r.Name], level: Math.max(num(r.UnlockLevel), a.level), t: minutes(r), y: 1, price: price(r.DumbValue), p1: price1(r.DumbValue), ing: a.feed ? [[a.feed, 1]] : [], tid: r.TID }); }
  // goods of production buildings (feeds unlock with the animal that eats them, sanctuary feeds with the town)
  const FEEDLV = {}; for (const a in ANIMAL) if (ANIMAL[a].feed) FEEDLV[ANIMAL[a].feed] = Math.min(FEEDLV[ANIMAL[a].feed] || 1e9, ANIMAL[a].level);
  const SPECIAL = { Sanctuary: 'Train' };
  for (const f of Object.keys(D).sort()) {
    if (!/^data\/(.*_goods|animal_feed)\.csv$/.test(f)) continue;
    const head = parseCSV((D[f] || '').slice(0, 4000))[0] || [];
    if (!head.includes('ProcessingBuilding') || !head.includes('Requirement')) continue;
    for (const r of table(D[f])) {
      if (!(r.ProcessingBuilding in PB) || yes(r.PendingRelease) || !r.TID) continue;
      let lv = num(r.UnlockLevel) || FEEDLV[r.Name] || 0;
      if (r.SpecialUnlockRequirement) lv = Math.max(lv, FEAT[r.SpecialUnlockRequirement] || FEAT[SPECIAL[r.SpecialUnlockRequirement]] || 0);
      lv = Math.max(lv, PB[r.ProcessingBuilding]);
      add(r.Name, { kind: 'building', src: r.ProcessingBuilding, level: lv, t: minutes(r), y: num(r.Units) || 1, price: price(r.DumbValue), p1: price1(r.DumbValue), ing: reqs(r), tid: r.TID });
    }
  }
  // lures and nets (cannot be sold)
  for (const [n, b, tid] of [['baits', 'BaitMaker', 'TID_BAITMAKER'], ['nets', 'NetMaker', 'TID_NETMAKER']]) for (const r of T(n)) {
    if (yes(r.PendingRelease) || !r.TID) continue;
    add(r.Name, { kind: 'building', src: b, level: num(r.UnlockLevel), t: minutes(r), y: 1, price: 0, p1: 0, ing: reqs(r), tid: r.TID, nosell: true });
    PB[b] = Math.min(PB[b] === undefined ? 1e9 : PB[b], num(r.UnlockLevel)); SRC[b] = { tid, kind: 'building', nosell: true };
  }
  // goods from other sources (mine, fishing, lobster pool, duck salon, mussels, beehives, squirrels): not modelled, valued at max price
  const OTHER = {}, NONITEM = {};
  for (const [n, s, tid] of [['lobsters', 'LobsterPool', 'TID_LOBSTER_POOL'], ['ducks', 'DuckSalon', 'TID_DUCK_SALON']])
    for (const r of T(n)) if (r.Good) { OTHER[r.Good] = { src: s, t: num(r.JacuzziTimeSec) / 60, input: r.Name }; NONITEM[r.Name] = r.TID; SRC[s] = { tid, kind: 'other' }; }
  for (const r of T('mollusc_goods')) if (r.RewardGood) OTHER[r.RewardGood] = { src: 'Mussel', t: 0 };
  SRC.Mussel = { tid: 'TID_MUSSEL', kind: 'other' }; SRC.Fishing = { tid: 'TID_FISHING_BOAT', kind: 'other' }; SRC.Mine = { tid: 'TID_MINE', kind: 'other' };
  SRC.BeeHive = { tid: 'TID_BEE_HIVE_TREE', kind: 'other' }; SRC.SquirrelTree = { tid: 'TID_SQUIRREL_TREE', kind: 'other' };
  for (const r of T('fishing_goods')) { if (yes(r.PendingRelease)) continue; const o = OTHER[r.Name] || { src: 'Fishing', t: 0 };
    add(r.Name, { kind: 'other', src: o.src, level: num(r.UnlockLevel), t: o.t, y: 1, price: price(r.DumbValue), p1: price1(r.DumbValue), ing: o.input ? [[o.input, 1]] : [], tid: r.TID }); }
  for (const r of T('mine_goods')) add(r.Name, { kind: 'other', src: 'Mine', level: num(r.UnlockLevel), t: 0, y: 1, price: price(r.DumbValue), p1: price1(r.DumbValue), ing: [], tid: r.TID });
  for (const r of T('gatherer_nest_goods')) add(r.Name, { kind: 'other', src: 'BeeHive', level: num(r.UnlockLevel), t: 0, y: 1, price: price(r.DumbValue), p1: price1(r.DumbValue), ing: [], tid: r.TID });
  for (const r of T('squirrel_nest_goods')) add(r.Name, { kind: 'other', src: 'SquirrelTree', level: num(r.UnlockLevel), t: 0, y: 1, price: price(r.DumbValue), p1: price1(r.DumbValue), ing: [], tid: r.TID });
  // ingredients that are not goods: diamonds, vouchers, the lobsters and ducks themselves (cannot be sold: 0 coins)
  NONITEM.Diamonds = 'TID_DIAMONDS'; for (let v = 1; v <= 4; v++) NONITEM['Voucher' + v] = 'TID_VOUCHER' + v;
  for (const k of Object.keys(I)) if (I[k].ing.some(([a]) => !(a in I) && !(a in NONITEM))) delete I[k];   // recipes with unknown ingredients (events)
  let maxUnlock = 1; for (const k in I) maxUnlock = Math.max(maxUnlock, I[k].level);
  // level where the newspaper opens (wheat and corn are free from it): the feature whose level-up text is the newspaper
  const news = T('features').find(r => r.LevelUpFeatureTID === 'TID_FEATURE_RSS_NEWSPAPER');
  const newsLevel = news && num(news.UnlockLevel) > 0 ? num(news.UnlockLevel) : 1;
  // Farm Pass perk "extra production slots": the buildings it can be chosen for, and the slots it adds (Param1)
  const PERKSLOT = {};
  for (const r of T('farm_pass_perks')) { if (r.Type !== 'ExtraProductionSlot' || (r.Enabled && !yes(r.Enabled))) continue; const n = num(r.Param1);
    for (const x of [r, ...r._more]) if (x.Param1String && n > 0) PERKSLOT[x.Param1String] = Math.max(PERKSLOT[x.Param1String] || 0, n); }
  return { I, PB, SRC, NONITEM, ANIMAL, TREE, FEED_MILL, maxL, maxUnlock, newsLevel, pct, PERKSLOT,
    fields: L => lvCol('MaxFields', L),
    count: (b, L) => PB[b] === undefined || PB[b] > L ? 0 : COUNTCOL[b] ? lvCol(COUNTCOL[b], L) : 1,
    animals: (a, L) => (ANIMAL[a] && ANIMAL[a].level <= L && ANIMAL[a].col) ? lvCol(ANIMAL[a].col, L) * ANIMAL[a].cap : 0 };
}
// names in one language (TID texts), with the game's English text where a language has no text for a TID
function names(G, tx, txEN) {
  const t = (tid, k) => strip((tid && (tx[tid] || txEN[tid])) || k);
  const N = {}, SN = {};
  for (const k in G.I) N[k] = t(G.I[k].tid, k);
  for (const k in G.NONITEM) N[k] = t(G.NONITEM[k], k);
  for (const s in G.SRC) SN[s] = t(G.SRC[s].tid, s);
  return { item: k => N[k] || k, src: s => SN[s] || s, N, SN };
}
const API = { parseCSV, table, loadData, languages, readTexts, readGame, names };
if (typeof module !== 'undefined') module.exports = API; else root.HDData = API;
})(typeof window !== 'undefined' ? window : globalThis);
