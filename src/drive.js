// Driving the riding mower yourself. A small vehicle model (speed with weight, a real turn radius, a steering wheel
// that takes a moment to come round), the deck that cuts where it passes and lays the blades the way it travels,
// and the judge that watches each run: a long straight (or a true arc) is a stripe, scored on how straight it is and
// how well it lines up. No DOM: the page only says where the finger is.

import { FEEL, LAY } from './config.js';
import { region, RG, NAV, AREAS, S2, GW, GH } from './geometry.js';
import { HAND, toneOf, wx, wy } from './surface.js';
import { PATTERN_DIRS, patternLay } from './routes.js';
import { maskOf, toneAt, cellAt, PAINTABLE } from './design.js';

const TAU = Math.PI * 2;
const NOSE = 8;   // ft from the seat to the front gang: what meets the wall first
export const wrap = (a) => { a %= TAU; if (a > Math.PI) a -= TAU; else if (a < -Math.PI) a += TAU; return a; };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
/** Angle of a line, folded so a lane and the same lane driven back the other way are one axis (0..PI). */
const axisAngle = (a) => { a %= Math.PI; return a < 0 ? a + Math.PI : a; };
const axisDiff = (a, b) => { const d = Math.abs(axisAngle(a) - axisAngle(b)); return Math.min(d, Math.PI - d); };

/** Guides the player can follow: the shop's patterns as faint lines on the grass. */
export const GUIDE_AXES = { classic: PATTERN_DIRS.classic, diagonal: PATTERN_DIRS.diagonal, checker: PATTERN_DIRS.checker, diamonds: PATTERN_DIRS.diamonds, design: [[0, 1]] };
const OUTFIELD = AREAS.outfield.id, FOUL = AREAS.foul.id;
const CROSSING = { checker: true, diamonds: true };
/** A two-way pattern split between the two mowers: you drive the first direction (the guide it leaves), the crew the second. */
export const SPLIT_GUIDE = { checker: 'classic', diamonds: 'diagonal' };

/** Square feet of outfield grass, for turning stripe lengths into coverage. */
let outfieldFt2 = 0;
const areaFt2 = (surface) => { if (!outfieldFt2) { let n = 0; for (let q = 0; q < surface.area.length; q++) if (surface.area[q] === OUTFIELD) n++; outfieldFt2 = n / 4; } return outfieldFt2; };

export class Drive {
  constructor(sim, guide, slot = 'rider', here = false) {
    // `slot`: which mower you took. The green pro is quicker under you (DRIVE_PRO); the old red one runs as it always did
    this.sim = sim; this.guide = guide || null; this.phase = 'out'; this.serialN = 0; this.slot = slot; this.pro = slot === 'rider' && !!sim.upgrades.mower;
    const [x, y] = here ? NAV.park[slot] : NAV.gateOut, h = here ? 0 : Math.atan2(NAV.gateIn[1] - y, NAV.gateIn[0] - x);
    this.x = x; this.y = y; this.h = h; this.v = here ? 0 : 22; this.w = 0; this.input = null; this.path = (here ? [[-222, 86], [-200, 91], NAV.gateOut] : []).concat([NAV.gateIn, [-138, 152]]); this.pi = 0; this.backed = false;
    this.blades = false; this.load = 0; this.cutRate = 0; this.run = null; this.stopT = 0; this.offT = 0; this.bumpT = 0; this.showGuide = true;
    this.cells = guide === 'design' ? sim.design.slice() : null; this.mask = this.cells ? maskOf(this.cells) : null; this.designName = sim.designName; this.designCells = 0;
    this.boss = { id: 'boss', name: 'You', x, y, px: x, py: y, heading: [Math.cos(h), Math.sin(h)], face: 1, step: 0, moving: true, equip: slot, state: 'DRIVING', cheer: 0, hop: 0, say: null, pose: 'ride', pace: 1, working: false };
  }

