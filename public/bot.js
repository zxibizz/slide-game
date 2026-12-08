// A bot: the tests (every level can be passed, the pars), the demo behind the menu, ?bot, and the hint that shows a
// child a good direction after a while without a swipe. Expectimax one move deep over every possible new gem, then
// the best next move; the board is scored by empty cells, rows and columns in order (the classic corner play), and
// equal neighbours.
import { N, DIRS, slide } from './core.js';

function score(cells) {
  let empty = 0, mono = 0, smooth = 0, max = 0;
  for (let i = 0; i < N * N; i++) { if (!cells[i]) empty++; if (cells[i] > max) max = cells[i]; }
  for (let i = 0; i < N; i++) {
    let incR = 0, decR = 0, incC = 0, decC = 0;
    for (let j = 0; j + 1 < N; j++) {
      const a = cells[i * N + j], b = cells[i * N + j + 1], c = cells[j * N + i], d = cells[(j + 1) * N + i];
      if (a > b) decR += a * a - b * b; else incR += b * b - a * a;
      if (c > d) decC += c * c - d * d; else incC += d * d - c * c;
      if (a && b) smooth -= Math.abs(a - b);
      if (c && d) smooth -= Math.abs(c - d);
    }
    mono -= Math.min(incR, decR) + Math.min(incC, decC);
  }
  const corner = [cells[0], cells[N - 1], cells[N * (N - 1)], cells[N * N - 1]].includes(max) ? max * 2 : 0;
  return empty * 27 + mono * 4.7 + smooth * 1.0 + corner;
}
function bestAfter(cells) {
  let best = -1e9;
  for (const d of DIRS) { const r = slide(cells, d); if (r.moved) best = Math.max(best, score(r.cells)); }
  return best === -1e9 ? -5000 : best;
}
// the expected score after a move: every empty cell gets a 1 (0.9) or a 2 (0.1), then the best reply
function chance(cells, deep) {
  const empty = [];
  for (let i = 0; i < N * N; i++) if (!cells[i]) empty.push(i);
  if (!empty.length) return bestAfter(cells);
  // many empty cells: a sample is enough
  const pick = empty.length > 6 ? empty.filter((_, i) => i % 2 === 0) : empty;
  let sum = 0;
  for (const at of pick) {
    for (const [k, p] of [[1, 0.9], [2, 0.1]]) {
      cells[at] = k;
      sum += p * (deep ? bestAfter(cells) : score(cells));
      cells[at] = 0;
    }
  }
  return sum / pick.length;
}
// the direction to swipe, or null (no move left); deep: false — quicker and weaker (the menu's demo); goal — a level's
// step: a move that makes it is taken at once
export function botMove(cells, deep = true, goal = 0) {
  let best = null, bestV = -Infinity;
  const has = (cs) => cs.filter((k) => k >= goal).length;
  for (const d of DIRS) {
    const r = slide(cells, d);
    if (!r.moved) continue;
    if (goal && r.gain >= 2 ** goal && has(r.cells) > has(cells)) return d;
    const v = chance(r.cells.slice(), deep);
    if (v > bestV) { bestV = v; best = d; }
  }
  return best;
}
