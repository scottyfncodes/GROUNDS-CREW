// You, on your own two feet. The head groundskeeper walks the park between jobs: from the shed to the tools, through the
// gate, over the grass, round behind the scoreboard. When you take a machine or a hand tool out, Drive or HandTool
// (src/drive.js, src/hand.js) moves you instead, and hands you back here where you finish. No DOM: the page only says
// which way the stick points.

import { FEEL } from './config.js';
import { region, RG, NAV, SHED, S2, foulW, fenceR, linePt, clamp } from './geometry.js';
import { TOOLS } from './hand.js';

/** Things on the ground outside the walls that you walk round: boxes [x0, y0, x1, y1, height] and posts [x, y, r, height]. */
export const BLOCKS = [
  [SHED.x, SHED.y, SHED.x + SHED.w, SHED.y + SHED.d, 27], [152, -74, 184, -54, 18], [-26, -139, -14, -127, 26], [14, -139, 26, -127, 26],
  [-292, 262, -266, 278, 22], [262, 266, 286, 281, 22],
];
export const TREES = [];   // [x, y, trunk radius, size]: dealt once below, drawn by the park and walked round by you
{
  const rnd = (i, s) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
  for (let i = 0; i < 19; i++) { const th = -0.93 + i * 0.103, r = fenceR(clamp(th, -0.785, 0.785)) + 44 + rnd(i, 1) * 20; if (Math.abs(th) < 0.24 || (Math.abs(th) > 0.68 && Math.abs(th) < 0.88)) continue; TREES.push([Math.sin(th) * r, Math.cos(th) * r, 2.4, 0.85 + rnd(i, 2) * 0.4]); }
  TREES.push([-268, 156, 2.6, 1.05], [240, 64, 2.6, 1.15], [236, 26, 2.2, 0.9], [-158, -96, 2.2, 0.95], [128, -112, 2.6, 1.05], [172, -100, 2.2, 0.9]);
}
const POSTS = [[-43, 440, 4], [43, 440, 4], [-66, 440, 4], [66, 440, 4], [114, 424, 2], [-258, 262, 3], [258, 262, 3], [...linePt(-1, 58, 128), 3], [...linePt(1, 58, 128), 3], [-252, 132, 6], [-88, 428, 5]];

/** Places to sit a while: where, which way you face, how high the seat is, and what it is called. */
export const BENCHES = [
  { id: 'shed', x: -196, y: 122, h: 0.55, z: 3.4, name: 'the shed bench' },
  { id: 'clover', x: -150, y: 372, h: -1.13, z: 3.4, name: 'the bench under the trees' },
  { id: 'board', x: 92, y: 420, h: -1.75, z: 3.4, name: 'the scoreboard bench' },
];
/** Section 4, row C: where you watch the game from, with the crew beside you. */
const SEAT_T = 44, SEAT_D = 88.5; export const SEAT = { at: linePt(-1, SEAT_T, SEAT_D), t: SEAT_T, d: SEAT_D, z: 9, look: [6, 76] };
export const seatBeside = (i) => { const p = linePt(-1, SEAT_T + (i % 2 ? -1 : 1) * 10 * Math.ceil((i + 1) / 2), SEAT_D); return [p[0], p[1]]; };

