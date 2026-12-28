// The field surface: grids of state (how shaggy the grass is, which way it was cut, how scuffed the dirt is,
// how much chalk is down). Tools change the grids only where they touch and mark what they changed, so the 3D ground
// (src/view/ground.js) sends only those texels to the graphics card. `picture` paints the field flat, for the postcard.
// Nothing here knows about workers or the DOM.

import { BOUNDS, RES, GW, GH, RG, region, areaIdOf, chalkPaths, CHALK_HALF, MOUND, BASE, FIELDERS, AREAS } from './geometry.js';
import { PAL, LAY, WEAR, FIELD } from './config.js';

const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
export function hash2(x, y, s = 0) { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 2246822519)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
export function vnoise(x, y, s = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash2(xi, yi, s), b = hash2(xi + 1, yi, s), c = hash2(xi, yi + 1, s), d = hash2(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

const C = {
  light: hex(PAL.freshCut), dark: hex(PAL.cutDark), olive: hex(PAL.mutedOlive), shadow: hex(PAL.shadowGreen), dry: hex(PAL.dryGrass), sun: hex(PAL.sunlit),
  clay: hex(PAL.terracotta), groom: hex(PAL.groomedEarth), deep: hex(PAL.richClay), scuff: hex(PAL.scuffDark), track: hex(PAL.dustyCinnamon), chalk: hex(PAL.chalkWhite),
};

const [LX, LY] = LAY.LIGHT_DIR;
/** The end of a lane direction whose blades read light (laid toward the light), and the end that reads dark. */
export const lightOf = (d) => (d[0] * LX + d[1] * LY >= 0 ? [d[0], d[1]] : [-d[0], -d[1]]);
export const darkOf = (d) => { const l = lightOf(d); return [-l[0], -l[1]]; };
/** Tone of cut grass, 0 dark .. 1 light (a rolled stripe goes a little past both), from its lay vector (|lay| <= 127). */
export const toneOf = (lx, ly) => 0.5 + ((lx * LX + ly * LY) / 127) * LAY.CONTRAST;
/** Pass serials: the crew's are below HAND, the player's at or above it, so the field knows who cut what today. */
export const HAND = 32768;
const AXES = { 1: [0, 1], 2: [1, 0], 3: [Math.SQRT1_2, Math.SQRT1_2], 4: [-Math.SQRT1_2, Math.SQRT1_2] };
export const gx = (x) => Math.floor((x - BOUNDS.x0) * RES);
export const gy = (y) => Math.floor((BOUNDS.y1 - y) * RES);
export const wx = (i) => BOUNDS.x0 + (i + 0.5) / RES;
export const wy = (j) => BOUNDS.y1 - (j + 0.5) / RES;

export class Surface {
  /** @param {(w:number,h:number)=>any} makeCanvas returns a canvas (DOM or a stub in tests) */
  constructor(makeCanvas) {
    const N = GW * GH; this.parch = 0;
    this.rg = new Uint8Array(N); this.area = new Uint8Array(N);
    this.n = new Uint8Array(N); this.lf = new Uint8Array(N); this.mf = new Uint8Array(N); this.lip = new Int8Array(N); this.ring = new Uint8Array(N); this.chalkM = new Uint8Array(N);
    this.rough = new Uint8Array(N);   // grass: 0 fresh cut .. 255 shaggy
    this.dir = new Uint8Array(N);     // grass: 0 never cut, 1 cut (blade streaks follow the lay), 5 cut in arcs
    this.bf = new Uint8Array(N);      // grass: blade clumps, the texture of long grass
    this.lx = new Int8Array(N); this.ly = new Int8Array(N);   // grass: which way the blades lie, and how hard (|lay| 0..127)
    this.stamp = new Uint16Array(N);  // grass: the pass that last cut it today (0 none, >= HAND the player)
    this.bx = new Int8Array(N); this.by = new Int8Array(N);   // grass: the lay before the current pass, so a pass blends once however often it touches a texel
    this.scuff = new Uint8Array(N);   // dirt: 0 groomed .. 255 torn up
    this.chalk = new Uint8Array(N);   // chalk: 0 none .. 255 fresh
    this.dirty = null; this.makeCanvas = makeCanvas || null;
    this._static();
  }

  _static() {
    const { rg, area, n, lf, mf, lip, ring } = this;
    for (let j = 0; j < GH; j++) { const y = wy(j); for (let i = 0; i < GW; i++) {
      const x = wx(i), k = j * GW + i, r = region(x, y); rg[k] = r; area[k] = areaIdOf(r);
      n[k] = hash2(i, j) * 255; lf[k] = vnoise(x / 38, y / 38, 7) * 255; mf[k] = vnoise(x / 6.5, y / 6.5, 3) * 255; if (r && r <= RG.FOUL) this.bf[k] = (vnoise(x / 1.4, y / 2.1, 5) * 0.75 + vnoise(x / 0.6, y / 0.9, 6) * 0.25) * 255;
      if (r === RG.SKIN) ring[k] = Math.floor(Math.hypot(x - MOUND[0], y - MOUND[1]) / 2.4) & 1;
      else if (r === RG.MOUND) ring[k] = Math.floor(Math.hypot(x - MOUND[0], y - MOUND[1]) / 1.8) & 1;
      else if (r === RG.PLATE) ring[k] = Math.floor(Math.hypot(x, y) / 1.8) & 1;
      else if (r === RG.TRACK) ring[k] = 0;
    } }
    const dirt = (r) => r >= RG.SKIN, grass = (r) => r >= RG.OUTFIELD && r <= RG.FOUL;
    for (let j = 1; j < GH - 2; j++) for (let i = 0; i < GW; i++) {       // a soft lip where turf meets dirt
      const k = j * GW + i, r = rg[k], below = rg[k + GW], below2 = rg[k + 2 * GW], above = rg[k - GW];
      if (grass(r) && (dirt(below) || dirt(below2))) lip[k] = -16; else if (dirt(r) && grass(above)) lip[k] = -12; else if (r && !below) lip[k] = -10;
    }
    for (const p of chalkPaths()) for (let s = 0; s < p.pts.length - 1; s++) this._stamp(p.pts[s], p.pts[s + 1], CHALK_HALF, (k) => { if (rg[k]) this.chalkM[k] = 1; });
  }

  _stamp(a, b, hw, fn) {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]), steps = Math.max(1, Math.ceil(len * RES)), R = Math.ceil(hw * RES);
    for (let s = 0; s <= steps; s++) { const x = a[0] + (b[0] - a[0]) * s / steps, y = a[1] + (b[1] - a[1]) * s / steps, ci = gx(x), cj = gy(y);
      for (let dj = -R; dj <= R; dj++) for (let di = -R; di <= R; di++) { const i = ci + di, j = cj + dj; if (i < 0 || j < 0 || i >= GW || j >= GH) continue; if (Math.hypot(wx(i) - x, wy(j) - y) <= hw) fn(j * GW + i); } }
  }

  _mark(i0, j0, i1, j1) {
    i0 = Math.max(0, i0 - 2); j0 -= 2; i1 += 2; j1 += 2;   // neighbours too: the cut edge is drawn across them
    i0 = Math.max(0, i0); j0 = Math.max(0, j0); i1 = Math.min(GW - 1, i1); j1 = Math.min(GH - 1, j1); if (i1 < i0 || j1 < j0) return;
    // separate regions for separate workers: merge only rectangles that touch, so three tools far apart never repaint the field between them
    const list = this.dirty || (this.dirty = []);
    for (const d of list) if (i0 <= d[2] + 8 && i1 >= d[0] - 8 && j0 <= d[3] + 8 && j1 >= d[1] - 8) { if (i0 < d[0]) d[0] = i0; if (j0 < d[1]) d[1] = j0; if (i1 > d[2]) d[2] = i1; if (j1 > d[3]) d[3] = j1; return; }
    if (list.length >= 6) { const d = list[0]; d[0] = Math.min(d[0], i0); d[1] = Math.min(d[1], j0); d[2] = Math.max(d[2], i1); d[3] = Math.max(d[3], j1); return; }
    list.push([i0, j0, i1, j1]);
  }

  // ---- tools -------------------------------------------------------------------------------------------

  /**
   * Lay the blades of one texel: a new pass blends with what an earlier pass today left (a crossing pass makes a
   * checkerboard), once, however many times the pass touches it. Grass that has grown back forgets yesterday.
   */
  _lay(q, vx, vy, mag, serial, blend = true) {
    if (this.stamp[q] !== serial) { const keep = blend && this.rough[q] < 40 && this.stamp[q] !== 0; this.bx[q] = keep ? this.lx[q] : 0; this.by[q] = keep ? this.ly[q] : 0; this.stamp[q] = serial; }
    let x = vx + (this.bx[q] / 127) * LAY.KEEP, y = vy + (this.by[q] / 127) * LAY.KEEP; const m = Math.hypot(x, y) || 1; x /= m; y /= m;
    this.lx[q] = Math.round(x * mag * 127); this.ly[q] = Math.round(y * mag * 127);
  }
  _box(xs, ys, pad = 1) { return [Math.max(0, gx(Math.min(...xs)) - pad), Math.max(0, gy(Math.max(...ys)) - pad), Math.min(GW - 1, gx(Math.max(...xs)) + pad), Math.min(GH - 1, gy(Math.min(...ys)) + pad)]; }

  /** The crew cuts one mower pass: texels of `areaId` inside lane k (width W, lane direction dir) between v0 and v1 along it. */
  cutLane(areaId, dir, W, k, v0, v1, pass, serial = 1, flip = false, only = false) {
    if (v1 < v0) { const t = v0; v0 = v1; v1 = t; }
    const dx = dir[0], dy = dir[1], px = -dy, py = dx, u0 = k * W, u1 = u0 + W, { area, rough } = this;
    // the crew mows by the book: alternate lanes lie light and dark whichever way the machine happened to go
    // (flipped to match your lanes when finishing an outfield you started; `only` leaves grass already cut today alone)
    const lane = (pass === 4 || (k & 1) ? 1 : 0) ^ (flip ? 1 : 0) ? lightOf(dir) : darkOf(dir);
    const [i0, j0, i1, j1] = this._box([u0 * px + v0 * dx, u1 * px + v0 * dx, u0 * px + v1 * dx, u1 * px + v1 * dx], [u0 * py + v0 * dy, u1 * py + v0 * dy, u0 * py + v1 * dy, u1 * py + v1 * dy]);
    let cut = 0;
    for (let j = j0; j <= j1; j++) { const y = wy(j); for (let i = i0; i <= i1; i++) { const q = j * GW + i; if (area[q] !== areaId) continue; const x = wx(i), u = x * px + y * py, v = x * dx + y * dy;
      if (u < u0 || u >= u1 || v < v0 || v > v1 || (only && rough[q] < 40 && this.stamp[q] !== serial)) continue; this._lay(q, lane[0], lane[1], LAY.CREW, serial); rough[q] = 0; this.dir[q] = 1; cut++; } }
    if (cut) this._mark(i0, j0, i1, j1);
    return cut;
  }
  /** The design pass: mow back over lane k the other way where the mask is painted, laying the blades dark there. */
  invertLane(areaId, dir, W, k, v0, v1, mask, serial = 1) {
    if (v1 < v0) { const t = v0; v0 = v1; v1 = t; }
    const dx = dir[0], dy = dir[1], px = -dy, py = dx, u0 = k * W, u1 = u0 + W, { area, rough } = this, dk = darkOf(dir);
    const [i0, j0, i1, j1] = this._box([u0 * px + v0 * dx, u1 * px + v0 * dx, u0 * px + v1 * dx, u1 * px + v1 * dx], [u0 * py + v0 * dy, u1 * py + v0 * dy, u0 * py + v1 * dy, u1 * py + v1 * dy]); let cut = 0;
    for (let j = j0; j <= j1; j++) { const y = wy(j); for (let i = i0; i <= i1; i++) { const q = j * GW + i; if (area[q] !== areaId) continue; const x = wx(i), u = x * px + y * py, v = x * dx + y * dy;
      if (u < u0 || u >= u1 || v < v0 || v > v1 || !mask(x, y)) continue; this._lay(q, dk[0], dk[1], LAY.CREW, serial); rough[q] = 0; this.dir[q] = 1; cut++; } }
    if (cut) this._mark(i0, j0, i1, j1); return cut;
  }
  /** Cut part of an arc lane: texels at distance [kW, (k+1)W) from home plate between angles a0 and a1 (radians from the centre-field line). */
  cutArc(areaId, W, k, a0, a1, serial = 1, flip = false, only = false) {
    if (a1 < a0) { const t = a0; a0 = a1; a1 = t; }
    const r0 = k * W, r1 = r0 + W, { area, rough, dir } = this, xs = [], ys = [], sg = (k & 1 ? 1 : -1) * (flip ? -1 : 1);
    for (const r of [r0, r1]) for (const a of [a0, a1, (a0 + a1) / 2]) { xs.push(Math.sin(a) * r); ys.push(Math.cos(a) * r); }
    const [i0, j0, i1, j1] = this._box(xs, ys, 2); let cut = 0;
    for (let j = j0; j <= j1; j++) { const y = wy(j); for (let i = i0; i <= i1; i++) { const q = j * GW + i; if (area[q] !== areaId) continue; const x = wx(i), r = Math.hypot(x, y);
      if (r < r0 || r >= r1 || (only && rough[q] < 40 && this.stamp[q] !== serial)) continue; const a = Math.atan2(x, y); if (a < a0 || a > a1) continue; this._lay(q, sg * LX, sg * LY, LAY.CREW, serial); rough[q] = 0; dir[q] = 5; cut++; } }
    if (cut) this._mark(i0, j0, i1, j1); return cut;
  }
  /**
   * The player's mower: cut the strip under a deck of half-width `half` centred on (cx, cy), from a0 to a1 along the
   * heading (ux, uy). Blades lie the way it is travelling. `ok(q, x, y)` says whether the blades are down there.
   * Returns how many texels were cut and how many of those were long grass (the sound of the blade working). `lay`, when
   * given, is the way the blades are laid instead, whichever way the mower goes: a direction, or one for each point (x, y)
   * (a drawing's guide: its squares dark, toward home plate, and the ground round them light). A lay for each point is
   * laid as it is, not blended with the cut before it, so going back over a drawing never smudges it.
   */
  cutStrip(cx, cy, ux, uy, a0, a1, half, mag, serial, ok, lay = null) {
    const px = -uy, py = ux, { rough } = this, xs = [], ys = [];
    for (const a of [a0, a1]) for (const s of [-half, half]) { xs.push(cx + ux * a + px * s); ys.push(cy + uy * a + py * s); }
    const [i0, j0, i1, j1] = this._box(xs, ys); let cut = 0, fresh = 0;
    for (let j = j0; j <= j1; j++) { const y = wy(j); for (let i = i0; i <= i1; i++) { const q = j * GW + i, x = wx(i), rx = x - cx, ry = y - cy, a = rx * ux + ry * uy, s = rx * px + ry * py;
      if (a < a0 || a > a1 || s < -half || s > half || !ok(q, x, y)) continue; if (rough[q] > 60) fresh++; const L = typeof lay === 'function' ? lay(x, y) : lay; this._lay(q, L ? L[0] : ux, L ? L[1] : uy, mag, serial, typeof lay !== 'function'); rough[q] = 0; this.dir[q] = 1; cut++; } }
    if (cut) this._mark(i0, j0, i1, j1); return { cut, fresh };
  }
  /** Roll a finished stripe in: every texel the pass laid gets the deeper lay of a true stripe. */
  roll(serial, x0, y0, x1, y1, mag) {
    const [i0, j0, i1, j1] = this._box([x0, x1], [y0, y1], 2), { stamp, lx, ly } = this; let n = 0;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const q = j * GW + i; if (stamp[q] !== serial) continue; const m = Math.hypot(lx[q], ly[q]) || 1; lx[q] = Math.round(lx[q] / m * mag * 127); ly[q] = Math.round(ly[q] / m * mag * 127); n++; }
    if (n) this._mark(i0, j0, i1, j1); return n;
  }
  /** How long the grass is at a point (0 cut .. 255), and how light it lies (0 dark .. 1 light). Off the grass: 0 and 0.5. */
  roughAt(x, y) { const i = gx(x), j = gy(y); if (i < 0 || j < 0 || i >= GW || j >= GH) return 0; const q = j * GW + i; return this.area[q] >= 1 && this.area[q] <= 3 ? this.rough[q] : 0; }
  toneAt(x, y) { const i = gx(x), j = gy(y); if (i < 0 || j < 0 || i >= GW || j >= GH) return 0.5; const q = j * GW + i; return toneOf(this.lx[q], this.ly[q]); }
  /** How scuffed the dirt is at a point (0 worked smooth, 255 torn up). */
  scuffAt(x, y) { const i = gx(x), j = gy(y); return i < 0 || j < 0 || i >= GW || j >= GH ? 0 : this.scuff[j * GW + i]; }
  /** Of the grass cut in an area today, the share you cut. */
  todayShare(areaId) { const { area, stamp } = this; let n = 0, h = 0; for (let q = 0; q < area.length; q += 3) if (area[q] === areaId && stamp[q]) { n++; if (stamp[q] >= HAND) h++; } return n ? h / n : 0; }
  /**
   * Whether your hand-cut lanes lie light and dark the other way round from the crew's book (lane k light when k is odd),
   * so a groundskeeper finishing them can match. `dir` is the lanes' direction; null means fan arcs round home plate.
   */
  handFlip(areaId, dir, W) {
    const { area, stamp, lx, ly } = this; let same = 0, other = 0;
    for (let q = 0; q < area.length; q += 7) { if (area[q] !== areaId || stamp[q] < HAND || Math.hypot(lx[q], ly[q]) < 30) continue; const x = wx(q % GW), y = wy((q / GW) | 0);
      const u = dir ? x * -dir[1] + y * dir[0] : Math.hypot(x, y), k = Math.floor(u / W), light = toneOf(lx[q], ly[q]) > 0.5; if (((k & 1) === 1) === light) same++; else other++; }
    return other > same;
  }
  /** Share of an area's grass last cut by the player today. */
  /** Share of an area still long enough to want a mower. */
  longShare(areaId) { const { area, rough } = this; let n = 0, l = 0; for (let q = 0; q < area.length; q += 13) if (area[q] === areaId) { n++; if (rough[q] > 60) l++; } return n ? l / n : 0; }
  handShare(areaId) { const { area, stamp } = this; let n = 0, h = 0; for (let q = 0; q < area.length; q += 3) if (area[q] === areaId) { n++; if (stamp[q] >= HAND) h++; } return n ? h / n : 0; }

  groom(areaId, x, y, r) {
    const R = Math.ceil(r * RES), ci = gx(x), cj = gy(y), { area, scuff } = this; let hit = 0;
    for (let dj = -R; dj <= R; dj++) for (let di = -R; di <= R; di++) { const i = ci + di, j = cj + dj; if (i < 0 || j < 0 || i >= GW || j >= GH) continue; const q = j * GW + i;
      if (area[q] !== areaId || !scuff[q]) continue; if (di * di + dj * dj > R * R) continue; scuff[q] = 0; hit++; }
    if (hit) this._mark(ci - R, cj - R, ci + R, cj + R); return hit;
  }
  chalkAt(x, y, r) {
    const R = Math.ceil(r * RES), ci = gx(x), cj = gy(y), { chalkM, chalk } = this; let hit = 0;
    for (let dj = -R; dj <= R; dj++) for (let di = -R; di <= R; di++) { const i = ci + di, j = cj + dj; if (i < 0 || j < 0 || i >= GW || j >= GH) continue; const q = j * GW + i;
      if (!chalkM[q] || chalk[q] === 255 || di * di + dj * dj > R * R) continue; chalk[q] = 255; hit++; }
    if (hit) this._mark(ci - R, cj - R, ci + R, cj + R); return hit;
  }
  /** The tidy-up at the end of a job: what the route missed by a sliver is finished by hand over a second or so. */
  finishSweep(job, amount) {
    const { area, rough, scuff, chalk, chalkM } = this, id = job.areaId, a = Math.max(1, Math.round(amount * 255)); let left = 0;
    for (let q = 0; q < area.length; q++) {
      if (job.type === 'chalk') { if (chalkM[q] && chalk[q] < 255) { chalk[q] = Math.min(255, chalk[q] + a); if (chalk[q] < 255) left++; } continue; }
      if (area[q] !== id) continue;
      if (job.type === 'mow') { if (rough[q]) { if (job.layAt) { const i = q % GW, j = (q / GW) | 0, v = job.layAt(wx(i), wy(j)); this.lx[q] = Math.round(v[0] * LAY.CREW * 127); this.ly[q] = Math.round(v[1] * LAY.CREW * 127); this.stamp[q] = job.serial || 1; if (!this.dir[q]) this.dir[q] = 1; } rough[q] = Math.max(0, rough[q] - a); if (rough[q]) left++; } }
      else if (scuff[q]) { scuff[q] = Math.max(0, scuff[q] - a); if (scuff[q]) left++; }
    }
    this._mark(0, 0, GW - 1, GH - 1); return left;
  }
  finishAll() { this.rough.fill(0); this.scuff.fill(0); for (let q = 0; q < this.chalk.length; q++) this.chalk[q] = this.chalkM[q] ? 255 : 0; this._mark(0, 0, GW - 1, GH - 1); }

  // ---- condition ---------------------------------------------------------------------------------------

  /**
   * Condition 0..1 of every work area and of grass, dirt, lines and the whole field. Sampled every other texel. `weights`
   * (tonight's card) scales what a part counts for in the field score; grass, dirt and lines are always the plain mix.
   */
  stats(weights = null) {
    const sum = new Float64Array(8), cnt = new Float64Array(8), { area, rough, scuff, chalk, chalkM } = this;
    for (let j = 0; j < GH; j += 2) for (let i = (j >> 1) & 1; i < GW; i += 2) { const q = j * GW + i, a = area[q];
      if (chalkM[q]) { sum[6] += chalk[q]; cnt[6]++; }
      if (!a) continue; cnt[a]++; sum[a] += a <= 3 ? 255 - rough[q] : 255 - scuff[q]; }
    const c = (a) => (cnt[a] ? sum[a] / cnt[a] / 255 : 1), areas = {}; for (const k in AREAS) areas[k] = c(AREAS[k].id);
    const grass = FIELD.outfield * areas.outfield + FIELD.infield * areas.infield + FIELD.foul * areas.foul, dirt = FIELD.skin * areas.skin + FIELD.mound * areas.mound, lines = c(6);
    let field = FIELD.GRASS * grass + FIELD.DIRT * dirt + FIELD.LINES * lines;
    if (weights) { let s = 0, n = 0; const part = (k, w, v) => { const m = w * (weights[k] ?? 1); s += m * v; n += m; };
      for (const k of ['outfield', 'infield', 'foul']) part(k, FIELD.GRASS * FIELD[k], areas[k]); for (const k of ['skin', 'mound']) part(k, FIELD.DIRT * FIELD[k], areas[k]); part('lines', FIELD.LINES, lines); field = s / n; }
    return { areas, grass, dirt, lines, field };
  }

  // ---- wear --------------------------------------------------------------------------------------------

  /** A field nobody has tended: old faded stripes, scuffed dirt, ghost lines. */
  initWorn(seed) {
    const { area, rough, scuff, chalk, chalkM, lf, mf } = this, up = lightOf([0, 1]), m = LAY.CREW * LAY.NIGHT_FADE * 127;
    for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) { const q = j * GW + i, a = area[q]; if (chalkM[q]) chalk[q] = 46 + hash2(i, j, seed) * 60;
      if (!a) continue; if (a <= 3) { rough[q] = 172 + lf[q] * 0.3; const sg = Math.floor((wx(i) + 1000) / 24) & 1 ? 1 : -1; this.lx[q] = Math.round(up[0] * m * sg); this.ly[q] = Math.round(up[1] * m * sg); this.dir[q] = 1; } else scuff[q] = 185 + mf[q] * 0.27; }
    this._spots(seed, 1); this._mark(0, 0, GW - 1, GH - 1);
  }
  /**
   * The morning after a game: growth everywhere, wear where people stood and ran, faded chalk. Never a reset. `night`
   * (season.nightWear) says how hard the game and the weather were on each part: skin, mound, the fielders' patches, chalk.
   */
  wear(seed, day, rain = false, growth = 1, night = null) {
    const { area, rough, scuff, chalk, chalkM, mf, lx, ly } = this, s = seed + day * 101, f = night || { skin: 1, mound: 1, spots: 1, chalk: 1, grow: 1 }; this.stamp.fill(0);
    for (let j = 0; j < GH; j++) { const y = wy(j); for (let i = 0; i < GW; i++) { const q = j * GW + i, a = area[q];
      if (chalkM[q]) { const x = wx(i); chalk[q] = chalk[q] * Math.min(0.95, f.chalk * (Math.hypot(x, y) < 22 ? WEAR.CHALK_KEEP_PLATE : WEAR.CHALK_KEEP + WEAR.CHALK_KEEP_VAR * vnoise(x / 20, y / 20, s))); }
      if (!a) continue; const x = wx(i);
      if (a <= 3) { rough[q] = Math.min(255, rough[q] + (WEAR.GROW + vnoise(x / 30, y / 30, s) * WEAR.GROW_VAR) * growth * f.grow); lx[q] = Math.round(lx[q] * LAY.NIGHT_FADE); ly[q] = Math.round(ly[q] * LAY.NIGHT_FADE); }
      else { const lane = Math.abs(Math.abs(x) - y) * 0.7071 < 4 && y < BASE + 6 ? WEAR.SCUFF_LANE : 0; scuff[q] = Math.min(255, scuff[q] + (WEAR.SCUFF + mf[q] * WEAR.SCUFF_MF + vnoise(x / 9, y / 9, s) * WEAR.SCUFF_VAR + lane) * (a === 4 ? f.skin : f.mound) + (rain ? WEAR.SCUFF_RAIN : 0)); } } }
    this._spots(s, 0.8 * f.spots); if (growth < 1) this._patches(s, 1); else if (f.blowout) this._patches(s, 0.7); this._mark(0, 0, GW - 1, GH - 1);
  }
  /**
   * Worn patches in the outfield where the fielders stand and the gaps they run to, big enough to want a mower:
   * a cool night's only real work (and a doubleheader's first game leaves smaller ones). `k` scales their size.
   */
  _patches(seed, k) {
    const { area, rough } = this, pts = [FIELDERS.LF, FIELDERS.CF, FIELDERS.RF, [-82, 300], [82, 300]];
    pts.forEach((p, n) => { const cx = p[0] + (hash2(n, 5, seed) - 0.5) * 24, cy = p[1] + (hash2(n, 6, seed) - 0.5) * 24, R = (21 + hash2(n, 7, seed) * 10) * k, Rt = Math.ceil(R * RES), ci = gx(cx), cj = gy(cy);
      for (let dj = -Rt; dj <= Rt; dj++) for (let di = -Rt; di <= Rt; di++) { const i = ci + di, j = cj + dj; if (i < 0 || j < 0 || i >= GW || j >= GH) continue; const q = j * GW + i; if (area[q] !== AREAS.outfield.id) continue;
        const d = Math.hypot(di, dj) / Rt + (vnoise(i / 14, j / 14, seed + n) - 0.5) * 0.35; if (d < 1) rough[q] = Math.max(rough[q], Math.min(255, (1 - d * d * d) * 230)); } });
  }
  /** A game's worth of wear in an afternoon (a doubleheader): the fielders' patches, cleat marks on the dirt, chalk scuffed at the plate. */
  gameWear(seed, day) {
    const { area, scuff, chalk, chalkM, mf } = this, s = seed + day * 131 + 7, G = WEAR.GAME;
    for (let j = 0; j < GH; j++) { const y = wy(j); for (let i = 0; i < GW; i++) { const q = j * GW + i, a = area[q], x = wx(i);
      if (chalkM[q] && Math.hypot(x, y) < 30) chalk[q] *= G.PLATE_CHALK;
      if (a >= 4) { const lane = Math.abs(Math.abs(x) - y) * 0.7071 < 4 && y < BASE + 6 ? G.LANE : 0; scuff[q] = Math.min(255, scuff[q] + G.SCUFF + mf[q] * G.SCUFF_MF + vnoise(x / 9, y / 9, s) * G.SCUFF_VAR + lane); } } }
    if (G.SPOTS) this._spots(s, G.SPOTS); this._patches(s, G.PATCHES); this._mark(0, 0, GW - 1, GH - 1);
  }
  _spots(seed, k) {                                                       // worn patches where fielders stand
    const pts = Object.values(FIELDERS).concat([[-BASE + 6, BASE + 8], [BASE - 6, BASE + 8]]), { area, rough } = this;
    pts.forEach((p, n) => { const cx = p[0] + (hash2(n, 1, seed) - 0.5) * 18, cy = p[1] + (hash2(n, 2, seed) - 0.5) * 18, R = 13 + hash2(n, 3, seed) * 9, Rt = Math.ceil(R * RES), ci = gx(cx), cj = gy(cy);
      for (let dj = -Rt; dj <= Rt; dj++) for (let di = -Rt; di <= Rt; di++) { const i = ci + di, j = cj + dj; if (i < 0 || j < 0 || i >= GW || j >= GH) continue; const q = j * GW + i; if (!area[q] || area[q] > 3) continue;
        const f = 1 - Math.hypot(di, dj) / Rt; if (f > 0) rough[q] = Math.min(255, rough[q] + f * f * 150 * k * (0.6 + hash2(i >> 2, j >> 2, seed) * 0.6)); } });
  }

  // ---- shader ------------------------------------------------------------------------------------------

  /** The rectangles of texels that changed since the last time you asked, or null: what the park's ground has to redraw. */
  take() { const d = this.dirty; this.dirty = null; return d; }
  /** The whole field painted flat, seen straight down, as a canvas: for the postcard. Drawn when asked for. */
  picture() {
    if (!this.makeCanvas) return null; if (!this.canvas) { this.canvas = this.makeCanvas(GW, GH); this.ctx = this.canvas.getContext('2d'); this.img = this.ctx.createImageData(GW, GH); }
    this._shade([0, 0, GW - 1, GH - 1]); return this.canvas;
  }
  _shade(d) {
    const [i0, j0, i1, j1] = d, D = this.img.data, { rg, n, lf, mf, lip, ring, rough, lx, ly, scuff, chalk, chalkM, dir, bf } = this, isGrass = (k) => rg[k] >= RG.OUTFIELD && rg[k] <= RG.FOUL;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const q = j * GW + i, r = rg[q], o = q * 4; if (!r) { D[o + 3] = 0; continue; }
      const nn = n[q] / 255 - 0.5, l = lf[q] / 255 - 0.5, m = mf[q] / 255; let R, G, B;
      if (r <= RG.FOUL) {
        // cut grass is one of two greens, blended by which way the blades lie. A rolled stripe (laid full strength, as only a
        // true hand-cut stripe is) reaches past both: on into sunlit green on its light side, toward shadow green on its dark
        const ro = rough[q] / 255, lm = lx[q] * lx[q] + ly[q] * ly[q], rolled = lm > 14400, t0 = toneOf(lx[q], ly[q]), tn = rolled ? 0.5 + (t0 - 0.5) * LAY.ROLL_POP : Math.max(0, Math.min(1, t0));
        let cut;
        if (tn > 1) { const k = Math.min(LAY.ROLL_HI, (tn - 1) * 1.6); cut = [C.light[0] + (C.sun[0] - C.light[0]) * k, C.light[1] + (C.sun[1] - C.light[1]) * k, C.light[2] + (C.sun[2] - C.light[2]) * k]; }
        else if (tn < 0) { const k = Math.min(LAY.ROLL_LO, -tn * 0.8); cut = [C.dark[0] + (C.shadow[0] - C.dark[0]) * k, C.dark[1] + (C.shadow[1] - C.dark[1]) * k, C.dark[2] + (C.shadow[2] - C.dark[2]) * k]; }
        else cut = [C.dark[0] + (C.light[0] - C.dark[0]) * tn, C.dark[1] + (C.light[1] - C.dark[1]) * tn, C.dark[2] + (C.light[2] - C.dark[2]) * tn];
        // a heat wave with no water: the grass browns toward dry
        if (this.parch) { const k = this.parch * (0.5 - 0.25 * ro); cut[0] += (C.dry[0] - cut[0]) * k; cut[1] += (C.dry[1] - cut[1]) * k; cut[2] += (C.dry[2] - cut[2]) * k; }
        const w = Math.min(1, ro * 1.3);              // how long it is, as you see it: linear, so 30% grown looks 30% grown
        const dry = ro > 0.86 ? (ro - 0.86) * 3 : 0, b = bf[q] / 255 - 0.5, deep = 0.5 - l * 1.2 + b * 0.5;
        // long grass: a lush, clumpy green that deepens in the hollows; dries a little only when it is very long
        const sr = C.olive[0] + (C.shadow[0] - C.olive[0]) * deep + (C.dry[0] - C.olive[0]) * dry, sg = C.olive[1] + (C.shadow[1] - C.olive[1]) * deep + (C.dry[1] - C.olive[1]) * dry, sb = C.olive[2] + (C.shadow[2] - C.olive[2]) * deep + (C.dry[2] - C.olive[2]) * dry;
        const keep = 0.14 * w, gr = sr + (cut[0] - sr) * keep, gg = sg + (cut[1] - sg) * keep, gb = sb + (cut[2] - sb) * keep;        // old stripes ghost through
        R = cut[0] + (gr - cut[0]) * w; G = cut[1] + (gg - cut[1]) * w; B = cut[2] + (gb - cut[2]) * w;
        // cut grass: fine blade streaks laid the way the mower went
        let streak = 0; const ax = dir[q];
        if (ax && w < 0.95) { const x = wx(i), y = wy(j); let u, v;
          if (ax === 5) { u = Math.hypot(x, y); v = Math.atan2(x, y) * u; }
          else { let ex = lx[q], ey = ly[q]; const m = Math.hypot(ex, ey) || 1; ex /= m; ey /= m; if (ey < 0 || (ey === 0 && ex < 0)) { ex = -ex; ey = -ey; } if (m < 2) { ex = 0; ey = 1; } u = x * ey - y * ex; v = x * ex + y * ey; }
          const ui = Math.floor(u * 1.35); streak = ((hash2(ui, Math.floor(v / 9 + hash2(ui, 3, 4) * 3), 9) - 0.5) * 15 + (hash2(ui, 7, 2) - 0.5) * 7) * (rolled ? 0.55 : 1); }
        const tuft = w * (b * 40 + (m - 0.5) * 22 + nn * 5) + (1 - w) * (streak + nn * 4 + l * 9);
        R += tuft; G += tuft; B += tuft * 0.55;
        // the cut edge: long grass leans over fresh cut and shades it; its own tips catch the light
        if (q > GW && q < rg.length - GW) { const tall = (k) => isGrass(k) && rough[k] > 150, short = (k) => isGrass(k) && rough[k] < 70;
          if (ro < 0.27 && (tall(q - GW) || tall(q - 1) || tall(q + 1))) { R -= 20; G -= 18; B -= 12; }
          else if (ro > 0.59 && (short(q + GW) || short(q - 1) || short(q + 1))) { R += 9; G += 11; B += 4; } }
      } else if (r === RG.TRACK) { const s = nn * 16 + l * 16; R = C.track[0] + s; G = C.track[1] + s; B = C.track[2] + s; }
      else {
        const sc = scuff[q] / 255, rgm = ring[q] ? 0 : 0.2, fr = C.groom[0] + (C.clay[0] - C.groom[0]) * rgm, fg = C.groom[1] + (C.clay[1] - C.groom[1]) * rgm, fb = C.groom[2] + (C.clay[2] - C.groom[2]) * rgm;
        const blot = (m > 0.6 ? 0.55 : m < 0.3 ? -0.25 : 0) + (nn > 0.4 ? 0.7 : nn < -0.44 ? -0.5 : 0);            // scuffs, cleat marks, loose pale dirt
        const wr = C.deep[0] + (C.scuff[0] - C.deep[0]) * blot, wg = C.deep[1] + (C.scuff[1] - C.deep[1]) * blot, wb = C.deep[2] + (C.scuff[2] - C.deep[2]) * blot;
        R = fr + (wr - fr) * sc; G = fg + (wg - fg) * sc; B = fb + (wb - fb) * sc; const s = nn * (6 + sc * 14); R += s; G += s; B += s;
      }
      if (chalkM[q]) { const c = chalk[q] / 255, a = c > 0.6 ? c * (0.84 + (nn + 0.5) * 0.16) : c * (nn > 0 ? 1.25 : 0.45); R += (C.chalk[0] - R) * a; G += (C.chalk[1] - G) * a; B += (C.chalk[2] - B) * a; }
      const lp = lip[q]; D[o] = R + lp; D[o + 1] = G + lp; D[o + 2] = B + lp; D[o + 3] = 255;
    }
    this.ctx.putImageData(this.img, 0, 0, i0, j0, i1 - i0 + 1, j1 - j0 + 1);
  }

  // ---- persistence: 2 ft blocks, run-length encoded ---------------------------------------------------

  serialize() {
    const bw = GW >> 2, bh = GH >> 2, { area, chalkM, lx, ly } = this;
    // each 2 ft block is stored once, read from a texel of the kind being saved (so turf edges do not borrow dirt values)
    const pick = (i, j, ok) => { for (let dj = 0; dj < 4; dj++) for (let di = 0; di < 4; di++) { const q = ((j << 2) + dj) * GW + (i << 2) + di; if (ok(q)) return q; } return -1; };
    const pack = (ok, val) => { const bytes = []; let prev = -1, run = 0; for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) { const q = pick(i, j, ok), v = q < 0 ? 0 : val(q); if (v === prev && run < 255) run++; else { if (run) bytes.push(run, prev); prev = v; run = 1; } } bytes.push(run, prev);
      let str = ''; for (let k = 0; k < bytes.length; k += 4096) str += String.fromCharCode.apply(null, bytes.slice(k, k + 4096)); return btoa(str); };
    const grass = (q) => area[q] >= 1 && area[q] <= 3, mag = (q) => Math.hypot(lx[q], ly[q]) / 127;
    // lay: a direction in 255 steps (0 = none) and a strength in four levels, plus whether the player cut it today
    const ang = (q) => (mag(q) < 0.05 ? 0 : 1 + (Math.round(((Math.atan2(ly[q], lx[q]) / (2 * Math.PI)) + 1) * 254) % 254));
    const lvl = (q) => { const m = mag(q); return (m < 0.05 ? 0 : m < 0.7 ? 1 : m < 0.9 ? 2 : 3) | (this.stamp[q] >= HAND ? 4 : 0); };
    return { v: 2, a: pack(grass, (q) => this.dir[q]), g: pack(grass, (q) => this.rough[q] >> 3), l: pack(grass, ang), m: pack(grass, lvl), d: pack((q) => area[q] >= 4, (q) => this.scuff[q] >> 3), c: pack((q) => chalkM[q] === 1, (q) => this.chalk[q] >> 3) };
  }
  /** Reads this format, and the v1 format (a light/dark bit and a lane axis per block), which it turns into the same look. */
  deserialize(o) {
    const bw = GW >> 2, bh = GH >> 2, un = (s) => { const b = atob(s), out = new Uint8Array(bw * bh); let p = 0; for (let k = 0; k + 1 < b.length; k += 2) { const run = b.charCodeAt(k), v = b.charCodeAt(k + 1); out.fill(v, p, p + run); p += run; } if (p !== bw * bh) throw new Error('field data is the wrong size'); return out; };
    const v2 = o.v === 2 && typeof o.l === 'string' && typeof o.m === 'string';
    const g = un(o.g), d = un(o.d), c = un(o.c), ax = o.a ? un(o.a) : null, la = v2 ? un(o.l) : null, lm = v2 ? un(o.m) : null, up = (v) => (v >= 31 ? 255 : v << 3), MAG = [0, 0.62, LAY.CREW, LAY.ROLLED];
    this.stamp.fill(0);
    for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) { const q = j * GW + i, b = (j >> 2) * bw + (i >> 2), a = this.area[q];
      if (a && a <= 3) {
        let vx = 0, vy = 0, m = 0;
        if (v2) { this.rough[q] = up(g[b]); this.dir[q] = ax ? (ax[b] === 5 ? 5 : ax[b] ? 1 : 0) : 1; m = MAG[lm[b] & 3]; if (la[b]) { const th = ((la[b] - 1) / 254) * 2 * Math.PI; vx = Math.cos(th); vy = Math.sin(th); } if (lm[b] & 4) this.stamp[q] = HAND; }
        else { this.rough[q] = up(g[b] >> 1); const axis = ax ? Math.min(5, ax[b]) : this.rough[q] < 128 ? 1 : 0; this.dir[q] = axis === 5 ? 5 : axis ? 1 : 0; m = LAY.CREW;
          const light = g[b] & 1; if (axis === 5 || !axis) { vx = light ? LX : -LX; vy = light ? LY : -LY; } else { const e = light ? lightOf(AXES[axis]) : darkOf(AXES[axis]); vx = e[0]; vy = e[1]; } }
        this.lx[q] = Math.round(vx * m * 127); this.ly[q] = Math.round(vy * m * 127);
      } else if (a) this.scuff[q] = up(d[b]); if (this.chalkM[q]) this.chalk[q] = up(c[b]); }
    this._mark(0, 0, GW - 1, GH - 1);
  }
}
