// Small things in the air (clippings, dust, chalk, water, sparks) and the flat layer over the picture that is always
// readable: floating words, notes, speech boards, the chevron over the last patch, the thumb stick.

import * as T from '../../vendor/three.js';
import { FEEL, PAL } from '../config.js';
import { clamp, lerp } from '../geometry.js';
import { drawFind, drawNote } from '../keepsakes.js';

const MAX = 700, C = new T.Color();
/** Every speck in one draw call: soft discs that face you, as big as they are in feet. */
export class Specks {
  constructor() {
    this.p = []; const g = this.g = new T.BufferGeometry(), b = (n) => { const a = new T.BufferAttribute(new Float32Array(MAX * n), n); a.setUsage(T.DynamicDrawUsage); return a; }; g.setAttribute('position', b(3)); g.setAttribute('tint', b(4)); g.setAttribute('size', b(2)); g.setDrawRange(0, 0); this.u = { px: { value: 500 } };
    const mat = (blend) => new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: blend, uniforms: this.u, vertexShader: 'attribute vec4 tint; attribute vec2 size; uniform float px; varying vec4 c; varying float soft; void main() { c = tint; soft = size.y; vec4 m = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * m; gl_PointSize = clamp(size.x * px / -m.z, 1.5, 420.); }',
      fragmentShader: 'varying vec4 c; varying float soft; void main() { float d = length(gl_PointCoord - .5) * 2.; float a = soft > .5 ? pow(max(0., 1. - d), 2.) : 1. - smoothstep(.72, 1., d); if (a * c.a < .01) discard; gl_FragColor = vec4(c.rgb, c.a * a);\n#include <colorspace_fragment>\n}' });
    this.mesh = new T.Points(g, mat(T.NormalBlending)); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; const h = this.hg = new T.BufferGeometry(); h.setAttribute('position', b(3)); h.setAttribute('tint', b(4)); h.setAttribute('size', b(2)); h.setDrawRange(0, 0); this.glow = new T.Points(h, mat(T.AdditiveBlending)); this.glow.frustumCulled = false; this.glow.renderOrder = 6; this.lights = [];
  }
  /** c: a colour; s: feet across; g: how it falls (1 is a clipping, 0 floats). */
  add(o) { if (this.p.length < MAX - 60 || o.must) { C.set(o.c); this.p.push({ vx: 0, vy: 0, vz: 0, g: 1, s: 0.6, a: 1, soft: 0, grow: 0, max: o.life, ...o, r: C.r, gg: C.g, b: C.b }); } }
  puff(x, y, z, c, n, spread, up, life, o = {}) { for (let i = 0; i < n; i++) this.add({ x: x + (Math.random() - 0.5) * spread, y: y + (Math.random() - 0.5) * spread, z, vx: (Math.random() - 0.5) * 9, vy: (Math.random() - 0.5) * 9, vz: up * (0.5 + Math.random()), life: life * (0.6 + Math.random() * 0.6), c, ...o }); }
  update(dt, light) {
    const G = this.g.attributes, H = this.hg.attributes; let n = 0, m = 0; const put = (A, i, p, a, s, k) => { A.position.setXYZ(i, p.x, p.z, -p.y); A.tint.setXYZW(i, p.r * k, p.gg * k, p.b * k, a); A.size.setXY(i, s, p.soft); };
    for (let i = this.p.length - 1; i >= 0; i--) { const p = this.p[i]; p.life -= dt; if (p.life <= 0) { this.p.splice(i, 1); continue; } p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vz -= 26 * p.g * dt; const f = 1 - dt * (p.drag || 0.6); p.vx *= f; p.vy *= f; if (p.g < 0.5) p.vz *= f; if (p.z < 0.15) { p.z = 0.15; p.vz = 0; p.vx *= 0.8; p.vy *= 0.8; } const k = p.life / p.max; if (p.glow) { if (m < MAX) put(H, m++, p, p.a * Math.min(1, k * 1.6), p.s, 1); } else if (n < MAX) put(G, n++, p, p.a * Math.min(1, k * 2), p.s + p.grow * (1 - k), light); }
    for (const l of this.lights) if (m < MAX) put(H, m++, l, l.a, l.s, 1); this.g.setDrawRange(0, n); this.hg.setDrawRange(0, m); for (const q of [G, H]) for (const k of ['position', 'tint', 'size']) q[k].needsUpdate = true;
  }
}

