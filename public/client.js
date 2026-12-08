// The page: screens and input; the rules are in core.js, the drawing in view.js and gems.js. The shell (window,
// canvas, sound, saving, updates, languages, settings) comes from kit/.
//
// A swipe anywhere on the screen moves the gems (it fires as soon as the finger has gone far enough, not at the
// lift: quick); arrows and WASD too. Levels: a goal gem, stars for the swipes, undo always there; free play: the
// classic with no end, three undos. The game in progress (a level or free play) is saved after every swipe and
// continued from the home screen. A child is helped: after a while without a swipe soft arrows show a good
// direction (the bot's), and the two gems that make the goal pulse when both are on the board.
import { IN_HUB } from './lang.js';   // first: it puts the words into the page
import { initNav, toHub } from './hubnav.js';
import { VERSION } from './version.js';
import { t } from './kit/i18n.js';
import { initShell, makeCanvas, loop, Quality, view as win } from './kit/shell.js';
import { initAudio } from './kit/audio.js';
import { load, save, remove, loadSettings } from './kit/store.js';
import { initUpdate, home as updateHome } from './kit/update.js';
import { addIcons } from './kit/icons.js';
import { $, on, sheet, langSheet, settingsSheet, anySheetOpen, closeTopSheet, versionLabel } from './kit/ui.js';
import { perfStrip } from './kit/perf.js';
import { Game, N } from './core.js';
import { LEVELS } from './levels.js';
import { botMove } from './bot.js';
import { createView, paintGem } from './view.js';
import { sfx } from './sounds.js';

addIcons({
  free: 'M18.6 6.62c-1.44 0-2.8.56-3.77 1.53L12 10.66 10.48 12h.01L7.8 14.39c-.64.64-1.49.99-2.4.99-1.87 0-3.39-1.51-3.39-3.38S3.53 8.62 5.4 8.62c.91 0 1.76.35 2.44 1.03l1.13 1 1.51-1.34L9.22 8.2A5.37 5.37 0 0 0 5.4 6.62C2.42 6.62 0 9.04 0 12s2.42 5.38 5.4 5.38c1.44 0 2.8-.56 3.77-1.53l2.83-2.5.01.01L13.52 12h-.01l2.69-2.39c.64-.64 1.49-.99 2.4-.99 1.87 0 3.39 1.51 3.39 3.38s-1.52 3.38-3.39 3.38c-.9 0-1.76-.35-2.44-1.03l-1.14-1.01-1.51 1.34 1.27 1.12a5.39 5.39 0 0 0 3.82 1.57c2.98 0 5.4-2.41 5.4-5.38s-2.42-5.37-5.4-5.37z',
  full: 'M3 5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zm10 0a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2zM3 15a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zm10 0a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2z',
});
const SET_KEY = 'slide.settings', SAVE_KEY = 'slide.save';
const runKey = (free) => (free ? 'slide.run.free' : 'slide.run.level');   // a level and free play: each kept apart
const settings = loadSettings(SET_KEY, { vol: 0.6, music: 0.4, haptic: true });
// stars: the best of every level (0 — not passed); at: the level the play button starts; seen: the biggest gem ever
// made (the shelf, the reveals); best, bestTop: free play's record score and gem
const progress = { stars: [], at: 0, seen: 0, best: 0, bestTop: 0, ...load(SAVE_KEY, 1, {}) };
if (!Array.isArray(progress.stars)) progress.stars = [];
for (const k of ['at', 'seen', 'best', 'bestTop']) if (!Number.isFinite(progress[k])) progress[k] = 0;
const saveSettings = () => save(SET_KEY, settings);
const saveProgress = () => save(SAVE_KEY, progress);
initAudio(settings);
const query = new URLSearchParams(location.search);
const WON_CARD = 1.65, STUCK_CARD = 0.7;   // seconds from the end to the card (the won card after a new gem's reveal)
const HINT_AFTER = 6;                     // seconds without a swipe before the arrows
const bot = query.has('bot');
const starsOf = (i) => progress.stars[i] || 0;
const unlocked = (i) => i === 0 || starsOf(i - 1) > 0 || starsOf(i) > 0;
const totalStars = () => progress.stars.reduce((a, b) => a + (b || 0), 0);
const newSeed = () => (query.has('seed') ? Number(query.get('seed')) : Math.floor(Math.random() * 4294967296)) >>> 0;
if (query.has('level')) progress.at = Math.max(0, Math.min(LEVELS.length - 1, Number(query.get('level')) - 1));
const optsOf = (i) => ({ ...LEVELS[i], level: i });

