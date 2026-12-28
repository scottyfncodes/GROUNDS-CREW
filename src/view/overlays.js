// What is laid over the grass to read it by: the part you have picked, the pattern you are choosing, the lanes you are
// driving. Each is worked out once, as a small picture of the field the ground lays over itself.

import * as T from '../../vendor/three.js';
import { FEEL } from '../config.js';
import { AREAS, GW, GH, clamp, lerp } from '../geometry.js';
import { toneOf, wx, wy } from '../surface.js';
import { patternLay } from '../routes.js';
import { GUIDE_AXES } from '../drive.js';
import { toneAt } from '../design.js';

export class Overlays {
  constructor(sim, surface) { this.sim = sim; this.S = surface; this.made = {}; }
  /** `build` paints a half-size picture of the field; kept under its key, and older ones of its `kind` let go. */
  _make(kind, key, build) {
    const m = this.made[kind]; if (m && m.key === key) return m.tex; if (m) m.tex.dispose(); const w = GW >> 1, h = GH >> 1, D = new Uint8Array(w * h * 4); build(D, w, h);
    const tex = new T.DataTexture(D, w, h, T.RGBAFormat); tex.magFilter = T.LinearFilter; tex.minFilter = T.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.anisotropy = 8; tex.needsUpdate = true; this.made[kind] = { key, tex }; return tex;
  }
  area(area) {
    const S = this.S, id = AREAS[area].id; return this._make('over', 'a:' + area, (D, w, h) => { const inA = (i, j) => { if (i < 0 || j < 0 || i >= w || j >= h) return false; const q = (j * 2) * GW + i * 2; if (id === 6) return S.chalkM[q] || S.chalkM[q + 1] || S.chalkM[q + GW] || S.chalkM[q + GW + 1]; return S.area[q] === id; };
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const o = (j * w + i) * 4; D[o] = 255; D[o + 1] = 246; D[o + 2] = 214; if (id === 6) { let near = false; for (let b = -2; b <= 2 && !near; b++) for (let a = -2; a <= 2; a++) if (inA(i + a, j + b)) { near = true; break; } if (!near) continue; D[o] = 217; D[o + 1] = 164; D[o + 2] = 65; D[o + 3] = inA(i, j) ? 0 : 190; continue; }
        if (!inA(i, j)) continue; let edge = false; for (let k = 1; k < 4 && !edge; k++) edge = !inA(i - k, j) || !inA(i + k, j) || !inA(i, j - k) || !inA(i, j + k); D[o + 3] = edge ? 240 : 52; } });
  }
  preview(area, pattern) {
    const S = this.S, id = AREAS[area].id, dz = pattern === 'design', cells = dz ? this.sim.design.slice() : null, lay = patternLay(area, pattern, area === 'infield' ? FEEL.PUSH_WIDTH : FEEL.RIDER_WIDTH, dz ? (x, y) => toneAt(cells, x, y) : null);
    return this._make('over', `p:${area}:${pattern}:${dz ? this.sim.designV : ''}`, (D, w, h) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const q = (j * 2) * GW + i * 2; if (S.area[q] !== id) continue; const v = lay(wx(i * 2), wy(j * 2)), t = clamp(toneOf(v[0] * 127, v[1] * 127), 0, 1), o = (j * w + i) * 4; D[o] = lerp(38, 178, t); D[o + 1] = lerp(92, 214, t); D[o + 2] = lerp(48, 104, t); D[o + 3] = 215; } });
  }
  /** The lane edges of a pattern as dashed chalk; tracing a drawing, its squares to drive over instead. */
  guide(guide, stage) {
    const S = this.S, W = FEEL.RIDER_WIDTH, dz = guide === 'design', design = this.sim.design, dirs = dz ? GUIDE_AXES.classic : GUIDE_AXES[guide], line = (f) => f < 0.03 || f > 0.97, fr = (v) => ((v / W) % 1 + 1) % 1;
    return this._make('guide', `g:${guide}:${stage || ''}:${dz ? this.sim.designV : ''}`, (D, w, h) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const q = (j * 2) * GW + i * 2, o = (j * w + i) * 4; D[o] = 250; D[o + 1] = 246; D[o + 2] = 232; if (S.area[q] !== AREAS.outfield.id) continue; const x = wx(i * 2), y = wy(j * 2);
      if (dz) { const t = toneAt(design, x, y); if (t) { const e = toneAt(design, x + 2, y) !== t || toneAt(design, x - 2, y) !== t || toneAt(design, x, y + 2) !== t || toneAt(design, x, y - 2) !== t; D[o + 3] = e ? 215 : t === 2 ? (((x + y) / 4) & 1 ? 105 : 20) : 60; continue; } if (stage === 'trace') continue; }
      let on = false; if (guide === 'arcs') { const r = Math.hypot(x, y); on = line(fr(r)) && (Math.floor(Math.atan2(x, y) * r / 7) & 1) === 0; } else for (const d of dirs || []) { const u = x * -d[1] + y * d[0], v = x * d[0] + y * d[1]; if (line(fr(u)) && (Math.floor(v / 7) & 1) === 0) { on = true; break; } } if (on) D[o + 3] = 200; } });
  }
}
