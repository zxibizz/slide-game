// The drawing: the layout (the goal panel above the board; on a phone on its side — beside it), the background and
// the board's tray with its sockets on a canvas of their own under the game's (drawn once per size), and every frame
// only the gems and the effects. Gems are sprites (gems.js) cached per step and size in device pixels.
//
// A move is animated from what the view saw before it: every tile slides to its new cell (eased), the two of a merge
// meet and the new gem pops up out of them with a ring and sparks, the new small gem grows in its cell. A move
// during the animation snaps the old one to its end. A swipe that moves nothing nudges the gems a little towards
// that side (only the gems: no shaking of the screen — game-kit's rule). A record gem gets a short reveal over the
// board; the win, a burst of sparks of every colour from the goal gem.
import { N } from './core.js';
import { drawGem, drawEmblem, colorOf, rgba, mix, rrect, MAX_SHAPE } from './gems.js';

export const SLIDE = 0.11, POP = 0.22, GROW = 0.18, BUMP = 0.16, REVEAL = 1.5;
const ease = (p) => 1 - (1 - p) ** 3;
const back = (p) => { const c = 1.9; return 1 + (c + 1) * (p - 1) ** 3 + c * (p - 1) ** 2; };   // overshoots a little

export function createView() {
  const L = { W: 0, H: 0, bx: 0, by: 0, bs: 0, pad: 0, cell: 0, px: 0, py: 0, pw: 0, ph: 0, side: false, dpr: 1 };
  const sprites = new Map();
  let shown = new Map();       // id → { k, r, c }: the board as the view drew it last
  let anim = null;             // { t0, from: Map id → {k, r, c}, to: Map, born: Map id → kind }
  let bump = null;             // { t0, dir }
  let reveal = null;           // { t0, k }
  let winAt = -1, winCell = null;
  const sparks = [];           // { x, y, vx, vy, t0, life, color, size }
  const rings = [];            // { x, y, t0, color, r }
  let ringShown = 0;           // the goal ring, eased towards the game's progress

  function cellXY(r, c) { return [L.bx + L.pad + c * (L.cell + L.pad), L.by + L.pad + r * (L.cell + L.pad)]; }
  function sprite(k) {
    const px = Math.round(L.cell * L.dpr), key = k + ':' + px;
    let s = sprites.get(key);
    if (!s) {
      const m = Math.ceil(px * 0.16), cv = document.createElement('canvas');
      cv.width = cv.height = px + m * 2;
      const ctx = cv.getContext('2d');
      ctx.translate(m, m);
      drawGem(ctx, k, px);
      s = { cv, m, px };
      sprites.set(key, s);
    }
    return s;
  }
  // a small picture of a gem, for the goal, the shelf and the level buttons: same drawing, any size
  const icons = new Map();
  function gemIcon(k, size, dim = false) {
    const px = Math.round(size), key = k + ':' + px + (dim ? 'd' : '');
    let cv = icons.get(key);
    if (!cv) {
      cv = document.createElement('canvas');
      paintGem(cv, k, px, 1, { dim });
      icons.set(key, cv);
    }
    return cv;
  }

  // ---------- the layout ----------
  function layout(c, win, backCv) {
    L.W = c.W / c.dpr; L.H = c.H / c.dpr; L.dpr = c.dpr;
    const ins = win.insets || { t: 0, r: 0, b: 0, l: 0 };
    const top = (win.top || ins.t) + 64, bottom = ins.b + 16, left = ins.l + 12, right = ins.r + 12;
    const aw = L.W - left - right, ah = L.H - top - bottom;
    L.side = aw > ah * 1.25;
    if (L.side) {
      L.bs = Math.min(ah, aw * 0.62, 640);
      L.pw = Math.min(aw - L.bs - 24, L.bs * 0.62); L.ph = L.bs;
      const total = L.bs + 24 + L.pw, x0 = left + (aw - total) / 2;
      L.px = x0; L.py = top + (ah - L.bs) / 2;
      L.bx = x0 + L.pw + 24; L.by = L.py;
    } else {
      L.ph = Math.max(72, Math.min(116, ah * 0.15));
      L.bs = Math.min(aw, ah - L.ph - 28, 620);
      L.pw = L.bs;
      const total = L.ph + 20 + L.bs, y0 = top + Math.max(0, (ah - total) * 0.25);
      L.bx = left + (aw - L.bs) / 2; L.by = y0 + L.ph + 20;
      L.px = L.bx; L.py = y0;
    }
    L.bs = Math.max(60, L.bs); L.pw = Math.max(40, L.pw); L.ph = Math.max(40, L.ph);   // (a tiny window: nothing negative)
    L.pad = L.bs * 0.028;
    L.cell = (L.bs - L.pad * (N + 1)) / N;
    L.u = L.cell;
    // a new size: the old sprites go, the gems up to the sun are drawn now (not at their first merge: no hitch then)
    sprites.clear(); icons.clear();
    for (let k = 1; k <= 12; k++) sprite(k);
    sparks.length = 0; rings.length = 0;
    paintBack(backCv);
  }

  // ---------- the background and the tray (their own canvas, under the game's) ----------
  function paintBack(b) {
    const { ctx, W, H, dpr } = b;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#2a1f63'); g.addColorStop(0.55, '#1a1445'); g.addColorStop(1, '#100c2c');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // two soft lights, far from anything like a gem
    for (const [x, y, r, col] of [[0.1, 0.05, 0.8, 'rgba(255,92,170,.16)'], [0.95, 0.9, 0.9, 'rgba(40,200,220,.12)']]) {
      const rg = ctx.createRadialGradient(x * W, y * H, 0, x * W, y * H, r * Math.max(W, H));
      rg.addColorStop(0, col); rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const { bx, by, bs, pad, cell } = L, R = bs * 0.06;
    // the tray: a deep rounded dish with a light rim
    ctx.save();
    ctx.shadowColor = 'rgba(4,2,18,.65)'; ctx.shadowBlur = bs * 0.06; ctx.shadowOffsetY = bs * 0.025;
    rrect(ctx, bx, by, bs, bs, R); ctx.fillStyle = '#211a52'; ctx.fill();
    ctx.restore();
    rrect(ctx, bx, by, bs, bs, R);
    const tg = ctx.createLinearGradient(0, by, 0, by + bs);
    tg.addColorStop(0, '#3b2f86'); tg.addColorStop(1, '#271e60');
    ctx.fillStyle = tg; ctx.fill();
    ctx.lineWidth = Math.max(1.5, bs * 0.008); ctx.strokeStyle = 'rgba(190,170,255,.28)'; ctx.stroke();
    rrect(ctx, bx + bs * 0.012, by + bs * 0.012, bs - bs * 0.024, bs - bs * 0.024, R * 0.85);
    ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.stroke();
    // the sockets: sunk in, shadow at the top, light at the bottom
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      const [x, y] = cellXY(r, c), rr = cell * 0.2;
      rrect(ctx, x, y, cell, cell, rr);
      const sg = ctx.createLinearGradient(0, y, 0, y + cell);
      sg.addColorStop(0, '#160f3d'); sg.addColorStop(1, '#221a55');
      ctx.fillStyle = sg; ctx.fill();
      ctx.save(); ctx.clip();
      ctx.lineWidth = cell * 0.08; ctx.strokeStyle = 'rgba(0,0,0,.35)';
      rrect(ctx, x - cell * 0.02, y - cell * 0.03, cell + cell * 0.04, cell + cell * 0.02, rr); ctx.stroke();
      ctx.restore();
      rrect(ctx, x, y, cell, cell, rr); ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(170,150,255,.13)'; ctx.stroke();
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  // ---------- events from the game ----------
  const mapOf = (tiles) => new Map(tiles.map((t) => [t.id, { k: t.k, r: t.r, c: t.c }]));
  function sync(game) { shown = mapOf(game.tiles()); anim = null; }
  function onEvents(game, events, time) {
    for (const e of events) {
      if (e.type === 'move') {
        const from = new Map(shown);
        const born = new Map();
        for (const m of e.merges) born.set(m.id, 'merge');
        anim = { t0: time, from, slides: new Map(e.slides.map((s) => [s.id, s])), born, merges: e.merges };
        for (const m of e.merges) {
          const [x, y] = cellXY(m.r, m.c), C = colorOf(m.k);
          const cx = x + L.cell / 2, cy = y + L.cell / 2;
          const n = 8 + Math.min(10, m.k);
          for (let i = 0; i < n; i++) {
            const a = (i / n) * Math.PI * 2 + Math.random() * 0.5, v = L.cell * (1.4 + Math.random() * 1.6);
            sparks.push({ x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t0: time + SLIDE, life: 0.38 + Math.random() * 0.2, color: i % 3 ? C.face : mix(C.face, '#ffffff', 0.6), size: L.cell * (0.05 + Math.random() * 0.04) });
          }
          rings.push({ x: cx, y: cy, t0: time + SLIDE, color: C.face, r: L.cell * 0.5 });
        }
      } else if (e.type === 'spawn') {
        if (anim) anim.born.set(e.id, 'spawn');
      } else if (e.type === 'bump') {
        bump = { t0: time, dir: e.dir };
      } else if (e.type === 'undo') {
        anim = null; shown = mapOf(game.tiles());
        undoAt = time; sparks.length = 0; rings.length = 0; reveal = null;
      } else if (e.type === 'won') {
        winAt = time + SLIDE;
        const m = events.find((x) => x.type === 'move' && x.goal);
        const g = m ? m.merges.filter((x) => x.k === game.goal).pop() : null;   // (no .at(): older iPhones)
        winCell = g ? [g.r, g.c] : null;
      }
    }
    if (events.some((e) => e.type === 'move')) shown = mapOf(game.tiles());
    if (anim) anim.to = shown;
  }
  let undoAt = -1;
  function showReveal(k, time) { reveal = { t0: time + SLIDE, k }; }
  function clear() { anim = null; bump = null; reveal = null; winAt = -1; sparks.length = 0; rings.length = 0; undoAt = -1; }
  const busy = (time) => (anim && time - anim.t0 < SLIDE + POP + 0.05) || (bump && time - bump.t0 < BUMP) || sparks.length > 0 || rings.length > 0
    || (reveal && time - reveal.t0 < REVEAL) || (winAt >= 0 && time - winAt < 2) || time - undoAt < 0.2 || Math.abs(ringShown - ringTarget) > 0.002;
  let ringTarget = 0;

  // ---------- a frame ----------
  function drawTile(ctx, k, x, y, scale = 1, alpha = 1) {
    const s = sprite(k), d = L.dpr, size = (s.cv.width / d) * scale;
    const cx = x + L.cell / 2, cy = y + L.cell / 2;
    if (alpha < 1) ctx.globalAlpha = alpha;
    ctx.drawImage(s.cv, cx - size / 2, cy - size / 2, size, size);
    if (alpha < 1) ctx.globalAlpha = 1;
  }
  function twinkles(ctx, k, x, y, id, time) {
    // a few small four-point lights on the crown and above
    for (let i = 0; i < 3; i++) {
      const ph = (time * 0.9 + i * 0.37 + id * 0.13) % 1.6;
      if (ph > 1) continue;
      const a = Math.sin(ph * Math.PI), h = ((id * 7 + i * 13) % 10) / 10, v = ((id * 3 + i * 11) % 10) / 10;
      const px = x + L.cell * (0.18 + h * 0.64), py = y + L.cell * (0.14 + v * 0.55), r = L.cell * 0.09 * a;
      ctx.fillStyle = `rgba(255,255,255,${0.9 * a})`;
      ctx.beginPath(); ctx.moveTo(px, py - r); ctx.quadraticCurveTo(px, py, px + r, py); ctx.quadraticCurveTo(px, py, px, py + r);
      ctx.quadraticCurveTo(px, py, px - r, py); ctx.quadraticCurveTo(px, py, px, py - r); ctx.fill();
    }
  }
  function nudge(time) {
    if (!bump) return [0, 0];
    const p = (time - bump.t0) / BUMP;
    if (p >= 1) { bump = null; return [0, 0]; }
    const a = Math.sin(p * Math.PI) * L.cell * 0.045;
    return { up: [0, -a], down: [0, a], left: [-a, 0], right: [a, 0] }[bump.dir];
  }
  function drawBoard(ctx, game, time, { pulse = null } = {}) {
    const [nx, ny] = nudge(time);
    const sliding = anim && time - anim.t0 < SLIDE;
    if (sliding) {
      const p = ease((time - anim.t0) / SLIDE);
      for (const [id, t] of anim.from) {
        const s = anim.slides.get(id);
        let r = t.r, c = t.c;
        if (s) { r = s.fr + (s.r - s.fr) * p; c = s.fc + (s.c - s.fc) * p; }
        const [x, y] = cellXY(r, c);
        drawTile(ctx, t.k, x, y);
      }
      return;
    }
    const until = anim ? time - anim.t0 - SLIDE : 9;
    const uw = time - undoAt < 0.2 ? 0.94 + 0.06 * ease((time - undoAt) / 0.2) : 1;
    for (const [id, t] of shown) {
      let [x, y] = cellXY(t.r, t.c);
      x += nx; y += ny;
      let scale = uw;
      const born = anim && anim.born.get(id);
      if (born === 'merge' && until < POP) scale = 1 + Math.sin(Math.min(1, until / POP) * Math.PI) * 0.2;
      else if (born === 'spawn' && until < GROW) scale = Math.max(0.05, back(Math.min(1, until / GROW)));
      if (pulse && pulse.has(id)) scale *= 1 + 0.05 * Math.sin(time * 7);
      drawTile(ctx, t.k, x, y, scale);
      if (t.k >= 11) twinkles(ctx, t.k, x, y, id, time);
    }
  }
  function drawEffects(ctx, time, dt) {
    for (let i = rings.length - 1; i >= 0; i--) {
      const g = rings[i], p = (time - g.t0) / 0.42;
      if (p < 0) continue;
      if (p >= 1) { rings.splice(i, 1); continue; }
      ctx.beginPath(); ctx.arc(g.x, g.y, g.r * (0.7 + ease(p) * 0.9), 0, Math.PI * 2);
      ctx.lineWidth = L.cell * 0.07 * (1 - p); ctx.strokeStyle = rgba(mix(g.color, '#ffffff', 0.5), 0.8 * (1 - p)); ctx.stroke();
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i], a = time - s.t0;
      if (a < 0) continue;
      if (a > s.life) { sparks.splice(i, 1); continue; }
      const p = a / s.life, k = 1 - p;
      s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= 0.9; s.vy = s.vy * 0.9 + L.cell * 3 * dt;
      ctx.globalAlpha = k; ctx.fillStyle = s.color;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.size * (0.5 + k * 0.5), 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  // the record gem: a big copy over the board, with rays, that settles and fades
  function drawReveal(ctx, time) {
    if (!reveal) return;
    const a = time - reveal.t0;
    if (a < 0) return;
    if (a > REVEAL) { reveal = null; return; }
    const fade = a < 0.2 ? a / 0.2 : a > REVEAL - 0.35 ? (REVEAL - a) / 0.35 : 1;
    const cx = L.bx + L.bs / 2, cy = L.by + L.bs / 2, size = L.bs * 0.42 * back(Math.min(1, a / 0.35));
    ctx.save();
    ctx.globalAlpha = fade * 0.55; ctx.fillStyle = '#0c0824';
    rrect(ctx, L.bx, L.by, L.bs, L.bs, L.bs * 0.06); ctx.fill();
    ctx.globalAlpha = fade;
    const C = colorOf(reveal.k);
    ctx.translate(cx, cy); ctx.rotate(a * 0.6);
    for (let i = 0; i < 12; i++) {
      ctx.rotate(Math.PI / 6);
      const g = ctx.createLinearGradient(0, 0, L.bs * 0.48, 0);
      g.addColorStop(0, rgba(mix(C.face, '#ffffff', 0.5), 0.55)); g.addColorStop(1, rgba(C.face, 0));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(L.bs * 0.48, -L.bs * 0.05); ctx.lineTo(L.bs * 0.48, L.bs * 0.05); ctx.fill();
    }
    ctx.restore();
    ctx.save(); ctx.globalAlpha = fade;
    const cv = gemIcon(reveal.k, Math.round(L.bs * 0.42 * L.dpr)), d = (cv.width / (L.bs * 0.42 * L.dpr)) * size;
    ctx.drawImage(cv, cx - d / 2, cy - d / 2, d, d);
    ctx.restore();
  }
  function drawWin(ctx, game, time) {
    if (winAt < 0) return;
    const a = time - winAt;
    if (a < 0 || a > 2) return;
    if (!drawWin.burst) {
      drawWin.burst = true;
      const [x, y] = winCell ? cellXY(winCell[0], winCell[1]) : [L.bx + L.bs / 2 - L.cell / 2, L.by + L.bs / 2 - L.cell / 2];
      for (let i = 0; i < 46; i++) {
        const ang = Math.random() * Math.PI * 2, v = L.cell * (2 + Math.random() * 4), k = 1 + (i % 12);
        sparks.push({ x: x + L.cell / 2, y: y + L.cell / 2, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v - L.cell * 2, t0: time, life: 0.7 + Math.random() * 0.6, color: colorOf(k).face, size: L.cell * (0.06 + Math.random() * 0.06) });
      }
    }
    if (winCell) {   // a glow round the goal gem
      const [x, y] = cellXY(winCell[0], winCell[1]), p = Math.min(1, a / 0.3), C = colorOf(game.goal);
      const rg = ctx.createRadialGradient(x + L.cell / 2, y + L.cell / 2, L.cell * 0.3, x + L.cell / 2, y + L.cell / 2, L.cell * 1.1);
      rg.addColorStop(0, rgba(mix(C.face, '#ffffff', 0.4), 0.5 * p)); rg.addColorStop(1, rgba(C.face, 0));
      ctx.fillStyle = rg; ctx.fillRect(x - L.cell, y - L.cell, L.cell * 3, L.cell * 3);
    }
  }

  // the panel: the goal gem in a ring that fills as the board grows, how many are made of how many, the stars still
  // held for the swipes; in free play — the next record gem and the score
  function drawPanel(ctx, game, time, dt, { seen = 99 } = {}) {
    ringTarget = game.progress();
    ringShown += (ringTarget - ringShown) * Math.min(1, dt * 6);
    if (Math.abs(ringTarget - ringShown) < 0.002) ringShown = ringTarget;
    const { px, py, pw, ph } = L;
    const R = Math.min(ph, L.side ? pw * 0.7 : ph) * 0.46;
    const cx = L.side ? px + pw / 2 : px + R + 6, cy = L.side ? py + R + 10 : py + ph / 2;
    // the ring
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fillStyle = 'rgba(10,6,34,.55)'; ctx.fill();
    ctx.lineWidth = R * 0.14; ctx.strokeStyle = 'rgba(255,255,255,.1)'; ctx.stroke();
    const k = game.free ? game.top + 1 : game.goal, C = colorOf(k);
    if (ringShown > 0.001) {
      ctx.beginPath(); ctx.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ringShown);
      const full = ringTarget >= 0.97 && game.state === 'play';
      ctx.lineWidth = R * 0.14 * (full ? 1 + 0.12 * Math.sin(time * 8) : 1);
      ctx.strokeStyle = mix(C.face, '#ffffff', 0.15); ctx.stroke();
    }
    const known = !game.free || k <= seen;   // a level's goal is always shown; free play's next record may be a surprise
    const size = R * 1.18, cv = gemIcon(k, Math.round(size * L.dpr), !known), d = cv.width / L.dpr;
    ctx.drawImage(cv, cx - d / 2, cy - d / 2 - R * 0.02, d, d);
    if (!known) {
      ctx.font = `900 ${R * 0.7}px system-ui, -apple-system, "Segoe UI", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.fillText('?', cx, cy - R * 0.06);
    }
    // what is next to the ring
    const tx = L.side ? px + pw / 2 : cx + R + 18 + (pw - R * 2 - 24) / 2, ty = L.side ? cy + R + 26 : cy;
    if (game.free) {
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = `900 ${Math.min(R * 0.78, 44)}px system-ui, -apple-system, "Segoe UI", sans-serif`;
      ctx.fillStyle = '#fff'; ctx.shadowColor = 'rgba(0,0,0,.4)'; ctx.shadowOffsetY = 3; ctx.shadowBlur = 0;
      ctx.fillText(String(game.score), tx, ty - R * 0.18);
      ctx.shadowColor = 'transparent';
      ctx.font = `800 ${Math.min(R * 0.34, 18)}px system-ui, -apple-system, "Segoe UI", sans-serif`;
      ctx.fillStyle = 'rgba(255,230,160,.85)'; ctx.fillText('★ ' + String(drawPanel.best || 0), tx, ty + R * 0.5);
      return;
    }
    // made of the count: a slot for each, filled with the gem when made
    if (game.count > 1) {
      const n = game.count, sz = R * 0.62, gap = 8, w = n * sz + (n - 1) * gap;
      for (let i = 0; i < n; i++) {
        const x = (L.side ? tx : cx) - w / 2 + i * (sz + gap), y = L.side ? ty - sz / 2 : py + ph - sz * 0.62;
        if (!L.side) continue;
        miniSlot(ctx, x, y, sz, i < game.goalMade() ? k : 0);
      }
      if (!L.side) {   // on a phone upright: little slots under the ring's right edge
        for (let i = 0; i < n; i++) miniSlot(ctx, cx + R * 0.35 + i * (sz * 0.72), cy + R * 0.42, sz * 0.62, i < game.goalMade() ? k : 0);
      }
    }
    // the stars still held: three, the third goes at par, the second at 1.5×par
    const st = game.stars, sy = L.side ? ty + (game.count > 1 ? R * 0.8 : 0) : ty - R * 0.18;
    const ss = Math.min(R * 0.62, 34);
    for (let i = 0; i < 3; i++) star(ctx, tx + (i - 1) * ss * 1.2, sy, ss / 2, i < st);
    // the swipes: the count, and how many are left for the next star to go
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `800 ${Math.min(R * 0.36, 18)}px system-ui, -apple-system, "Segoe UI", sans-serif`;
    ctx.fillStyle = 'rgba(225,215,255,.8)';
    const lim = st === 3 ? game.par : st === 2 ? Math.ceil(game.par * 1.5) : 0;
    ctx.fillText(lim ? `${game.moves} / ${lim}` : String(game.moves), tx, sy + ss * 0.95);
  }
  function miniSlot(ctx, x, y, sz, k) {
    if (k) { const cv = gemIcon(k, Math.round(sz * L.dpr)), d = cv.width / L.dpr; ctx.drawImage(cv, x + sz / 2 - d / 2, y + sz / 2 - d / 2, d, d); return; }
    rrect(ctx, x, y, sz, sz, sz * 0.22); ctx.fillStyle = 'rgba(10,6,34,.6)'; ctx.fill();
    ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(255,255,255,.2)'; ctx.stroke();
  }
  function star(ctx, x, y, r, on) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.46 : r; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    ctx.closePath();
    if (on) {
      ctx.fillStyle = '#c98a00'; ctx.save(); ctx.translate(0, r * 0.14); ctx.fill(); ctx.restore();
      const g = ctx.createLinearGradient(0, y - r, 0, y + r); g.addColorStop(0, '#fff2a8'); g.addColorStop(0.5, '#ffcc2e'); g.addColorStop(1, '#ffb000');
      ctx.fillStyle = g; ctx.fill();
    } else { ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fill(); }
  }
  // the hint: soft chevrons drifting over the board towards a direction
  function drawHint(ctx, dir, time) {
    if (!dir) return;
    const [dx, dy] = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[dir];
    const cx = L.bx + L.bs / 2, cy = L.by + L.bs / 2, s = L.bs * 0.09;
    ctx.save();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = s * 0.42;
    for (let i = 0; i < 3; i++) {
      const p = ((time * 0.8 + i / 3) % 1), off = (p - 0.5) * L.bs * 0.5, a = Math.sin(p * Math.PI);
      const x = cx + dx * off, y = cy + dy * off;
      ctx.strokeStyle = `rgba(255,255,255,${0.75 * a})`;
      ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 6;
      ctx.beginPath();
      ctx.moveTo(x - dx * s + dy * s * 1.3, y - dy * s + dx * s * 1.3);
      ctx.lineTo(x + dx * s * 0.4, y + dy * s * 0.4);
      ctx.lineTo(x - dx * s - dy * s * 1.3, y - dy * s - dx * s * 1.3);
      ctx.stroke();
    }
    ctx.restore();
  }

  let lastT = 0;
  function draw(c, game, { time, hint = null, pulse = null, panel = true, seen = 99, best = 0, dim = 0 } = {}) {
    const { ctx, W, H, dpr } = c;
    const dt = Math.min(0.05, Math.max(0, time - lastT)); lastT = time;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (panel) { drawPanel.best = best; drawPanel(ctx, game, time, dt, { seen }); }
    drawBoard(ctx, game, time, { pulse });
    drawWin(ctx, game, time);
    drawEffects(ctx, time, dt);
    drawHint(ctx, hint, time);
    drawReveal(ctx, time);
    if (winAt < 0) drawWin.burst = false;
    if (dim) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = `rgba(20,14,52,${dim})`; ctx.fillRect(0, 0, W, H); }
  }
  return { L, layout, sync, onEvents, showReveal, clear: () => { clear(); drawWin.burst = false; }, busy, draw, gemIcon, cellXY, sprite };
}

// a gem picture into a canvas element of its own (the level buttons, the shelf on the home screen)
export function paintGem(cv, k, css, dpr = 2, { dim = false } = {}) {
  const px = Math.round(css * dpr), m = Math.ceil(px * 0.16);
  cv.width = cv.height = px + m * 2;
  cv.style.width = cv.style.height = `${(px + m * 2) / dpr}px`;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, cv.width, cv.height);
  ctx.save(); ctx.translate(m, m); drawGem(ctx, k, px); ctx.restore();
  if (dim) {   // not met yet: a dark silhouette (no ctx.filter: older Safari has none)
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = 'rgba(30,22,74,.82)'; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.globalCompositeOperation = 'source-over';
  }
}
export { drawEmblem, MAX_SHAPE };