// ---------- the game ----------
// home; play; pause; won (the card is coming or shown); stuck (no moves: the card)
// hint: the direction the arrows show, worked out for the board of version hintFor (ver: +1 for every change of the board)
let mode = 'home', game = null, demo = null, time = 0, endAt = 0, idleAt = 0, hint = null, hintFor = -1, ver = 0, pulse = null;
let swipe = null;   // { id, x, y, done }
let botAt = 0;

// ---------- screen ----------
let c = null, back = null, fresh = true;
const view = createView(), L = view.L;
// full density on phones (an iPhone is 3×: at the kit's default 2× another game's picture came out soft — the owner,
// 2026-12-08); a phone too slow for it steps the resolution down for the rest of the visit (Quality, kit/shell.js)
const quality = new Quality();
function resize() {
  const density = { maxDpr: 3, maxPx: 4e6, quality: quality.value };
  c = makeCanvas(document.body, c, density);
  back = makeCanvas(document.body, back, { ...density, id: 'back' });   // (the first time it goes first in the page: under)
  view.layout(c, win, back);
  fresh = true;
}
initShell({ resize });
const perf = perfStrip();

function hud() {
  if (!game) return;
  $('hudLevelPill').hidden = game.free; $('hudFreePill').hidden = !game.free;
  const lv = String(game.level + 1);
  if (!game.free && $('hudLevel').textContent !== lv) $('hudLevel').textContent = lv;
  $('btnUndo').disabled = !game.canUndo;
  $('undoN').hidden = !game.free;
  const n = String(game.undos === Infinity ? '' : game.undos);
  if ($('undoN').textContent !== n) $('undoN').textContent = n;
}
// the goal's two halves, when both are on the board: they pulse
function findPulse() {
  pulse = null;
  if (!game || game.free || game.state !== 'play') return;
  const half = game.tiles().filter((tl) => tl.k === game.goal - 1);
  if (half.length >= 2) pulse = new Set(half.map((tl) => tl.id));
}

function events(g, real) {
  view.onEvents(g, g.events, time);
  if (real) for (const e of g.events) {
    switch (e.type) {
      case 'move': {
        sfx.move(e.merges);
        const top = Math.max(0, ...e.merges.map((m) => m.k));
        if (top > progress.seen) {
          progress.seen = top; saveProgress();
          if (top >= 3) { view.showReveal(top, time); if (!g.events.some((x) => x.type === 'won')) sfx.record(top); }   // (the win has its own tune)
        }
        if (e.undo) { const b = $('undoN'); b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); }
        break;
      }
      case 'bump': sfx.bump(); break;
      case 'undo': sfx.undo(); break;
      case 'won': mode = 'won'; endAt = time; swipe = null; sfx.won(); finish(); break;
      case 'stuck': mode = 'stuck'; endAt = time; swipe = null; if (g.free) overFree(); else sfx.stuck(); break;
    }
  }
  g.events.length = 0;
}
function act(dir) {
  if (mode !== 'play' || !dir) return;
  idleAt = time;
  if (game.move(dir)) { ver++; hint = null; saveRun(); }
  events(game, true);
  findPulse();
  hud();
}
function undo() {
  if (!game || !game.canUndo || (mode !== 'play' && mode !== 'stuck')) return;
  game.undo();
  events(game, true);
  for (const s of ['stuck', 'over']) $(s).hidden = true;
  mode = 'play'; idleAt = time; hint = null; ver++;
  findPulse(); hud(); saveRun();
}
// the menu's demo: the bot plays free play slowly behind the dimmed home screen
function demoGame() {
  if (!demo || demo.state !== 'play' || demo.top >= 10) { demo = new Game({ free: true }, 7 + Math.floor(time * 10)); view.sync(demo); }
  return demo;
}