/** Where the infield tarp lies rolled up, once the shed has one. */
export const TARP = [-240, 53, -210, 59];
/** How high something solid stands at a point outside the field, or 0: for walking, and for keeping the camera out of it. */
export function solidAt(x, y, ups = {}) {
  for (const b of BLOCKS) if (x > b[0] - 2 && x < b[2] + 2 && y > b[1] - 2 && y < b[3] + 2) return b[4];
  if (ups.tarp && x > TARP[0] - 1 && x < TARP[2] + 1 && y > TARP[1] - 1 && y < TARP[3] + 1) return 6.8;
  const r = Math.hypot(x, y), ax = Math.abs(x), t = (ax + y) * S2, d = (ax - y) * S2, sd = t < 0 ? r : d;
  if (sd > 60 && sd < 121 && t < 107 && y < 90) return sd < 63 ? 5 : ups.upperdeck && sd > 82 ? 52 : 5 + (sd - 64) * 0.39 + (sd > 109 ? 6 : 0);   // the grandstand
  if (x > 0 && d > 0 && t > 126 && t < 202) { const w = d - foulW(t); if (w > 2 && w < 29) return 4 + w * 0.42; }                             // the plank bleachers past first
  if (ups.bleachers && d <= 0) { const th = Math.atan2(ax, y), o = r - fenceR(th); if (th > 0.32 && th < 0.65 && o > 2 && o < 29) return 5 + o * 0.42; }
  return 0;
}
/** The gate through the third-base wall, and the few feet either side of it. */
export const inGate = (x, y) => { const dx = NAV.gateIn[0] - NAV.gateOut[0], dy = NAV.gateIn[1] - NAV.gateOut[1], L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, a = (x - NAV.gateOut[0]) * ux + (y - NAV.gateOut[1]) * uy, s = Math.abs((x - NAV.gateOut[0]) * -uy + (y - NAV.gateOut[1]) * ux); return a > -6 && a < L + 8 && s < 6.5; };
const inside = (x, y, m) => region(x, y) !== RG.OUT && (!m || (region(x + m, y) !== RG.OUT && region(x - m, y) !== RG.OUT && region(x, y + m) !== RG.OUT && region(x, y - m) !== RG.OUT));
const clearOut = (x, y, m) => region(x, y) === RG.OUT && region(x + m, y) === RG.OUT && region(x - m, y) === RG.OUT && region(x, y + m) === RG.OUT && region(x, y - m) === RG.OUT;
/** Whether the park's own ground (inside the hedge) reaches this far out. */
const onLot = (x, y) => { const r = Math.hypot(x, y), th = Math.atan2(x, y), a = Math.abs(th); if (a < 0.95) return r < fenceR(Math.min(a, Math.PI / 4)) + 74; return y > 110 ? r < 330 + 74 : r < 330 - 178 * clamp((110 - y) / 250, 0, 1); };
/** Whether you can stand here. */
export function walkable(x, y, ups = {}) {
  if (inGate(x, y)) return true; if (inside(x, y, 3)) return true; if (!clearOut(x, y, 3) || !onLot(x, y) || solidAt(x, y, ups)) return false;
  for (const p of POSTS) if (Math.hypot(x - p[0], y - p[1]) < p[2] + 1.5) return false; for (const p of TREES) if (Math.hypot(x - p[0], y - p[1]) < p[2] + 1.5) return false;
  return true;
}
/** A step that will not go through things: straight on if it can, else turned along whatever is in the way. */
export function slide(x, y, dx, dy, ok) {
  const L = Math.hypot(dx, dy); if (L < 1e-6) return [x, y]; if (ok(x + dx, y + dy)) return [x + dx, y + dy];
  for (let a = 0.2; a < 1.5; a += 0.2) for (const s of [1, -1]) { const k = Math.cos(a), ca = Math.cos(a * s), sa = Math.sin(a * s), nx = x + (dx * ca - dy * sa) * k, ny = y + (dx * sa + dy * ca) * k; if (ok(nx, ny)) return [nx, ny]; }
  return [x, y];
}

const NEAR_GEAR = (s, x, y) => ['rider', 'rider2'].some((e) => (e === 'rider' || s.upgrades.mower) && Math.hypot(x - NAV.park[e][0], y - NAV.park[e][1]) < 9);

