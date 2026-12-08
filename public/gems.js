// The gems: every step has a colour of its own AND a shape of its own, so a child who cannot read numbers tells them
// apart — and the shapes grow in corners as the steps grow: a drop (round), a leaf (two points), a triangle, a
// diamond, a pentagon, a hexagon; then the special ones, each a thing a child can name: a star, a flower, a moon, a
// heart, a crown, the sun; past them a cut brilliant with its number. Taller (a thicker side) and shinier with every
// step; from the heart up a glow, from the crown up a few twinkles (view.js).
//
// drawGem(ctx, k, s) draws the tile of step k into the square 0..s (its shadow spills a little around); sprites are
// cached by view.js. No DOM: tools/icons.py uses it through a page too.

export const COLORS = [
  null,
  { face: '#3fb4ff', side: '#1763b4', ink: '#e8f7ff' },   // 1 drop
  { face: '#36cf78', side: '#127a3e', ink: '#e9ffef' },   // 2 leaf
  { face: '#ffd23a', side: '#b87b00', ink: '#fffbe6' },   // 3 triangle
  { face: '#ff922b', side: '#b04f08', ink: '#fff3e6' },   // 4 diamond
  { face: '#ff5148', side: '#a8201b', ink: '#ffeceb' },   // 5 pentagon
  { face: '#ff4fa8', side: '#a8155f', ink: '#ffeef7' },   // 6 hexagon
  { face: '#a05cff', side: '#5a21b8', ink: '#f4ecff' },   // 7 star
  { face: '#4560ff', side: '#1f2aa8', ink: '#eceeff' },   // 8 flower
  { face: '#12c2ad', side: '#077365', ink: '#e6fffb' },   // 9 moon
  { face: '#e8204a', side: '#850c27', ink: '#ffe9ee' },   // 10 heart
  { face: '#ffbd14', side: '#9a5f00', ink: '#fff6d8' },   // 11 crown
  { face: '#ffe3a3', side: '#b8782e', ink: '#ffffff' },   // 12 sun
  { face: '#8fe6ff', side: '#2f86b8', ink: '#ffffff' },   // 13+ brilliant
];
export const MAX_SHAPE = 13;
export const colorOf = (k) => COLORS[Math.min(k, MAX_SHAPE)];

// ---------- colour helpers ----------
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
export function mix(a, b, t) {
  const A = hex(a), B = hex(b);
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('');
}
export const rgba = (h, a) => { const [r, g, b] = hex(h); return `rgba(${r},${g},${b},${a})`; };

// ---------- shapes, in units: the emblem fits a circle of radius 1 ----------
function poly(ctx, pts, round) {
  const n = pts.length;
  const mid = (i) => [(pts[i][0] + pts[(i + 1) % n][0]) / 2, (pts[i][1] + pts[(i + 1) % n][1]) / 2];
  const m0 = mid(n - 1);
  ctx.moveTo(m0[0], m0[1]);
  for (let i = 0; i < n; i++) { const m = mid(i); ctx.arcTo(pts[i][0], pts[i][1], m[0], m[1], round); }
  ctx.closePath();
}
const ngon = (n, r, rot = -Math.PI / 2) => Array.from({ length: n }, (_, i) => [Math.cos(rot + (i * 2 * Math.PI) / n) * r, Math.sin(rot + (i * 2 * Math.PI) / n) * r]);
const starPts = (n, ro, ri, rot = -Math.PI / 2) => Array.from({ length: n * 2 }, (_, i) => { const r = i % 2 ? ri : ro, a = rot + (i * Math.PI) / n; return [Math.cos(a) * r, Math.sin(a) * r]; });

