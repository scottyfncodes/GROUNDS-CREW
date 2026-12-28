// The people of the park: you, the crew and the ballplayers. Small round figures of ten painted pieces each, posed every
// frame from what the simulation says they are doing: legs step with the ground they cover, arms do what the job is.

import * as T from '../../vendor/three.js';
import { PAL } from '../config.js';
import { clamp } from '../geometry.js';
import { Kit } from './kit.js';

const INKY = '#33302e', TAU = Math.PI * 2;
/** Figure sizes in feet: leg, body, and how round; colours; what they wear. Everybody is about twice life size (12 ft), so they read against a 330 ft fence. */
export const CHARS = {
  boss: { leg: 3.5, tor: 4, w: 2.05, d: 1.5, shirt: PAL.brassYellow, pants: '#3e5070', bib: true, boots: '#6b4a32', cap: PAL.fadedNavy, skin: PAL.skin, hair: PAL.weatheredWood, badge: PAL.vintageCream, gloves: null, scarf: PAL.brickRed },
  gus: { leg: 3.0, tor: 4.1, w: 2.45, d: 2.15, shirt: PAL.vintageCream, pants: '#4a5a78', boots: PAL.warmCharcoal, cap: PAL.fadedNavy, skin: PAL.skin, hair: '#a9a59e', tache: '#a9a59e', braces: PAL.brickRed, badge: PAL.brassYellow },
  frankie: { leg: 3.1, tor: 3.6, w: 1.85, d: 1.45, shirt: '#7fb0c8', pants: '#4b4a52', boots: PAL.warmCharcoal, cap: PAL.sunFadedOrange, skin: PAL.skin, hair: '#7a4a2a', gloves: PAL.vintageCream, tail: true, cheeks: '#e59a7a' },
  pearl: { leg: 4.3, tor: 4.1, w: 1.85, d: 1.4, shirt: PAL.vintageCream, pants: PAL.brickRed, bib: true, boots: PAL.warmCharcoal, cap: '#e2bd6a', straw: true, skin: PAL.skinDeep, hair: '#3a2a22' },
  home: { leg: 3.3, tor: 3.7, w: 1.85, d: 1.4, shirt: PAL.vintageCream, pants: '#ece2cc', boots: PAL.fadedNavy, cap: PAL.fadedNavy, skin: PAL.skin, hair: '#5a4030', stripe: PAL.fadedNavy, belt: PAL.fadedNavy },
  away: { leg: 3.3, tor: 3.7, w: 1.85, d: 1.4, shirt: '#b3b6ba', pants: '#a9adb3', boots: PAL.warmCharcoal, cap: PAL.brickRed, skin: PAL.skinDeep, hair: '#3a2a22', stripe: PAL.brickRed, belt: PAL.brickRed },
};
const SPARE = new Map();   // finished pieces, kept: a second fielder costs no more geometry than the first
const piece = (key, build, o) => { let g = SPARE.get(key); if (!g) { const k = new Kit(); build(k); SPARE.set(key, g = k.mesh(o).geometry); } const m = new Kit(); const mesh = m.mesh(o); mesh.geometry = g; return mesh; };

