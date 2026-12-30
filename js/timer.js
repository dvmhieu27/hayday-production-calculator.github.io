// Countdown of the Recommend tab (2 phases). The bell plays a sound of the game (database/audio, from tools/hayday_fetch.py).
// The state is kept in the browser, so a reload or another tab of the calculator does not stop it.
(function (root) {
'use strict';
const KEY = 'hdpc_timer', SKEY = 'hdpc_sound';
let st = null, S = null, PH = null, onSet = null, tick = null, actx = null, SOUNDS = [], primed = null, pend = null;
try { st = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
const save = () => { try { st ? localStorage.setItem(KEY, JSON.stringify(st)) : localStorage.removeItem(KEY); } catch (e) {} };
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const T = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k]);
const $ = id => document.getElementById(id);

// ---- sound ----
// the game's sound files first; a name that sounds like a notification is chosen until the player picks one
function setSounds(list) {
  SOUNDS = list || [];
  if (!localStorage.getItem(SKEY) && SOUNDS.length) {
    const pick = SOUNDS.find(s => /notif|ready|done|complete|alarm|bell|ring|reward|collect/i.test(s.name)) || SOUNDS[0];
    try { localStorage.setItem(SKEY, pick.file); } catch (e) {}
  }
}
const chosen = () => { const f = localStorage.getItem(SKEY); return SOUNDS.find(s => s.file === f) || SOUNDS[0] || null; };
function synth() {     // only while database/audio has no sound of the game
  try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume();
    const now = actx.currentTime;
    for (let r = 0; r < 3; r++) for (const [f, g] of [[880, .5], [1320, .25], [2200, .12]]) {
      const o = actx.createOscillator(), v = actx.createGain(), t0 = now + r * 0.9;
      o.type = 'sine'; o.frequency.value = f; v.gain.setValueAtTime(0, t0); v.gain.linearRampToValueAtTime(g, t0 + 0.01); v.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.6);
      o.connect(v).connect(actx.destination); o.start(t0); o.stop(t0 + 1.7); }
  } catch (e) {}
}
function bell(times = 3) {
  const s = chosen();
  if (!s) synth();
  else { const a = primed && primed.dataset.f === s.file ? primed : new Audio(s.file); a.muted = false; a.currentTime = 0; let n = 1;
    a.onended = () => { if (n++ < times) { a.currentTime = 0; a.play().catch(() => {}); } };
    a.play().catch(() => synth()); }
  try { navigator.vibrate && navigator.vibrate([300, 150, 300, 150, 300]); } catch (e) {}
}
function prime() {     // a click lets the page play sound later, when the bell rings
  const s = chosen();
  if (s) { primed = new Audio(s.file); primed.dataset.f = s.file; primed.muted = true; primed.play().then(() => primed.pause()).catch(() => {}); }
  else { try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); actx.resume(); } catch (e) {} }
}

// ---- time ----
const parts = ms => { const s = Math.max(0, Math.round(ms / 1000)); return [Math.floor(s / 3600), Math.floor(s % 3600 / 60), s % 60]; };
const pad = n => String(n).padStart(2, '0');
const mode = () => !st ? 'idle' : st.rang ? 'rang' : st.end ? 'run' : 'pause';
const nextPhase = () => !st ? 1 : st.rang ? (st.phase === 1 ? 2 : 1) : st.phase;
const leftMs = () => !st ? PH.T * 60000 : st.end ? st.end - Date.now() : st.remain != null ? st.remain : st.dur;

function start() {
  prime();
  try { if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission(); } catch (e) {}
  const n = nextPhase(), dur = Math.round(PH.T * 60000);
  st = { phase: n, dur, end: Date.now() + dur, remain: null, rang: false }; save(); draw();
}
function pause() { st.remain = st.end - Date.now(); st.end = null; save(); draw(); }
function resume() { prime(); st.end = Date.now() + st.remain; st.remain = null; save(); draw(); }
function reset() { st = null; save(); draw(); }
function ring() {
  st.rang = true; st.end = null; st.remain = 0; save(); bell();
  const msg = T(S.ring, { n: st.phase === 1 ? 2 : 1 });
  try { if ('Notification' in window && Notification.permission === 'granted') new Notification('Hay Day Production Calculator', { body: msg }); } catch (e) {}
  let k = 0; const t0 = document.title; const fl = setInterval(() => { document.title = (k++ % 2) ? t0 : '🔔 ' + msg; if (k > 20 || document.hasFocus()) { clearInterval(fl); document.title = t0; } }, 1000);
}