export class Me {
  constructor(sim) { this.sim = sim; this.seat = null; this.reset(); }
  /** The start of a day: at the shed door, looking out toward the gate. */
  reset(at = [-210, 92], h = 0.35) {
    this.x = at[0]; this.y = at[1]; this.h = h; this.vx = this.vy = 0; this.v = 0; this.input = null; this.path = null; this.then = null; this.seat = null; this.stuck = 0;
    this.body = { id: 'boss', name: 'You', x: at[0], y: at[1], px: at[0], py: at[1], heading: [Math.cos(h), Math.sin(h)], face: 1, step: 0, moving: false, equip: null, state: 'FOOT', cheer: 0, hop: 0, say: null, pose: 'stand', pace: 1, working: false };
  }
  /** Which way the stick points, on the ground, as a vector no longer than one; or null. Any push takes over from a walk you were on. */
  steer(v) { this.input = v && Math.hypot(v[0], v[1]) > 0.08 ? v : null; if (this.input) { this.path = null; this.then = null; this.seat = null; } }
  /** Walk somewhere by yourself, and do something on arriving (within `close` feet). */
  go(to, then = null, close = 4) { this.seat = null; this.input = null; this.path = this.route([this.x, this.y], to); this.then = then; this.close = close; this.stuck = 0; }
  sit(b) { this.seat = b; this.path = null; this.input = null; this.vx = this.vy = 0; this.x = b.x; this.y = b.y; this.h = b.h; }
  /** Through the gate if the wall is between, and round the shed and the back fence rather than through them. */
  route(a, b) {
    const ia = region(a[0], a[1]) !== RG.OUT, ib = region(b[0], b[1]) !== RG.OUT, way = [], round = (p, q) => {   // outside, the long way round goes by the ring path behind the outfield wall
      const th = (v) => Math.atan2(v[0], v[1]), A = th(p), B = th(q); if (Math.abs(A - B) < 0.35 || Math.hypot(p[0] - q[0], p[1] - q[1]) < 90) return;
      const n = Math.ceil(Math.abs(B - A) / 0.18); for (let i = 1; i < n; i++) { const t = A + (B - A) * i / n, aa = Math.abs(t); if (aa < 1.05) { const r = fenceR(Math.min(aa, Math.PI / 4)) + 34; way.push([Math.sin(t) * r, Math.cos(t) * r]); } } };
    if (ia && ib) return [b]; if (ia) { way.push(NAV.gateIn, NAV.gateOut); round(NAV.gateOut, b); return [...way, b]; }
    if (ib) { round(a, NAV.gateOut); return [...way, NAV.gateOut, NAV.gateIn, b]; } round(a, b); return [...way, b];
  }
  near(x, y, r) { return Math.hypot(this.x - x, this.y - y) < r; }
  /** Parked mowers and people standing about: you can always step away from one, never further into it. */
  _bump(x, y) {
    const s = this.sim, hit = (px, py, r) => { const d = Math.hypot(x - px, y - py); return d < r && d < Math.hypot(this.x - px, this.y - py); };
    for (const e of ['rider', 'rider2']) if (!s.equip[e] && (e === 'rider' || s.upgrades.mower) && hit(...NAV.park[e], 9)) return true;
    return s.workers.some((w) => !w.moving && hit(w.x, w.y, 4.5));
  }
  /** Take over from a machine or a tool where it left you. */
  land(x, y, h) { this.reset([x, y], h); for (const [dx, dy] of [[0, 0], [9, -9], [0, -14], [12, 0], [-12, 0], [0, 14], [22, -12]]) if (walkable(x + dx, y + dy, this.sim.upgrades) && !NEAR_GEAR(this.sim, x + dx, y + dy)) { this.reset([x + dx, y + dy], h); break; } }

