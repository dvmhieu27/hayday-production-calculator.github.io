// Hay Day Production Calculator – works out the Recommend plan (HiGHS) off the page's thread,
// so the page never freezes and a plan that is no longer wanted can be stopped at once (the page ends this worker).
//   page → { init: D, highs: cdn }            game data tables, once
//   page → { id, L, T, Q, news }              one plan
//   worker → { id, r } | { id, err } | { ready: true } | { fail: message }
'use strict';
const V = self.location.search;   // same version as the page's scripts
importScripts('gamedata.js' + V, 'calc.js' + V);
let calc = null, wait = [];
const run = m => { try { calc.setNews(m.news || []); postMessage({ id: m.id, r: calc.phases(m.L, m.T, m.Q) }); }
  catch (e) { postMessage({ id: m.id, err: String(e && e.message || e) }); } };
onmessage = async ({ data: m }) => {
  if (m.init) {
    try {
      importScripts(m.highs + 'highs.js');
      const highs = await Module({ locateFile: f => m.highs + f });
      calc = HDCalc.makeCalc(HDData.readGame(m.init), highs);
      postMessage({ ready: true }); wait.forEach(run); wait = [];
    } catch (e) { postMessage({ fail: String(e && e.message || e) }); }
    return;
  }
  if (calc) run(m); else wait.push(m);
};