  get stage() { return this.guide !== 'design' ? null : (this.sim.cond ? this.sim.cond.areas.outfield : 0) >= 0.97 ? 'trace' : 'base'; }
  get driving() { return this.phase === 'drive'; }
  /** How much work the deck is doing, for the groove (0 to 1.2): long grass, or, where the pattern crosses itself, fresh stripes. */
  get flow() { return Math.min(1.2, Math.max(this.cutRate / 2600, this.blades && this.v > 20 && (CROSSING[this.guide] || this.guide === 'design') ? 0.7 : 0)); }
  /** Where the finger is, in ground feet, or null when it is lifted. */
  steer(p) { this.lean = 0; this.input = p && Number.isFinite(p[0]) && Number.isFinite(p[1]) ? [p[0], p[1]] : null; }
  /**
   * The stick, as the driver holds it: `a` is how far round from straight ahead it points (left is positive), `m` how far over,
   * 0 to 1. Up runs straight; how far it is out to the side is how hard the wheel is turned, gently at first; pulled back, it
   * swings round onto the next lane, once. `aim`: the stick points where to go instead (the camera held still).
   */
  stick(a, m, aim = false) {
    this.lean = 0; if (!(m > 0)) { this.input = null; this.backed = false; return; } const off = Math.abs(a), back = off > FEEL.STICK_BACK && m > 0.5;
    // pulled straight back it takes the side with grass to cut; back and to one side, that side
    if (back && !this.backed) { this.backed = true; this.turnRound(off > 2.75 ? 0 : Math.sign(a)); } else if (off < FEEL.DRIVE_UTURN) this.backed = false;
    const hard = FEEL.STICK_TURN / FEEL.DRIVE_STEER, over = off > Math.PI / 2 ? m : m * Math.sin(off);
    if (!this.backed) this.lean = aim ? clamp(a, -hard, hard) : Math.sign(a) * hard * Math.pow(Math.max(0, over - FEEL.STICK_TRUE) / (1 - FEEL.STICK_TRUE), FEEL.STICK_CURVE);
    const g = this.h + this.lean, d = 4 + FEEL.DRIVE_THROTTLE_FT * m; this.input = [this.x + Math.cos(g) * d, this.y + Math.sin(g) * d];
  }
  /** Swing round onto the next lane by itself: to the `side` given (left 1, right -1), or whichever side has grass to cut. */
  turnRound(side = 0) {
    if (this.phase !== 'drive' || this.turn) return false; const ax = this.guide === 'arcs' ? null : this.axes(), W = FEEL.RIDER_WIDTH; let a = [Math.cos(this.h), Math.sin(this.h)], free = true;
    for (const g of ax || []) if (axisDiff(this.h, Math.atan2(g[1], g[0])) < 0.45) { a = g; free = false; }
    const n = [-a[1], a[0]], at = !free && this.laneAt && this.laneT < 4 ? this.laneAt : [this.x, this.y], u = at[0] * n[0] + at[1] * n[1], fwd = Math.cos(this.h) * a[0] + Math.sin(this.h) * a[1] > 0 ? 1 : -1, r = [a[0] * -fwd, a[1] * -fwd];
    const to = (s) => (free ? u + s * W : (Math.floor(u / W) + 0.5 + s) * W), open = (s) => { const x = n[0] * to(s) + r[0] * 30 + a[0] * (this.x * a[0] + this.y * a[1]), y = n[1] * to(s) + r[1] * 30 + a[1] * (this.x * a[0] + this.y * a[1]); return region(x, y) !== RG.OUT; };
    let s = side * fwd; if (!s) { const L = this._long(to(1), n, r), Rr = this._long(to(-1), n, r); s = L !== Rr ? (L ? 1 : -1) : open(1) ? 1 : -1; } if (!open(s) && open(-s)) s = -s;
    this.turn = { n, ut: to(s), rx: r[0], ry: r[1], auto: true, t: 0 }; return true;
  }
  park() { if (this.phase === 'home') return; this.turn = null; this._endRun(); this.phase = 'home'; this.input = null; const inField = region(this.x, this.y) !== RG.OUT; this.path = (inField ? [NAV.gateIn, NAV.gateOut] : []).concat([NAV.park[this.slot] || NAV.park.rider]); this.pi = 0; }

