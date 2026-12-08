// The rules: a 4×4 board of gems, a swipe slides every gem as far as it goes, two equal gems that meet become one of
// the next step, and after every move that changed something a new small gem appears in an empty cell (step 1 nine
// times in ten, step 2 otherwise — the classic). No moves left — the board is stuck.
//
// A gem is its step k (1, 2, 3 …; the classic number would be 2^k). The game keeps tiles with ids, so that the view
// can animate each one: a move returns where every tile went, which pairs merged and where the new one came.
//
// A level is a goal (make the step `goal`, `count` times) on a board that may start with gems on it; the stars count
// the swipes against the level's par. Undo is always there (the player is a child): it puts the board back, but the
// swipe stays counted, so it costs stars, never the level. Free play is the classic with no end: the score is the sum
// of every merge (as in the original), three undos, one more for every new record gem from step 7 up.
//
// No DOM here: the tests, the bot and the tools run it in Node.

export const N = 4;
export const DIRS = ['up', 'right', 'down', 'left'];
const STEP = { up: [-1, 0], right: [0, 1], down: [1, 0], left: [0, -1] };
export const HISTORY = 60;         // undo steps kept
export const FREE_UNDOS = 3;       // undos at the start of a free game
export const UNDO_FROM = 7;        // a new record of this step or more gives an undo in free play

// ---------- random (seeded: a level is the same for the bot and the tests; undo restores it too) ----------
export function rng(seed) {
  let s = seed >>> 0;
  const f = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.state = () => s;
  f.set = (v) => { s = v >>> 0; };
  return f;
}

// ---------- the bare rule on 16 numbers (the bot uses it; the game below does the same with tiles) ----------
// cells: 16 steps, 0 — empty, row by row. Returns { cells, moved, gain } (gain: the classic score of the merges).
const LINES = {};
for (const d of DIRS) {
  const [dr, dc] = STEP[d], lines = [];
  for (let i = 0; i < N; i++) {
    const line = [];
    for (let j = 0; j < N; j++) {
      // from the edge the gems go to, backwards
      let r, c;
      if (dr) { c = i; r = dr < 0 ? j : N - 1 - j; } else { r = i; c = dc < 0 ? j : N - 1 - j; }
      line.push(r * N + c);
    }
    lines.push(line);
  }
  LINES[d] = lines;
}
export function slide(cells, dir) {
  const out = new Array(N * N).fill(0);
  let moved = false, gain = 0;
  for (const line of LINES[dir]) {
    let w = 0, last = 0;
    for (const at of line) {
      const k = cells[at];
      if (!k) continue;
      if (last === k) { out[line[w - 1]] = k + 1; gain += 2 ** (k + 1); last = 0; }
      else { out[line[w]] = k; last = k; w++; }
    }
  }
  for (let i = 0; i < N * N; i++) if (out[i] !== cells[i]) { moved = true; break; }
  return { cells: out, moved, gain };
}
export function canMove(cells) {
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const k = cells[r * N + c];
    if (!k) return true;
    if (c + 1 < N && cells[r * N + c + 1] === k) return true;
    if (r + 1 < N && cells[(r + 1) * N + c] === k) return true;
  }
  return false;
}

// a level's start: four rows of four, '.' empty, '1'..'9' 'a'..'f' a step (hex)
export function parse(rows) {
  const cells = new Array(N * N).fill(0);
  if (!rows) return cells;
  const rs = rows.trim().split(/\s+/);
  if (rs.length !== N) throw new Error('rows: ' + rows);
  rs.forEach((row, r) => {
    if (row.length !== N) throw new Error('row: ' + row);
    [...row].forEach((ch, c) => { cells[r * N + c] = ch === '.' ? 0 : parseInt(ch, 16); });
  });
  return cells;
}
export const value = (k) => 2 ** k;
export const sumOf = (cells) => cells.reduce((a, k) => a + (k ? 2 ** k : 0), 0);

