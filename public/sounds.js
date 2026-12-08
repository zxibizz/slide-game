// The game's sounds. The knocks, clinks and chimes are recordings (CC0, Kenney "Interface Sounds"; CREDITS.md),
// public/sfx/*.wav, loaded once on the first sound and played through the kit's effects bus; until they are loaded
// (or offline before the first load) the kit's notes stand in. Soft and low (the owner on another game, 2026-12-08:
// "too high, they cut"): a low-pass at 3 kHz with a little more bottom, the notes under about 1 kHz.
//
// A merge clinks on a pentatonic ladder by the step it makes — a bigger gem sounds higher, so a child hears the
// progress; two or more merges in one swipe are a chord. A record gem — a chime and a short climb; the goal — a tune.
import { note, knock, semi, vary, haptic, live, fxBus } from './kit/audio.js';

const FILES = ['slide', 'plop', 'glass1', 'glass2', 'glass3', 'record', 'won', 'undo', 'bump', 'stuck', 'tap'];
const bufs = {};
let loading = false, failedAt = -1e9;
function loadAll(ctx) {
  if (loading || performance.now() - failedAt < 30000) return;
  loading = true;
  const decode = (ab) => new Promise((ok, no) => { const p = ctx.decodeAudioData(ab, ok, no); if (p && p.catch) p.catch(no); });   // old Safari: callbacks only
  Promise.all(FILES.map((id) => fetch(`sfx/${id}.wav`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status))).then(decode).then((b) => { bufs[id] = b; })))
    .catch(() => { failedAt = performance.now(); loading = false; });
}
let tone = null, toneCtx = null;
function bus(ctx) {
  if (toneCtx !== ctx) {
    const lp = ctx.createBiquadFilter(), low = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 3000; lp.Q.value = 0.5;
    low.type = 'lowshelf'; low.frequency.value = 220; low.gain.value = 4;
    lp.connect(low); low.connect(fxBus());
    tone = lp; toneCtx = ctx;
  }
  return tone;
}
// a recording, if it is here: rate — its pitch, vol — 0..1, lp — a darker low-pass of its own; false — not loaded yet
function play(id, { rate = 1, vol = 0.6, delay = 0, lp = 0 } = {}) {
  const ctx = live();
  if (!ctx) return true;
  if (!bufs[id]) { loadAll(ctx); return false; }
  const src = ctx.createBufferSource(), g = ctx.createGain();
  src.buffer = bufs[id]; src.playbackRate.value = rate;
  g.gain.value = vol;
  if (lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; f.Q.value = 0.4; src.connect(f); f.connect(g); } else src.connect(g);
  g.connect(bus(ctx));
  src.start(ctx.currentTime + delay);
  return true;
}
const GLASS = ['glass1', 'glass2', 'glass3'];
const LADDER = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31];   // pentatonic: step 1 at the bottom
const pitch = (k) => semi(196, LADDER[Math.min(LADDER.length - 1, k - 1)]);   // G3 up: step 12 ≈ 784 Hz

export const sfx = {
  tap() { if (!play('tap', { vol: 0.35, rate: 0.9 })) note(440, { type: 'triangle', vol: 0.12, dur: 0.1, lp: 1800 }); },
  // a swipe that moved gems: a soft slide; merges: a clink and a warm note each, a chord when there are several
  move(merges) {
    if (!merges.length) { if (!play('slide', { vol: 0.28, rate: 0.9 * vary(0.04), lp: 1800 })) knock(0.15, { f: 240 }); return; }
    const ks = [...new Set(merges.map((m) => m.k))].sort((a, b) => a - b).slice(-3);
    play('plop', { vol: 0.4, rate: 0.85 * vary(0.03), lp: 2000 });
    ks.forEach((k, i) => {
      const f = pitch(k), d = 0.03 + i * 0.045;
      const ok = play(GLASS[(k + i) % GLASS.length], { rate: semi(1, LADDER[Math.min(LADDER.length - 1, k - 1)] * 0.5 - 6) * vary(0.01), vol: 0.42, lp: 2600, delay: d });
      note(f, { type: 'sine', vol: ok ? 0.12 : 0.18, a: 0.003, dur: 0.28, delay: d });
      note(f * 2, { type: 'sine', vol: 0.03, a: 0.003, dur: 0.1, delay: d });
    });
    if (merges.length >= 3) for (const [i, n] of [0, 4, 7].entries()) note(semi(pitch(ks[ks.length - 1]), n + 12), { type: 'triangle', vol: 0.05, dur: 0.12, delay: 0.14 + i * 0.05, lp: 1800 });
    haptic(merges.length > 1 ? 14 : 8);
  },
  bump() { if (!play('bump', { vol: 0.35, rate: 1.1, lp: 1200 })) knock(0.3, { f: 160 }); },
  // a gem never made before: a chime and a climb that ends on its own note
  record(k) {
    play('record', { vol: 0.5, rate: 0.9, delay: 0.1 });
    const f = pitch(k);
    for (const [i, n] of [-12, -8, -5, 0].entries()) note(semi(f, n), { type: 'triangle', vol: 0.1, dur: 0.22, delay: 0.12 + i * 0.07, lp: 2000 });
    haptic([16, 40, 16]);
  },
  undo() { if (!play('undo', { vol: 0.4, rate: 0.85, lp: 2000 })) note(392, { type: 'triangle', vol: 0.1, dur: 0.1, to: 294 }); },
  stuck() {
    play('stuck', { vol: 0.45, rate: 0.9, lp: 2000 });
    for (const [i, n] of [4, 0].entries()) note(semi(262, n), { type: 'triangle', vol: 0.1, dur: 0.25, delay: 0.25 + i * 0.16, lp: 1600 });
    haptic(30);
  },
  won() {
    play('won', { vol: 0.5, rate: 1, delay: 0.05 });
    for (const [i, n] of [0, 4, 7, 12, 16, 19, 24].entries()) note(semi(262, n), { type: 'triangle', vol: 0.12, dur: 0.28, delay: 0.1 + i * 0.07, lp: 2200 });
    haptic([20, 40, 20, 40, 30]);
  },
  star(i) { note(semi(523, i * 4), { type: 'triangle', vol: 0.13, dur: 0.22, lp: 2000 }); note(semi(262, i * 4), { type: 'sine', vol: 0.06, dur: 0.3 }); },
};
