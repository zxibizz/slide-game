// The rules: the classic slide and merge, the game's moves (tiles, merges, the new gem), the goal and the stars,
// undo, free play, saving; every level valid and passed by the bot.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game, slide, canMove, parse, sumOf, N, DIRS, FREE_UNDOS, UNDO_FROM } from '../public/core.js';
import { LEVELS } from '../public/levels.js';
import { botMove } from '../public/bot.js';

const row = (...ks) => [...ks, ...new Array(12).fill(0)];

test('slide: gems go to the edge, two equal merge once, the one nearer the edge first', () => {
  assert.deepEqual(slide(row(1, 1, 1, 1), 'left').cells.slice(0, 4), [2, 2, 0, 0]);
  assert.deepEqual(slide(row(2, 1, 1, 0), 'left').cells.slice(0, 4), [2, 2, 0, 0]);   // the new 2 does not merge again
  assert.deepEqual(slide(row(1, 1, 1, 0), 'right').cells.slice(0, 4), [0, 0, 1, 2]);
  assert.deepEqual(slide(row(0, 3, 0, 3), 'left').cells.slice(0, 4), [4, 0, 0, 0]);
  assert.equal(slide(row(0, 3, 0, 3), 'left').gain, 16);
  assert.equal(slide(row(1, 2, 3, 4), 'left').moved, false);
  const col = parse('1... 1... 2... 2...');
  assert.deepEqual(slide(col, 'down').cells, parse('.... .... 2... 3...'));
  assert.deepEqual(slide(col, 'up').cells, parse('2... 3... .... ....'));
});

test('canMove: an empty cell or two equal neighbours', () => {
  assert.equal(canMove(parse('1212 2121 1212 2121')), false);
  assert.equal(canMove(parse('1212 2121 1212 2122')), true);
  assert.equal(canMove(parse('1212 2121 1212 212.')), true);
});

test('a move: tiles slide to where the rule puts them, a merge makes a new tile, one new gem appears', () => {
  for (let seed = 1; seed < 40; seed++) {
    const g = new Game({ free: true }, seed);
    for (let i = 0; i < 60 && g.state === 'play'; i++) {
      const before = g.cells(), d = DIRS[(seed + i) % 4], expect = slide(before, d);
      const ok = g.move(d);
      assert.equal(ok, expect.moved);
      if (!ok) { assert.equal(g.events.at(-1).type, 'bump'); g.events.length = 0; continue; }
      const after = g.cells(), diff = [];
      for (let k = 0; k < N * N; k++) if (after[k] !== expect.cells[k]) diff.push(k);
      assert.equal(diff.length, 1, 'only the new gem differs');
      assert.ok(expect.cells[diff[0]] === 0 && (after[diff[0]] === 1 || after[diff[0]] === 2));
      assert.equal(sumOf(after), sumOf(before) + 2 ** after[diff[0]], 'a merge keeps the sum');
      const ev = g.events.find((e) => e.type === 'move');
      for (const m of ev.merges) assert.equal(after[m.r * N + m.c], m.k);
      const spawn = g.events.find((e) => e.type === 'spawn');
      assert.equal(spawn.r * N + spawn.c, diff[0]);
      g.events.length = 0;
    }
  }
});

test('a level: made when the goal gem is merged count times; stars by swipes against par', () => {
  const g = new Game({ goal: 3, count: 1, rows: '2... 2... .... ....', par: 2 }, 1);
  g.grid = parse('2... 2... .... ....').map((k) => (k ? { id: g.nextId++, k } : null));
  assert.equal(g.move('up'), true);
  assert.equal(g.state, 'won');
  assert.equal(g.stars, 3);
  assert.equal(g.progress(), 1);
  const h = new Game({ goal: 3, count: 2, rows: '', par: 4 }, 1);
  h.grid = parse('2... 2... .2.. .2..').map((k) => (k ? { id: h.nextId++, k } : null));
  h.move('up');
  assert.equal(h.state, 'won', 'two made in one swipe');
  const s = new Game({ goal: 9, count: 1, rows: '', par: 10 }, 1);
  s.moves = 10; assert.equal(s.stars, 3); s.moves = 11; assert.equal(s.stars, 2); s.moves = 15; assert.equal(s.stars, 2); s.moves = 16; assert.equal(s.stars, 1);
});