  /**
   * What is within reach, nearest first (what you are facing counts as nearer): a machine or a tool to take out, somebody to
   * talk to, the shed door, a bench. `{ kind, label, ... }`, and `why` instead of a label's promise when it cannot be used.
   */
  nearby() {
    const s = this.sim, out = [], hx = Math.cos(this.h), hy = Math.sin(this.h), R = FEEL.REACH; if (s.mode !== 'day' || s.drive) return out; if (this.seat) return [{ kind: 'stand', label: 'Stand up', d: 0, x: this.x, y: this.y }];
    const add = (x, y, r, o) => { const dx = x - this.x, dy = y - this.y, d = Math.hypot(dx, dy); if (d < r) out.push({ ...o, x, y, d: d - (d > 1 ? (dx * hx + dy * hy) / d * 5 : 0) }); };
    for (const e of ['rider', 'rider2']) if (!s.equip[e] && (e === 'rider' || s.upgrades.mower)) add(...NAV.park[e], R + 4, { kind: 'mower', slot: e, label: `Drive the ${s.mowerName(e)}`, why: s.driveBlocked(null) });
    if (!s.daily) for (const e of ['rake', 'mat', 'push', 'chalker']) if (!s.equip[e]) add(...NAV.park[e], R, { kind: 'tool', slot: e, key: TOOLS[e].key, label: `Take the ${TOOLS[e].name}`, why: s.handBlocked(TOOLS[e].key) });
    if (!s.daily) add(...NAV.door, 13, { kind: 'shed', label: 'Open the shed' });
    for (const w of s.workers) add(w.x, w.y, R, { kind: 'talk', id: w.id, label: `Talk to ${w.name}` });
    for (const b of BENCHES) add(b.x, b.y, 14, { kind: 'bench', id: b.id, label: 'Sit a while' });
    return out.sort((a, b) => (a.why ? 1 : 0) - (b.why ? 1 : 0) || a.d - b.d);
  }

  step(dt) {
    const b = this.body; b.px = b.x; b.py = b.y; if (b.cheer > 0) b.cheer -= dt; b.moving = false;
    if (this.seat) { b.x = b.px = this.x; b.y = b.py = this.y; b.heading = [Math.cos(this.h), Math.sin(this.h)]; this.v = 0; return; }
    let wx = 0, wy = 0, ghost = false;
    if (this.input) { const m = Math.hypot(this.input[0], this.input[1]), s = FEEL.ME_JOG * Math.min(1, m) / Math.max(1e-6, m) * (m < 0.55 ? FEEL.ME_WALK / FEEL.ME_JOG / 0.55 : 1); wx = this.input[0] * s; wy = this.input[1] * s; }
    else if (this.path) {
      const p = this.path[0], last = this.path.length === 1, dx = p[0] - this.x, dy = p[1] - this.y, d = Math.hypot(dx, dy);
      if (d < (last ? this.close : 10)) { this.path.shift(); if (!this.path.length) { this.path = null; const f = this.then; this.then = null; if (f) f(); } }
      else { const s = FEEL.ME_JOG * (last ? clamp(d / 22, 0.35, 1) : 1); wx = dx / d * s; wy = dy / d * s; ghost = this.stuck > 0.5; }   // a walk of its own never gets stuck for good
    }
    const k = Math.min(1, dt * FEEL.ME_GRIP); this.vx += (wx - this.vx) * k; this.vy += (wy - this.vy) * k; if (!wx && !wy && Math.hypot(this.vx, this.vy) < 1.5) this.vx = this.vy = 0;
    const dx = this.vx * dt, dy = this.vy * dt, [nx, ny] = ghost ? [this.x + dx, this.y + dy] : slide(this.x, this.y, dx, dy, (x, y) => walkable(x, y, this.sim.upgrades) && !this._bump(x, y));
    const m = Math.hypot(nx - this.x, ny - this.y); if (this.path && m < Math.hypot(dx, dy) * 0.4) this.stuck += dt; else if (!ghost || walkable(nx, ny, this.sim.upgrades)) this.stuck = 0;
    this.x = nx; this.y = ny; this.v = m / Math.max(1e-6, dt); b.x = nx; b.y = ny; b.moving = this.v > 1.5; b.step += m;
    if (Math.hypot(this.vx, this.vy) > 2) { const want = Math.atan2(this.vy, this.vx); let e = want - this.h; e = Math.atan2(Math.sin(e), Math.cos(e)); this.h += e * Math.min(1, dt * 11); }
    b.heading = [Math.cos(this.h), Math.sin(this.h)];
  }
}
