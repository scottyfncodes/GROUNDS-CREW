// Route planning: where a tool has to travel to finish an area. A route is a list of straight segments;
// `work` segments have the tool down (cutting, dragging, chalking), the rest are the links between them.

import { S2, MOUND, HOME, SKIN_R, RG, region, areaAt, chalkPaths, NAV, dist, FIELDERS } from './geometry.js';
import { FEEL, LAY } from './config.js';
import { lightOf, darkOf } from './surface.js';

export const PATTERN_DIRS = {
  classic: [[0, 1]], diagonal: [[S2, S2]], checker: [[0, 1], [1, 0]], diamonds: [[S2, S2], [-S2, S2]],
};

/** One set of parallel mower passes over the texels where inArea is true. */
function lanePass(inArea, dir, W, pass, from) {
  const [dx, dy] = dir, px = -dy, py = dx, lanes = [];
  for (let k = -30; k <= 30; k++) {
    const u = (k + 0.5) * W, runs = []; let start = null;
    for (let v = -470; v <= 470; v += 2) {
      let inside = false;
      for (const o of [-0.36, 0, 0.36]) { const uu = u + o * W; if (inArea(uu * px + v * dx, uu * py + v * dy)) { inside = true; break; } }
      if (inside && start === null) start = v; else if (!inside && start !== null) { if (v - 2 - start >= 6) runs.push([start - 3, v + 1]); start = null; }
    }
    if (runs.length) lanes.push({ k, runs });
  }
  const pt = (k, v) => { const u = (k + 0.5) * W; return [u * px + v * dx, u * py + v * dy]; };
  const build = (rev, startUp) => { const segs = []; let up = startUp;
    for (const lane of rev ? [...lanes].reverse() : lanes) { const runs = up ? lane.runs : [...lane.runs].reverse();
      runs.forEach((r, n) => { const v0 = up ? r[0] : r[1], v1 = up ? r[1] : r[0]; segs.push({ a: pt(lane.k, v0), b: pt(lane.k, v1), work: true, k: lane.k, dir, W, pass, endOfLane: n === runs.length - 1 }); }); up = !up; }
    return segs; };
  let best = null, bd = Infinity;
  for (const rev of [false, true]) for (const up of [true, false]) { const s = build(rev, up); if (!s.length) continue; const d = dist(s[0].a, from); if (d < bd) { bd = d; best = s; } }
  return best || [];
}

/** Fan arcs: concentric lanes around home plate, swept foul line to foul line, alternating direction, inside out. */
function arcPass(inArea, W, from) {
  const lanes = [];
  for (let k = 1; k < 30; k++) { const r = (k + 0.5) * W, n = Math.max(8, Math.ceil((r * Math.PI / 2) / 5)), runs = []; let cur = null;
    for (let i = 0; i <= n; i++) { const a = -Math.PI / 4 + (i / n) * Math.PI / 2, ok = [-0.34, 0, 0.34].some((o) => inArea(Math.sin(a) * (r + o * W), Math.cos(a) * (r + o * W)));
      if (ok && i < n) (cur || (cur = [])).push(a); else if (cur) { if (cur.length > 1) runs.push(cur); cur = null; } }
    if (runs.length) lanes.push({ k, r, runs }); }
  const segs = []; let fwd = true;
  if (lanes.length && from[0] > 0) fwd = false;
  for (const lane of lanes) { const runs = fwd ? lane.runs : [...lane.runs].reverse().map((r) => [...r].reverse());
    runs.forEach((run, ri) => { const pts = run.map((a) => [Math.sin(a) * lane.r, Math.cos(a) * lane.r]);
      for (let i = 0; i < pts.length - 1; i++) segs.push({ a: pts[i], b: pts[i + 1], work: true, arc: { k: lane.k }, W, pass: 1, endOfLane: ri === runs.length - 1 && i === pts.length - 2, lane: i === pts.length - 2 ? pts : null }); });
    fwd = !fwd; }
  return segs;
}

function link(segs) {
  const out = [];
  segs.forEach((s, i) => { if (i && dist(segs[i - 1].b, s.a) > 0.5) out.push({ a: segs[i - 1].b, b: s.a, work: false }); out.push(s); });
  return out;
}

/**
 * A design pass: back over each lane that crosses one tone of the drawing, blades down only over its squares. The dark
 * squares are mown back down the lanes the other way; the cross-cut squares are mown across them, side-on to the light.
 * Lanes are numbered as lanePass and the surface number them, so each segment cuts the lane it drives.
 */