// ---- drawing ----
function draw() {
  const el = $('tmr'); if (!el) return;
  const m = mode(), edit = m === 'idle' || m === 'rang', n = nextPhase();
  const [h, mi, s] = parts(edit ? PH.T * 60000 : leftMs());
  const seg = (id, v, unit, max) => `<div class="seg"><button type="button" class="sb" data-s="${id}" data-d="1" aria-label="+1 ${unit}"${edit ? '' : ' disabled'}>▲</button>
    <input class="dg" id="dg_${id}" value="${pad(v)}" inputmode="numeric" maxlength="2" data-max="${max}" aria-label="${esc(unit)}"${edit ? '' : ' readonly'}>
    <span class="ul">${esc(unit)}</span><button type="button" class="sb" data-s="${id}" data-d="-1" aria-label="-1 ${unit}"${edit ? '' : ' disabled'}>▼</button></div>`;
  const pct = m === 'idle' ? 0 : m === 'rang' ? 100 : Math.max(0, Math.min(100, 100 * (1 - leftMs() / st.dur)));
  const status = m === 'run' ? T(S.left, { n: st.phase, c: new Date(st.end).toLocaleTimeString(S.loc, { hour: '2-digit', minute: '2-digit' }) })
    : m === 'pause' ? `${T(S.ph, { n: st.phase })} · ${S.pause}` : m === 'rang' ? T(S.ring, { n }) : T(S.ph, { n });
  const btn = (id, txt, main) => `<button type="button" id="${id}" class="pill"${main ? ' aria-pressed="true"' : ''}>${esc(txt)}</button>`;
  const ctl = m === 'run' ? btn('tPause', '⏸ ' + S.pause) + btn('tReset', '↺ ' + S.reset)
    : m === 'pause' ? btn('tResume', '▶ ' + S.resume, true) + btn('tReset', '↺ ' + S.reset)
    : btn('tGo', '▶ ' + T(S.start, { n }), true) + (m === 'rang' ? btn('tReset', '↺ ' + S.reset) : '');
  const opts = SOUNDS.map(x => `<option value="${esc(x.file)}"${chosen() && chosen().file === x.file ? ' selected' : ''}>${esc(x.name)}</option>`).join('');
  el.innerHTML = `<div class="tlab">${esc(S.tAway)}</div>
    <div class="clock${m === 'rang' ? ' done' : ''}" role="timer" aria-live="off">${seg('h', h, S.h, 99)}<span class="colon">:</span>${seg('m', mi, S.min, 59)}<span class="colon">:</span>${seg('s', s, S.sec, 59)}</div>
    <div class="tbar" aria-hidden="true"><i style="width:${pct}%"></i></div>
    <div class="tst">${esc(status)}</div>
    <div class="tbt">${ctl}</div>
    <div class="tsnd"><label>${esc(S.sound)} ${SOUNDS.length ? `<select id="tSnd">${opts}</select>` : ''}</label><button type="button" id="tBell" class="pill">${esc(S.testBell)}</button>${SOUNDS.length ? '' : `<span class="qq">${esc(S.noSound)}</span>`}</div>`;
  for (const p of document.querySelectorAll('.phh')) p.classList.toggle('cur', +p.dataset.ph === (m === 'run' || m === 'pause' ? st.phase : n));
  const on = (id, f) => { const b = $(id); if (b) b.addEventListener('click', f); };
  on('tGo', start); on('tPause', pause); on('tResume', resume); on('tReset', reset);
  on('tBell', () => { prime(); bell(1); });
  const sel = $('tSnd'); if (sel) sel.addEventListener('change', () => { try { localStorage.setItem(SKEY, sel.value); } catch (e) {} prime(); bell(1); });
  if (!edit) return;
  // editing the time: arrows, mouse wheel, arrow keys, typing
  const read = () => { const v = id => Math.max(0, Math.min(+$('dg_' + id).dataset.max, parseInt($('dg_' + id).value, 10) || 0)); return v('h') * 60 + v('m') + v('s') / 60; };
  const commit = (mins, later) => { mins = Math.max(0, Math.min(99 * 60 + 59 + 59 / 60, mins));
    const [a, b, c] = parts(mins * 60000); $('dg_h').value = pad(a); $('dg_m').value = pad(b); $('dg_s').value = pad(c);
    clearTimeout(pend); pend = setTimeout(() => { if (Math.abs(mins - PH.T) > 1e-9) onSet({ T: mins }); }, later ? 700 : 0); };
  const unit = { h: 60, m: 1, s: 1 / 60 };
  for (const b of el.querySelectorAll('.sb')) b.addEventListener('click', () => commit(read() + unit[b.dataset.s] * +b.dataset.d, true));
  for (const seg_ of el.querySelectorAll('.seg')) seg_.addEventListener('wheel', e => { e.preventDefault(); const id = seg_.querySelector('.dg').id.slice(3); commit(read() + unit[id] * (e.deltaY < 0 ? 1 : -1), true); }, { passive: false });
  for (const d of el.querySelectorAll('.dg')) {
    d.addEventListener('focus', () => d.select());
    d.addEventListener('input', () => { d.value = d.value.replace(/\D/g, '').slice(0, 2); });
    d.addEventListener('keydown', e => { const id = d.id.slice(3);
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); commit(read() + unit[id] * (e.key === 'ArrowUp' ? 1 : -1), true); }
      else if (e.key === 'Enter') d.blur(); });
    d.addEventListener('change', () => commit(read(), false));
  }
}
function mount(strings, ph, set) {
  S = strings; PH = ph; onSet = set; draw();
  clearInterval(tick);
  tick = setInterval(() => { if (mode() !== 'run') return; const left = st.end - Date.now();
    if (left <= 0) { ring(); draw(); return; }
    const [h, m, s] = parts(left), e = id => $('dg_' + id); if (!e('h')) return;
    e('h').value = pad(h); e('m').value = pad(m); e('s').value = pad(s);
    const bar = document.querySelector('#tmr .tbar i'); if (bar) bar.style.width = (100 * (1 - left / st.dur)) + '%'; }, 250);
}
// keep counting (and ring) when another tab of the calculator is shown
setInterval(() => { if (S && mode() === 'run' && st.end <= Date.now() && !$('tmr')) ring(); }, 1000);
root.HDTimer = { mount, bell, setSounds };
})(window);