export class Person {
  constructor(c, key) {
    this.c = c; this.key = key; this.t = Math.random() * 9; this.blink = 2; this.root = new T.Group(); this.body = new T.Group(); this.root.add(this.body); const P = (n, b, o) => piece(key + n, b, o), hip = c.leg;
    this.legs = [1, -1].map((s) => { const g = new T.Group(); g.position.set(0, hip + 0.35, -s * c.w * 0.46); const up = P('leg' + s, (k) => k.rod([0, 0, 0], [0, 0, -hip * 0.52], c.w * 0.4, c.pants, { cap: true, seg: 10 })), kn = new T.Group(); kn.position.y = -hip * 0.52; kn.add(P('shin' + s, (k) => { k.rod([0, 0, 0], [0, 0, -hip * 0.36], c.w * 0.35, c.pants, { cap: true, seg: 10 }); k.box(0.32, 0, -hip * 0.48 - 0.32, 2, 1.22, 0.92, c.boots, { r: 0.42 }); k.ball(0.33, 0, -hip * 0.48 - 0.3, 1.1, 0.66, 0.16, '#3b302a', { seg: 14, rows: 6, grad: 0 }); })); g.add(up, kn); g.kn = kn; this.body.add(g); return g; });
    const tor = this.tor = new T.Group(); tor.position.y = hip; this.body.add(tor); tor.add(P('tor', (k) => this._torso(k, c)));
    const nk = this.head = new T.Group(); nk.position.y = c.tor + 0.35; tor.add(nk); nk.add(P('head', (k) => this._head(k, c))); this.lids = P('lids', (k) => { for (const s of [1, -1]) k.ball(1.84, s * 0.76, 1.96, 0.22, 0.4, 0.48, c.skin, { grad: 0, seg: 8, rows: 6 }); }, { cast: false }); this.lids.visible = false; nk.add(this.lids);
    if (c.tail) { this.tail = new T.Group(); this.tail.position.set(-1.9, 1.9, 0); this.tail.add(P('tail', (k) => { k.ball(-0.5, 0, 0.1, 0.62, 0.6, 0.62, c.hair, { seg: 9 }); k.ball(-1, 0, -0.9, 0.62, 0.62, 1.15, c.hair, { seg: 9 }); })); nk.add(this.tail); }
    const L = c.tor * 0.44; this.arms = [1, -1].map((s) => { const g = new T.Group(); g.position.set(0, c.tor - 0.62, -s * (c.w + 0.28)); const r = c.w * 0.27, up = P('arm' + s, (k) => k.rod([0, 0, 0], [0, 0, -L], r, c.shirt, { cap: true })), el = new T.Group(); el.position.y = -L; el.add(P('fore' + s, (k) => { k.rod([0, 0, 0], [0, 0, -L * 0.42], r * 0.94, c.shirt, { cap: true }); k.rod([0, 0, -L * 0.42], [0, 0, -L * 0.72], r * 0.8, c.gloves || c.skin, { cap: true }); k.ball(0.05, 0, -L * 1.02, r * 1.25, r * 1.05, r * 1.3, c.gloves || c.skin, { grad: 0, seg: 9 }); })); g.add(up, el); g.el = el; g.L = L; tor.add(g); return g; });
    this.hands = this.arms.map((a) => { const h = new T.Group(); h.position.y = -a.L * 1.02; a.el.add(h); return h; }); this.props = {}; this.cur = {};
  }
  _torso(k, c) {
    k.ball(0, 0, 0.55, c.d, c.w, 1.15, c.pants, { seg: 16 }); const h = c.tor; k.ball(0, 0, h * 0.42, c.d * 1.04, c.w * 1.04, h * 0.5, c.shirt, { seg: 18, rows: 12, grad: 0.08 }); k.ball(0, 0, h * 0.72, c.d * 0.94, c.w * 1.0, h * 0.36, c.shirt, { seg: 18, rows: 12, grad: 0 });
    k.cyl(0, 0, h - 0.35, 0.72, 0.7, c.skin, { grad: 0 }); if (c.scarf) { k.cyl(0, 0, h - 0.28, 1.12, 0.5, c.scarf, { r2: 0.92, grad: 0.1, seg: 12 }); k.ball(-1.06, 0.3, h - 0.3, 0.42, 0.34, 0.6, c.scarf, { roll: 0.5, seg: 7, rows: 5 }); k.ball(-1.04, -0.32, h - 0.34, 0.42, 0.34, 0.66, c.scarf, { roll: -0.4, seg: 7, rows: 5 }); }
    const strap = (y1, col, w) => { for (const s of [1, -1]) for (let i = 0; i < 6; i++) { const z0 = h * (0.34 + i * 0.108), z1 = h * (0.34 + (i + 1) * 0.108), Y = (z) => (s > 0 ? y1 : y1 * clamp((z / h - 0.5) / 0.42, -0.4, 1)), r = (z) => { const u = (z - h * 0.42) / (h * 0.5), v = (z - h * 0.72) / (h * 0.36); return Math.max(Math.abs(u) < 1 ? 1.04 * Math.sqrt(1 - u * u) : 0, Math.abs(v) < 1 ? 0.96 * Math.sqrt(1 - v * v) : 0) * c.d + 0.03; }, q = (z) => Math.sqrt(Math.max(0, 1 - (Y(z) / (c.w * 1.04)) ** 2)); k.rod([s * r(z0) * q(z0), Y(z0), z0], [s * r(z1) * q(z1), Y(z1), z1], w, col, { seg: 6 }); } };
    if (c.bib) { k.ball(0, 0, h * 0.3, c.d * 1.09, c.w * 1.09, h * 0.36, c.pants, { seg: 18, grad: 0.1 }); k.box(c.d * 0.86, 0, h * 0.42, 0.55, c.w * 1.05, h * 0.3, c.pants, { r: 0.25, pitch: 0.05 }); for (const s of [1, -1]) { strap(s * c.w * 0.52, c.pants, 0.19); k.ball(c.d * 1.02, s * c.w * 0.44, h * 0.69, 0.13, 0.2, 0.2, PAL.brassYellow, { seg: 7, rows: 5, grad: 0 }); } k.box(-c.d * 1.0, c.w * 0.45, h * 0.02, 0.35, 0.95, 0.95, c.pants, { r: 0.12 }); k.box(-c.d * 1.0, -c.w * 0.45, h * 0.02, 0.35, 0.95, 0.95, c.pants, { r: 0.12 }); k.box(-c.d * 1.16, -c.w * 0.5, h * 0.1, 0.22, 0.5, 0.95, PAL.brickRed, { r: 0.1, roll: 0.2 }); }
    else if (c.braces) for (const s of [1, -1]) strap(s * c.w * 0.45, c.braces, 0.2);
    if (c.belt) k.cyl(0, 0, h * 0.12, c.w * 0.9, 0.42, c.belt, { grad: 0, seg: 16 }); if (c.stripe) k.ball(0, 0, h * 0.62, c.d * 0.99, c.w * 1.075, 0.16, c.stripe, { seg: 18, rows: 4, grad: 0 });
  }
  _head(k, c) {
    k.ball(0, 0, 2, 2.0, 2.02, 1.98, c.skin, { seg: 20, rows: 14, grad: 0.05 }); for (const s of [1, -1]) { k.ball(0.05, s * 2.0, 1.9, 0.36, 0.24, 0.46, c.skin, { seg: 8, rows: 6, grad: 0 }); k.ball(1.77, s * 0.76, 1.94, 0.2, 0.3, 0.42, INKY, { seg: 10, rows: 8, grad: 0 }); k.ball(1.95, s * 0.76 + 0.1, 2.12, 0.05, 0.1, 0.12, '#ffffff', { seg: 6, rows: 4, grad: 0 }); k.ball(1.53, s * 1.2, 1.38, 0.1, 0.32, 0.2, c.cheeks || (c.skin === PAL.skinDeep ? '#b97a58' : '#e6a184'), { seg: 10, rows: 6, grad: 0, yaw: -s * 0.65 }); }
    k.ball(2.02, 0, 1.55, 0.27, 0.28, 0.24, c.skin === PAL.skinDeep ? '#b8815a' : '#dda27a', { seg: 9, rows: 7, grad: 0 }); if (c.tache) for (const s of [1, -1]) k.ball(1.86, s * 0.48, 1.12, 0.28, 0.6, 0.25, c.tache, { roll: s * -0.25, seg: 10, rows: 7, grad: 0 }); else for (let i = 0; i < 6; i++) { const P = (q) => { const y = (q / 6 - 0.5) * 1.05, z = 0.88 + (y / 0.525) ** 2 * 0.24; return [Math.sqrt(Math.max(0, 1 - (y / 2.02) ** 2 - ((z - 2) / 1.98) ** 2)) * 2 + 0.02, y, z]; }; k.rod(P(i), P(i + 1), 0.07, '#8d4a3a', { cap: true, seg: 5 }); }
    // hair to the nape, then the hat: a cap with its brim, or Pearl's straw
    k.ball(-0.28, 0, 2.05, 1.9, 2.1, 1.75, c.hair, { seg: 18, rows: 12, grad: 0.1 }); if (c.straw) { k.cyl(0, 0, 2.7, 3.7, 0.24, c.cap, { r2: 3.5, seg: 26, grad: 0.05 }); k.cyl(0, 0, 2.85, 2.12, 1.5, c.cap, { r2: 1.8, seg: 20, grad: 0.05 }); k.cyl(0, 0, 2.9, 2.17, 0.5, PAL.brickRed, { r2: 2.1, seg: 20, grad: 0 }); k.ball(0, 0, 4.3, 1.8, 1.8, 0.36, c.cap, { seg: 16, grad: 0 }); return; }
    k.ball(-0.04, 0, 2.62, 2.2, 2.2, 1.85, c.cap, { cut: Math.PI / 2, seg: 22, rows: 9, grad: 0.1 }); k.cyl(-0.04, 0, 2.5, 2.22, 0.26, c.cap, { seg: 22, grad: 0 }); k.ball(1.6, 0, 2.74, 1.55, 1.66, 0.19, c.cap, { seg: 20, rows: 6, grad: 0, pitch: 0.06 }); k.ball(-0.04, 0, 4.42, 0.25, 0.25, 0.16, c.badge || c.cap, { seg: 8, rows: 5, grad: 0 });
    if (c.badge) k.ball(1.88, 0, 3.52, 0.14, 0.44, 0.42, c.badge, { seg: 12, rows: 8, pitch: 0.52, grad: 0 });
  }
  /** Something held: built once, shown when it is in hand. */
  hold(name, hand, build) { if (!this.props[name]) { const g = this.props[name] = build(); (hand === 2 ? this.tor : this.hands[hand]).add(g); } for (const k in this.props) this.props[k].visible = k === name; }
  drop() { for (const k in this.props) this.props[k].visible = false; }