  /** The lanes you follow: the guide's, or on a two-way cut split with the crew, just your direction of it. */
  get lanes() { const sp = this.sim.split; return sp && sp.pattern === this.guide && SPLIT_GUIDE[this.guide] ? SPLIT_GUIDE[this.guide] : this.guide; }
  /** Axes the assist may nudge toward here, or null. Fan arcs follow the circle around home plate. */
  axes() {
    if (!this.guide || !this.showGuide) return null; if (this.guide === 'arcs') { const r = Math.hypot(this.x, this.y) || 1; return [[this.y / r, -this.x / r]]; }
    return GUIDE_AXES[this.lanes] || null;
  }

  step(dt) {
    const sim = this.sim, b = this.boss; b.px = b.x; b.py = b.y; if (b.cheer > 0) b.cheer -= dt;
    let target = this.input;
    if (this.phase !== 'drive') { const p = this.path[this.pi]; if (!p) { this.phase === 'out' ? (this.phase = 'drive') : (this.done = true); target = null; }
      else { target = p; if (Math.hypot(p[0] - this.x, p[1] - this.y) < 7) { this.pi++; if (this.pi >= this.path.length) { if (this.phase === 'out') { this.phase = 'drive'; target = null; } else { this.done = true; return; } } } } }
    // steering and throttle
    let e = 0, thr = 0; const ax = this.phase === 'drive' && this.axes();
    if (this.turn && this.turn.auto) { this.turn.t += dt; const g = this._swing(this.h); if (this.turn && this.turn.t > 5) this.turn = null; e = wrap(g - this.h); thr = 1; } // a turn asked for finishes by itself
    else if (target) { const dx = target[0] - this.x, dy = target[1] - this.y, d = Math.hypot(dx, dy); if (d > 2.5) { let want = Math.atan2(dy, dx);
      // the guide lanes are rails for a thumb that is roughly right: aim within a few degrees of one while you are near its
      // middle and you are drawn onto it and run true along it; further off, or with the stick leaned, you have it exactly
      if (ax && !this.lean) { let best = 9, bg = 0, ba = null; for (const a of ax) for (const sg of [1, -1]) { const g = Math.atan2(a[1] * sg, a[0] * sg), dd = wrap(g - want); if (Math.abs(dd) < Math.abs(best)) { best = dd; bg = g; ba = a; } }
        if (Math.abs(best) < FEEL.DRIVE_SNAP) { const n = this.guide === 'arcs' ? [this.x / (Math.hypot(this.x, this.y) || 1), this.y / (Math.hypot(this.x, this.y) || 1)] : [-ba[1], ba[0]], u = this.x * n[0] + this.y * n[1], W = FEEL.RIDER_WIDTH, off = (Math.floor(u / W) + 0.5) * W - u;
          if (Math.abs(off) < FEEL.DRIVE_MAGNET) { const fx = Math.cos(bg) * 30 + n[0] * off, fy = Math.sin(bg) * 30 + n[1] * off; want = Math.atan2(fy, fx); } }
        want = this._uturn(want, target, ax); } else this.turn = null;
      e = wrap(want - this.h); thr = this.phase === 'drive' ? clamp((d - 4) / FEEL.DRIVE_THROTTLE_FT, 0, 1) : 0.75; } } else this.turn = null;
    // pinned at the wall, the driver backs off a touch and cranks it round, so the turn rate has a floor there
    const raw = e; if (!this.lean && Math.abs(e) < FEEL.DRIVE_STEADY) e = 0;                                     // steady hands
    // into a turn it eases off only to the speed the tightest turn allows, so a U-turn at the wall is one smooth swing, not a stop
    // the Better Mower is quicker in a straight line
    const pro = this.pro ? FEEL.DRIVE_PRO : 1, vmax = FEEL.DRIVE_MAX * pro * (this.phase === 'home' ? FEEL.DRIVE_HOME : 1);
    const floor = (FEEL.DRIVE_YAW_MAX * FEEL.DRIVE_TURN_R) / vmax, ae = Math.abs(raw), corner = ae <= FEEL.DRIVE_EASE ? 1 : Math.max(floor, 1 - (1 - floor) * (ae - FEEL.DRIVE_EASE) / (Math.PI / 2 - FEEL.DRIVE_EASE)), vt = vmax * thr * corner;
    const acc = vt > this.v ? FEEL.DRIVE_ACCEL * pro : (thr > 0 ? FEEL.DRIVE_BRAKE : FEEL.DRIVE_COAST) * pro; this.v += clamp(vt - this.v, -acc * dt, acc * dt);
    const wmax = Math.min(FEEL.DRIVE_YAW_MAX, Math.max(Math.abs(this.v) / FEEL.DRIVE_TURN_R, this.pinned > 0 ? 1.3 : 0)); let wd = clamp(e * FEEL.DRIVE_STEER, -wmax, wmax);
    if (ax && !this.lean && Math.abs(raw) < 0.14) { let best = 9, err = 0; for (const a of ax) for (const sg of [1, -1]) { const d = wrap(Math.atan2(a[1] * sg, a[0] * sg) - this.h); if (Math.abs(d) < Math.abs(best)) best = d; } if (Math.abs(best) < 0.07) { err = best; wd += clamp(err * 4, -FEEL.DRIVE_ASSIST, FEEL.DRIVE_ASSIST); } }
    this.w += clamp(wd - this.w, -FEEL.DRIVE_YAW_ACC * dt, FEEL.DRIVE_YAW_ACC * dt); this.w = clamp(this.w, -wmax, wmax);
    this.h = wrap(this.h + this.w * dt);
    if (ax && !(this.pinned > 0) && !this.turn && ax.some((g) => axisDiff(this.h, Math.atan2(g[1], g[0])) < 0.2)) { this.laneAt = [this.x, this.y]; this.laneT = 0; } else this.laneT = (this.laneT || 0) + dt;
    const ux = Math.cos(this.h), uy = Math.sin(this.h), ds = this.v * dt; let nx = this.x + ux * ds, ny = this.y + uy * ds;
    // the wall: you can drive the warning track, not through the fence
    // nosing into it, the mower stops and scrubs round; at a glancing angle it slides along it
    if (this.phase === 'drive' && region(nx, ny) === RG.OUT) {
      const sx = region(nx, this.y) !== RG.OUT, sy = region(this.x, ny) !== RG.OUT, ax = Math.abs(nx - this.x), ay = Math.abs(ny - this.y);
      const slide = sx && (!sy || ax >= ay) ? [nx, this.y, ax] : sy ? [this.x, ny, ay] : null, glance = slide ? slide[2] / Math.max(1e-6, ds) : 0;
      if (this.v > 14 && glance < 0.75 && this.bumpT <= 0) { sim.emit('bump', { x: nx, y: ny }); this.bumpT = 0.8; }
      if (slide && glance > 0.35) { nx = slide[0]; ny = slide[1]; this.v *= Math.pow(0.35, dt); } else { nx = this.x; ny = this.y; this.v = Math.min(this.v, 4); this.pinned = 0.25; }
    }
    // the front gang meets the wall before you do: it eases the whole mower back off it, so it can still swing round there
    for (let i = 0; i < 4 && this.phase === 'drive' && region(nx + ux * NOSE, ny + uy * NOSE) === RG.OUT; i++) {
      let bx = 0, by = 0; for (let k = 0; k < 16; k++) { const a = k * TAU / 16, c = Math.cos(a), s = Math.sin(a); if (region(nx + ux * NOSE + c * 5, ny + uy * NOSE + s * 5) !== RG.OUT) { bx += c; by += s; } }
      const L = Math.hypot(bx, by); if (L > 0.01) { bx /= L; by /= L; } else { bx = -ux; by = -uy; } if (region(nx + bx * 0.6, ny + by * 0.6) === RG.OUT) break; nx += bx * 0.6; ny += by * 0.6;
      const into = -(bx * ux + by * uy); if (into > 0.7) { if (this.v > 14 && this.bumpT <= 0) { sim.emit('bump', { x: nx + ux * NOSE, y: ny + uy * NOSE }); this.bumpT = 0.8; } this.v = Math.min(this.v, 4); this.pinned = 0.25; }
    }
    if (this.pinned > 0) this.pinned -= dt;
    if (this.bumpT > 0) this.bumpT -= dt;
    const moved = Math.hypot(nx - this.x, ny - this.y); this.x = nx; this.y = ny;
    b.x = nx; b.y = ny; b.heading = [ux, uy]; if (Math.abs(ux) > 0.15) b.face = ux > 0 ? 1 : -1; b.moving = this.v > 0.6; b.step += moved;
    // the deck
    let cut = 0, fresh = 0;
    this.hx = ux; this.hy = uy;
    // on a drawing's guide the deck lays by where it is, not which way it runs: the painted squares dark, the ground light
    if (this.phase === 'drive' && moved > 0) { const r = sim.surface.cutStrip(nx, ny, ux, uy, -moved - 0.6, 0.6, FEEL.RIDER_WIDTH / 2 + 1, LAY.CREW, this._serial(), (q, x, y) => this._down(q, x, y, uy), this.guide === 'design' ? this._designLay() : null); cut = r.cut; fresh = r.fresh; }
    const here = region(this.x, this.y), onGrass = here === RG.OUTFIELD || here === RG.FOUL;
    this.blades = this.phase === 'drive' && onGrass && (cut > 0 || this.v < 1);
    b.working = this.blades && this.v > 1;
    this.cutRate += ((dt > 0 ? fresh / dt : 0) - this.cutRate) * Math.min(1, dt * 6); this.load = clamp(this.cutRate / 900, 0, 1);
    if (this.phase === 'drive') this._judge(dt, moved, cut);
  }