export function shapePath(ctx, k) {
  ctx.beginPath();
  switch (Math.min(k, MAX_SHAPE)) {
    case 1: ctx.arc(0, 0.02, 0.7, 0, Math.PI * 2); break;
    case 2: ctx.moveTo(0, -0.84); ctx.bezierCurveTo(0.7, -0.42, 0.7, 0.42, 0, 0.84); ctx.bezierCurveTo(-0.7, 0.42, -0.7, -0.42, 0, -0.84); ctx.closePath(); break;
    case 3: poly(ctx, ngon(3, 0.9).map(([x, y]) => [x, y + 0.14]), 0.16); break;
    case 4: poly(ctx, [[0, -0.88], [0.72, 0], [0, 0.88], [-0.72, 0]], 0.12); break;
    case 5: poly(ctx, ngon(5, 0.8).map(([x, y]) => [x, y + 0.05]), 0.14); break;
    case 6: poly(ctx, ngon(6, 0.8, 0), 0.13); break;
    case 7: poly(ctx, starPts(5, 0.92, 0.42).map(([x, y]) => [x, y + 0.07]), 0.07); break;
    case 8: {
      for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3 - Math.PI / 2, x = Math.cos(a) * 0.5, y = Math.sin(a) * 0.5; ctx.moveTo(x + 0.34, y); ctx.arc(x, y, 0.34, 0, Math.PI * 2); }
      ctx.moveTo(0.4, 0); ctx.arc(0, 0, 0.4, 0, Math.PI * 2);
      break;
    }
    case 9: {   // a crescent: a big circle less a smaller one up and to the right
      const R1 = 0.8, R2 = 0.66, dx = 0.36, dy = -0.26, d = Math.hypot(dx, dy);
      const a = (R1 * R1 - R2 * R2 + d * d) / (2 * d), h = Math.sqrt(R1 * R1 - a * a);
      const px = (a * dx) / d, py = (a * dy) / d;
      const i1 = [px - (h * dy) / d, py + (h * dx) / d], i2 = [px + (h * dy) / d, py - (h * dx) / d];
      const t1 = Math.atan2(i1[1], i1[0]), t2 = Math.atan2(i2[1], i2[0]);
      const u1 = Math.atan2(i1[1] - dy, i1[0] - dx), u2 = Math.atan2(i2[1] - dy, i2[0] - dx);
      ctx.arc(0, 0, R1, t1, t2, false);
      ctx.arc(dx, dy, R2, u2, u1, true);
      ctx.closePath();
      break;
    }
    case 10: {
      for (let i = 0; i <= 64; i++) {
        const t = (i / 64) * Math.PI * 2, x = 16 * Math.sin(t) ** 3, y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
        const X = x / 18, Y = -y / 18 + 0.06;
        if (i) ctx.lineTo(X, Y); else ctx.moveTo(X, Y);
      }
      ctx.closePath();
      break;
    }
    case 11: {
      poly(ctx, [[-0.8, 0.58], [-0.86, -0.36], [-0.4, 0.04], [0, -0.6], [0.4, 0.04], [0.86, -0.36], [0.8, 0.58]], 0.06);
      for (const [x, y] of [[-0.86, -0.42], [0, -0.68], [0.86, -0.42]]) { ctx.moveTo(x + 0.14, y); ctx.arc(x, y, 0.14, 0, Math.PI * 2); }
      break;
    }
    case 12: {
      poly(ctx, starPts(10, 0.95, 0.66, -Math.PI / 2), 0.05);
      break;
    }
    default: poly(ctx, [[-0.5, -0.62], [0.5, -0.62], [0.9, -0.16], [0, 0.86], [-0.9, -0.16]], 0.06);
  }
}

function rrect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
export { rrect };

// the side's thickness: grows with the step (a bigger gem stands taller)
export const depthOf = (k) => Math.min(0.12, 0.05 + 0.006 * k);

// the emblem alone, centred at (cx, cy), radius r — also the goal's and the shelf's picture
export function drawEmblem(ctx, k, cx, cy, r, { flat = false } = {}) {
  const C = colorOf(k);
  ctx.save();
  ctx.translate(cx, cy); ctx.scale(r, r);
  ctx.lineJoin = 'round';
  // its own shadow under it: an engraved, raised look
  ctx.save(); ctx.translate(0, 0.1); shapePath(ctx, k); ctx.fillStyle = rgba(C.side, flat ? 0.5 : 0.75); ctx.fill(); ctx.restore();
  shapePath(ctx, k);
  const g = ctx.createLinearGradient(0, -1, 0, 1);
  if (k === 12) { g.addColorStop(0, '#fffef5'); g.addColorStop(0.5, '#ffe58a'); g.addColorStop(1, '#ffb43b'); }
  else if (k === 11) { g.addColorStop(0, '#fffbe8'); g.addColorStop(0.45, '#ffe27a'); g.addColorStop(0.55, '#f6b81c'); g.addColorStop(1, '#ffd65a'); }
  else { g.addColorStop(0, C.ink); g.addColorStop(1, mix(C.ink, C.face, 0.45)); }
  ctx.fillStyle = g; ctx.fill();
  if (k !== 8 && k !== 11) { ctx.lineWidth = 0.06; ctx.strokeStyle = rgba(C.side, 0.55); ctx.stroke(); }   // (not over the inner circles of the flower and the crown)
  // a gloss on the upper left of the emblem
  ctx.save(); ctx.clip();
  const s = ctx.createRadialGradient(-0.32, -0.42, 0.02, -0.32, -0.42, 0.75);
  s.addColorStop(0, 'rgba(255,255,255,.95)'); s.addColorStop(0.35, 'rgba(255,255,255,.25)'); s.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = s; ctx.fillRect(-1.2, -1.2, 2.4, 2.4);
  // the lower edge a shade darker: volume
  const lo = ctx.createLinearGradient(0, 0.2, 0, 1);
  lo.addColorStop(0, rgba(C.side, 0)); lo.addColorStop(1, rgba(C.side, 0.28));
  ctx.fillStyle = lo; ctx.fillRect(-1.2, -1.2, 2.4, 2.4);
  ctx.restore();
  if (k >= MAX_SHAPE) {   // the brilliant's facets
    ctx.beginPath(); ctx.moveTo(-0.9, -0.16); ctx.lineTo(0.9, -0.16); ctx.moveTo(-0.25, -0.62); ctx.lineTo(-0.42, -0.16); ctx.lineTo(0, 0.86); ctx.lineTo(0.42, -0.16); ctx.lineTo(0.25, -0.62);
    ctx.lineWidth = 0.05; ctx.strokeStyle = 'rgba(40,120,170,.45)'; ctx.stroke();
  }
  ctx.restore();
}

