// Countdown of the Recommend tab. Every countdown is the same plan: start, come back at the bell, queue again, start again.
// The state is kept in the browser, so a reload or another tab of the calculator does not stop it.
(function (root) {
'use strict';
const KEY = 'hdpc_timer';
let st = null, S = null, PH = null, onSet = null, tick = null, actx = null, pend = null, flashing = false;
try { st = JSON.parse(localStorage.getItem(KEY) || 'null'); if (st && st.phase) st = null; } catch (e) {}
const save = () => { try { st ? localStorage.setItem(KEY, JSON.stringify(st)) : localStorage.removeItem(KEY); } catch (e) {} };
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const T = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k]);
const $ = id => document.getElementById(id);

// ---- the bell: a soft wooden marimba tune (warm, low, rounded – no sharp high tones) ----
const ctxA = () => { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); return actx; };
function bar(a, out, f, t0, len, vol) {     // one marimba bar: warm fundamental, a quick woody overtone, soft attack
  for (const [mul, g, d] of [[1, vol, len], [4, vol * 0.12, len * 0.18], [10, vol * 0.025, len * 0.06]]) {
    const o = a.createOscillator(), v = a.createGain();
    o.type = 'sine'; o.frequency.value = f * mul;
    v.gain.setValueAtTime(0, t0); v.gain.linearRampToValueAtTime(g, t0 + 0.008); v.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
    o.connect(v).connect(out); o.start(t0); o.stop(t0 + d + 0.05);
  }
}
function bell(times = 2) {
  try { const a = ctxA(), lp = a.createBiquadFilter(), m = a.createGain();
    lp.type = 'lowpass'; lp.frequency.value = 2200; m.gain.value = 0.5; lp.connect(m).connect(a.destination);
    // G major pentatonic: G4 B4 D5 E5 G5 … D5 G5 – a little country tune
    const tune = [[392, 0], [494, .16], [587, .32], [659, .48], [784, .64], [587, .96], [784, 1.12]];
    for (let r = 0; r < times; r++) { const t0 = a.currentTime + 0.05 + r * 2.1;
      tune.forEach(([f, dt], i) => bar(a, lp, f, t0 + dt, i === tune.length - 1 ? 1.6 : 0.9, i === tune.length - 1 ? 0.32 : 0.26)); }
  } catch (e) {}
  try { navigator.vibrate && navigator.vibrate([200, 120, 200]); } catch (e) {}
}

// ---- time ----
const parts = ms => { const s = Math.max(0, Math.round(ms / 1000)); return [Math.floor(s / 3600), Math.floor(s % 3600 / 60), s % 60]; };
const pad = n => String(n).padStart(2, '0');
const mode = () => !st ? 'idle' : st.rang ? 'rang' : st.end ? 'run' : 'pause';
const leftMs = () => st && st.end ? st.end - Date.now() : st && st.remain != null ? st.remain : PH.T * 60000;
function start() {
  ctxA();
  try { if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission(); } catch (e) {}
  const dur = Math.round(PH.T * 60000); st = { dur, end: Date.now() + dur, remain: null, rang: false }; save(); draw();
}
function pause() { st.remain = st.end - Date.now(); st.end = null; save(); draw(); title(); }
function resume() { ctxA(); st.end = Date.now() + st.remain; st.remain = null; save(); draw(); title(); }
function reset() { st = null; save(); draw(); title(); }
function ring() {
  st = { rang: true }; save(); bell();
  try { if ('Notification' in window && Notification.permission === 'granted') new Notification('Hay Day Production Calculator', { body: S.done }); } catch (e) {}
  let k = 0; const t0 = baseTitle(); flashing = true;
  const fl = setInterval(() => { document.title = (k++ % 2) ? t0 : '🔔 ' + S.done; if (k > 20 || document.hasFocus()) { clearInterval(fl); flashing = false; document.title = t0; } }, 1000);
}

// ---- the countdown in the browser tab's title ----
const PRE = /^(?:⏱|⏸) \d+:\d\d:\d\d · /;
const baseTitle = () => document.title.replace(PRE, '');
function title() {
  if (flashing) return; const m = mode(), b = baseTitle();
  if (m === 'run' || m === 'pause') { const [h, mi, s] = parts(leftMs()); document.title = `${m === 'run' ? '⏱' : '⏸'} ${h}:${pad(mi)}:${pad(s)} · ${b}`; }
  else if (document.title !== b) document.title = b;
}

