"""The game in Chromium: pwpy e2e/play.py [game-kit checkout]

- the home screen with the bot's demo behind it; play starts the first level with the hint arrows;
- a finger's swipe moves the gems (a touch, not keys), undo puts them back, the swipe stays counted;
- the recordings load; the levels sheet shows every goal gem, the locked ones locked;
- the bot (?bot) passes a level with no errors: the card with the stars, the next level opens;
- free play is saved and continued after a reload; a stuck board shows its card with undo;
- the board fits phones upright and on their side, a small phone, a tablet and a desktop.
The shell itself (offline, update, iPhone window, languages) is checked by game-kit's e2e/shell.py.
Screenshots: ~/tmp/e2e/slide/.
"""
import pathlib
import sys

KIT = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else pathlib.Path(__file__).resolve().parents[2] / 'game-kit')
sys.path.insert(0, str(KIT / 'e2e'))
from common import Check, serve, shots, watch_errors  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

GAME = pathlib.Path(__file__).resolve().parents[1]
OUT = shots(GAME)
SOUNDS = ['slide', 'plop', 'glass1', 'glass2', 'glass3', 'record', 'won', 'undo', 'bump', 'stuck', 'tap']


BOARD = [2, 1, 2, 1, 1, 2, 1, 2, 2, 1, 2, 1, 3, 4, 3, 0]   # a swipe right, then a 1 in the corner: no move left


def stuck_card(page, what, card, undo):
    for seed in range(1, 40):
        page.evaluate('''([board, seed, what]) => { if (what === 'level') __slide.startLevel(10); const g = __slide.game; g.rand.set(seed);
          g.grid = board.map((k) => (k ? { id: g.nextId++, k } : null)); g.state = 'play'; __slide.act('right'); }''', [BOARD, seed, what])
        if page.evaluate('__slide.game.state') == 'stuck':
            break
        page.evaluate('__slide.game.state = "play"')
    page.wait_for_selector(card + ':not([hidden])', timeout=3000)
    page.screenshot(path=str(OUT / f'stuck-{what}.png'))
    page.click(undo)
    page.wait_for_timeout(200)
    return page.evaluate('__slide.mode') == 'play' and page.is_hidden(card)


