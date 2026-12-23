// What the lost and found puts on the screen: the finds in the grass, the notes your work plays, the chevron over the last
// missed patch, and what a finished set brings to the park for good (Biscuit, the string lights, the gnome, the bronze).

import { PAL } from './config.js';
import { GW, GH, AREAS, clamp } from './geometry.js';
import { wx, wy } from './surface.js';
import { plotter } from './sprites.js';
import { INK } from './finds.js';

/** A find's picture, centred on (x, y), `p` screen pixels to one of its own. */
export function drawFind(g, art, x, y, p, shade = false) {
  const x0 = x - 5 * p, y0 = y - 5 * p; for (let j = 0; j < 10; j++) for (let i = 0; i < 10; i++) { const c = INK[art[j][i]]; if (!c) continue; g.fillStyle = shade ? 'rgba(43,58,85,.2)' : c;
    const a = Math.round(x0 + i * p), b = Math.round(y0 + j * p); g.fillRect(a, b, Math.round(x0 + (i + 1) * p) - a, Math.round(y0 + (j + 1) * p) - b); }
}
/** A find lying in the short grass: a soft light under it, the thing itself, and a glint that comes and goes. */
export function drawGlint(g, art, x, y, u, t, still) {
  const p = Math.max(1.5, u * 0.62), r = p * 8, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(255,248,214,.75)'); gr.addColorStop(1, 'rgba(255,248,214,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  drawFind(g, art, x, y - (still ? 0 : (Math.sin(t * 2.6) + 1) * p * 0.6), p); star(g, x + p * 4, y - p * 4.6, p * (still ? 2.4 : 1 + 2.4 * Math.max(0, Math.sin(t * 3.4))));
}
function star(g, x, y, r) { if (r < 0.6) return; g.fillStyle = '#fffdf2'; g.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, q = i & 1 ? r * 0.3 : r * 1.5; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); g.fill(); }
/** One note of the song, drifting up off the grass. Fuller colour the deeper the groove. */
export function drawNote(g, x, y, p, level, a) {
  g.globalAlpha = a; const c = [PAL.vintageCream, PAL.vintageCream, PAL.brassYellow, '#ffd873'][level], put = (dx, dy, w, h, col) => { g.fillStyle = col; g.fillRect(Math.round(x + dx * p), Math.round(y + dy * p), Math.round(w * p), Math.round(h * p)); };
  for (const [o, col] of [[1, PAL.fadedNavy], [0, c]]) { put(-2 - o * 0.6, 1 - o * 0.6, 3 + o * 1.2, 2 + o * 1.2, col); put(0 - o * 0.6, -4 - o * 0.6, 1 + o * 1.2, 6 + o * 1.2, col); put(1 - o * 0.6, -4 - o * 0.6, 2 + o * 1.2, 2 + o * 1.2, col); }
  g.globalAlpha = 1;
}

/** Biscuit: tan, one ear up and one gone soft, and a red kerchief. */
export function drawDog(g, ox, oy, u, o = {}) {
  const r = plotter(g, ox, oy, u, o.flip), c = '#c98f56', d = '#8f5a34', w = PAL.vintageCream, k = PAL.warmCharcoal, wag = o.wag ? 1 : 0;
  if (o.sit) { r(-2, 0, 4, 2, c); r(-1, 2, 3, 3, c); r(1, 0, 1, 3, w); r(0, 5, 4, 3, c); r(3, 5, 2, 1, w); r(4, 6, 1, 1, k); r(2, 7, 1, 1, k); r(0, 7, 1, 2, d); r(-1, 5, 1, 2, d); r(0, 4, 3, 1, PAL.brickRed); r(-3 - wag, 0 + wag, 1, 2, d); return; }
  const st = o.moving ? Math.floor((o.step || 0) / 3) & 1 : 0, y = o.moving && st ? 1 : 0; r(-4, 2 + y, 7, 2, c); r(-3, 2 + y, 4, 1, w); r(2, 3 + y, 4, 3, c); r(5, 3 + y, 2, 1, w); r(6, 4 + y, 1, 1, k); r(4, 5 + y, 1, 1, k); r(2, 6 + y, 1, 1, d); r(1, 3 + y, 1, 2, d); r(1, 2 + y, 2, 1, PAL.brickRed); r(-5, 4 + y + wag, 1, 2, d);
  if (st) { r(-5, 0, 1, 2, c); r(-3, 1, 1, 1, d); r(1, 1, 1, 1, d); r(3, 0, 1, 2, c); } else { r(-4, 0, 1, 2, c); r(-2, 0, 1, 2, d); r(0, 0, 1, 2, d); r(2, 0, 1, 2, c); }
}
export function drawGnome(g, ox, oy, u) { const r = plotter(g, ox, oy, u, false); r(-2, 0, 2, 1, PAL.warmCharcoal); r(1, 0, 2, 1, PAL.warmCharcoal); r(-2, 1, 5, 3, PAL.fadedNavy); r(-2, 2, 5, 1, PAL.brassYellow); r(-1, 3, 3, 3, '#f7f3e8'); r(-1, 5, 3, 1, PAL.skin); r(0, 5, 1, 1, PAL.brickRed); r(-2, 6, 5, 1, PAL.brickRed); r(-1, 7, 3, 2, PAL.brickRed); r(0, 9, 1, 2, PAL.brickRed); }
/** The first groundskeeper in bronze, rake in hand, on a cream plinth. */
export function drawStatue(g, ox, oy, u) { const r = plotter(g, ox, oy, u, false), b = '#8a6238', h = '#b98a4e', d = '#5f4226'; r(-5, 0, 11, 2, '#cfc4a8'); r(-4, 2, 9, 4, PAL.vintageCream); r(-2, 3, 5, 1, PAL.brassYellow);
  r(-2, 6, 2, 4, d); r(1, 6, 2, 4, b); r(-2, 10, 5, 5, b); r(1, 11, 2, 4, h); r(-3, 11, 1, 3, d); r(3, 12, 2, 1, h); r(-1, 15, 3, 3, h); r(-2, 18, 5, 1, d); r(-1, 19, 3, 1, b); r(5, 6, 1, 12, d); r(4, 18, 3, 1, d); }