function designPass(inArea, mask, W, from, dir = [0, 1], tone = 1) {
  const [dx, dy] = dir, px = -dy, py = dx, at = (u, v) => [u * px + v * dx, u * py + v * dy], lanes = [];
  for (let k = -30; k <= 30; k++) { const spans = []; let start = null;
    for (let v = -470; v <= 470; v += 2) { let hit = false; for (const o of [-0.4, -0.15, 0.15, 0.4]) { const [x, y] = at((k + 0.5 + o) * W, v); if (inArea(x, y) && mask(x, y)) { hit = true; break; } }
      if (hit && start === null) start = v; else if (!hit && start !== null) { spans.push([start - 2, v]); start = null; } }
    if (spans.length) lanes.push({ k, spans }); }
  const segs = []; let up = false;
  if (lanes.length && dist(at((lanes[0].k + 0.5) * W, lanes[0].spans[0][0]), from) > dist(at((lanes[lanes.length - 1].k + 0.5) * W, lanes[lanes.length - 1].spans[0][0]), from)) lanes.reverse();
  for (const lane of lanes) { const u = (lane.k + 0.5) * W, spans = up ? lane.spans : [...lane.spans].reverse();
    spans.forEach((sp, n) => { const a = up ? sp[0] : sp[1], b = up ? sp[1] : sp[0]; segs.push({ a: at(u, a), b: at(u, b), work: true, k: lane.k, dir, W, pass: 3, tone, endOfLane: n === spans.length - 1 }); });
    up = !up; }
  return segs;
}
/** The way the cross-cut squares are mown: across the outfield, so the blades lie side-on to the light. */
export const CROSS_DIR = [1, 0];

/**
 * How a pattern lays every point of an area once the crew is done: a unit lay vector. Lanes alternate light and
 * dark; a second set of passes blends over the first (a checkerboard); arcs alternate; a design lies dark where drawn
 * (side-on where cross-cut). `design` answers the drawing's tone at a point: 0, 1 dark, 2 cross-cut.
 * Used for the tidy-up at the end of a job and for the preview, so both match what the passes themselves leave.
 */
export function patternLay(areaKey, pattern, W, design = null) {
  const L = LAY.LIGHT_DIR, up = [0, 1];
  // a design lies dark where drawn dark, and where cross-cut, side-on to the light: a crossing pass over the light ground
  if (pattern === 'design' && design) { const lt = lightOf(up), dk = darkOf(up), xc = darkOf(CROSS_DIR), cx = xc[0] + lt[0] * LAY.CREW * LAY.KEEP, cy = xc[1] + lt[1] * LAY.CREW * LAY.KEEP, cm = Math.hypot(cx, cy), cr = [cx / cm, cy / cm];
    return (x, y) => { const t = design(x, y); return t === 2 ? cr : t ? dk : lt; }; }
  const lane = (dir) => { const lt = lightOf(dir), dk = darkOf(dir); return (x, y) => (Math.floor((x * -dir[1] + y * dir[0]) / W) & 1 ? lt : dk); };
  if (areaKey === 'foul') { const pl = lane([-S2, S2]), pr = lane([S2, S2]); return (x, y) => (x < 0 ? pl(x, y) : pr(x, y)); }
  if (pattern === 'arcs') return (x, y) => (Math.floor(Math.hypot(x, y) / W) & 1 ? [L[0], L[1]] : [-L[0], -L[1]]);
  const dirs = PATTERN_DIRS[pattern] || PATTERN_DIRS.classic, p1 = lane(dirs[0]), p2 = dirs[1] ? lane(dirs[1]) : null;
  if (!p2) return p1;
  return (x, y) => { const a = p1(x, y), b = p2(x, y), vx = b[0] + a[0] * LAY.KEEP, vy = b[1] + a[1] * LAY.KEEP, m = Math.hypot(vx, vy) || 1; return [vx / m, vy / m]; };
}

/**
 * The crew's route for an area in a pattern. `need` (finishing an outfield you started) narrows it to grass still long
 * ({ long }), the drawing's squares not yet traced ({ untraced }), and lays the lanes your way round ({ flip }). `half` (1 or
 * 2) is one direction of a two-way cut alone, for a cut split between two mowers.
 */
