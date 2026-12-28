// Hands on the controls. Touch: the first finger down is a thumb stick that sits wherever it lands; a second finger, or one
// that starts high on the screen, looks around; a tap is a tap. Mouse: drag to look, wheel to step back, click to go there.
// Keys: WASD or the arrows. The page asks `move()` each frame which way the stick points and gives it to your feet, the
// tool in your hands or the mower.

import { FEEL } from './config.js';

const DIRS = { arrowup: 'u', w: 'u', arrowdown: 'd', s: 'd', arrowleft: 'l', a: 'l', arrowright: 'r', d: 'r' };
const typing = (e) => /^(INPUT|TEXTAREA)$/.test(e.target.tagName);

export class Input {
  /** `o.mode()` is 'foot', 'drive', 'map', 'look' (nothing to steer) or 'off'; `o.look(dx, dy)`, `o.zoom(f)`, `o.tap(x, y)`, `o.moved()` on a movement key. */
  constructor(canvas, o) {
    this.o = o; this.pts = new Map(); this.keys = new Set(); this.shift = false; this.byKeys = false; this.pinch = 0;
    canvas.addEventListener('pointerdown', (e) => this._down(e, canvas)); canvas.addEventListener('pointermove', (e) => this._move(e));
    for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, (e) => this._up(e)); canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); o.zoom(Math.exp(-e.deltaY * 0.0016)); }, { passive: false });
    // a movement key belongs to your feet, not to whatever button was pressed last
    addEventListener('keydown', (e) => { this.shift = e.shiftKey; const k = DIRS[e.key.toLowerCase()]; if (!k || typing(e) || e.metaKey || e.ctrlKey || e.altKey || !['foot', 'drive', 'map'].includes(o.mode())) return; this.keys.add(k); this.byKeys = true; o.moved(); e.preventDefault(); e.stopPropagation(); }, true);
    addEventListener('keyup', (e) => { this.shift = e.shiftKey; const k = DIRS[e.key.toLowerCase()]; if (k) this.keys.delete(k); }); addEventListener('blur', () => this.release());
    for (const t of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(t, (e) => e.preventDefault());   // iOS page zoom
    document.addEventListener('touchmove', (e) => { if (!e.target.closest || !e.target.closest('.sheet, .summary')) e.preventDefault(); }, { passive: false });
    document.addEventListener('dblclick', (e) => e.preventDefault());
  }
  /** Let go of everything: a sheet opened, the window lost focus, the game began. */
  release() { this.keys.clear(); for (const p of this.pts.values()) p.role = 'done'; }

  _stick() { for (const p of this.pts.values()) if (p.role === 'stick') return p; return null; }
  _down(e, canvas) {
    canvas.setPointerCapture(e.pointerId); const mode = this.o.mode(), x = e.clientX, y = e.clientY, tall = innerHeight > innerWidth, mouse = e.pointerType === 'mouse';
    const low = tall ? y > innerHeight * 0.36 : x < innerWidth * 0.55, steers = !this._stick() && (mode === 'drive' ? !(mouse && (this.byKeys || e.button)) : mode === 'foot' && !mouse && low);
    this.pts.set(e.pointerId, { x, y, x0: x, y0: y, far: 0, at: performance.now(), role: steers ? 'stick' : 'look' }); this.pinch = this._spread();
  }
  /** How far apart two looking fingers are, or 0. */
  _spread() { const a = [...this.pts.values()].filter((p) => p.role === 'look'); return a.length === 2 ? Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) : 0; }
  _move(e) {
    const p = this.pts.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; p.far = Math.max(p.far, Math.hypot(p.x - p.x0, p.y - p.y0));
    if (p.role === 'stick') { const d = Math.hypot(p.x - p.x0, p.y - p.y0), max = FEEL.STICK_PX * 1.25; if (d > max) { const k = 1 - max / d; p.x0 += (p.x - p.x0) * k; p.y0 += (p.y - p.y0) * k; } }   // the stick comes along with a thumb that runs out of room
    else if (p.role === 'look' && p.far > 7) { const was = this.pinch, now = this._spread(); if (was && now) { this.o.zoom(now / was); this.o.look(dx / 2, dy / 2); } else this.o.look(dx, dy); this.pinch = now; }
  }
  _up(e) { const p = this.pts.get(e.pointerId); if (!p) return; this.pts.delete(e.pointerId); this.pinch = this._spread(); if (e.type === 'pointerup' && p.role !== 'done' && p.far <= 8 && performance.now() - p.at < 450) this.o.tap(e.clientX, e.clientY); }

  /** Which way the stick or the keys point, [right, up], no longer than one; or null. */
  move() {
    const p = this._stick(); if (p) { const dx = p.x - p.x0, dy = p.y - p.y0, d = Math.hypot(dx, dy); if (d < FEEL.STICK_DEAD) return null; const m = Math.min(1, d / FEEL.STICK_PX); return [dx / d * m, -dy / d * m]; }
    const K = this.keys, x = (K.has('r') ? 1 : 0) - (K.has('l') ? 1 : 0), y = (K.has('u') ? 1 : 0) - (K.has('d') ? 1 : 0), m = Math.hypot(x, y); if (!m) return null; const s = this.shift ? 0.5 : 1; return [x / m * s, y / m * s];
  }
  /** The stick as it should be drawn, or null: only once a thumb means it. */
  get drawn() { const p = this._stick(); return p && (p.far > FEEL.STICK_DEAD || performance.now() - p.at > 180) ? { cx: p.x0, cy: p.y0, x: p.x, y: p.y } : null; }
}