/** Strings of bulbs swagged along the back of the grandstand; lit once the light goes. */
export function drawStrings(g, X, Y, s, rim, z, glow, t, still) {
  const post = 13, every = 3; g.lineWidth = Math.max(1, 0.6 * s);
  for (let i = 0; i + every < rim.length; i += every) { const a = rim[i], b = rim[i + every]; g.fillStyle = PAL.warmCharcoal; for (const p of [a, b]) g.fillRect(X(p[0]) - 0.5 * s, Y(p[1], z + post), Math.max(1, s), post * s);
    const n = 5, at = (k) => { const f = k / n; return [X(a[0] + (b[0] - a[0]) * f), Y(a[1] + (b[1] - a[1]) * f, z + post - Math.sin(f * Math.PI) * 5)]; };
    g.strokeStyle = 'rgba(58,53,50,.7)'; g.beginPath(); for (let k = 0; k <= n; k++) { const p = at(k); k ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]); } g.stroke();
    for (let k = 1; k < n; k++) { const [x, y] = at(k), on = glow * (still ? 1 : 0.8 + 0.2 * Math.sin(t * 2 + i * 3 + k * 1.7)), q = Math.max(2, 2.3 * s);
      if (glow > 0.05) { g.globalAlpha = on * 0.35; g.fillStyle = '#ffcf7a'; g.beginPath(); g.arc(x, y + q, q * 2.6, 0, 6.3); g.fill(); g.globalAlpha = 1; } g.fillStyle = glow > 0.3 ? '#ffe9b0' : PAL.vintageCream; g.fillRect(x - q / 2, y, q, q * 1.3); } }
}

/** Biscuit's day: off to a find still hidden, to sit by it; else at your heels; else by the gate, waiting for somebody. */
export class Dog {
  constructor() { this.x = -160; this.y = 132; this.px = this.x; this.py = this.y; this.step = 0; this.flip = false; this.moving = false; this.petT = 0; this.nose = false; }
  tick(dt, sim) {
    const hid = sim.mode === 'day' ? (sim.spots || []).filter((s) => !s.got && !sim.spotShown(s)) : [], d = sim.drive && sim.drive.phase === 'drive' ? sim.drive.boss : null; let to, near = 7; this.nose = false;
    if (hid.length) { hid.sort((a, b) => Math.hypot(a.x - this.x, a.y - this.y) - Math.hypot(b.x - this.x, b.y - this.y)); to = [hid[0].x + 9, hid[0].y - 2]; near = 2; }
    else if (d) { to = [d.x - d.heading[0] * 30 + 6, d.y - d.heading[1] * 30]; near = 12; } else to = sim.mode === 'gameday' || sim.mode === 'summary' ? [-84, 28] : [-158, 134];
    if (this.petT > 0) this.petT -= dt; const dx = to[0] - this.x, dy = to[1] - this.y, L = Math.hypot(dx, dy); this.moving = L > near && this.petT <= 0;
    if (this.moving) { const v = Math.min(L, clamp(L * 1.3, 14, 72) * dt); this.x += dx / L * v; this.y += dy / L * v; this.step += v; if (Math.abs(dx) > 2) this.flip = dx < 0; } else if (hid.length) { this.nose = true; this.flip = true; }
  }
}

/** The nearest patch still to do once an area is nearly there, so nobody hunts for the last tuft. Null when there is none. */
export function leftover(sim) {
  const d = sim.drive, c = sim.cond, S = sim.surface; if (!d || !d.driving || !c) return null; const list = d.tool ? [d.area] : ['outfield', 'foul'];
  const area = list.find((a) => (d.tool ? d.progress >= 0.72 : c.areas[a] >= 0.84) && c.areas[a] < 0.97); if (!area) return null; const id = AREAS[area].id, chalk = area === 'lines', grass = id <= 3, { rough, scuff } = S, un = (q) => (chalk ? S.chalkM[q] && S.chalk[q] < 200 : S.area[q] === id && (grass ? rough[q] > 60 : scuff[q] > 40));
  let best = null, bd = 1e9; const n = chalk ? 3 : 6; for (let j = 2; j < GH - 6; j += n) for (let i = 2; i < GW - 6; i += n) { const q = j * GW + i; if (!un(q) || (!chalk && !(un(q + 3) && un(q + 3 * GW)))) continue; const x = wx(i), y = wy(j), L = Math.hypot(x - d.x, y - d.y); if (L < bd) { bd = L; best = [x, y]; } }
  return best;
}