// ---------- the game ----------
// opts: { goal, count, rows, par } for a level (see levels.js), or { free: true }; seed — the spawns.
export class Game {
  constructor(opts = {}, seed = 1) {
    this.free = !!opts.free;
    this.level = opts.level ?? -1;
    this.goal = this.free ? 0 : opts.goal;
    this.count = this.free ? 0 : opts.count || 1;
    this.par = opts.par || 0;
    this.rand = rng(seed);
    this.nextId = 1;
    this.grid = new Array(N * N).fill(null);   // a tile: { id, k }
    this.moves = 0;          // swipes that changed the board (undo does not take one back)
    this.score = 0;          // free play: the classic score
    this.made = [];          // made[k]: gems of step k made by merging in this game
    this.top = 0;            // the biggest step on the board so far
    this.undos = this.free ? FREE_UNDOS : Infinity;
    this.history = [];
    this.state = 'play';     // play; won (the goal is made); stuck (no moves)
    this.events = [];        // for the view and the sounds: since the last look
    const start = parse(opts.rows);
    start.forEach((k, i) => { if (k) this.grid[i] = { id: this.nextId++, k }; });
    // the classic starts with two new gems; a board that starts with gems gets one more, so there is a move to make
    const preset = this.cells().filter(Boolean).length;
    if (preset) this.spawn(true);
    while (this.cells().filter(Boolean).length < 2) this.spawn(true);
    this.top = Math.max(...this.cells());
    this.s0 = sumOf(this.cells());
    if (!canMove(this.cells())) this.state = 'stuck';
  }
  cells() { return this.grid.map((t) => (t ? t.k : 0)); }
  tiles() { const out = []; this.grid.forEach((t, i) => { if (t) out.push({ id: t.id, k: t.k, r: Math.floor(i / N), c: i % N }); }); return out; }
  get target() { return this.free ? 2 ** (this.top + 1) : 2 ** this.goal * this.count; }
  // 0..1 towards the goal: the board's sum grows by the new gem after every move (a merge keeps it), so the ring fills
  // at an even pace; it waits just short of full until the goal is really made. Free play: towards the next record.
  progress() {
    if (this.state === 'won') return 1;
    const sum = sumOf(this.cells());
    if (this.free) return Math.min(0.97, sum / this.target);
    const left = this.goalMade() / this.count;
    // (a board that starts near the goal — a cascade level — still fills over some ten swipes, not at once)
    const p = (sum - this.s0) / Math.max(24, this.target - this.s0);
    return Math.max(left, Math.min(0.97, p));
  }
  goalMade() { return this.free ? 0 : Math.min(this.count, this.made[this.goal] || 0); }
  get stars() { return !this.par ? 3 : this.moves <= this.par ? 3 : this.moves <= Math.ceil(this.par * 1.5) ? 2 : 1; }
  spawn(quiet = false) {
    const empty = [];
    this.grid.forEach((t, i) => { if (!t) empty.push(i); });
    if (!empty.length) return null;
    const at = empty[Math.floor(this.rand() * empty.length)];
    const t = { id: this.nextId++, k: this.rand() < 0.9 ? 1 : 2 };
    this.grid[at] = t;
    const e = { type: 'spawn', id: t.id, k: t.k, r: Math.floor(at / N), c: at % N };
    if (!quiet) this.events.push(e);
    return e;
  }
  snapshot() {
    return { g: this.grid.map((t) => (t ? [t.id, t.k] : 0)), n: this.nextId, m: this.moves, s: this.score, md: this.made.slice(), top: this.top, rs: this.rand.state(), st: this.state };
  }
  restore(s) {
    this.grid = s.g.map((t) => (t ? { id: t[0], k: t[1] } : null));
    this.nextId = s.n; this.score = s.s; this.made = s.md.slice(); this.top = s.top; this.rand.set(s.rs); this.state = s.st;
    if (s.m > this.moves) this.moves = s.m;
  }
  // a swipe: false — nothing could move (the view gives a little bump), true — the board changed (see events)
  move(dir) {
    if (this.state !== 'play' || !STEP[dir]) return false;
    const before = this.snapshot();
    const slides = [], merges = [];
    const out = new Array(N * N).fill(null);
    let moved = false, gain = 0;
    for (const line of LINES[dir]) {
      let w = 0, last = null;   // last: the tile at w-1, still free to merge this move
      for (const at of line) {
        const t = this.grid[at];
        if (!t) continue;
        if (last && last.k === t.k) {
          const to = line[w - 1], m = { id: this.nextId++, k: t.k + 1 };
          out[to] = m;
          slides.push({ id: t.id, from: at, to });
          merges.push({ id: m.id, k: m.k, a: last.id, b: t.id, r: Math.floor(to / N), c: to % N });
          if (at !== to) moved = true;
          gain += 2 ** m.k;
          last = null;
        } else {
          const to = line[w];
          out[to] = t;
          if (at !== to) { moved = true; slides.push({ id: t.id, from: at, to }); }
          last = t; w++;
        }
      }
    }
    if (!moved) { this.events.push({ type: 'bump', dir }); return false; }
    this.history.push(before);
    if (this.history.length > HISTORY) this.history.shift();
    this.grid = out;
    this.moves++;
    this.score += gain;
    const ev = { type: 'move', dir, slides: slides.map((s) => ({ id: s.id, fr: Math.floor(s.from / N), fc: s.from % N, r: Math.floor(s.to / N), c: s.to % N })), merges, record: 0, goal: false };
    for (const m of merges) {
      this.made[m.k] = (this.made[m.k] || 0) + 1;
      if (m.k > this.top) { this.top = m.k; ev.record = m.k; if (this.free && m.k >= UNDO_FROM) { this.undos++; ev.undo = true; } }
      if (!this.free && m.k === this.goal) ev.goal = true;
    }
    this.events.push(ev);
    if (!this.free && (this.made[this.goal] || 0) >= this.count) {
      this.state = 'won';
      this.events.push({ type: 'won', stars: this.stars });
      return true;
    }
    this.spawn();
    if (!canMove(this.cells())) { this.state = 'stuck'; this.events.push({ type: 'stuck' }); }
    return true;
  }
  get canUndo() { return this.history.length > 0 && this.undos > 0 && this.state !== 'won'; }
  undo() {
    if (!this.canUndo) return false;
    this.restore(this.history.pop());
    this.state = 'play';
    if (this.free) this.undos--;
    this.events.push({ type: 'undo' });
    return true;
  }
  // saving a game in progress (localStorage): the board, the counters and the undo history
  save() { return { free: this.free, level: this.level, s0: this.s0, undos: this.undos === Infinity ? -1 : this.undos, now: this.snapshot(), hist: this.history.slice(-20) }; }
  static load(data, opts) {
    const ok = (s) => s && Array.isArray(s.g) && s.g.length === N * N && Array.isArray(s.md) && Number.isFinite(s.m) && Number.isFinite(s.n);
    if (!ok(data?.now)) throw new Error('not a saved game');
    const g = new Game(opts, 1);
    g.restore(data.now); g.moves = data.now.m;
    g.s0 = Number.isFinite(data.s0) ? data.s0 : g.s0;
    g.undos = !g.free || data.undos < 0 ? Infinity : Number.isFinite(data.undos) ? data.undos : FREE_UNDOS;
    g.history = Array.isArray(data.hist) ? data.hist.filter(ok) : [];
    g.events.length = 0;
    if (g.state === 'play' && !canMove(g.cells())) g.state = 'stuck';
    return g;
  }
}