loop((dt, now) => {
  const t0 = performance.now();
  time += dt;
  let g = game;
  if (mode === 'home') {
    g = demoGame();
    if (time - botAt > 0.55) { botAt = time; const d = botMove(g.cells(), false); if (d) g.move(d); events(g, false); }
  } else if (mode === 'play') {
    if (bot && time - botAt > 0.16) { botAt = time; act(botMove(game.cells(), true, game.goal)); }
    // the hint: after a while without a swipe (on the very first level — from the start, until a few swipes)
    const first = !game.free && game.level === 0 && totalStars() === 0 && game.moves < 3;
    if (!bot && (first || time - idleAt > HINT_AFTER) && hintFor !== ver) { hint = botMove(game.cells(), false, game.goal); hintFor = ver; }
  } else if (mode === 'won' && time - endAt > WON_CARD && $('won').hidden) showWon();
  else if (mode === 'stuck' && time - endAt > STUCK_CARD && $('stuck').hidden && $('over').hidden) show(game.free ? 'over' : 'stuck');
  const showHint = mode === 'play' && hint && hintFor === ver ? hint : null;
  if (mode !== 'home' && mode !== 'play' && !view.busy(time) && !perf && !fresh) return;   // nothing moves
  if (mode === 'play' && !showHint && !pulse && !view.busy(time) && !perf && !fresh && !(game.top >= 11)) return;
  if (!g) return;
  fresh = false;
  view.draw(c, g, { time, hint: showHint, pulse: mode === 'play' ? pulse : null, panel: mode !== 'home', seen: progress.seen, best: progress.best, dim: mode === 'home' ? 0.5 : 0 });
  if (perf) perf.draw(c.ctx, c.W, c.H, c.dpr, `v${VERSION} ${c.dpr.toFixed(2)}x`);
  const work = performance.now() - t0;
  if (perf) perf.frame(now, work);
  if (mode === 'play' && quality.watch(now - (loop.prev ?? now), work)) resize();
  loop.prev = now;
});

