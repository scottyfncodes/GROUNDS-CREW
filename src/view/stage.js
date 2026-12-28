// The stage: the park, its people and the light on them, drawn each frame from the simulation, and the camera that shows it.
// The page talks to this and nothing under it. Reads the simulation, never writes to it.

import * as T from '../../vendor/three.js';
import { PAL, FEEL } from '../config.js';
import { NAV, AREAS, region, RG, clamp, lerp } from '../geometry.js';
import { SPRINKLERS } from '../routes.js';
import { ST, isRider } from '../sim.js';
import { leftover } from '../keepsakes.js';
import { Ground } from './ground.js';
import { Park, TOWERS, TOWER_H } from './park.js';
import { Sky } from './sky.js';
import { Cast } from './cast.js';
import { Camera } from './camera.js';
import { Specks, Hud } from './fx.js';
import { Overlays } from './overlays.js';

const TITLE = { at: [-112, 196], h: -1.0 }, /** Where the camera stands, and what it looks at, for each thing you can buy that shows. */
SHOW = {
  bunting: [[8, -22, 11], [-26, -62, 4]], flowers: [[7, -190, 13], [2, -138, 9]], ivy: [[24, 322, 20], [-6, 402, 8]], crew3: [[-172, 60, 20], [-214, 92, 6]], tarp: [[-206, 28, 14], [-225, 58, 3]], sprinklers: [[40, 128, 34], [0, 250, 0]],
  bleachers: [[110, 250, 34], [200, 372, 12]], scoreboard: [[0, 300, 24], [0, 440, 38]], upperdeck: [[70, 150, 40], [40, -80, 40]], mower: [[-222, 62, 18], [-256, 92, 4]], mat: [[-178, 74, 16], [-198, 102, 2]], liner: [[-206, 66, 14], [-228, 88, 3]],
}, CONFETTI = [PAL.brickRed, PAL.fadedNavy, PAL.sunFadedOrange, PAL.skyBlue, PAL.brassYellow, '#ffffff'], C = new T.Color();

export class Stage {
  constructor(canvas, hud, sim, surface) {
    this.sim = sim; this.surface = surface; this.cv = canvas; const small = Math.min(screen.width || 999, screen.height || 999) < 700, touch = matchMedia('(pointer: coarse)').matches; this.tier = small ? 0 : touch ? 1 : 2; this.gl = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.gl.shadowMap.enabled = true; this.gl.shadowMap.type = T.PCFShadowMap; this.gl.toneMapping = T.NoToneMapping; this.scene = new T.Scene(); this.t = 0; this.slow = 0; this.slowT = 0; this.lamps = 0; this.flash = 0; this.insets = { top: 60, bottom: 100 }; this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.sky = new Sky(this.scene, this.tier); this.ground = new Ground(this.gl, surface, this.tier); this.park = new Park(); this.cast = new Cast(this.scene, sim); this.specks = new Specks(); this.hud = new Hud(hud); this.over = new Overlays(sim, surface); this.camera = new Camera(); this.scene.add(this.ground.group, this.park.group, this.specks.mesh, this.specks.glow);
    this.selected = null; this.preview = null; this.hint = null; this.follow = null; this.map = false; this.sheens = []; this.sparks = []; this.marks = []; this.leftT = 0; this.v3 = new T.Vector3(); this.resize();
  }
  get auto() { return this.camera.auto; } set auto(v) { this.camera.auto = v; }
  /** The way the camera faces along the ground, in radians: what "up" on the stick means on foot. */
  get yaw() { return this.camera.yaw; }

  resize() {
    const w = this.cv.clientWidth || innerWidth, h = this.cv.clientHeight || innerHeight, cap = [this.tier === 2 ? 2 : 2.25, 1.6, 1.25, 1][this.slow]; this.dpr = Math.min(devicePixelRatio || 1, cap); this.vw = w; this.vh = h; this.gl.setPixelRatio(this.dpr); this.gl.setSize(w, h, false); this.camera.size(w, h); this.hud.size(w, h, Math.min(devicePixelRatio || 1, 3));
  }
  frame(insets) { if (insets) this.insets = insets; }
  /** Back to you. */
  reset() { this.follow = null; this.map = false; }
  watch(id) { this.follow = id; this.map = false; if (id) { const w = this.sim.worker(id); this.camera.behind(Math.atan2(w.heading[1], w.heading[0]) + 0.5); } }
  /** Something new in the park: a few seconds with the camera on it. False when there is nothing to look at. */
  show(id) { const v = SHOW[id]; if (!v) return false; this.visit = { eye: v[0], aim: v[1], t: 3.4 }; return true; }
  behind(h) { this.camera.behind(h); }
  snap() { this.camera.snap(); }
  clearFx() { this.hud.clear(); this.specks.p.length = this.sheens.length = this.sparks.length = 0; }