  /**
   * The turn at the end of a lane. Swing the finger back past the mower and, on a lane guide, it commits to a U-turn
   * onto the lane on that side (or the one under the finger, if you reach further), taken at the speed the tightest
   * turn allows and finished onto the new lane's middle. Lifting the finger, or the turn coming round, ends it.
   */
  _uturn(want, target, ax) {
    if (this.guide === 'arcs') return want; const W = FEEL.RIDER_WIDTH;
    if (!this.turn) {
      // swinging back at speed, or after nosing into the wall at the end of a lane (a late thumb), both mean "turn round"
      if (Math.abs(wrap(want - this.h)) < FEEL.DRIVE_UTURN || (this.v < 5 && !(this.pinned > 0))) return want;
      let a = null; for (const g of ax) if (axisDiff(this.h, Math.atan2(g[1], g[0])) < 0.35) a = g; if (!a) return want;
      // which lane you are on is where you last ran true along it, not where the wall slid you to at its end
      const n = [-a[1], a[0]], at = this.laneAt && this.laneT < 4 ? this.laneAt : [this.x, this.y], u = at[0] * n[0] + at[1] * n[1], uf = target[0] * n[0] + target[1] * n[1], side = uf >= u ? 1 : -1;
      let lanes = Math.max(1, Math.floor(Math.abs(uf - u) / W + FEEL.DRIVE_UTURN_BIAS)); const back = Math.cos(this.h) * a[0] + Math.sin(this.h) * a[1] > 0 ? -1 : 1;
      // a swing that overshoots by up to a lane still means the next lane, while that lane is still long: a thumb reaching two
      // lanes over past grass that wants cutting is a thumb that went too far, not one skipping a lane on purpose
      if (lanes === 2 && this._long((Math.floor(u / W) + 0.5 + side) * W, n, [a[0] * back, a[1] * back])) lanes = 1;
      this.turn = { n, ut: (Math.floor(u / W) + 0.5 + side * lanes) * W, rx: a[0] * back, ry: a[1] * back };
    }
    return this._swing(want);
  }
  /** Where to point, coming round onto the new lane; `want` once it is done. */
  _swing(want) {
    const t = this.turn, off = t.ut - (this.x * t.n[0] + this.y * t.n[1]), g = Math.atan2(t.ry, t.rx);
    if (Math.abs(wrap(g - this.h)) < (t.auto ? 0.06 : 0.2) && Math.abs(off) < (t.auto ? 2 : 3)) { this.turn = null; return want; }
    // the new lane, run back the other way, pursued 30 ft ahead: full lock until the heading comes round, then onto its middle
    const aim = Math.atan2(t.ry * 30 + t.n[1] * off, t.rx * 30 + t.n[0] * off);
    // a turn that has come round only to aim the mower into the wall (a lane that ends in the corner) lets go, and the finger has it again
    if (this.pinned > 0 && Math.abs(wrap(aim - this.h)) < 0.35 ? (t.stuck = (t.stuck || 0) + FEEL.SIM_DT) > FEEL.DRIVE_UNSTICK : (t.stuck = 0)) { this.turn = null; return want; }
    return aim;
  }

