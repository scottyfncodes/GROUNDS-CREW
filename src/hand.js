// Doing the hand jobs yourself: the drag mat, the rake, the reel mower and the chalker, under your thumb. The same shape as
// Drive (src/drive.js), which the page, the camera and the sheets already follow: a `boss` out on the field, a phase, a
// point to steer toward. On foot you go where you point; the tool does the rest, and when nearly all of it is done the
// last corners finish themselves. No DOM.

import { FEEL, LAY } from './config.js';
import { region, RG, NAV, AREAS, areaIdOf, chalkPaths } from './geometry.js';
import { walkable, slide } from './me.js';
import { HAND } from './surface.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
/**
 * Each tool: the job it does, how fast you go with it (ft/s), its reach, where you walk on, how close the camera rides, and
 * `full`, the texels a second that count as flat out (for the groove). About three times a groundskeeper's pace:
 * pitching in saves a day, but you can only be in one place.
 */
export const TOOLS = {
  mat: { key: 'drag:skin', speed: 37, r: 7, start: [-62, 96], zoom: 1.4, full: 1700, verb: 'Drag', name: 'drag mat' },
  rake: { key: 'rake:mound', speed: 17, r: 5, start: [-8, 48], zoom: 1.7, full: 520, verb: 'Rake', name: 'rake' },
  push: { key: 'mow:infield', speed: 36, r: 8, start: [-46, 62], zoom: 1.5, full: 1700, verb: 'Mow', name: 'reel mower' },
  chalker: { key: 'chalk:lines', speed: 44, r: 4.5, start: [-152, 146], zoom: 1.1, full: 320, verb: 'Chalk', name: 'chalker' },
};
export const TOOL_OF = Object.fromEntries(Object.entries(TOOLS).map(([k, t]) => [t.key, k]));
/** How much of what was there to do counts as done, how long the last sweep takes, and how fast you jog out and back. */
const DONE_AT = 0.88, SWEEP = 0.7, JOG = 80;
/** Your pace at a hand job against a groundskeeper's, for the day's plan. */
export const HAND_PACE = 3;

/** The chalk lines as short straight pieces, for the chalker to run along. */
const CHALK = chalkPaths().flatMap((p) => p.pts.slice(1).map((b, i) => { const a = p.pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]); return { a, L, d: [(b[0] - a[0]) / L, (b[1] - a[1]) / L] }; }));
function nearLine(x, y, reach) {
  let best = null, bd = reach; for (const s of CHALK) { const t = clamp((x - s.a[0]) * s.d[0] + (y - s.a[1]) * s.d[1], 0, s.L), px = s.a[0] + s.d[0] * t, py = s.a[1] + s.d[1] * t, d = Math.hypot(px - x, py - y); if (d < bd) { bd = d; best = { x: px, y: py, d: s.d }; } }
  return best;
}

export class HandTool {
  constructor(sim, slot, from = null) {
    const T = TOOLS[slot]; this.sim = sim; this.slot = slot; this.tool = T; this.key = T.key; this.phase = 'out'; this.guide = null; this.showGuide = false; this.stage = null;
    const [x, y] = from || NAV.gateOut; this.x = x; this.y = y; this.vx = 0; this.vy = 0; this.v = 0; this.h = 0.5; this.input = null; this.stopT = 0; this.load = 0; this.blades = false; this.sweepT = 0;
    this.path = (region(x, y) === RG.OUT ? (from ? [NAV.gateOut, NAV.gateIn] : [NAV.gateIn]) : []).concat([T.start]); this.pi = 0; this.mx = x; this.my = y; this.serial = 0; this.rate = 0; this.from = (sim.cond || sim.refresh()).areas[this.area]; this.lay = null;
    this.boss = { id: 'boss', name: 'You', x, y, px: x, py: y, heading: [1, 0], face: 1, step: 0, moving: true, equip: slot, state: 'DRIVING', cheer: 0, hop: 0, say: null, pose: 'stand', pace: 1, working: false };
  }
  get driving() { return this.phase === 'drive'; }
  get area() { return this.key.split(':')[1]; }
  /** How far along the job is since you took the tool, 0 to 1. */
  get progress() { return clamp((this.sim.cond.areas[this.area] - this.from) / Math.max(0.01, (1 - this.from) * DONE_AT), 0, 1); }
  /** How much work the tool is doing, for the groove (0 to 1.2). */
  get flow() { return clamp(this.rate / this.tool.full, 0, 1.2); }
  get radius() { return this.tool.r * (this.slot === 'mat' && this.sim.upgrades.mat ? FEEL.MAT_PRO_RADIUS / FEEL.MAT_RADIUS : 1); }
  steer(p) { this.input = p && Number.isFinite(p[0]) && Number.isFinite(p[1]) ? [p[0], p[1]] : null; }
  /** The stick: a direction on the ground, no longer than one, or null. */
  walk(v) { this.steer(v && Math.hypot(v[0], v[1]) > 0.08 ? [this.x + v[0] * 32, this.y + v[1] * 32] : null); }
  /** How fast you go here: at the work, the tool's own pace; anywhere else, carrying it at a jog. */
  _pace() {
    if (this.slot === 'chalker') return nearLine(this.x, this.y, 14) ? this.tool.speed : FEEL.CARRY_JOG; const id = AREAS[this.area].id;
    for (const [dx, dy] of [[0, 0], [9, 0], [-9, 0], [0, 9], [0, -9]]) if (areaIdOf(region(this.x + dx, this.y + dy)) === id) return this.tool.speed; return FEEL.CARRY_JOG;
  }
  /** Put the tool away: a jog back to where it lives. */
  park() { if (this.phase === 'home') return; this.phase = 'home'; this.input = null; this._homeward(); this.boss.working = false; this.blades = false; }