// ---- drawing ----
function draw() {
  const el = $('tmr'); if (!el) return;
  const m = mode(), edit = m === 'idle' || m === 'rang';
  const [h, mi, s] = parts(edit ? PH.T * 60000 : leftMs());
  const seg = (id, v, unit, max) => `<div class="seg"><button type="button" class="sb" data-s="${id}" data-d="1" aria-label="+1 ${esc(unit)}"${edit ? '' : ' disabled'}>▲</button>
    <input class="dg" id="dg_${id}" value="${pad(v)}" inputmode="numeric" maxlength="2" data-max="${max}" aria-label="${esc(unit)}"${edit ? '' : ' readonly'}>
    <span class="ul">${esc(unit)}</span><button type="button" class="sb" data-s="${id}" data-d="-1" aria-label="-1 ${esc(unit)}"${edit ? '' : ' disabled'}>▼</button></div>`;
  const status = m === 'run' ? T(S.bellAt, { c: new Date(st.end).toLocaleTimeString(S.loc, { hour: '2-digit', minute: '2-digit' }) }) : m === 'pause' ? S.pause : m === 'rang' ? S.done : '';
  const btn = (id, txt, main) => `<button type="button" id="${id}" class="pill"${main ? ' aria-pressed="true"' : ''}>${esc(txt)}</button>`;
  // buttons stacked: Start over Test the bell; while counting Pause / Resume over Reset (no bell test then)
  const ctl = m === 'run' ? btn('tPause', '⏸ ' + S.pause) + btn('tReset', '↺ ' + S.reset)
    : m === 'pause' ? btn('tResume', '▶ ' + S.resume, true) + btn('tReset', '↺ ' + S.reset)
    : btn('tGo', '▶ ' + S.go, true) + `<button type="button" id="tBell" class="pill lite">♪ ${esc(S.testBell)}</button>`;
  el.innerHTML = `<div class="tlab">${esc(S.tAway)}</div>
    <div class="clock${m === 'rang' ? ' done' : ''}" role="timer" aria-live="off">${seg('h', h, S.h, 99)}<span class="colon">:</span>${seg('m', mi, S.min, 59)}<span class="colon">:</span>${seg('s', s, S.sec, 59)}</div>
    <div class="tside"><div class="tbt">${ctl}</div></div><div class="tst" aria-live="polite">${esc(status)}</div>`;   // the status line under the clock keeps its room, so nothing moves
  const on = (id, f) => { const b = $(id); if (b) b.addEventListener('click', f); };
  on('tGo', start); on('tPause', pause); on('tResume', resume); on('tReset', reset); on('tBell', () => bell(1));
  if (!edit) return;
  const read = () => { const v = id => Math.max(0, Math.min(+$('dg_' + id).dataset.max, parseInt($('dg_' + id).value, 10) || 0)); return v('h') * 60 + v('m') + v('s') / 60; };
  const commit = (mins, later) => { mins = Math.max(0, Math.min(99 * 60 + 59 + 59 / 60, mins));
    const [a, b, c] = parts(mins * 60000); $('dg_h').value = pad(a); $('dg_m').value = pad(b); $('dg_s').value = pad(c);
    clearTimeout(pend); pend = setTimeout(() => { if (Math.abs(mins - PH.T) > 1e-9) onSet({ T: mins }); }, later ? 700 : 0); };
  const unit = { h: 60, m: 1, s: 1 / 60 };
  for (const b of el.querySelectorAll('.sb')) b.addEventListener('click', () => commit(read() + unit[b.dataset.s] * +b.dataset.d, true));
  for (const sg of el.querySelectorAll('.seg')) sg.addEventListener('wheel', e => { e.preventDefault(); const id = sg.querySelector('.dg').id.slice(3); commit(read() + unit[id] * (e.deltaY < 0 ? 1 : -1), true); }, { passive: false });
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
    e('h').value = pad(h); e('m').value = pad(m); e('s').value = pad(s); }, 250);
}
// keep counting (and ring) when another tab of the calculator is shown
setInterval(() => { if (S && mode() === 'run' && st.end <= Date.now() && !$('tmr')) ring(); title(); }, 500);
root.HDTimer = { mount, bell, title };
})(window);