  /** Whether the lane whose middle is at `u` (across `n`) has long grass in the stretch ahead, run the way `r` points. */
  _long(u, n, r) {
    const S = this.sim.surface, v0 = this.x * r[0] + this.y * r[1], x0 = n[0] * u, y0 = n[1] * u;
    for (let s = 12; s <= 132; s += 8) { const v = v0 + s, x = x0 + r[0] * v, y = y0 + r[1] * v; if (S.roughAt(x, y) > 60) return true; }
    return false;
  }
  /** Whether the blades are down over this texel. Designs: up and down every lane lays the ground, then up and down a lane only over the drawing. */
  _down(q, x, y, uy) {
    const S = this.sim.surface, a = S.area[q]; if (a !== OUTFIELD && a !== FOUL) return false;
    // like a real deck, it lifts through a hard turn over grass already cut today, so turning at the end of a lane never smears the stripes
    // and it stays up crossing stripes already cut today, as a groundskeeper raises the reels to get across, unless the
    // guide is a pattern made of crossing passes (checkerboard, diamonds)
    if (S.rough[q] < 40 && S.stamp[q] !== 0 && S.stamp[q] !== this.run.serial) { if (Math.abs(this.w) > FEEL.DRIVE_LIFT) return false;
      const m = Math.hypot(S.lx[q], S.ly[q]); if (m > 20 && !CROSSING[this.guide] && Math.abs(S.lx[q] * this.hx + S.ly[q] * this.hy) / m < 0.64) return false; }
    if (this.guide !== 'design' || a !== OUTFIELD) return true;
    return Math.abs(uy) > 0.42 && (this.stage === 'base' || this.mask(x, y));
  }
  /** A drawing's lay: one pass up and down the lanes lays the painted squares dark (side-on where cross-cut) and the rest light; tracing, just the squares. */
  _designLay() { const d = this.cells; return this._dlay || (this._dlay = patternLay('outfield', 'design', FEEL.RIDER_WIDTH, (x, y) => toneAt(d, x, y))); }
  _serial() { if (!this.run) this.run = this._newRun(); return this.run.serial; }
  _newRun() { this.serialN = (this.serialN + 1) % 32000; const sim = this.sim; sim.handSerial = ((sim.handSerial || 0) + 1) % 32000; return { serial: HAND + sim.handSerial, pts: [], len: 0, lastPt: null, x0: this.x, y0: this.y }; }