// ---------- input: a swipe anywhere ----------
const DIST = () => Math.max(18, Math.min(40, L.cell * 0.22));
function dirOf(dx, dy) { return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'); }
document.addEventListener('pointerdown', (e) => {
  if (mode !== 'play' || (swipe && e.pointerType !== 'mouse') || (e.target !== c.cv && e.target !== document.body) || (e.pointerType === 'mouse' && e.button !== 0)) return;
  // (a mouse may have lost its release outside the window: a new press starts over)
  swipe = { id: e.pointerId, x: e.clientX, y: e.clientY, done: false };
});
document.addEventListener('pointermove', (e) => {
  if (!swipe || swipe.id !== e.pointerId || swipe.done) return;
  const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y;
  if (Math.hypot(dx, dy) >= DIST()) { swipe.done = true; act(dirOf(dx, dy)); }
});
function up(e) {
  if (!swipe || swipe.id !== e.pointerId) return;
  const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y;
  if (!swipe.done && Math.hypot(dx, dy) >= 12) act(dirOf(dx, dy));
  swipe = null;
}
document.addEventListener('pointerup', up);
document.addEventListener('pointercancel', (e) => { if (swipe && swipe.id === e.pointerId) swipe = null; });
const KEYS = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
document.addEventListener('keydown', (e) => {
  if (anySheetOpen()) return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;   // the browser's shortcuts
  if (KEYS[e.code] && mode === 'play') { e.preventDefault(); act(KEYS[e.code]); return; }
  if (e.repeat) return;
  if ((e.code === 'KeyZ' || e.code === 'Backspace') && game) { undo(); return; }
  if (e.code === 'Escape' || e.code === 'KeyP') { if (mode === 'play') pause(); else if (mode === 'pause') resume(); }
  else if (e.code === 'Space' || e.code === 'Enter') {
    if (document.activeElement?.tagName === 'BUTTON') return;   // the button takes it
    if (mode === 'home') play();
    else if (mode === 'pause') resume();
    else if (mode === 'won' && !$('won').hidden) next();
  }
});

// ---------- saving the game in progress ----------
// only a game still going is kept (a won level is not: it would come back as a board with nothing to do)
function saveRun() { if (game && !bot && (game.state === 'play' || game.state === 'stuck')) save(runKey(game.free), game.save()); }
function loadRun(free, level) {
  const d = load(runKey(free), 1, null);
  if (!d || d.free !== free || (!free && d.level !== level)) return null;
  try { const g = Game.load(d, free ? { free: true } : optsOf(level)); return g.state === 'won' ? null : g; } catch { return null; }
}

// ---------- screens ----------
const screens = ['home', 'pause', 'won', 'stuck', 'over'];
function show(id) { for (const s of screens) $(s).hidden = s !== id; $('hud').hidden = id === 'home'; }
const shelf = $('shelf');
function paintShelf() {
  shelf.textContent = '';
  for (let k = 1; k <= 12; k++) {
    const cv = document.createElement('canvas');
    paintGem(cv, k, 28, Math.min(3, devicePixelRatio || 1), { dim: k > progress.seen });
    shelf.append(cv);
  }
}
function showHome() {
  mode = 'home'; swipe = null;
  show('home');
  $('starsN').textContent = String(totalStars());
  paintShelf();
  view.clear(); demo = null;
  updateHome();
}
function begin(g) {
  levels.close();
  game = g; mode = g.state === 'stuck' ? 'stuck' : 'play'; swipe = null; idleAt = time; hint = null; hintFor = -1; ver++;
  view.clear(); view.sync(game);
  findPulse(); hud();
  show(null);
  if (mode === 'stuck') { endAt = time; if (g.free) overFree(); }
  fresh = true;
}
function startLevel(i, { fresh: anew = true } = {}) {
  progress.at = i; saveProgress();
  const kept = anew ? null : loadRun(false, i);
  begin(kept || new Game(optsOf(i), newSeed()));
  if (!kept) saveRun();
}
function startFree({ fresh: anew = false } = {}) {
  const kept = anew ? null : loadRun(true);
  begin(kept || new Game({ free: true }, newSeed()));
  if (!kept) saveRun();
}
function play() { startLevel(unlocked(progress.at) || query.has('level') ? progress.at : 0, { fresh: false }); }
// a level passed: its stars are kept (the best), the next one opens
function finish() {
  remove(runKey(false));
  const i = game.level, s = game.stars;
  if (s > starsOf(i)) { while (progress.stars.length <= i) progress.stars.push(0); progress.stars[i] = s; }
  const open = LEVELS.findIndex((_, k) => starsOf(k) === 0);
  progress.at = open < 0 ? Math.min(LEVELS.length - 1, i + 1) : open;
  saveProgress();
}
function showWon() {
  $('wonLevel').textContent = String(game.level + 1);
  paintGem($('wonGem'), game.goal, 76, Math.min(3, devicePixelRatio || 1));
  const st = $('wonStars').children;
  for (let k = 0; k < 3; k++) st[k].classList.toggle('on', k < game.stars);
  for (let k = 0; k < game.stars; k++) setTimeout(() => { if (!$('won').hidden) sfx.star(k); }, 250 * k + 120);
  show('won');
}
// free play ends: the record is kept; undo stays possible from the card while there are undos
function overFree() {
  sfx.stuck();
  if (game.score > progress.best) progress.best = game.score;
  if (game.top > progress.bestTop) progress.bestTop = game.top;
  saveProgress();
  $('overScore').textContent = String(game.score);
  $('overBest').textContent = String(progress.best);
  paintGem($('overGem'), game.top, 64, Math.min(3, devicePixelRatio || 1));
  $('btnOverUndo').hidden = !game.canUndo;
}
function next() { startLevel(game.level + 1 < LEVELS.length ? game.level + 1 : 0); }
function pause() {
  if (mode !== 'play') return;
  mode = 'pause'; swipe = null; show('pause');
}
function resume() { mode = 'play'; idleAt = time; show(null); }
function again() { if (game.free) { remove(runKey(true)); startFree({ fresh: true }); } else startLevel(game.level); }
function home() {
  if (game && game.free && game.score > progress.best) { progress.best = game.score; saveProgress(); }
  if (game && game.state === 'won') remove(runKey(game.free));
  showHome();
}

// ---------- the levels sheet: every level's goal gem, its stars, locks ----------
const levels = (() => {
  const s = sheet('levels', { label: t('a11y.levels'), cls: 'levels-sheet' });
  const grid = document.createElement('div');
  grid.className = 'levels';
  const done = document.createElement('button');
  done.className = 'ob'; done.setAttribute('aria-label', t('kit.done'));
  done.innerHTML = '<svg aria-hidden="true"><use href="#i-done"/></svg>';
  done.addEventListener('click', () => s.close());
  s.card.append(grid, done);
  const buttons = LEVELS.map((lv, i) => {
    const b = document.createElement('button');
    b.dataset.i = String(i);
    b.setAttribute('aria-label', `${t('a11y.level')} ${i + 1}`);
    const cv = document.createElement('canvas');
    b.append(cv);
    b.insertAdjacentHTML('beforeend', `${lv.count > 1 ? `<span class="x2 num">×${lv.count}</span>` : ''}<span class="n num">${i + 1}</span><span class="st"></span><span class="lk" hidden><svg aria-hidden="true"><use href="#i-lock"/></svg></span>`);
    grid.append(b);
    return { b, cv, painted: false };
  });
  grid.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-i]');
    if (!b || b.disabled) return;
    sfx.tap();
    startLevel(Number(b.dataset.i), { fresh: false });
  });
  const star = (on) => `<svg class="${on ? 'on' : ''}" aria-hidden="true"><use href="#i-star"/></svg>`;
  return {
    open() {
      const cur = mode === 'home' ? progress.at : game && !game.free ? game.level : progress.at;
      buttons.forEach((o, i) => {
        const open = unlocked(i), n = starsOf(i);
        if (!o.painted) { paintGem(o.cv, LEVELS[i].goal, 34, Math.min(3, devicePixelRatio || 1)); o.painted = true; }
        o.b.disabled = !open;
        o.b.classList.toggle('cur', i === cur);
        o.b.querySelector('.lk').hidden = open;
        o.b.querySelector('.st').innerHTML = star(n > 0) + star(n > 1) + star(n > 2);
      });
      s.show();
      buttons[cur]?.b.scrollIntoView({ block: 'nearest' });
    },
    close: () => s.close(),
  };
})();