// the whole tile: a rounded block with a side, a lit face, a gloss and the emblem
export function drawGem(ctx, k, s, { number = false } = {}) {
  const C = colorOf(k), d = s * depthOf(k), r = s * 0.2, fh = s - d;
  ctx.save();
  // the shadow on the board, and the glow of the big ones
  ctx.save();
  ctx.shadowColor = k >= 10 ? rgba(C.face, 0.85) : 'rgba(6,4,24,.55)';
  ctx.shadowBlur = k >= 10 ? s * 0.16 : s * 0.08; ctx.shadowOffsetY = k >= 10 ? 0 : s * 0.05;
  rrect(ctx, 0, 0, s, s, r); ctx.fillStyle = C.side; ctx.fill();
  ctx.restore();
  // the side: darker, a little lighter in the middle (a rounded edge)
  rrect(ctx, 0, 0, s, s, r);
  const sg = ctx.createLinearGradient(0, s - d * 1.5, 0, s);
  sg.addColorStop(0, mix(C.side, C.face, 0.25)); sg.addColorStop(1, mix(C.side, '#000000', 0.25));
  ctx.fillStyle = sg; ctx.fill();
  // the face
  rrect(ctx, 0, 0, s, fh, r);
  const fg = ctx.createLinearGradient(0, 0, 0, fh);
  if (k === 12) { fg.addColorStop(0, '#fff8e6'); fg.addColorStop(0.6, '#ffdf9e'); fg.addColorStop(1, '#f5b85e'); }
  else { fg.addColorStop(0, mix(C.face, '#ffffff', 0.32)); fg.addColorStop(0.55, C.face); fg.addColorStop(1, mix(C.face, C.side, 0.35)); }
  ctx.fillStyle = fg; ctx.fill();
  ctx.save(); ctx.clip();
  if (k === 12) {   // the sun's tile: a rainbow sheen round the edge
    const cg = ctx.createConicGradient ? ctx.createConicGradient(0, s / 2, fh / 2) : null;
    if (cg) {
      ['#ff6b6b', '#ffb84d', '#ffe45c', '#6be08a', '#5cc8ff', '#a77bff', '#ff6bc1', '#ff6b6b'].forEach((c, i, a) => cg.addColorStop(i / (a.length - 1), c));
      ctx.globalAlpha = 0.8; ctx.lineWidth = s * 0.12; rrect(ctx, 0, 0, s, fh, r); ctx.strokeStyle = cg; ctx.stroke(); ctx.globalAlpha = 1;
    }
  }
  if (k === 11) {   // gold: a bright band across, metal
    const mg = ctx.createLinearGradient(0, 0, s, fh);
    mg.addColorStop(0.25, 'rgba(255,255,255,0)'); mg.addColorStop(0.42, 'rgba(255,255,230,.45)'); mg.addColorStop(0.5, 'rgba(255,255,255,0)');
    ctx.fillStyle = mg; ctx.fillRect(0, 0, s, fh);
  }
  // the gloss: a soft light on the upper part, sharper at the top edge
  const gl = ctx.createLinearGradient(0, 0, 0, fh * 0.55);
  gl.addColorStop(0, 'rgba(255,255,255,.38)'); gl.addColorStop(0.18, 'rgba(255,255,255,.12)'); gl.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gl; rrect(ctx, s * 0.06, s * 0.04, s * 0.88, fh * 0.5, r * 0.8); ctx.fill();
  ctx.restore();
  // a thin light rim along the top of the face, a dark line where the face meets the side
  rrect(ctx, s * 0.025, s * 0.02, s * 0.95, fh - s * 0.03, r * 0.9);
  ctx.lineWidth = Math.max(1, s * 0.018); ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.stroke();
  rrect(ctx, 0, 0, s, fh, r); ctx.lineWidth = Math.max(1, s * 0.012); ctx.strokeStyle = rgba(C.side, 0.6); ctx.stroke();
  // the emblem: a little bigger with every step
  const er = s * Math.min(0.37, 0.3 + 0.006 * k);
  drawEmblem(ctx, k, s / 2, fh / 2, er);
  if (number || k >= MAX_SHAPE) {
    const n = String(2 ** k), fs = s * (n.length > 4 ? 0.15 : 0.18);
    ctx.font = `900 ${fs}px system-ui, -apple-system, "Segoe UI", sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = fs * 0.22; ctx.strokeStyle = rgba(C.side, 0.9); ctx.strokeText(n, s / 2, fh - fs * 0.62);
    ctx.fillStyle = '#ffffff'; ctx.fillText(n, s / 2, fh - fs * 0.62);
  }
  ctx.restore();
}