def main():
    c = Check('slide: play')
    with sync_playwright() as p, serve(GAME) as base:
        b = p.chromium.launch()
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, has_touch=True)
        page = ctx.new_page()
        errors = watch_errors(page)
        page.goto(base + '/?lang=ru&seed=4')
        page.wait_for_selector('#home:not([hidden])')
        page.wait_for_timeout(2000)
        page.screenshot(path=str(OUT / 'home.png'))
        page.click('#btnPlay')
        page.wait_for_function('__slide.mode === "play"')
        page.wait_for_timeout(700)
        page.screenshot(path=str(OUT / 'level1.png'))
        c.ok(page.evaluate('__slide.game.level') == 0 and page.evaluate('__slide.game.goal') == 4, 'play: level 1, the goal is the diamond')
        bad = page.evaluate('''async (ids) => { const ctx = new AudioContext(), bad = [];
          for (const id of ids)
            try { const b = await ctx.decodeAudioData(await (await fetch(`sfx/${id}.wav`)).arrayBuffer()); if (b.duration < 0.01) bad.push(id); } catch (e) { bad.push(id); }
          return bad; }''', SOUNDS)
        c.ok(not bad, 'the recordings load and decode: ' + ', '.join(bad))

        # a finger's swipe (touch events), in a direction that moves something
        cdp = ctx.new_cdp_session(page)
        touch = lambda kind, px, py: cdp.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': [] if kind == 'touchEnd' else [{'x': px, 'y': py}]})
        dirs = page.evaluate('''() => { const g = __slide.game, out = [];
          for (const d of ['left', 'right', 'up', 'down']) { const c = g.cells(); const t = JSON.stringify(c);
            const s = (() => { const x = new (g.constructor)({ free: true }, 1); x.grid = g.grid.map((q) => q && { ...q }); return x.move(d); })(); if (s) out.push(d); }
          return out; }''')
        d = dirs[0]
        vec = {'left': (-1, 0), 'right': (1, 0), 'up': (0, -1), 'down': (0, 1)}[d]
        x0, y0 = 195, 520
        touch('touchStart', x0, y0)
        for i in range(1, 6):
            touch('touchMove', x0 + vec[0] * i * 14, y0 + vec[1] * i * 14)
        touch('touchEnd', 0, 0)
        page.wait_for_timeout(60)
        page.screenshot(path=str(OUT / 'slide.png'))
        page.wait_for_timeout(300)
        c.ok(page.evaluate('__slide.game.moves') == 1, f'a swipe {d} moves the gems')
        before = page.evaluate('__slide.game.cells()')
        page.keyboard.press({'left': 'ArrowRight', 'right': 'ArrowLeft', 'up': 'ArrowDown', 'down': 'ArrowUp'}[d])
        page.wait_for_timeout(200)
        moves = page.evaluate('__slide.game.moves')
        if moves == 2:
            page.click('#btnUndo')
            page.wait_for_timeout(200)
            c.ok(page.evaluate('__slide.game.cells()') == before and page.evaluate('__slide.game.moves') == 2, 'undo puts the gems back, the swipe stays counted')
        else:
            c.ok(False, 'a second swipe with the keys')

        page.click('#btnPause')
        c.ok(not page.is_hidden('#pause'), 'the pause card')
        page.click('#btnHome')
        page.click('#btnLevels')
        page.wait_for_timeout(300)
        page.screenshot(path=str(OUT / 'levels.png'))
        c.ok(page.locator('.levels button[disabled]').count() == 29, 'the levels sheet: only the first is open')
        page.click('#levels .ob')

        # a stuck board: its card, and undo from it (the board is one swipe from full; the new gem decides)
        c.ok(stuck_card(page, 'level', '#stuck', '#btnStuckUndo'), 'a stuck level: the card, undo from it goes on playing')

        # the bot passes level 1
        page.goto(base + '/?lang=ru&bot&seed=3')
        page.wait_for_selector('#home:not([hidden])')
        page.evaluate('localStorage.removeItem("slide.run.level")')
        page.click('#btnPlay')
        page.wait_for_function('__slide.mode === "won" || __slide.mode === "stuck"', timeout=120000)
        page.wait_for_selector('#won:not([hidden]), #stuck:not([hidden])')
        page.wait_for_timeout(1200)
        page.screenshot(path=str(OUT / 'won.png'))
        c.ok(page.evaluate('__slide.mode') == 'won', 'the bot passes level 1')
        c.ok(page.evaluate('__slide.progress.stars[0]') >= 1 and page.evaluate('__slide.progress.at') == 1, 'the stars are kept, the next level is next')
        page.evaluate('dispatchEvent(new Event("pagehide"))')
        c.ok(page.evaluate('localStorage.getItem("slide.run.level")') is None, 'a won level is not kept to be continued')
        page.click('#btnNext')
        c.ok(page.evaluate('__slide.game.level') == 1, 'the next level')

        # free play: saved after every swipe, continued after a reload
        page.goto(base + '/?lang=ru&seed=9')
        page.wait_for_selector('#home:not([hidden])')
        page.click('#btnFree')
        for i in range(30):
            page.keyboard.press(['ArrowLeft', 'ArrowDown', 'ArrowRight', 'ArrowDown'][i % 4])
            page.wait_for_timeout(20)
        page.wait_for_timeout(400)
        page.screenshot(path=str(OUT / 'free.png'))
        cells, score = page.evaluate('__slide.game.cells()'), page.evaluate('__slide.game.score')
        page.reload()
        page.wait_for_selector('#home:not([hidden])')
        page.click('#btnFree')
        page.wait_for_timeout(300)
        c.ok(page.evaluate('__slide.game.cells()') == cells and page.evaluate('__slide.game.score') == score, 'free play continues after a reload')
        c.ok(stuck_card(page, 'free', '#over', '#btnOverUndo'), 'free play stuck: the card with the score, undo from it')
        page.screenshot(path=str(OUT / 'over.png'))

        # sizes
        for name, w, h in [('phone-side', 844, 390), ('small', 360, 640), ('tablet', 820, 1180), ('desktop', 1440, 900)]:
            pg = b.new_page(viewport={'width': w, 'height': h})
            more = watch_errors(pg)
            pg.goto(base + '/?lang=ru')
            pg.wait_for_selector('#home:not([hidden])')
            pg.screenshot(path=str(OUT / f'{name}-home.png'))
            pg.evaluate('__slide.startLevel(13)')
            pg.wait_for_timeout(800)
            L = pg.evaluate('__slide.L')
            fits = L['bx'] >= 0 and L['bx'] + L['bs'] <= w and L['by'] >= 50 and L['by'] + L['bs'] <= h and L['px'] >= 0 and L['py'] >= 50
            c.ok(fits, f'{name}: the board and the goal fit below the buttons')
            pg.screenshot(path=str(OUT / f'{name}.png'))
            errors.extend(more)
            pg.close()
        c.ok(not errors, 'no errors on the page: ' + '; '.join(errors[:3]))
        b.close()
    c.done()


main()