on('btnPlay', play);
on('btnLevels', () => levels.open());
on('btnFree', () => startFree());
on('btnPause', pause);
on('btnUndo', undo);
on('btnResume', resume);
on('btnHome', home);
on('btnAgain', again);
on('btnNext', next);
on('btnWonHome', home);
on('btnWonAgain', () => startLevel(game.level));
on('btnWonLevels', () => levels.open());
on('btnStuckUndo', undo);
on('btnStuckHome', home);
on('btnStuckAgain', again);
on('btnOverAgain', again);
on('btnOverHome', home);
on('btnOverUndo', undo);
const langs = langSheet({ beforeReload: () => { saveProgress(); saveRun(); } });
const sets = settingsSheet(settings, { save: saveSettings, preview: sfx.tap });
on('btnLang', () => langs.open());
$('btnHub').hidden = !IN_HUB;   // a button back to the hub when opened inside it
$('btnHub').addEventListener('click', (e) => { e.preventDefault(); toHub(); });
// the phone's "back": in a game — the pause (an open sheet is closed first), on the home screen — out to the hub
initNav({ inside: () => mode !== 'home' || anySheetOpen(), back: () => { if (!closeTopSheet()) pause(); } });
on('btnSet', () => sets.open());
on('btnPauseSet', () => sets.open());
document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'play' && !bot) pause(); });
addEventListener('pagehide', () => { saveProgress(); saveRun(); });
initUpdate({ button: $('btnUpdate'), idle: () => mode === 'home' && !anySheetOpen() });
versionLabel($('home'), VERSION);
document.title = t('app.name');
showHome();
window.__slide = { get mode() { return mode; }, get game() { return game; }, progress, L, view, N, startLevel, startFree, act, undo };   // for the browser checks