  /** Where a place in the park is on the screen: [x, y], or null behind the camera (with `edge`, [x, y, behind] always). */
  at(x, y, z = 0, edge = false) { const v = this.v3.set(x, z, -y).applyMatrix4(this.camera.cam.matrixWorldInverse), back = v.z > -1; v.applyMatrix4(this.camera.cam.projectionMatrix); if (back && !edge) return null; const k = back ? -1 : 1; return [(v.x * k * 0.5 + 0.5) * this.vw, (0.5 - v.y * k * 0.5) * this.vh, back]; }
  /** The spot on the ground under a point on the screen, or null for the sky. */
  toWorld(px, py) { const c = this.camera.cam, v = this.v3.set(px / this.vw * 2 - 1, 1 - py / this.vh * 2, 0.5).unproject(c).sub(c.position); if (v.y > -1e-3) return null; const k = -c.position.y / v.y; return [c.position.x + v.x * k, -(c.position.z + v.z * k)]; }
  /** Who or what is under a finger: a find, the dog, one of the crew. */
  pick(px, py) {
    const near = (p, r) => p && Math.hypot(p[0] - px, p[1] - py) < r, sim = this.sim; for (const s of this.cast.glints || []) if (near(this.at(s.x, s.y, 2), 34)) return { find: s };
    if (sim.gift('biscuit') && near(this.at(this.cast.dog.x, this.cast.dog.y, 3), 34)) return { dog: true }; let best = null, bd = 1; for (const w of sim.workers) { const a = this.at(w.x, w.y, 0), b = this.at(w.x, w.y, 13); if (!a || !b) continue; const h = Math.max(30, a[1] - b[1]), d = Math.max(Math.abs(px - a[0]) / Math.max(22, h * 0.38), Math.abs(py - (a[1] + b[1]) / 2) / (h * 0.62)); if (d < bd) { bd = d; best = w; } } return best ? { worker: best.id } : null;
  }

