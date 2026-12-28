// The camera. It walks behind you, a little above your shoulder; rides behind the mower; keeps out of walls; and for a while
// belongs to something else: the title, a groundskeeper you are watching, your seat in the stands, the blimp, the map.

import * as T from '../../vendor/three.js';
import { SEAT, solidAt } from '../me.js';
import { fenceR, clamp, lerp } from '../geometry.js';

const turnTo = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a)), ease = (k) => k * k * (3 - 2 * k);
const ROUND = [[0, 0], [4, 0], [-4, 0], [0, 4], [0, -4]];   // eaves and rails stick out a little
/** How high something stands at a point, for keeping the camera on your side of it: the outfield wall, the stands, the shed. */
function blocked(x, y, z, ups) { const r = Math.hypot(x, y), th = Math.atan2(x, y); if (Math.abs(th) <= Math.PI / 4 && Math.abs(r - fenceR(th)) < 4) return z < 17; for (const [a, b] of ROUND) if (z < solidAt(x + a, y + b, ups) + 1.5) return true; return false; }

export class Camera {
  constructor() { this.cam = new T.PerspectiveCamera(50, 1, 1, 5200); this.yaw = 1.2; this.pitch = 0.3; this.zoom = 1; this.looked = 9; this.auto = true; this.mode = ''; this.eye = [0, 0, 0]; this.aim = [0, 0, 0]; this.blend = 1; this.from = null; this.off = 0; this.watchT = 0; this.back = 1; this.map = { x: 0, y: 150, z: 1 }; this.t = 0; }
  size(w, h) { this.vw = w; this.vh = h; this.cam.aspect = w / h; }
  /** Look about: a drag, in pixels. */
  look(dx, dy) { if (this.mode === 'map') { const f = this.mapFt || 1; this.map.x = clamp(this.map.x - dx * f, -260, 260); this.map.y = clamp(this.map.y + dy * f * 1.15, -120, 430); return; } this.yaw = this.yaw - dx * 0.0062; this.pitch = clamp(this.pitch + dy * 0.0042, 0.03, 1.15); this.looked = 0; }
  zoomBy(f) { if (this.mode === 'map') this.map.z = clamp(this.map.z * f, 1, 4); else this.zoom = clamp(this.zoom / f, 0.55, 1.9); }
  /** Cut to where it belongs at once. */
  snap() { this.blend = 1; this.from = null; this.cut = true; }
  /** Come round to look this way, unhurried. */
  face(yaw) { this.wish = yaw; }
  behind(h) { this.yaw = h; this.pitch = 0.3; this.looked = 9; this.wish = null; }