test('stuck: no move left; undo puts the board back but the swipe stays counted', () => {
  let g = null;
  for (let seed = 1; seed < 50 && !(g && g.state === 'stuck'); seed++) {
    g = new Game({ goal: 9, count: 1, rows: '', par: 5 }, seed);
    g.grid = parse('2121 1212 2121 343.').map((k) => (k ? { id: g.nextId++, k } : null));
    assert.equal(g.move('right'), true);
  }
  assert.equal(g.state, 'stuck', 'a swipe right and a 1 in the corner: no move left');
  assert.ok(g.events.some((e) => e.type === 'stuck'));
  assert.equal(g.move('left'), false);
  assert.equal(g.canUndo, true);
  g.undo();
  assert.deepEqual(g.cells(), parse('2121 1212 2121 343.'));
  assert.equal(g.state, 'play');
  assert.equal(g.moves, 1, 'undo does not take a swipe back');
});

test('free play: three undos, one more for a new record from step 7, the score counts merges', () => {
  const g = new Game({ free: true }, 5);
  assert.equal(g.undos, FREE_UNDOS);
  g.grid = parse(`${(UNDO_FROM - 1).toString(16)}${(UNDO_FROM - 1).toString(16)}.. .... .... ....`).map((k) => (k ? { id: g.nextId++, k } : null));
  g.top = UNDO_FROM - 1;
  g.move('left');
  assert.equal(g.top, UNDO_FROM);
  assert.equal(g.undos, FREE_UNDOS + 1);
  assert.equal(g.score, 2 ** UNDO_FROM);
  for (let i = 0; i < FREE_UNDOS + 1; i++) { g.history.push(g.snapshot()); g.undo(); }
  assert.equal(g.undos, 0);
  assert.equal(g.canUndo, false);
});

test('saving: a game comes back the same, with its undo history and the same next gem', () => {
  const g = new Game({ ...LEVELS[5], level: 5 }, 77);
  for (const d of ['left', 'down', 'right', 'down', 'left']) g.move(d);
  const data = JSON.parse(JSON.stringify(g.save()));
  const h = Game.load(data, { ...LEVELS[5], level: 5 });
  assert.deepEqual(h.cells(), g.cells());
  assert.equal(h.moves, g.moves);
  assert.equal(h.history.length, g.history.length);
  g.move('up'); h.move('up');
  assert.deepEqual(h.cells(), g.cells());
  assert.ok(h.undo());
});

test('saving: a won level is not brought back as a board to play; a broken save is refused', () => {
  const g = new Game({ goal: 3, count: 1, rows: '', par: 2 }, 1);
  g.grid = parse('2... 2... .... ....').map((k) => (k ? { id: g.nextId++, k } : null));
  g.move('up');
  assert.equal(g.state, 'won');
  assert.equal(Game.load(JSON.parse(JSON.stringify(g.save())), { goal: 3, count: 1 }).state, 'won');   // client.js refuses it
  assert.throws(() => Game.load({ now: { g: [1, 2] } }, { free: true }));
  assert.throws(() => Game.load(null, { free: true }));
  const f = new Game({ free: true }, 3);
  const data = f.save(); delete data.undos; delete data.s0;
  const h = Game.load(data, { free: true });
  assert.equal(h.undos, FREE_UNDOS);
  assert.ok(Number.isFinite(h.progress()));
});

test('the ring: even steps towards the goal, short of full until it is made, some swipes even on a cascade level', () => {
  const g = new Game({ goal: 9, count: 1, rows: '8... 7... 6... 55..', par: 6 }, 2);
  assert.ok(g.progress() < 0.2, String(g.progress()));
});

test('levels: valid boards, goals above every gem they start with, pars, 30 of them', () => {
  assert.ok(LEVELS.length >= 30);
  for (const [i, lv] of LEVELS.entries()) {
    const cells = parse(lv.rows);
    assert.ok(Math.max(...cells) < lv.goal, `level ${i + 1}: a gem at the goal already`);
    assert.ok(lv.par > 0 && lv.count >= 1, `level ${i + 1}`);
    const g = new Game(lv, 1);
    assert.equal(g.state, 'play', `level ${i + 1}: a move to make`);
  }
});

test('the bot passes every level (most seeds), mostly within the stars', () => {
  for (const [i, lv] of LEVELS.entries()) {
    let won = 0, starred = 0;
    for (let s = 0; s < 6; s++) {
      const g = new Game({ ...lv, level: i }, 1000 + s * 31 + i);
      while (g.state === 'play' && g.moves < 800) { const d = botMove(g.cells(), true, g.goal); if (!d) break; g.move(d); }
      if (g.state === 'won') { won++; if (g.stars >= 2) starred++; }
    }
    assert.ok(won >= 5, `level ${i + 1}: the bot passed ${won} of 6`);
    assert.ok(starred >= 2, `level ${i + 1}: two stars or more ${starred} of 6`);
  }
});