  /** Watch the current run; when it ends, judge it. */
  _judge(dt, moved, cut) {
    const run = this.run || (this.run = this._newRun());
    if (cut > 0 && moved > 0) { run.len += moved; this.offT = 0; if (!run.lastPt || Math.hypot(this.x - run.lastPt[0], this.y - run.lastPt[1]) >= 4) { run.lastPt = [this.x, this.y]; run.pts.push([this.x, this.y, this.h]); } }
    else this.offT += dt;
    this.stopT = this.v < 2 || moved < 0.02 ? this.stopT + dt : 0;   // pushing against the wall counts as stopped
    // a turn ends the run: the heading has swung more than STRIPE_TURN over the last 30 ft
    const pts = run.pts; let turned = false; if (pts.length > 3) { let k = pts.length - 1, d = 0; while (k > 0 && d < 30) { d += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]); k--; } turned = Math.abs(wrap(this.h - pts[k][2])) > FEEL.STRIPE_TURN; }
    if (turned || this.offT > 0.6 || this.stopT > (this.pinned > 0 ? 0.3 : 1)) this._endRun();
  }

  _endRun() {
    const run = this.run; this.run = null; if (!run || run.pts.length < 3) return;
    // trim the ends where the mower was still coming out of a turn or already going into the next
    // the stripe is the settled part: the middle half of the run sets the line, and each end is trimmed back to where the
    // path has come onto that line (within a foot and a half) and is running along it (within ~5 degrees)
    let p = run.pts; const m0 = p.length >> 2, m1 = Math.max(m0 + 1, Math.min(p.length - 1, (3 * p.length) >> 2)); let sc = 0, cc = 0, mx = 0, my = 0;
    for (let i = m0; i <= m1; i++) { sc += Math.sin(p[i][2]); cc += Math.cos(p[i][2]); mx += p[i][0]; my += p[i][1]; } const hm = Math.atan2(sc, cc), n = m1 - m0 + 1, lx = Math.cos(hm), ly = Math.sin(hm); mx /= n; my /= n;
    const off = (i) => Math.abs(wrap(p[i][2] - hm)) > 0.09 || Math.abs((p[i][0] - mx) * -ly + (p[i][1] - my) * lx) > 1.5;
    let a = 0, b = p.length - 1; while (a < b - 1 && off(a)) a++; while (b > a + 1 && off(b)) b--; p = p.slice(a, b + 1);
    let len = 0; for (let i = 1; i < p.length; i++) len += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
    if (len < FEEL.STRIPE_MIN) return;
    const res = judgeStripe(p, this.guide && this.showGuide ? this.guide : null, this.sim.hand.last);
    const mid = p[p.length >> 1], inOutfield = region(mid[0], mid[1]) === RG.OUTFIELD, sim = this.sim;
    const rec = { ax: Math.round(res.axis * 1000) / 1000, len: Math.round(Math.max(len, run.len)),   // grass the run covered, for coverage
      q: Math.round(res.q * 100) / 100, arc: res.arc, of: inOutfield };
    sim.hand.list.push(rec); if (sim.hand.list.length > 400) sim.hand.list.shift(); sim.hand.last = rec;
    let rolled = false;
    if (res.q >= FEEL.STRIPE_ROLL) { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const t of run.pts) { x0 = Math.min(x0, t[0]); x1 = Math.max(x1, t[0]); y0 = Math.min(y0, t[1]); y1 = Math.max(y1, t[1]); }
      const R = FEEL.RIDER_WIDTH / 2 + 2; rolled = sim.surface.roll(run.serial, x0 - R, y0 - R, x1 + R, y1 + R, LAY.ROLLED) > 0; }
    sim.handStripe(this.boss, p, res, len, rolled, run.len);
  }
}

