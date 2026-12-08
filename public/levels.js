// The levels: a goal — make the gem of step `goal`, `count` times — and the board it starts with (four rows, '.'
// empty, a step in hex; one new gem is added to it, two to an empty board). par: the swipes for three stars (two up
// to 1.5× par), measured with the bot (tools/par.mjs: its median × 1.3, at least the median + 2) — kept here, so
// that a level's stars do not change with the bot.
//
// The pace: a level is 5 to 50 swipes, a minute or two; the goal climbs a step every two or three levels, and every
// few levels a short one breathes in between (four big gems that fold into the goal in a few swipes). A board that
// starts with big gems in a row ("a staircase") gets the child to the shiny steps (a heart, a crown, the sun) without
// the classic's thousand swipes, and its end is a cascade: every swipe a bigger merge. "Make two" and "a crowded
// board" vary the same rule.
export const LEVELS = [
  { goal: 4, count: 1, rows: '', par: 12 },
  { goal: 5, count: 1, rows: '', par: 25 },
  { goal: 4, count: 2, rows: '', par: 22 },
  { goal: 6, count: 1, rows: '.... .... .... 5...', par: 33 },
  { goal: 6, count: 1, rows: '1.2. .1.2 2.1. 4..1', par: 29 },
  { goal: 5, count: 2, rows: '4... .... .... ...3', par: 38 },
  { goal: 7, count: 1, rows: '6... 5... 4... ....', par: 23 },
  { goal: 7, count: 1, rows: '5..5 .... .... 5..5', par: 8 },
  { goal: 7, count: 1, rows: '5..4 .... .... 4..5', par: 38 },
  { goal: 8, count: 1, rows: '7654 .... .... ....', par: 21 },
  { goal: 6, count: 2, rows: '5... .... .... ...5', par: 56 },
  { goal: 8, count: 1, rows: '7... 6... .... 1111', par: 56 },
  { goal: 8, count: 1, rows: '7.5. .3.1 ..2. 6...', par: 35 },
  { goal: 7, count: 2, rows: '6..6 .... .... 5..5', par: 69 },
  { goal: 9, count: 1, rows: '8... 7... 6... 55..', par: 6 },
  { goal: 9, count: 1, rows: '8765 .... .... ....', par: 53 },
  { goal: 9, count: 1, rows: '8... 7... 6... 5...', par: 38 },
  { goal: 9, count: 1, rows: '8765 .... .... ...4', par: 26 },
  { goal: 9, count: 1, rows: '87.. 6... 5... 4...', par: 56 },
  { goal: 9, count: 1, rows: '8765 1... 1... ....', par: 36 },
  { goal: 10, count: 1, rows: '9876 .... .... ....', par: 68 },
  { goal: 10, count: 1, rows: '8..8 .... .... 8..8', par: 7 },
  { goal: 10, count: 1, rows: '9876 .... .... ...5', par: 42 },
  { goal: 10, count: 1, rows: '9.8. .7.. ..6. ...6', par: 16 },
  { goal: 10, count: 1, rows: '9876 5... 4... ....', par: 72 },
  { goal: 11, count: 1, rows: 'a987 ...6 .... ...5', par: 48 },
  { goal: 11, count: 1, rows: 'a987 ..56 .... ....', par: 48 },
  { goal: 11, count: 1, rows: '9..9 .... .... 9..9', par: 7 },
  { goal: 11, count: 1, rows: 'a987 4566 1... ....', par: 9 },
  { goal: 12, count: 1, rows: 'ba98 ...7 ...6 ..55', par: 9 },
];