  /**
   * One frame. `o`: x, y, z; h heading (radians from +x); pose; v feet a second; step feet covered; dt; look [yaw, pitch].
   * Angles ease from pose to pose, so nobody ever snaps.
   */
  update(o) {
    const c = this.c, dt = o.dt, t = (this.t += dt), q = {}, k = Math.min(1, dt * (o.quick || 13)), v = o.v || 0, going = v > 1.5; let p = o.pose; this.root.position.set(o.x, o.z || 0, -o.y); this.root.rotation.y = o.h;
    // resting: a slow breath
    Object.assign(q, { by: Math.sin(t * 1.9) * 0.05, lean: 0, roll: 0, ll: 0, lr: 0, kl: 0, kr: 0, al: 0.06, ar: 0.06, sl: 0.13, sr: 0.13, el: 0.22, er: 0.22, hy: (o.look && o.look[0]) || 0, hp: (o.look && o.look[1]) || 0, twist: 0, drop: 0 }); const br = Math.sin(t * 1.9) * 0.02;
    const run = clamp((v - 22) / 34, 0, 1);
    if (going && p !== 'ride' && p !== 'sit') { // a stride: legs swing with the ground covered, so feet never slide much
      const stride = 9.5 + run * 11, a = (o.step / stride) * TAU, s = Math.sin(a), A = 0.55 + run * 0.42, lift = (x) => Math.max(0, Math.cos(x)) * (0.75 + run * 0.75); q.ll = s * A; q.lr = -s * A; q.kl = lift(a) + 0.08; q.kr = lift(a + Math.PI) + 0.08; q.by = Math.abs(Math.cos(a)) * (0.22 + run * 0.42) - 0.12; q.lean = 0.05 + run * 0.17; q.twist = -s * 0.1; q.roll = Math.cos(a) * 0.035; q.hp = -q.lean * 0.6 + ((o.look && o.look[1]) || 0);
      q.al = -s * (0.5 + run * 0.4); q.ar = s * (0.5 + run * 0.4); q.el = 0.35 + run * 0.95; q.er = q.el; this.phase = a; }
    switch (p) {
      case 'cheer': q.al = q.ar = 2.75 + Math.sin(t * 11) * 0.22; q.sl = q.sr = 0.35; q.el = q.er = 0.25; q.by = Math.abs(Math.sin(t * 8)) * 0.8; q.hp = -0.18; break;
      case 'stretch': q.al = q.ar = 2.8 + Math.sin(t * 1.4) * 0.1; q.sl = q.sr = 0.2; q.el = q.er = 0.3; q.lean = Math.sin(t * 1.4) * 0.12 - 0.08; q.roll = Math.sin(t * 0.7) * 0.1; break;
      case 'wave': q.ar = 2.5; q.sr = 0.5 + Math.sin(t * 9) * 0.28; q.er = 0.35; q.hp = -0.1; break;
      case 'sip': { const up = Math.sin(t * 1.4) > 0.35; q.ar = up ? 1.35 : 0.75; q.er = up ? 1.75 : 1.35; q.sr = up ? -0.18 : 0; q.hp = up ? -0.16 : 0.05; break; }
      case 'look': q.hy = Math.sin(t * 0.9) * 0.6; q.ar = 1.9; q.er = 1.75; q.sr = 0.1; break;
      case 'push': q.al = q.ar = 0.78; q.el = q.er = 0.62; q.sl = q.sr = -0.06; q.lean += 0.1; break;
      case 'chalk': q.al = q.ar = 0.7; q.el = q.er = 0.7; q.sl = q.sr = -0.04; q.hp = 0.18; break;
      case 'drag': q.ar = -0.72; q.er = 0.12; q.sr = 0.16; q.lean += 0.08; q.twist = -0.16; break;
      case 'rake': { const a = going ? o.step / 7 * TAU : t * 4.6, s = Math.sin(a); q.al = 0.92 + s * 0.26; q.ar = 0.6 + s * 0.3; q.el = 0.55 - s * 0.24; q.er = 0.95 - s * 0.32; q.sl = -0.18; q.sr = -0.1; q.lean = 0.2 + s * 0.06; q.twist = s * 0.12; q.hp = 0.12; break; }
      case 'carry': q.ar = 0.55; q.er = 2.05; q.sr = 0.08; break;
      case 'lean': q.al = 0.95; q.el = 1.25; q.sl = 0.02; q.lean = 0.07; q.lr = 0.16; break;
      case 'ride': q.ll = q.lr = 1.42; q.kl = q.kr = 1.15; q.al = q.ar = 0.98; q.el = q.er = 0.42; q.sl = q.sr = -0.1; q.by = Math.sin(t * 40) * 0.025 * Math.min(1, v); q.hy = clamp((o.turn || 0) * 0.35, -0.5, 0.5); q.roll = clamp((o.turn || 0) * -0.05, -0.1, 0.1); break;
      case 'sit': q.ll = 1.5; q.lr = 1.44; q.kl = q.kr = 1.4; q.al = q.ar = 0.55; q.el = q.er = 0.7; q.lean = -0.06; if (o.cheer) { q.al = q.ar = 2.7 + Math.sin(t * 10) * 0.2; q.el = q.er = 0.3; q.by = Math.abs(Math.sin(t * 8)) * 0.3; } break;
      case 'pet': q.ll = 1.2; q.kl = 1.9; q.lr = -0.35; q.kr = 1.6; q.drop = 1.5; q.lean = 0.5; q.ar = 1.05 + Math.sin(t * 7) * 0.2; q.er = 0.1; q.sr = 0; q.hp = 0.2; break;
      case 'swing': q.al = q.ar = 1.35; q.el = q.er = 0.15; q.sl = -0.3; q.sr = -0.2; q.twist = 1.15; q.lr = -0.2; q.quick = 26; break;
      case 'bat': q.al = 1.25; q.ar = 1.5; q.el = 1.5; q.er = 1.7; q.sl = -0.25; q.sr = 0.12; q.twist = -0.55; q.lean = 0.14; q.kl = q.kr = 0.35; q.ll = 0.22; q.lr = 0.22; q.drop = 0.25; q.hy = 0.5; break;
      case 'throw': q.ar = 2.6; q.er = 0.6; q.sr = 0.3; q.al = 1.2; q.el = 0.2; q.ll = 0.85; q.kl = 0.6; q.lean = 0.12; q.twist = 0.35; break;
      case 'ready': q.al = q.ar = 0.55; q.el = q.er = 0.75; q.lean = 0.3; q.ll = q.lr = 0.42; q.kl = q.kr = 0.62; q.drop = 0.35; q.hp = -0.24; break;
      case 'crouch': q.ll = q.lr = 1.35; q.kl = q.kr = 2.1; q.drop = 2.1; q.al = 1.15; q.el = 0.4; q.ar = 0.5; q.er = 1.1; q.lean = 0.2; q.hp = -0.2; break;
    }
    if (o.look && !['ride', 'look'].includes(p)) q.hy = o.look[0]; const A = this.cur; for (const n in q) A[n] = A[n] == null || o.snap ? q[n] : A[n] + (q[n] - A[n]) * (n === 'by' || (going && /^(ll|lr|kl|kr)$/.test(n)) ? Math.min(1, dt * 26) : k); const hop = o.hop > 0 ? Math.sin(o.hop * Math.PI) * 2 : 0;
    this.body.position.y = A.by - A.drop + hop + (o.seat || 0); this.body.rotation.set(A.roll, 0, 0); this.tor.rotation.set(0, A.twist, -A.lean); this.tor.scale.set(1 + br, 1 - br * 0.6, 1 + br); this.head.rotation.set(0, A.hy - A.twist * 0.7, -A.hp + A.lean * 0.4);
    this.legs[0].rotation.z = A.ll; this.legs[1].rotation.z = A.lr; this.legs[0].kn.rotation.z = -A.kl; this.legs[1].kn.rotation.z = -A.kr; this.arms[0].rotation.set(-A.sl, 0, A.al); this.arms[1].rotation.set(A.sr, 0, A.ar); this.arms[0].el.rotation.z = A.el; this.arms[1].el.rotation.z = A.er;
    if (this.tail) { this.tailV = (this.tailV || 0) + ((going ? -0.35 - run * 0.5 + Math.sin(t * 9) * 0.12 : Math.sin(t * 1.3) * 0.04) - (this.tailV || 0)) * Math.min(1, dt * 7); this.tail.rotation.z = this.tailV; }
    if ((this.blink -= dt) < 0) { this.lids.visible = true; if (this.blink < -0.12) { this.lids.visible = false; this.blink = 1.6 + Math.random() * 4; } }
  }
}

const M = {};
/** A mug of coffee, a bat, and a rake over the shoulder. */
M.mug = () => { const k = new Kit(); k.cyl(0.55, 0, -0.5, 0.5, 1, PAL.vintageCream, { seg: 12 }); k.cyl(0.55, 0, 0.46, 0.42, 0.06, '#5a3a26', { seg: 12, grad: 0 }); return k.mesh(); };
M.bat = () => { const k = new Kit(); k.rod([0, 0, 0], [0.5, 0, 5.4], 0.16, PAL.weatheredWood, { r2: 0.42, seg: 9 }); return k.mesh(); };
M.glove = () => { const k = new Kit(); k.ball(0.1, 0, -0.1, 0.85, 0.5, 0.95, '#7a4a2a', { seg: 10 }); return k.mesh(); };
export const HELD = M;