/**
 * Score one run. Straightness: how far the path strays from its own chord (or, under the fan-arc guide, from a circle
 * round home plate). Line-up: how close it runs to a guide axis, or, with no guide, parallel to the stripe before it.
 */
export function judgeStripe(pts, guide, prev) {
  const n = pts.length, A = pts[0], B = pts[n - 1], cl = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, cx = (B[0] - A[0]) / cl, cy = (B[1] - A[1]) / cl;
  let sl = 0; for (const p of pts) { const d = (p[0] - A[0]) * -cy + (p[1] - A[1]) * cx; sl += d * d; } const rmsLine = Math.sqrt(sl / n);
  let rmsArc = Infinity, mr = 0; if (guide === 'arcs') { for (const p of pts) mr += Math.hypot(p[0], p[1]); mr /= n; let s = 0; for (const p of pts) { const d = Math.hypot(p[0], p[1]) - mr; s += d * d; } rmsArc = Math.sqrt(s / n); }
  const arc = rmsArc < rmsLine, rms = Math.min(rmsLine, rmsArc), axis = axisAngle(Math.atan2(cy, cx));
  const straight = clamp(1 - (rms - 0.5) / 3, 0, 1);
  let align = 1;
  if (guide === 'arcs') align = arc ? 1 : 0.4;
  else if (guide && GUIDE_AXES[guide]) { let dev = 9; for (const g of GUIDE_AXES[guide]) dev = Math.min(dev, axisDiff(axis, Math.atan2(g[1], g[0]))); align = clamp(1 - dev / 0.105, 0, 1); }
  else if (prev && !prev.arc) align = clamp(1 - axisDiff(axis, prev.ax) / 0.14, 0, 1);
  return { q: straight * (0.55 + 0.45 * align), straight, align, axis, arc, rms };
}

