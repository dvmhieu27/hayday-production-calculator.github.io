// Countdown with a bell for the 2-phase plan. The end time is kept in the browser, so a reload or another tab does not stop it.
(function (root) {
'use strict';
const KEY = 'hdpc_timer';
let st = null, S = null, onSet = null, tick = null, actx = null;
try { st = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
const save = () => { try { st ? localStorage.setItem(KEY, JSON.stringify(st)) : localStorage.removeItem(KEY); } catch (e) {} };
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const T = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k]);
function bell() {     // a bell made with Web Audio: three strikes
  try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume();
    const now = actx.currentTime;
    for (let r = 0; r < 3; r++) for (const [f, g] of [[880, .5], [1320, .25], [2200, .12]]) {
      const o = actx.createOscillator(), v = actx.createGain(), t0 = now + r * 0.9;
      o.type = 'sine'; o.frequency.value = f; v.gain.setValueAtTime(0, t0); v.gain.linearRampToValueAtTime(g, t0 + 0.01); v.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.6);
      o.connect(v).connect(actx.destination); o.start(t0); o.stop(t0 + 1.7); }
  } catch (e) {}
  try { navigator.vibrate && navigator.vibrate([300, 150, 300, 150, 300]); } catch (e) {}
}
const hms = ms => { const s = Math.max(0, Math.round(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ':' : '') + String(m).padStart(h ? 2 : 1, '0') + ':' + String(x).padStart(2, '0'); };
function start(n, PH) {
  actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume();   // unlock sound on a click
  try { if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission(); } catch (e) {}
  st = { phase: n, end: Date.now() + PH.T * 60000, rang: false }; save(); draw(PH);
}
function ring() {
  st.rang = true; save(); bell();
  const nx = st.phase === 1 ? 2 : 1, msg = T(S.ring, { n: nx });
  try { if ('Notification' in window && Notification.permission === 'granted') new Notification('Hay Day Production Calculator', { body: msg }); } catch (e) {}
  let k = 0; const t0 = document.title; const fl = setInterval(() => { document.title = (k++ % 2) ? t0 : '🔔 ' + msg; if (k > 20 || document.hasFocus()) { clearInterval(fl); document.title = t0; } }, 1000);
}
function draw(PH) {
  const el = document.getElementById('tmr'); if (!el) return;
  const run = st && !st.rang && st.end > Date.now(), next = st ? (st.rang || !run ? (st.phase === 1 ? 2 : 1) : null) : 1;
  const m = PH.T % 60, h = Math.floor(PH.T / 60);
  el.innerHTML = `<div class="tin"><label>${S.tAway} <input id="tT_h" type="number" min="0" max="99" value="${h}"> ${S.h} <input id="tT_m" type="number" min="0" max="59" value="${m}"> ${S.min}</label>
    <label>${S.tBuf} <input id="tB" type="number" min="0" max="120" value="${PH.b}"> ${S.min}</label></div>
    <div class="tclk"><b id="tleft">${run ? hms(st.end - Date.now()) : hms(PH.T * 60000)}</b>
    <span class="tst">${run ? esc(T(S.left, { n: st.phase, c: new Date(st.end).toLocaleTimeString(S.loc, { hour: '2-digit', minute: '2-digit' }) })) : st && st.rang ? esc(T(S.ring, { n: next })) : ''}</span></div>
    <div class="tbt">${run ? `<button type="button" id="tStop" class="pill">${S.stop}</button>` : `<button type="button" id="tGo" class="pill" aria-pressed="true">${esc(T(S.start, { n: next }))}</button>`}
    <button type="button" id="tBell" class="pill">${S.testBell}</button></div>`;
  for (const p of document.querySelectorAll('.phh')) p.classList.toggle('cur', !!(st && +p.dataset.ph === (run ? st.phase : next)));
  const num = id => +document.getElementById(id).value || 0;
  const upd = () => { const T2 = Math.max(1, Math.min(5999, num('tT_h') * 60 + num('tT_m'))), b2 = Math.max(0, Math.min(120, num('tB'))); if (T2 !== PH.T || b2 !== PH.b) onSet({ T: T2, b: b2 }); };
  for (const id of ['tT_h', 'tT_m', 'tB']) document.getElementById(id).addEventListener('change', upd);
  const go = document.getElementById('tGo'); if (go) go.addEventListener('click', () => start(next, PH));
  const sp = document.getElementById('tStop'); if (sp) sp.addEventListener('click', () => { st = null; save(); draw(PH); });
  document.getElementById('tBell').addEventListener('click', () => { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); bell(); });
}
function mount(strings, PH, set) {
  S = strings; onSet = set; draw(PH);
  clearInterval(tick);
  tick = setInterval(() => { if (!st || st.rang) return; const left = st.end - Date.now(), e = document.getElementById('tleft');
    if (left <= 0) { ring(); draw(PH); return; } if (e) e.textContent = hms(left); }, 500);
}
// keep counting (and ring) even when another tab of the calculator is shown
setInterval(() => { if (st && !st.rang && st.end <= Date.now() && !document.getElementById('tmr') && S) ring(); }, 1000);
root.HDTimer = { mount, bell };
})(window);
