// What the lost and found puts on the screen: the finds in the grass, the notes your work plays, the chevron over the last
// missed patch, and how Biscuit spends the day. (Biscuit, the gnome and the bronze are modelled in src/view/machines.js.)

import { PAL } from './config.js';
import { GW, GH, AREAS, clamp } from './geometry.js';
import { wx, wy } from './surface.js';
import { INK } from './finds.js';

/** A find's picture, centred on (x, y), `p` screen pixels to one of its own. */
export function drawFind(g, art, x, y, p, shade = false) {
  const x0 = x - 5 * p, y0 = y - 5 * p; for (let j = 0; j < 10; j++) for (let i = 0; i < 10; i++) { const c = INK[art[j][i]]; if (!c) continue; g.fillStyle = shade ? 'rgba(43,58,85,.2)' : c;
    const a = Math.round(x0 + i * p), b = Math.round(y0 + j * p); g.fillRect(a, b, Math.round(x0 + (i + 1) * p) - a, Math.round(y0 + (j + 1) * p) - b); }
}
/** One note of the song, drifting up off the grass. Fuller colour the deeper the groove. */
export function drawNote(g, x, y, p, level, a) {
  g.globalAlpha = a; const c = [PAL.vintageCream, PAL.vintageCream, PAL.brassYellow, '#ffd873'][level], put = (dx, dy, w, h, col) => { g.fillStyle = col; g.fillRect(Math.round(x + dx * p), Math.round(y + dy * p), Math.round(w * p), Math.round(h * p)); };
  for (const [o, col] of [[1, PAL.fadedNavy], [0, c]]) { put(-2 - o * 0.6, 1 - o * 0.6, 3 + o * 1.2, 2 + o * 1.2, col); put(0 - o * 0.6, -4 - o * 0.6, 1 + o * 1.2, 6 + o * 1.2, col); put(1 - o * 0.6, -4 - o * 0.6, 2 + o * 1.2, 2 + o * 1.2, col); }
  g.globalAlpha = 1;
}

/** Biscuit's day: off to a find still hidden, to sit by it; else at your heels; else by the gate, waiting for somebody. */
export class Dog {
  constructor() { this.x = -160; this.y = 132; this.px = this.x; this.py = this.y; this.step = 0; this.flip = false; this.moving = false; this.petT = 0; this.nose = false; }
  tick(dt, sim) {
    const hid = sim.mode === 'day' ? (sim.spots || []).filter((s) => !s.got && !sim.spotShown(s)) : [], d = sim.drive && sim.drive.phase === 'drive' ? sim.drive.boss : null; let to, near = 7; this.nose = false;
    if (hid.length) { hid.sort((a, b) => Math.hypot(a.x - this.x, a.y - this.y) - Math.hypot(b.x - this.x, b.y - this.y)); to = [hid[0].x + 9, hid[0].y - 2]; near = 2; }
    else if (d) { to = [d.x - d.heading[0] * 30 + 6, d.y - d.heading[1] * 30]; near = 12; } else if (sim.mode === 'day' && !sim.drive) { const m = sim.me; to = [m.x + Math.cos(m.h + 2.3) * 11, m.y + Math.sin(m.h + 2.3) * 11]; near = 8; } else to = sim.mode === 'gameday' || sim.mode === 'summary' ? [-84, 28] : [-158, 134];
    if (this.petT > 0) this.petT -= dt; const dx = to[0] - this.x, dy = to[1] - this.y, L = Math.hypot(dx, dy); this.moving = L > near && this.petT <= 0;
    if (this.moving) { const v = Math.min(L, clamp(L * 1.5, 14, 74) * dt); this.x += dx / L * v; this.y += dy / L * v; this.step += v; if (Math.abs(dx) > 2) this.flip = dx < 0; } else if (hid.length) { this.nose = true; this.flip = true; }
  }
}

/** The nearest patch still to do once an area is nearly there, so nobody hunts for the last tuft. Null when there is none. */
export function leftover(sim) {
  const d = sim.drive, c = sim.cond, S = sim.surface; if (!d || !d.driving || !c) return null; const list = d.tool ? [d.area] : ['outfield', 'foul'];
  const area = list.find((a) => (d.tool ? d.progress >= 0.72 : c.areas[a] >= 0.84) && c.areas[a] < 0.97); if (!area) return null; const id = AREAS[area].id, chalk = area === 'lines', grass = id <= 3, { rough, scuff } = S, un = (q) => (chalk ? S.chalkM[q] && S.chalk[q] < 200 : S.area[q] === id && (grass ? rough[q] > 60 : scuff[q] > 40));
  let best = null, bd = 1e9; const n = chalk ? 3 : 6; for (let j = 2; j < GH - 6; j += n) for (let i = 2; i < GW - 6; i += n) { const q = j * GW + i; if (!un(q) || (!chalk && !(un(q + 3) && un(q + 3 * GW)))) continue; const x = wx(i), y = wy(j), L = Math.hypot(x - d.x, y - d.y); if (L < bd) { bd = L; best = [x, y]; } }
  return best;
}
