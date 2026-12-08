#!/usr/bin/env node
// The levels measured with the bot: node tools/par.mjs [seeds]
// For every level: the median and the worst number of swipes the bot needs (no undo), how often it got stuck, and
// the par it suggests (median × 1.3, at least the median + 2) next to the one in levels.js; --write puts those
// into levels.js.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { Game, sumOf, parse } from '../public/core.js';
import { LEVELS } from '../public/levels.js';
import { botMove } from '../public/bot.js';

const WRITE = process.argv.includes('--write');
const SEEDS = Number(process.argv.find((a) => /^\d+$/.test(a)) || 30);
export function playLevel(i, seed, cap = 1000) {
  const g = new Game({ ...LEVELS[i], level: i }, seed);
  while (g.state === 'play' && g.moves < cap) { const d = botMove(g.cells(), true, g.goal); if (!d) break; g.move(d); }
  return g;
}
if (path.resolve(process.argv[1] || '') === fileURLToPath(import.meta.url)) {
  const pars = [];
  for (let i = 0; i < LEVELS.length; i++) {
    const lv = LEVELS[i], ms = [];
    let stuck = 0;
    for (let s = 1; s <= SEEDS; s++) { const g = playLevel(i, s * 7919 + i); if (g.state === 'won') ms.push(g.moves); else stuck++; }
    ms.sort((a, b) => a - b);
    const med = ms[Math.floor(ms.length / 2)] ?? 0, par = Math.max(Math.round(med * 1.3), med + 2);
    pars.push(par);
    if (stuck > SEEDS * 0.25) console.log(`   level ${i + 1}: the bot is stuck in ${stuck} of ${SEEDS} — the par is from its wins only`);
    console.log(`${String(i + 1).padStart(2)} goal ${lv.goal}×${lv.count} start ${String(sumOf(parse(lv.rows))).padStart(4)}  median ${String(med).padStart(3)} max ${String(ms[ms.length - 1]).padStart(3)} stuck ${stuck}/${SEEDS}  par ${lv.par} → ${par}`);
  }
  if (WRITE) {
    const file = new URL('../public/levels.js', import.meta.url);
    let i = 0;
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(/par: \d+/g, () => `par: ${pars[i++]}`));
  }
}