  on(type, d) {
    const H = this.hud, S = this.specks, sim = this.sim; switch (type) {
      case 'note': { this.side = -(this.side || 1); H.tunes.push({ x: d.x, y: d.y, z: 12, t: 0, level: d.level, side: this.side }); if (H.tunes.length > 14) H.tunes.shift(); if (d.tip) H.floats.push({ x: d.x, y: d.y, z: 18, t: 0, text: `+${d.tip} tip` }); break; }
      case 'find': H.pops.push({ art: d.find.art, x: d.x, y: d.y, t: 0 }); S.puff(d.x, d.y, 3, d.fresh ? PAL.brassYellow : PAL.vintageCream, d.fresh ? 26 : 12, 6, 20, 1.1, { s: 0.5 }); break;
      case 'pet': this.cast.dog.petT = 1.8; this.cast.petting = 1.6; S.puff(this.cast.dog.x, this.cast.dog.y, 6, '#e48fb0', 8, 4, 9, 1.1, { g: 0.1, s: 0.7 }); break;
      case 'toolstart': this.reset(); this.camera.zoom = 1; break;
      case 'bump': S.puff(d.x, d.y, 1, '#d9b38c', 10, 8, 8, 0.7, { g: 0.2, s: 1.4, grow: 3, a: 0.6 }); break;
      case 'stripe': { const lane = d.seg.lane, mid = lane ? lane[lane.length >> 1] : [(d.seg.a[0] + d.seg.b[0]) / 2, (d.seg.a[1] + d.seg.b[1]) / 2];
        if (d.hand) { const q = d.q, y = this.cast.you || { x: mid[0], y: mid[1] }; H.floats.push({ x: y.x, y: y.y, z: 19, t: 0, text: d.first ? 'First stripe!' : q >= 0.9 ? 'True!' : q >= 0.75 ? 'Nice line' : q >= 0.5 ? 'Bit wavy' : 'Wobbly', big: !!d.first }); } else if (d.first) H.floats.push({ x: mid[0], y: mid[1], z: 10, t: 0, text: 'First stripe!', big: true });
        if (d.job.type === 'mow') { if (this.sheens.length > 2) this.sheens.shift(); const a = lane ? lane[0] : d.seg.a, b = lane ? lane[lane.length - 1] : d.seg.b; this.sheens.push({ a, b, t: 0, w: (isRider(d.job.equip || (d.worker && d.worker.equip)) || d.hand ? FEEL.RIDER_WIDTH : FEEL.PUSH_WIDTH) / 2, first: d.first || d.rolled }); } if (!lane) this.sparks.push({ a: d.seg.b, b: d.seg.a, t: 0, chalk: d.job.type === 'chalk' }); break; }
      case 'jobdone': if (d.pay) H.floats.push({ x: d.worker.x, y: d.worker.y, z: 20, t: 0, text: `+${d.pay}` }); S.puff(d.worker.x, d.worker.y, 12, PAL.brassYellow, 18, 8, 16, 1.2, { s: 0.5 }); break;
      case 'firework': { const pal = [['#ffd27a', '#fff3c4'], ['#ff8a7a', '#ffd0c4'], ['#9fd0ff', '#e8f4ff'], ['#b8ff9a', '#f0ffe0'], ['#e0a8ff', '#f6e8ff']][d.hue % 5]; for (let i = 0; i < 110; i++) { const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u), v = 62 + Math.random() * 16; S.add({ x: d.x, y: d.y + 90, z: d.z + 40, vx: Math.cos(a) * r * v, vy: Math.sin(a) * r * v, vz: u * v, g: 0.55, drag: 0.9, life: 1.5 + Math.random() * 0.8, c: pal[i % 2], s: 4.2, soft: 1, glow: 1, must: 1 }); } this.flash = Math.max(this.flash, 0.4); break; }
      case 'tower': if (d.i === 3) this.flash = 1; break;
      case 'score': case 'roar': for (let i = 0; i < 60; i++) { const f = this.park.fansBase[Math.floor(Math.random() * this.park.fansBase.length)]; S.puff(f[0], f[1], f[2] + 5, CONFETTI[i % 6], 1, 3, 26, 1.8, { g: 0.45, s: 0.7 }); } break;
    }
  }

  /** What the camera is on: you, unless it has something else to show. */
  _mode() { const sim = this.sim, gd = sim.gameday; if (sim.mode === 'title') return 'title'; if (sim.mode === 'summary') return 'summary'; if (gd && gd.phase !== 'clearing' && gd.phase !== 'over') return gd.phase === 'blimp' ? 'blimp' : 'seat'; return this.map ? 'map' : this.visit ? 'visit' : 'follow'; }

  draw(alpha, dt, simDt) {
    const sim = this.sim, gd = sim.gameday, still = this.reduced; this.t += dt; const t = still ? 0 : this.t; if (dt > 0.03) this.slowT += dt; else this.slowT = Math.max(0, this.slowT - dt * 0.6); if (this.slowT > 2.5 && this.slow < 3 && !this.steady) { this.slow++; this.slowT = 0; this.resize(); }
    this.flash = Math.max(0, this.flash - dt * 1.6); this.lamps += ((gd ? gd.lights : sim.mode === 'summary' ? 1 : 0) - this.lamps) * Math.min(1, dt * 12); if (this.visit && ((this.visit.t -= dt) <= 0 || sim.mode !== 'day' || sim.me.input || sim.drive)) this.visit = null; const mode = this._mode(); if (mode !== 'follow') this.follow = null;
    this.cast.update(alpha, dt, simDt, this.t, { still, selected: this.follow || (typeof this.selected === 'string' && !AREAS[this.selected] ? this.selected : null), titleAt: TITLE.at, titleH: TITLE.h }); let who = this.cast.you, watch = false; if (this.follow) { const w = sim.worker(this.follow); if (w) { who = { x: lerp(w.px, w.x, alpha), y: lerp(w.py, w.y, alpha), z: 0, h: Math.atan2(w.heading[1], w.heading[0]), v: w.moving ? 26 : 0, rider: isRider(w.equip) }; watch = true; } else this.follow = null; }
    this.camera.update(dt, { mode, tool: !!(sim.drive && sim.drive.tool), visit: this.visit, ...who, watch, still, insets: this.insets, ball: gd && gd.ball, phase: gd && gd.phase, ups: sim.upgrades }); const cam = this.camera.cam, eye = this.camera.eye, aim = this.camera.aim, high = eye[2], wide = high > 70;
    const L = this.sky.update(sim, dt, this.t, { at: wide ? [0, 150] : [who.x + (aim[0] - eye[0]) * 0.8, who.y + (aim[1] - eye[1]) * 0.8], reach: wide ? 420 : this.tier ? 170 : 135, eye, lamps: this.lamps, still, flash: this.flash, seconds: FEEL.LIGHT_SECONDS, high: Math.max(0, high - 70) });
    this.park.update(sim, t, L, this.lamps, still); this._ground(dt, t, L, mode, who, eye, aim); this._air(dt, simDt, L);
    if ((this.leftT -= dt) <= 0) { this.leftT = 0.4; this.left = leftover(sim); } this.gl.render(this.scene, cam);
    const marks = this.marks.slice(); if (this.left) marks.push({ x: this.left[0], y: this.left[1], z: 3 }); this.hud.draw(dt, this.t, { at: (...a) => this.at(...a), insets: this.insets, marks: mode === 'follow' ? marks : [], bars: mode === 'follow' || mode === 'map' ? this.cast.bars : [], says: mode === 'blimp' ? [] : this.cast.says, still, flash: this.flash });
  }

  _ground(dt, t, L, mode, who, eye, aim) {
    const G = this.ground, u = G.u, sim = this.sim, dv = sim.drive; G.flush(); u.uTime.value = t; u.uWind.value = this.reduced ? 0 : 1; u.uParch.value = this.surface.parch || 0; u.uWet.value = clamp((sim.wet || 0) * Math.min(1, 1.25 - ((sim.cond && sim.cond.areas.skin) || 0)), 0, 1); const dx = aim[0] - eye[0], dy = aim[1] - eye[1], m = Math.hypot(dx, dy) || 1, title = mode === 'title'; G.place([lerp(eye[0], who.x, title ? 1 : 0.7), lerp(eye[1], who.y, title ? 1 : 0.7)], [dx / m, dy / m], eye, clamp((150 - eye[2]) / 60, 0, 1));
    // feet, wheels and paws part the grass
    const P = u.uPush.value, near = []; if (who.rider) near.push([who.x, who.y, 9, 0.9]); else near.push([who.x, who.y, 3.4, 0.8]); for (const w of sim.workers) if (Math.hypot(w.x - who.x, w.y - who.y) < 150) near.push([w.x, w.y, isRider(w.equip) ? 9 : 3.4, 0.8]); for (const k of ['rider', 'rider2']) if (!sim.equip[k] && (k === 'rider' || sim.upgrades.mower)) near.push([...NAV.park[k], 7, 0.8]); if (sim.gift('biscuit')) near.push([this.cast.dog.x, this.cast.dog.y, 2.6, 0.7]); if (mode === 'title') near.push([TITLE.at[0] + 11, TITLE.at[1] + 15, 8, 0.9]); for (let i = 0; i < 8; i++) { const n = near[i]; if (n) P[i].set(n[0], n[1], n[2], n[3]); else P[i].z = 0; }
    // the lanes to drive, and what is picked on the map
    const guide = dv && dv.guide && dv.showGuide && dv.phase === 'drive' && !dv.tool; u.uGuideOn.value += ((guide ? 0.62 : 0) - u.uGuideOn.value) * Math.min(1, dt * 6); if (u.uGuideOn.value < 0.01) u.uGuideOn.value = 0; if (guide) u.uGuide.value = this.over.guide(dv.lanes, dv.stage);
    const pick = this.preview && this.preview.pattern ? ['p', this.preview.area, this.preview.pattern] : typeof this.selected === 'string' && AREAS[this.selected] ? ['a', this.selected] : this.hint && mode === 'map' ? ['h', this.hint] : dv && dv.tool && dv.phase === 'out' ? ['h', dv.area] : null, want = pick ? (pick[0] === 'p' ? 0.88 : pick[0] === 'a' ? 0.95 : 0.55 + Math.sin(this.t * 4) * (this.reduced ? 0 : 0.18)) : 0; u.uOverOn.value += (want - u.uOverOn.value) * Math.min(1, dt * 10); if (u.uOverOn.value < 0.01) u.uOverOn.value = 0; if (pick) u.uOver.value = pick[0] === 'p' ? this.over.preview(pick[1], pick[2]) : this.over.area(pick[1]);
    for (let i = 0; i < 3; i++) { const s = this.sheens[i], A = u.uSheen.value[i], B = u.uSheenB.value[i]; if (!s) { B.x = 0; continue; } s.t += dt; const k = s.t / (s.first ? 1.5 : 0.95); if (k >= 1) { this.sheens.splice(i--, 1); if (!this.sheens.length) { u.uSheenB.value.forEach((v) => { v.x = 0; }); break; } continue; } A.set(s.a[0], s.a[1], s.b[0], s.b[1]); B.set((s.first ? 0.62 : 0.4) * Math.sin(Math.min(1, k * 1.15) * Math.PI) * (this.reduced ? 0.4 : 1), k, s.w, 0); }
  }

  /** What the tools throw up, the water from the sprinklers, lamps and their glow. */
  _air(dt, simDt, L) {
    const S = this.specks, sim = this.sim, dv = sim.drive, R = Math.random, on = simDt > 0; S.u.px.value = this.vh * this.dpr / (2 * Math.tan(this.camera.cam.fov * Math.PI / 360));
    const clip = (x, y, hx, hy, side, load) => S.add({ x, y, z: 1.2 + R(), vx: hx * -14 + side[0] * (6 + R() * 16) + (R() - 0.5) * 8, vy: hy * -14 + side[1] * (6 + R() * 16) + (R() - 0.5) * 8, vz: 8 + R() * 9 + load * 7, life: 0.7 + R() * 0.5, c: [PAL.sunlit, '#a9cf72', '#86b75a', '#c8dc8e'][Math.floor(R() * 4)], s: 0.34 + R() * 0.3 }), dust = (x, y, n, w, c = '#e3bd94', o = {}) => S.puff(x, y, 0.7, c, n, w, 4, 1.2, { g: 0.06, s: 1.5, grow: 5, a: 0.42, soft: 1, ...o });
    if (dv && on) { const w = dv.boss, hx = w.heading[0], hy = w.heading[1]; if (dv.driving && sim.groove.level >= 3 && R() < dt * 12) S.puff(dv.x - hx * 6, dv.y - hy * 6, 5, PAL.brassYellow, 1, 14, 9, 0.9, { g: 0.2, s: 1.3, soft: 1, glow: 1 });
      if (!dv.tool) { if (w.moving && R() < dt * 5) S.puff(w.x + hx * 1.9 - hy * 1.3 * -1, w.y + hy * 1.9 - hx * 1.3, 7, '#8d8a84', 1, 0.5, 5, 0.9, { g: 0.02, s: 0.9, grow: 3, a: 0.32, soft: 1 }); if (dv.blades && dv.v > 3) { const n = dt * (26 + 170 * dv.load); for (let k = 0; k < 5 && R() < n - k; k++) { const q = (R() - 0.5) * 24, f = Math.abs(q) > 4 ? 3 : 5; clip(w.x + hx * f - hy * q, w.y + hy * f + hx * q, hx, hy, [-hy * Math.sign(q), hx * Math.sign(q)], dv.load); } } if (w.moving && dv.v > 12 && region(w.x, w.y) >= RG.SKIN && R() < dt * 16) dust(w.x - hx * 4, w.y - hy * 4, 1, 7); }
      else if (dv.load > 0.04) { const n = dt * (12 + 44 * dv.load), m = dv.slot === 'mat', x = m ? dv.mx : w.x + hx * 7, y = m ? dv.my : w.y + hy * 7; for (let k = 0; k < 2 && R() < n - k; k++) { if (dv.slot === 'push') clip(x, y, hx, hy, [R() - 0.5, R() - 0.5], 0.4); else if (dv.slot === 'chalker') dust(w.x + hx * 5, w.y + hy * 5, 1, 1.6, '#ffffff', { a: 0.5, s: 0.9 }); else dust(x, y, 1, m ? 11 : 4); } } }
    else if (on && !dv && sim.mode === 'day' && sim.me.v > 34 && region(sim.me.x, sim.me.y) >= RG.SKIN && R() < dt * 9) dust(sim.me.x, sim.me.y, 1, 1.5);
    if (on) for (const w of sim.workers) { const hx = w.heading[0], hy = w.heading[1]; if (w.state === ST.IDLE && w.pose === 'sip' && !w.path && R() < dt * 2) S.puff(w.x + hx * 1.6 + hy, w.y + hy * 1.6 - hx, 7.5, '#ffffff', 1, 0.3, 2.4, 1.2, { g: 0, s: 0.5, grow: 1.2, a: 0.4, soft: 1 }); if (w.state !== ST.WORKING || !w.working || !w.job) continue; const ty = w.job.type; if (R() > dt * (ty === 'mow' ? 40 : 16)) continue; const q = (R() - 0.5) * (isRider(w.equip) ? 22 : 6); if (ty === 'mow') clip(w.x + hx * 5 - hy * q, w.y + hy * 5 + hx * q, hx, hy, [-hy * Math.sign(q), hx * Math.sign(q)], 0.4); else if (ty === 'chalk') dust(w.x + hx * 5, w.y + hy * 5, 1, 1.6, '#ffffff', { a: 0.5, s: 0.9 }); else dust(w.x - hx * (ty === 'drag' ? 12 : -7), w.y - hy * (ty === 'drag' ? 12 : -7), 1, 7); }
    if (on && sim.mode === 'day') for (const i of sim.sprinklers) { const p = SPRINKLERS[i]; if (!p) continue; const a = this.t * 1.5 + i * 1.9, n = dt * (this.reduced ? 20 : 90); for (let k = 0; k < 4 && R() < n - k; k++) { const v = 16 + R() * 26, b = a + (R() - 0.5) * 0.2 + (k & 1 ? Math.PI : 0); S.add({ x: p[0], y: p[1], z: 1.5, vx: Math.cos(b) * v, vy: Math.sin(b) * v, vz: 15 + R() * 7, life: 1.4, c: R() < 0.5 ? '#cfe8f7' : '#ffffff', s: 0.6, a: 0.8, drag: 0.1 }); } }
    for (let i = this.sparks.length - 1; i >= 0; i--) { const s = this.sparks[i], k0 = s.t / 0.7; s.t += dt; const k1 = Math.min(1, s.t / 0.7); for (let k = k0; k < k1; k += 0.05) S.add({ x: lerp(s.a[0], s.b[0], k), y: lerp(s.a[1], s.b[1], k), z: 1.5, vz: 9, life: 0.6, c: s.chalk ? '#ffffff' : '#fff2b8', s: 1.6, soft: 1, glow: s.chalk ? 0 : 1 }); if (k1 >= 1) this.sparks.splice(i, 1); }
    // lamp heads bloom one bank after another; bulbs, the blimp's lights
    const A = S.lights; A.length = 0; const lamp = (x, y, z, s, c, a) => { C.set(c); A.push({ x, y, z, s, a, soft: 1, r: C.r, gg: C.g, b: C.b }); }; TOWERS.forEach((p, i) => { const k = clamp(this.lamps * 4 - i, 0, 1) * L.night; if (k > 0.01) { lamp(p[0], p[1], TOWER_H - 2.5, 74, '#ffe9b8', 0.5 * k); lamp(p[0], p[1], TOWER_H - 2.5, 210, '#ffd58a', 0.11 * k); } });
    const dusk = clamp(L.golden * 0.5 + L.night, 0, 1); if (dusk > 0.05) { lamp(SHED_LAMP[0], SHED_LAMP[1], SHED_LAMP[2], 16, '#ffcf7a', 0.55 * dusk); lamp(168, -52, 9, 38, '#ffcf7a', 0.3 * dusk); } const b = this.cast.blimpAt; if (b && this.cast.air.visible && L.night > 0.3) for (const [q, c] of [[-40, '#ff5a4a'], [40, '#7dffa0']]) if (Math.sin(this.t * 3 + q) > 0.2) lamp(b.x + q, b.y, b.z - 13, 16, c, 0.8); for (const f of this.cast.glints || []) lamp(f.x, f.y, 2.6, 9 + Math.sin(this.t * 3.4 + f.x) * 2, '#fff1b8', 0.42);
    S.update(dt, 1 - L.night * 0.5 * (1 - this.lamps * 0.8));
  }
}
const SHED_LAMP = [-230 + 0, 109, 11];
