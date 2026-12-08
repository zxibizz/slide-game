"""Draws the game's icons with the game's own gems (gems.js): pwpy tools/icons.py [game-kit checkout]

Three gems growing up a diagonal — a drop, a star, a crown — on the game's background, full bleed (the icons are
maskable: the picture keeps inside the middle 80 %, which every launcher shape keeps); the favicon is the crown
alone. Writes public/icons/*.png.
"""
import base64
import pathlib
import sys

KIT = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else pathlib.Path(__file__).resolve().parents[2] / 'game-kit')
sys.path.insert(0, str(KIT / 'e2e'))
from common import serve  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

GAME = pathlib.Path(__file__).resolve().parents[1]
JS = '''async ([size, inner, alone]) => {
  const { drawGem } = await import('./gems.js');
  const cv = document.createElement('canvas'); cv.width = cv.height = size;
  const ctx = cv.getContext('2d');
  const bg = ctx.createLinearGradient(0, 0, 0, size);
  bg.addColorStop(0, '#34277a'); bg.addColorStop(1, '#130e34');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, size, size);
  const glow = (x, y, r, col) => { const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); };
  glow(size * 0.12, size * 0.08, size * 0.8, 'rgba(255,92,170,.25)');
  const u = size * inner, gem = (k, x, y, s) => { ctx.save(); ctx.translate(size / 2 + (x - s / 2) * u, size / 2 + (y - s / 2) * u); drawGem(ctx, k, s * u); ctx.restore(); };
  if (alone) gem(11, 0, 0, 0.9);
  else {
    glow(size * 0.62, size * 0.4, size * 0.4, 'rgba(255,200,60,.35)');
    gem(1, -0.33, 0.33, 0.3);
    gem(7, -0.1, 0.1, 0.42);
    gem(11, 0.17, -0.17, 0.62);
  }
  return cv.toDataURL('image/png');
}'''

with sync_playwright() as p, serve(GAME) as base:
    page = p.chromium.launch().new_page()
    page.goto(base + '/manifest.webmanifest')   # a page of the origin at its root, for the modules
    for name, size, inner, alone in [('icon-512.png', 512, 0.8, False), ('icon-192.png', 192, 0.8, False), ('apple-touch-icon.png', 180, 0.86, False), ('favicon-64.png', 64, 0.9, True)]:
        url = page.evaluate(JS, [size, inner, alone])
        (GAME / 'public/icons' / name).write_bytes(base64.b64decode(url.split(',', 1)[1]))
        print(name)