/** The flat layer: `at(x, y, z)` gives where a place in the park is on the screen, or null when it is behind you. */
export class Hud {
  constructor(canvas) { this.cv = canvas; this.g = canvas.getContext('2d'); this.floats = []; this.tunes = []; this.pops = []; this.stick = null; }
  size(w, h, dpr) { this.vw = w; this.vh = h; this.dpr = dpr; this.cv.width = Math.round(w * dpr); this.cv.height = Math.round(h * dpr); }
  clear() { this.floats.length = this.tunes.length = this.pops.length = 0; }
  draw(dt, t, o) {
    const g = this.g, at = o.at, still = o.still; g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); g.clearRect(0, 0, this.vw, this.vh); g.lineJoin = 'round'; if (o.flash > 0.01) { g.fillStyle = `rgba(255,240,200,${0.22 * o.flash})`; g.fillRect(0, 0, this.vw, this.vh); }
    for (const m of o.marks) this._mark(m, t, o); for (const b of o.bars) { const p = at(b.x, b.y, b.z); if (!p) continue; const w = 38; g.fillStyle = PAL.fadedNavy; pill(g, p[0] - w / 2 - 2, p[1] - 5, w + 4, 9); g.fillStyle = PAL.vintageCream; pill(g, p[0] - w / 2, p[1] - 3, w, 5); g.fillStyle = PAL.brassYellow; pill(g, p[0] - w / 2, p[1] - 3, Math.max(5, w * b.v), 5); }
    for (const b of o.says) { const p = at(b.x, b.y, b.z); if (p) this._bubble(p[0], p[1], b.text, b.t, o); }
    for (let i = this.tunes.length - 1; i >= 0; i--) { const n = this.tunes[i]; n.t += dt; if (n.t > 1.5) { this.tunes.splice(i, 1); continue; } const p = at(n.x, n.y, n.z); if (p) drawNote(g, p[0] + n.side * (46 + (still ? 0 : n.t * 16 + Math.sin(n.t * 5) * 4)), p[1] - n.t * 58, 3, n.level, clamp((1.5 - n.t) * 1.6, 0, 1)); }
    for (let i = this.pops.length - 1; i >= 0; i--) { const n = this.pops[i]; n.t += dt; if (n.t > 1.4) { this.pops.splice(i, 1); continue; } const p = at(n.x, n.y, 3); if (!p) continue; const k = Math.min(1, n.t / 0.28), s = 6.5 * (k < 1 ? 0.4 + k * 0.85 : 1.25 - Math.min(0.25, (n.t - 0.28) * 1.4)); g.globalAlpha = clamp((1.4 - n.t) * 3, 0, 1); drawFind(g, n.art, clamp(p[0], 50, this.vw - 50), Math.max(130, p[1] - 70 * k), s); g.globalAlpha = 1; }
    g.textAlign = 'center'; g.textBaseline = 'middle'; for (let i = this.floats.length - 1; i >= 0; i--) { const n = this.floats[i], life = n.big ? 2.4 : 1.5; n.t += dt; if (n.t > life) { this.floats.splice(i, 1); continue; } const p = at(n.x, n.y, n.z + n.t * (n.big ? 3 : 7)); if (!p) continue; const pop = still ? 1 : 1 + Math.max(0, 0.22 - n.t) * 1.6; g.font = `${(n.big ? 30 : 21) * pop}px "Alfa Slab One", serif`; g.globalAlpha = clamp((life - n.t) * 2, 0, 1); const w = g.measureText(n.text).width / 2 + 12, x = clamp(p[0], w, this.vw - w), y = clamp(p[1], o.insets.top + 50, this.vh - o.insets.bottom - 40); g.lineWidth = n.big ? 8 : 6; g.strokeStyle = PAL.fadedNavy; g.strokeText(n.text, x, y); g.fillStyle = PAL.brassYellow; g.fillText(n.text, x, y); g.globalAlpha = 1; }
    if (this.stick) this._stick(this.stick);
  }
  /** A brass pointer: over the place when you can see it, at the edge of the screen toward it when you cannot. */
  _mark(m, t, o) {
    const g = this.g, top = o.insets.top + 34, bot = this.vh - o.insets.bottom - 34, p = o.at(m.x, m.y, m.z || 0, true), side = o.side ?? 30, r = m.small ? 10 : 13; let cx = clamp(p[0], side, this.vw - side), cy = clamp(p[1], top, bot), off = p[2] || Math.hypot(cx - p[0], cy - p[1]) > 4; if (p[2]) { cx = p[0] < this.vw / 2 ? side : this.vw - side; cy = lerp(top, bot, 0.5); }
    const bob = o.still ? 0 : Math.sin(t * 5) * 4; g.save(); g.translate(cx, off ? cy : cy - 14 + bob); if (off) { g.rotate(p[2] ? (cx < this.vw / 2 ? Math.PI / 2 : -Math.PI / 2) : Math.atan2(p[1] - cy, p[0] - cx) - Math.PI / 2); g.translate(0, bob); } g.beginPath(); g.moveTo(-r, -r * 0.7); g.lineTo(r, -r * 0.7); g.lineTo(0, r * 0.8); g.closePath(); g.lineWidth = 7; g.strokeStyle = PAL.fadedNavy; g.stroke(); g.lineWidth = 2; g.fillStyle = g.strokeStyle = PAL.brassYellow; g.fill(); g.stroke(); g.restore();
  }
  _bubble(x, y, text, t, o) {
    const g = this.g; if (t <= 0 || x < -40 || x > this.vw + 40 || y < 0 || y > this.vh) return; g.save(); g.globalAlpha = Math.min(1, t * 3); g.font = '600 16px "Barlow Condensed", sans-serif'; const w = Math.ceil(g.measureText(text).width) + 22, h = 30, bx = clamp(x - w / 2, 8, this.vw - w - 8), by = Math.max(o.insets.top + 4, y - h - 9), tx = clamp(x, bx + 14, bx + w - 14);
    g.fillStyle = PAL.fadedNavy; pill(g, bx - 2, by - 2, w + 4, h + 4, 11); g.beginPath(); g.moveTo(tx - 9, by + h); g.lineTo(tx + 9, by + h); g.lineTo(tx, by + h + 11); g.fill(); g.fillStyle = PAL.vintageCream; pill(g, bx, by, w, h, 9); g.beginPath(); g.moveTo(tx - 6, by + h - 1); g.lineTo(tx + 6, by + h - 1); g.lineTo(tx, by + h + 7); g.fill(); g.fillStyle = PAL.fadedNavy; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(text, bx + 11, by + h / 2 + 1); g.restore();
  }
  /** A chalk ring where your thumb came down, and a knob where it is now. */
  _stick(s) {
    const g = this.g, R = FEEL.STICK_PX, dx = s.x - s.cx, dy = s.y - s.cy, d = Math.hypot(dx, dy), k = d > R ? R / d : 1; g.save(); g.fillStyle = 'rgba(43,58,85,.16)'; g.strokeStyle = 'rgba(247,243,232,.62)'; g.lineWidth = 2.5; g.beginPath(); g.arc(s.cx, s.cy, R, 0, 6.3); g.fill(); g.stroke(); g.fillStyle = 'rgba(247,243,232,.92)'; g.strokeStyle = 'rgba(43,58,85,.55)'; g.lineWidth = 2; g.beginPath(); g.arc(s.cx + dx * k, s.cy + dy * k, 23, 0, 6.3); g.fill(); g.stroke(); g.restore();
  }
}
function pill(g, x, y, w, h, r = h / 2) { g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); }