/** The axis your outfield stripes mostly run along (0..PI, length-weighted), or null if there are none. */
export function handAxis(list) {
  let sx = 0, sy = 0; for (const s of list) if (s.of && !s.arc) { sx += Math.cos(2 * s.ax) * s.len; sy += Math.sin(2 * s.ax) * s.len; }
  return sx || sy ? axisAngle(Math.atan2(sy, sx) / 2) : null;
}

/** How much of the outfield your stripes along `dir` cover (0..1, by stripe length times the deck). */
export function handCover(list, surface, dir) {
  const a = Math.atan2(dir[1], dir[0]); return list.reduce((n, s) => n + (s.of && !s.arc && axisDiff(s.ax, a) < 0.12 ? s.len * FEEL.RIDER_WIDTH : 0), 0) / areaFt2(surface);
}

/** Which pattern the hand-cut stripes add up to: each of a pattern's axes needs stripes covering most of the outfield. */
export function handPattern(list, surface, ownedIds) {
  const ft2 = areaFt2(surface), W = FEEL.RIDER_WIDTH, cover = (fn) => list.reduce((n, s) => n + (s.of && fn(s) ? s.len * W : 0), 0) / ft2;
  const on = (dir) => (s) => !s.arc && axisDiff(s.ax, Math.atan2(dir[1], dir[0])) < 0.12;
  const order = ['checker', 'diamonds', 'classic', 'diagonal'];
  for (const id of order) { if (ownedIds && !ownedIds.includes(id)) continue; if (GUIDE_AXES[id].every((d) => cover(on(d)) >= 0.8)) return id; }
  if ((!ownedIds || ownedIds.includes('arcs')) && cover((s) => s.arc) >= 0.8) return 'arcs';
  return 'freehand';
}

/** How faithfully the drawing shows: painted squares lying dark (or side-on to the light, where cross-cut), the rest lying light. 0..1. */
export function designFidelity(surface, design) {
  let pOk = 0, pN = 0, uOk = 0, uN = 0; const { area, lx, ly, rough } = surface;
  for (let j = 0; j < GH; j += 3) { const y = wy(j); for (let i = 0; i < GW; i += 3) { const q = j * GW + i; if (area[q] !== OUTFIELD) continue; const x = wx(i), c = cellAt(x, y); if (c < 0 || !PAINTABLE[c]) continue;
    const t = toneOf(lx[q], ly[q]), short = rough[q] < 60; if (design[c]) { pN++; if (short && (design[c] === 2 ? Math.abs(t - 0.5) < 0.1 : t < 0.4)) pOk++; } else { uN++; if (short && t > 0.6) uOk++; } } }
  return pN && uN ? 0.5 * (pOk / pN) + 0.5 * (uOk / uN) : 0;
}

export { S2 };
