# Gem Slide (slide-game)

Swipe the gems: two alike make a bigger one. No ads, works offline.

A sliding-merge puzzle for the family on the classic rule: a 4×4 board, a swipe slides every gem as far as it goes,
two equal gems that meet become one of the next step (once per swipe), and a new small gem appears after every swipe
that changed something (step 1 nine times in ten, step 2 otherwise). No moves left — the board is stuck.

## The genre, and what is taken

What makes the original pull: every swipe answers at once and usually merges something; the steps double, so the
biggest gem on the board is visible progress; "one more swipe"; easy to learn, deep with the corner play. Where it
loses a child: the numbers (2…2048) mean nothing at five; the pace of rewards stretches — each new record takes about
twice the swipes of the one before (the 2048 tile is near a thousand swipes), with long grinding stretches in
between; a full board ends a long game with nothing.

What this game does about it:

- **Steps a child can tell apart** without numbers: every step has its own colour *and* shape, the shapes gain
  corners as the steps grow (a drop, a leaf, a triangle, a diamond, a pentagon, a hexagon), then things a child can
  name (a star, a flower, a moon, a heart, a crown, the sun), then a cut brilliant with its number. A bigger gem
  stands taller (a thicker side), shines more, glows from the heart up, twinkles from the crown up; its merge rings
  higher on a pentatonic ladder.
- **Short levels with an even pace** (30): a goal gem (sometimes "make two"), a board that may start with big gems in
  a staircase, so the shiny steps come in 10–60 swipes instead of hundreds; every few levels a short "cascade" one
  where each swipe is a bigger merge. A level is a minute or two.
- **A ring that fills at an even pace**: the board's sum grows by the new gem after every swipe (a merge keeps it), so
  the goal's ring fills steadily and waits just short of full until the goal is really made; the two gems that make
  the goal pulse when both are on the board.
- **No losing a level**: undo is always there; it puts the board back, but the swipe stays counted, so it costs
  stars (three up to the level's par, two up to 1.5× par), never the level. A stuck board offers undo first.
- **A new gem is an event**: the first time a step is ever made it comes up big over the board with rays and a chime;
  the shelf on the home screen keeps every gem met (the rest are silhouettes).
- **Help for a small child**: on the first level, and after six seconds without a swipe anywhere, soft arrows show a
  good direction (the bot's).
- **Free play** is the classic with no end for the grown-ups: the classic score, a record, three undos and one more
  for every new record gem from the star up; the next record gem is the ring's goal.

Differs from Pile Up (falling animals in a jar, physics, aim and drop): a grid, swipes, abstract gems, goals.

## Layout

- `public/` — the game, served as it is (no build step):
  - `core.js` — the rules, with no browser: the slide and merge, the tiles for the animations, goals, stars, undo,
    free play, saving; `levels.js` — the levels (their pars measured by `tools/par.mjs`); `bot.js` — expectimax
    for the tests, the menu's demo, the hint and `?bot` (`?seed=N` fixes the new gems, `?level=N` the level);
  - `gems.js` — the gems (colour, shape, volume); `view.js` — the layout and the drawing (the background and the
    tray on a canvas of their own, cached sprites, slides, pops, sparks, the reveal); `sounds.js` — recordings
    (`sfx/`, CC0, see `CREDITS.md`) and the kit's notes; `client.js` — screens and input;
  - `hubnav.js` — the phone's "back" inside the games hub; `lang.js` and `lang/<code>.js` — the game's words in 13 languages;
  - `version.js`, `sw.js` — the version and the offline cache (`tools/release.mjs` writes both);
  - `kit/` — the shell from [game-kit](https://github.com/zxibizz/game-kit): screen and canvas, sound, saving,
    updates, languages, settings. **Not edited here**: change it in game-kit and run `tools/kit-sync.mjs`.
- `server/` — Node 22 without dependencies: static files and `/healthz`.
- `test/` — `node --test test/*.test.js`: `core.test.js` (the rules, every level passed by the bot), `kit.test.js`
  comes from game-kit.
- `e2e/play.py` — the game in Chromium (`pwpy e2e/play.py`), screenshots in `~/tmp/e2e/slide/`.
- `tools/icons.py` — draws the icons with the game's own gems; `tools/par.mjs` — measures the levels with the bot
  (`--write` puts the pars into `levels.js`).

## Develop

```sh
npm start                      # http://localhost:8080
node --test test/*.test.js
node tools/release.mjs --assets   # after adding or removing a file in public/
```

## Release

Every change in `public/` needs a new version, or devices stay on the old one:

```sh
node tools/release.mjs X.Y.Z   # version.js, sw.js, package.json and the offline file list
git commit -am "release: X.Y.Z" && git tag vX.Y.Z && git push origin main vX.Y.Z
```

The tag builds `ghcr.io/zxibizz/slide-game:X.Y.Z` (GitHub Actions, after the tests).

## game-kit

`kit.lock.json` records the version of game-kit and the hashes of its files. To move to another version:

```sh
node tools/kit-sync.mjs ../game-kit --ref vX.Y.Z
node --test test/*.test.js && node tools/release.mjs <next version>
```