  _homeward() { this.path = (region(this.x, this.y) !== RG.OUT ? [NAV.gateIn, NAV.gateOut] : []).concat([NAV.park[this.slot]]); this.pi = 0; this.handsOff = 0; }
  /** On the way out or back, the stick has you: walk it anywhere you like, and let go to carry on by yourself. */
  _carry(dt) {
    const dx = this.input[0] - this.x, dy = this.input[1] - this.y, d = Math.hypot(dx, dy) || 1, s = FEEL.CARRY_JOG * clamp((d - 2) / 30, 0, 1), k = Math.min(1, dt * 9); this.vx += (dx / d * s - this.vx) * k; this.vy += (dy / d * s - this.vy) * k;
    const [nx, ny] = slide(this.x, this.y, this.vx * dt, this.vy * dt, (x, y) => walkable(x, y, this.sim.upgrades)); this._move(nx, ny, dt); this.led = true; this.handsOff = 0;
    if (this.phase === 'out' && region(this.x, this.y) !== RG.OUT) { this.phase = 'drive'; return; }
    if (this.phase === 'home' && Math.hypot(this.x - NAV.park[this.slot][0], this.y - NAV.park[this.slot][1]) < 9) this.done = true;
  }

  step(dt) {
    const b = this.boss; b.px = b.x; b.py = b.y; if (b.cheer > 0) b.cheer -= dt; b.moving = false; b.working = false; this.load = 0; this.blades = false;
    if (this.phase === 'out' || this.phase === 'home') {
      if (this.input) { this._carry(dt); return; } if (this.led && (this.handsOff = (this.handsOff || 0) + dt) < 1.2) { this.vx = this.vy = 0; this._move(this.x, this.y, dt); return; }
      if (this.led) { this.led = false; if (this.phase === 'home') this._homeward(); else { this.path = (region(this.x, this.y) === RG.OUT ? [NAV.gateOut, NAV.gateIn] : []).concat([this.tool.start]); this.pi = 0; } } this._jog(dt); return; }
    if (this.phase === 'sweep') { this._sweep(dt); return; }
    // on foot: toward the finger, quick to start and quick to stop
    let wx = 0, wy = 0; if (this.input) { const dx = this.input[0] - this.x, dy = this.input[1] - this.y, d = Math.hypot(dx, dy); if (d > 3) { const s = this._pace() * clamp((d - 2) / 30, 0, 1); wx = dx / d * s; wy = dy / d * s; } }
    if (this.slot === 'push' && (wx || wy)) [wx, wy] = this._square(wx, wy);
    const k = Math.min(1, dt * 9); this.vx += (wx - this.vx) * k; this.vy += (wy - this.vy) * k;
    let nx = this.x + this.vx * dt, ny = this.y + this.vy * dt; if (region(nx, ny) === RG.OUT) { if (region(nx, this.y) !== RG.OUT) ny = this.y; else if (region(this.x, ny) !== RG.OUT) nx = this.x; else { nx = this.x; ny = this.y; } }
    if (this.slot === 'chalker') { const v = Math.hypot(this.vx, this.vy), n = v > 4 && nearLine(nx, ny, 12); if (n && Math.abs(this.vx * n.d[0] + this.vy * n.d[1]) > v * 0.8) { const ox = n.x - nx, oy = n.y - ny, o = Math.hypot(ox, oy), pull = Math.min(o, 34 * dt); if (o > 0.01) { nx += ox / o * pull; ny += oy / o * pull; } } }
    this._move(nx, ny, dt); this.stopT = this.v < 2 ? this.stopT + dt : 0;
    const hit = this._work(); this.rate += (hit / Math.max(1e-6, dt) - this.rate) * Math.min(1, dt * 5); this.load = Math.min(1, this.flow); b.working = hit > 0;
    if (this.progress >= 1) this.finish();
  }
  _move(nx, ny, dt) {
    const b = this.boss, dx = nx - this.x, dy = ny - this.y, d = Math.hypot(dx, dy); this.x = b.x = nx; this.y = b.y = ny; this.v = d / Math.max(1e-6, dt);
    if (d > 0.02) { const hx = dx / d, hy = dy / d; b.heading = [hx, hy]; this.h = Math.atan2(hy, hx); if (Math.abs(hx) > 0.2) b.face = hx > 0 ? 1 : -1; b.moving = this.v > 1; b.step += d; }
    // the mat hangs back on its rope and swings round behind you
    const L = 9, tx = this.x - this.mx, ty = this.y - this.my, t = Math.hypot(tx, ty); this.px = this.mx; this.py = this.my; if (t > L) { this.mx += tx / t * (t - L); this.my += ty / t * (t - L); }
  }
  /** The reel mower runs up and down or side to side when you roughly mean to, and settles onto its lanes. */
  _square(wx, wy) {
    const s = Math.hypot(wx, wy), W = FEEL.PUSH_WIDTH, lane = (u) => (Math.floor(u / W) + 0.5) * W - u;
    if (Math.abs(wx) < s * 0.36) return [clamp(lane(this.x) * 3, -9, 9), Math.sign(wy) * s]; if (Math.abs(wy) < s * 0.36) return [Math.sign(wx) * s, clamp(lane(this.y) * 3, -9, 9)]; return [wx, wy];
  }
  /** What the tool does where it is. Returns the texels it changed. */
  _work() {
    const S = this.sim.surface, b = this.boss, [hx, hy] = b.heading, id = AREAS[this.area].id, r = this.radius;
    if (this.slot === 'mat') return S.groom(id, this.mx, this.my, r);
    if (this.v < 1) return 0;
    if (this.slot === 'rake') return S.groom(id, this.x + hx * 3, this.y + hy * 3, r);
    if (this.slot === 'chalker') return S.chalkAt(this.x, this.y, r);
    if (!this.lay || this.lay[0] * hx + this.lay[1] * hy < 0.8) { this.lay = [hx, hy]; this.sim.handSerial = ((this.sim.handSerial || 0) + 1) % 32000; this.serial = HAND + this.sim.handSerial; }
    const cut = S.cutStrip(this.x + hx * 5, this.y + hy * 5, hx, hy, -this.v * FEEL.SIM_DT - 1, 1, r, LAY.CREW, this.serial, (q) => S.area[q] === id && !(S.rough[q] < 40 && S.stamp[q] && S.stamp[q] !== this.serial)); this.blades = cut.cut > 0; return cut.fresh;
  }
  /** Nearly all of it done: the last corners finish in a sweep, the job pays, and the tool goes back. */
  finish() { if (this.phase !== 'drive') return; this.phase = 'sweep'; this.sweepT = 0; this.swept = 0; this.boss.cheer = 1.5; this.sim.emit('sweep', { area: this.area, x: this.x, y: this.y }); }
  _sweep(dt) {
    this.v = 0; this.vx = this.vy = 0; const type = this.key.split(':')[0], job = { type, areaId: AREAS[this.area].id, serial: this.serial || HAND }; this.sweepT += dt; const n = Math.min(4, Math.floor(this.sweepT / SWEEP * 4));
    while (this.swept < n) { this.swept++; this.sim.surface.finishSweep(job, this.swept === 4 ? 1 : 0.25); }
    if (this.swept >= 4) { this.sim.finishHand(this); this.park(); }
  }
  _jog(dt) {
    let left = JOG * dt; const x0 = this.x, y0 = this.y; let x = this.x, y = this.y;
    while (left > 0 && this.pi < this.path.length) { const p = this.path[this.pi], d = Math.hypot(p[0] - x, p[1] - y); if (d <= left) { x = p[0]; y = p[1]; left -= d; this.pi++; } else { x += (p[0] - x) / d * left; y += (p[1] - y) / d * left; left = 0; } }
    this._move(x, y, dt); this.v = Math.hypot(x - x0, y - y0) / dt;
    if (this.pi >= this.path.length) { if (this.phase === 'out') { this.phase = 'drive'; this.vx = this.vy = 0; } else this.done = true; }
  }
}