export function mowRoute(areaKey, pattern, W, from = NAV.gateIn, design = null, need = null, half = 0) {
  let segs = [];
  const layAt = patternLay(areaKey, pattern, W, design), long = need ? need.long : () => true, mark = (list, only = !!need) => list.map((sg) => ({ ...sg, flip: need ? need.flip : false, only }));
  if (areaKey === 'foul') {
    const L = lanePass((x, y) => x < 0 && areaAt(x, y) === 'foul', [-S2, S2], W, 1, from);
    const R = lanePass((x, y) => x >= 0 && areaAt(x, y) === 'foul', [S2, S2], W, 1, L.length ? L[L.length - 1].b : from);
    segs = L.concat(R);
  } else if (pattern === 'design' && design) {
    // the crew's design: a solid ground, every lane mown up and down and laid light, then back over the drawing's squares
    // (finishing one you started, just those not traced yet) to lay them dark
    const inArea = (x, y) => areaAt(x, y) === areaKey, base = mark(lanePass((x, y) => inArea(x, y) && long(x, y), [0, 1], W, 4, from));
    const where = need ? (x, y) => inArea(x, y) && need.untraced(x, y) : inArea, dark = mark(designPass(where, (x, y) => design(x, y) === 1, W, base.length ? base[base.length - 1].b : from), false);
    const last = dark.length ? dark[dark.length - 1].b : base.length ? base[base.length - 1].b : from;
    segs = base.concat(dark, mark(designPass(where, (x, y) => design(x, y) === 2, W, last, CROSS_DIR, 2), false));
  } else if (pattern === 'arcs') {
    segs = mark(arcPass((x, y) => areaAt(x, y) === areaKey && long(x, y), W, from));
  } else {
    // a crossing pattern's second set of passes crosses everything, yours included
    const dirs = PATTERN_DIRS[pattern] || PATTERN_DIRS.classic, inArea = (x, y) => areaAt(x, y) === areaKey;
    // `half`: one direction of a two-way cut, over all of it, laid as a crossing pass (the other mower has the other direction)
    if (half && dirs[half - 1]) return { segs: link(mark(lanePass(inArea, dirs[half - 1], W, 2, from))), layAt };
    dirs.forEach((d, n) => { segs = segs.concat(mark(lanePass(n ? inArea : (x, y) => inArea(x, y) && long(x, y), d, W, n + 1, segs.length ? segs[segs.length - 1].b : from), !!need && !n)); });
  }
  return { segs: link(segs), layAt };
}

/** Watering in a heat wave: set a sprinkler at each fielder's patch of the outfield and one in the infield, a slow circle at each. */
export const SPRINKLERS = [[-150, 245], [0, 300], [150, 245], [0, 112]];
export function waterRoute() {
  const segs = []; SPRINKLERS.forEach((c, spot) => { const n = 8; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2; segs.push({ a: [c[0] + Math.sin(a) * 3, c[1] - 6 + Math.cos(a) * 3], b: [c[0] + Math.sin(b) * 3, c[1] - 6 + Math.cos(b) * 3], work: true, spot: i === n - 1 ? spot : null }); } });
  return { segs: link(segs) };
}

export function dragRoute(from = NAV.gateIn) {
  const runs = [];
  for (let r = SKIN_R - 3.5; r >= 11; r -= FEEL.MAT_STEP) {
    const n = Math.ceil((2 * Math.PI * r) / 2.5); let cur = null;
    for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2, x = MOUND[0] + Math.sin(a) * r, y = MOUND[1] + Math.cos(a) * r, ok = i < n && region(x, y) === RG.SKIN;
      if (ok) (cur || (cur = [])).push([x, y]); else if (cur) { if (cur.length > 2) runs.push(cur); cur = null; } }
  }
  const segs = []; let pos = from;                                   // nearest end next, so the mat never doubles back far
  while (runs.length) { let bi = 0, flip = false, bd = Infinity; runs.forEach((run, i) => { const d0 = dist(pos, run[0]), d1 = dist(pos, run[run.length - 1]); if (d0 < bd) { bd = d0; bi = i; flip = false; } if (d1 < bd) { bd = d1; bi = i; flip = true; } });
    const run = runs.splice(bi, 1)[0]; if (flip) run.reverse();
    for (let i = 0; i < run.length - 1; i++) segs.push({ a: run[i], b: run[i + 1], work: true }); pos = run[run.length - 1]; }
  return { segs: link(segs) };
}

export function rakeRoute() {
  const ring = (c, r, n) => { const p = []; for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2; p.push([c[0] + Math.sin(a) * r, c[1] + Math.cos(a) * r]); } return p; };
  const segs = [];
  for (const p of [ring(MOUND, 4.5, 12), ring(HOME, 7.5, 16), ring(HOME, 2, 6)]) for (let i = 0; i < p.length - 1; i++) segs.push({ a: p[i], b: p[i + 1], work: true });
  return { segs: link(segs) };
}

export function chalkRoute() {
  const segs = [];
  for (const p of chalkPaths()) for (let i = 0; i < p.pts.length - 1; i++) segs.push({ a: p.pts[i], b: p.pts[i + 1], work: true, endOfLane: i === p.pts.length - 2 && p.id.startsWith('line') });
  return { segs: link(segs) };
}

export const routeLength = (segs) => segs.reduce((n, s) => n + dist(s.a, s.b), 0);