  /** s: { mode, x, y, z, h, v, turn, rider, still, insets, ball, phase, ups } in feet and radians. */
  update(dt, s) {
    this.t += dt; const tall = this.vh > this.vw, asp = this.vw / this.vh; let eye, aim, fov = tall ? 62 : asp > 1.9 ? 44 : 48;
    if (s.mode !== this.mode) { if (this.mode && !s.still && !this.cut) { this.from = { eye: [...this.eye], aim: [...this.aim], fov: this.cam.fov }; this.blend = 0; this.span = s.mode === 'map' || this.mode === 'map' ? 0.75 : this.mode === 'title' ? 2.1 : 1.5; } if (s.mode === 'map') this.map = { x: 0, y: 150, z: 1 }; this.mode = s.mode; }
    this.looked += dt; const free = Math.max(120, this.vh - s.insets.top - s.insets.bottom);
    if (s.mode === 'title') { const a = 2.36 + Math.sin(this.t * 0.05) * 0.17, R = tall ? 60 : 52; aim = [s.x, s.y, tall ? 12 : 9]; eye = [s.x + Math.cos(a) * R, s.y + Math.sin(a) * R, tall ? 15 : 11]; }
    // behind the tall drawing sheet only a strip is left: it fills with grass and lets the edges of the park go
    else if (s.mode === 'map') { const w = tall ? 515 : 640, h = tall ? 600 : 590; fov = 36; const side = s.insets.right || 0, tilt = 1.12, need = Math.max(w / (asp * 2 * (1 - side / this.vw)), h * Math.sin(tilt) * 0.5 * this.vh / Math.max(free, this.vh * 0.45)) / Math.tan(fov * Math.PI / 360) / this.map.z, m = this.map; aim = [m.x, m.y, 0]; eye = [m.x, m.y - Math.cos(tilt) * need, Math.sin(tilt) * need]; this.mapFt = 2 * need * Math.tan(fov * Math.PI / 360) / this.vh; }
    else if (s.mode === 'summary') { const a = -1.75 + Math.sin(this.t * 0.04) * 0.3, R = tall ? 520 : 440; fov = 42; aim = [0, 175, 0]; eye = [Math.cos(a) * R, 175 + Math.sin(a) * R, tall ? 330 : 250]; }
    else if (s.mode === 'visit') { aim = [...s.visit.aim]; const k = s.still ? 0 : (3.4 - s.visit.t) * 0.022; eye = s.visit.eye.map((q, i) => lerp(q, aim[i], k)); if (tall) eye = eye.map((q, i) => (i === 2 ? q * 1.25 : aim[i] + (q - aim[i]) * 1.35)); fov = tall ? 58 : 46; }
    else if (s.mode === 'blimp') { const a = -Math.PI / 2 + Math.sin(this.t * 0.1) * 0.12, R = tall ? 780 : 500; fov = tall ? 50 : 44; aim = [0, 235, 0]; eye = [Math.cos(a) * R * 0.34, 215 + Math.sin(a) * R * 0.34, R]; }
    else if (s.mode === 'seat') { const [sx, sy] = SEAT.at, [lx, ly] = SEAT.look, h = Math.atan2(ly - sy, lx - sx), hx = Math.cos(h), hy = Math.sin(h), b = s.ball; if (!this.gaze || this.blend === 0) this.gaze = [lx, ly, 6]; const want = b && !s.still ? [lerp(lx, b.x, 0.55), lerp(ly, b.y, 0.55), 6 + Math.min(60, b.z * 0.5)] : s.phase === 'fireworks' ? [30, 300, 120] : s.phase === 'stretch' ? [10, 90, 5] : [lx, ly, 6]; for (let i = 0; i < 3; i++) this.gaze[i] += (want[i] - this.gaze[i]) * Math.min(1, dt * 2.6);
      const o = this.looked < 6 ? turnTo(h, this.yaw) : 0, L = Math.hypot(this.gaze[0] - sx, this.gaze[1] - sy); if (this.looked >= 6) this.yaw = h; const g = Math.atan2(this.gaze[1] - sy, this.gaze[0] - sx) + clamp(o, -1.4, 1.4); fov = tall ? 66 : 50; eye = [sx - hx * 21 + hy * 2, sy - hy * 21 - hx * 2, SEAT.z + 19.5]; aim = [sx + Math.cos(g) * L, sy + Math.sin(g) * L, this.gaze[2]]; }
    else { // behind you, the mower, or somebody you are watching
      const r = s.rider, v = clamp(s.v / (r ? 62 : 58), 0, 1), resting = r ? 0.4 : 1.5; if (this.auto && this.looked > resting && s.v > 3 && !s.watch) { const d = turnTo(this.yaw, s.h); this.yaw += r ? d * Math.min(1, dt * 2.2) : Math.sin(d) * Math.min(1, dt * 0.95 * v) * (Math.abs(d) > 2.5 ? 0.2 : 1); if (this.looked > 2.5) this.pitch += ((r ? 0.33 : s.tool ? 0.44 : 0.27) - this.pitch) * Math.min(1, dt * 0.8); }
      if (this.wish != null) { const d = turnTo(this.yaw, this.wish); this.yaw += s.still ? d : d * Math.min(1, dt * 3.4); if (Math.abs(d) < 0.02 || this.looked < 0.2 || s.v > 3) this.wish = null; }
      const D = (r ? (tall ? 60 : 53) + v * 9 : (tall ? 41 : 40) + v * 4 + (s.watch ? 14 : 0)) * this.zoom, cp = Math.cos(this.pitch), sp = Math.sin(this.pitch), hx = Math.cos(this.yaw), hy = Math.sin(this.yaw), head = s.z + (r ? 9 : 9.6); let k = 1; const clear = (yaw) => { const cx = Math.cos(yaw) * cp * D, cy = Math.sin(yaw) * cp * D; for (let q = 0.12; q <= 1.0001; q += 0.08) if (blocked(s.x - cx * q, s.y - cy * q, head + sp * D * q + 1.5, s.ups)) return q - 0.1; return 1; }, at = (q) => [s.x - hx * cp * D * q, s.y - hy * cp * D * q, head + sp * D * q + 1.5];
      // something in the way: come in close, and drift round to whichever side has room
      k = Math.max(0.3, clear(this.yaw)); if (k < 0.8 && (this.looked > 0.6 || this.cut)) { let turn = 0, room = k + 0.12; for (const o of [0.3, -0.3, 0.65, -0.65, 1.1, -1.1]) { const c = clear(this.yaw + o); if (c > room) { room = c; turn = o; if (c >= 1) break; } } this.yaw += Math.sign(turn) * Math.min(Math.abs(turn), this.cut ? 9 : dt * 1.5); }
      this.back += (k - this.back) * Math.min(1, dt * (k < this.back ? 14 : 2.2)); if (s.still || this.cut) this.back = k; eye = at(this.back); if (this.back < 0.55) eye[2] += (0.55 - this.back) * 7; const lead = r ? 12 + v * 12 : 5; this.side = (this.side || 0) + ((s.tool ? 5 : 0) - (this.side || 0)) * Math.min(1, dt * 2.5); const ox = hy * this.side * this.back, oy = -hx * this.side * this.back;   // with a tool in hand you see past your own shoulder to the work
      eye[0] += ox; eye[1] += oy; aim = [s.x + hx * lead + ox * 0.6, s.y + hy * lead + oy * 0.6, head + (r ? 0.5 : 0.8) + (1 - this.back) * 1.2]; }
    if (this.from && this.blend < 1) { this.blend = Math.min(1, this.blend + dt / this.span); const k = ease(this.blend), F = this.from, arc = Math.sin(this.blend * Math.PI) * Math.min(60, Math.hypot(eye[0] - F.eye[0], eye[1] - F.eye[1]) * 0.16); eye = eye.map((q, i) => lerp(F.eye[i], q, k) + (i === 2 ? arc : 0)); aim = aim.map((q, i) => lerp(F.aim[i], q, k)); fov = lerp(F.fov, fov, k); }
    this.cut = false; this.eye = eye; this.aim = aim; const c = this.cam; c.fov = fov; c.position.set(eye[0], Math.max(2.5, eye[2]), -eye[1]); c.lookAt(aim[0], aim[2], -aim[1]);
    // what the panels cover does not count: the picture is centred in what is left
    const want = s.mode === 'title' ? 0 : (s.insets.bottom - s.insets.top) / 2; const wide = s.mode === 'follow' || s.mode === 'map' ? (s.insets.right || 0) / 2 : 0; this.offX = (this.offX || 0) + (wide - (this.offX || 0)) * (s.still ? 1 : Math.min(1, dt * 7)); this.off += (want - this.off) * (s.still ? 1 : Math.min(1, dt * 7)); c.setViewOffset(this.vw, this.vh, this.offX, this.off * (s.mode === 'seat' ? 0.4 : 1), this.vw, this.vh); c.updateProjectionMatrix(); c.updateMatrixWorld();
  }
}
