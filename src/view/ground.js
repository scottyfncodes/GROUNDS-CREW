// The ground you walk on: one plane whose colour is worked out where you see it (so every edge stays crisp however close
// you stand), and the grass itself, tufts of it, standing round the camera. Both read the same small textures of the
// field's state, and only the texels a tool touched are sent to them.

import * as T from '../../vendor/three.js';
import { PAL, LAY } from '../config.js';
import { BOUNDS, GW, GH, BASE, MOUND, SKIN_R, S2, linePt, foulW, fenceR, clamp } from '../geometry.js';
import { hash2 } from '../surface.js';

const col = (h) => { const n = parseInt(h.slice(1), 16); return `vec3(${((n >> 16) / 255).toFixed(4)},${(((n >> 8) & 255) / 255).toFixed(4)},${((n & 255) / 255).toFixed(4)})`; };
const f = (n) => { const s = String(+n.toFixed(5)); return /[.e]/.test(s) ? s : s + '.'; };
/** What the outside map covers: feet, from the field's origin. */
const LOT = { x0: -480, y0: -240, size: 960 };
export const MOUND_H = 1.5;
/** How high the ground stands: flat, but for the mound. */
export const groundAt = (x, y) => { const d = Math.hypot(x - MOUND[0], y - MOUND[1]); return d < 11 ? MOUND_H * (1 - smooth(1.6, 11, d)) : 0; };
const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };

/** Where things are and what colour they are, for both shaders. p is feet on the ground: x toward first, y toward centre. */
const FIELD_GLSL = /* glsl */`
uniform sampler2D uState, uNoise, uLot; uniform float uParch, uWet, uTime;
const float S2 = ${f(S2)}, BASE = ${f(BASE)};
vec2 stateUv(vec2 p) { return vec2((p.x - ${f(BOUNDS.x0)}) / ${f(BOUNDS.x1 - BOUNDS.x0)}, (${f(BOUNDS.y1)} - p.y) / ${f(BOUNDS.y1 - BOUNDS.y0)}); }
vec2 lotUv(vec2 p) { return vec2((p.x - ${f(LOT.x0)}) / ${f(LOT.size)}, (p.y - ${f(LOT.y0)}) / ${f(LOT.size)}); }
float wallIn(vec2 p) {                       // feet inside the wall; less than nothing outside it
  float r2 = max(1e-4, dot(p, p)), r = sqrt(r2), ax = abs(p.x), t = (ax + p.y) * S2, d = (ax - p.y) * S2;
  if (d <= 0.) return 330. + 70. * (p.y * p.y - p.x * p.x) / r2 - r;
  if (t < 0.) return 62. - r;
  return min(330. - t, (t < 110. ? 62. : 62. - (t - 110.) / 220. * 48.) - d);
}
float cutouts(vec2 p) { float ax = abs(p.x); return min((BASE - 6. - ax - abs(p.y - BASE)) * S2, min(length(vec2(ax - BASE, p.y - BASE)), length(vec2(p.x, p.y - 2. * BASE))) - 13.); }
float trackIn(vec2 p, float w) { return (abs(p.x) <= p.y ? 16. : 9.) - w; }
float clayIn(vec2 p) {                       // feet inside the infield dirt, the mound or the plate circle
  float ax = abs(p.x), dm = length(p - vec2(${f(MOUND[0])}, ${f(MOUND[1])})), skin = max(min(${f(SKIN_R)} - dm, 3. - (ax - p.y) * S2), 13. - length(vec2(ax - BASE, p.y - BASE)));
  return max(min(skin, -cutouts(p)), max(9. - dm, 13. - length(p)));
}
vec3 grassCol(float ro, vec2 lay, float broad, float clump) {
  float m = length(lay), t0 = .5 + dot(lay, vec2(${f(LAY.LIGHT_DIR[0])}, ${f(LAY.LIGHT_DIR[1])})) * ${f(LAY.CONTRAST)}, rolled = smoothstep(.9, .97, m), tn = mix(clamp(t0, 0., 1.), .5 + (t0 - .5) * ${f(LAY.ROLL_POP)}, rolled);
  vec3 cut = mix(${col(PAL.cutDark)}, ${col(PAL.freshCut)}, clamp(tn, 0., 1.));
  cut = mix(cut, ${col(PAL.sunlit)}, min(${f(LAY.ROLL_HI)}, max(0., tn - 1.) * 1.6)); cut = mix(cut, ${col(PAL.shadowGreen)}, min(${f(LAY.ROLL_LO)}, max(0., -tn) * .8));
  cut = mix(cut, ${col(PAL.dryGrass)}, uParch * (.5 - .25 * ro));
  float w = min(1., ro * 1.3), dry = max(0., (ro - .86) * 2.2), deep = .42 - broad * 1.1 + clump * .5;
  vec3 tall = mix(${col(PAL.mutedOlive)}, ${col(PAL.shadowGreen)}, deep) + (${col(PAL.dryGrass)} - ${col(PAL.mutedOlive)}) * dry;
  return mix(cut, mix(tall, cut, .14 * w), w);
}
vec3 lawnCol(float lush, float broad, float clump) { return mix(vec3(.545, .69, .37), mix(vec3(.42, .585, .3), vec3(.31, .47, .25), .5 - broad + clump * .4), lush); }
`;
const toLinear = (rgb) => `mix(pow((${rgb} + .055) / 1.055, vec3(2.4)), ${rgb} / 12.92, vec3(lessThan(${rgb}, vec3(.04045))))`;

const GROUND_GLSL = /* glsl */`
varying vec3 vAt; uniform sampler2D uOver, uGuide; uniform float uOverOn, uGuideOn; uniform vec4 uTuft; uniform vec4 uSheen[3]; uniform vec4 uSheenB[3];
vec4 fieldAt(vec2 p) {
  vec4 n1 = texture2D(uNoise, p / 61.), n2 = texture2D(uNoise, p / 23. + .37), n3 = texture2D(uNoise, p / 7.3);
  float aa = max(length(fwidth(p)) * .6, .04), far = smoothstep(.12, .9, aa), broad = n1.g - .5, clump = n2.b - .5, wob = (n3.g - .5) * .9;
  float w = wallIn(p), trackD = trackIn(p, w), clayD = clayIn(p);
  vec4 st = texture2D(uState, stateUv(p)); vec2 lay = (st.gb * 255. - 128.) / 127.; float ro = st.r;
  // grass: the two greens of the cut by which way the blades lie, fine streaks along the lay, clumps where it is long
  vec2 ax = length(lay) > .05 ? normalize(lay) : vec2(0., 1.); if (ax.y < 0.) ax = -ax; vec2 sp = vec2(p.x * ax.y - p.y * ax.x, dot(p, ax) * .16);
  float streak = (texture2D(uNoise, sp / 9.).a - .5) * .11 * (1. - far * .7), w1 = min(1., ro * 1.3);
  vec3 g = grassCol(ro, lay, broad, clump); g += mix(streak + broad * .05, clump * .15 + (n3.b - .5) * .12, w1) * vec3(1., 1., .55);
  float near = 1. - smoothstep(uTuft.z * .62, uTuft.z, distance(p, uTuft.xy)); g *= 1. - near * mix(.035, .3, w1) * uTuft.w;   // between the tufts you see down into the shade
  vec3 c = g;
  // dirt: the groomed rings of the drag, or scuffed and cleat-marked, darker where it is wet
  float dm = length(p - vec2(${f(MOUND[0])}, ${f(MOUND[1])})), dp = length(p), rr = dp < 13. ? dp : dm, sc = st.r, ringW = dm < 9. || dp < 13. ? 1.8 : 2.4;
  float ring = smoothstep(-.08, .08, sin(rr / ringW * 3.14159)), comb = (.5 + .5 * sin(rr * 7.)) * (1. - far);
  vec3 smoothD = mix(${col(PAL.groomedEarth)}, mix(${col(PAL.groomedEarth)}, ${col(PAL.terracotta)}, .24), ring) * (1. - comb * .055) + (n3.r - .5) * .025;
  float blot = smoothstep(.5, .78, n2.g * .6 + n3.b * .4) * .75, crumb = smoothstep(.72, .86, texture2D(uNoise, p / 5.1).r) * (1. - far);
  vec3 rough = mix(${col(PAL.richClay)}, ${col(PAL.scuffDark)}, blot) + (n3.r - .5) * .09 + crumb * vec3(.1, .07, .05);
  vec3 clay = mix(smoothD, rough, sc);
  float turfEdge = max(-clayD, -trackD);
  vec3 track = ${col(PAL.dustyCinnamon)} * (.98 + broad * .16) + (n3.r - .5) * .05 + crumb * .06;
  clay *= mix(vec3(1.), vec3(.62, .58, .62), uWet * .8); track *= mix(1., .8, uWet);
  float isTrack = smoothstep(-aa, aa, trackD + wob * .5); c = mix(c, track * (1. - .22 * smoothstep(1.6, 0., trackD)), isTrack);
  float isClay = smoothstep(-aa, aa, clayD + wob * .35); c = mix(c, clay * (1. - .24 * smoothstep(1.3, 0., clayD) * step(trackD, 0.)), isClay);
  // chalk: crisp when it is fresh, broken where it has been scuffed
  float ck = st.a, lines = smoothstep(.12, .4, ck) * mix(smoothstep(.42, .62, n3.r + ck * .45), 1., smoothstep(.62, .85, ck)); c = mix(c, ${col(PAL.chalkWhite)}, lines * .96);
  // outside the wall: the yard, the paths, the lawn and the meadow
  vec4 lot = texture2D(uLot, lotUv(p)); vec2 q = abs(p - vec2(${f(LOT.x0 + LOT.size / 2)}, ${f(LOT.y0 + LOT.size / 2)})) / ${f(LOT.size / 2)}; if (max(q.x, q.y) > .995) lot = vec4(0., 0., 1., 1.);
  vec3 lawn = lawnCol(lot.b, broad, clump) + (n3.b - .5) * .07; lawn *= 1. - near * mix(.03, .22, lot.b) * uTuft.w;
  float e = max(aa / 3., .07), gravel = smoothstep(.5 - e, .5 + e, lot.r + (n3.g - .5) * .22), yard = smoothstep(.5 - e, .5 + e, lot.g + (n3.g - .5) * .26);
  lawn = mix(lawn, mix(vec3(.80, .745, .60), vec3(.70, .635, .49), n2.b) + (n3.r - .5) * .09 + crumb * .07, gravel); lawn = mix(lawn, vec3(.70, .52, .38) + (n3.r - .5) * .08 + broad * .1, yard * (1. - gravel));
  float inside = smoothstep(-aa, aa, w); c = mix(lawn, c, inside);
  c *= 1. - .34 * exp(-abs(w) * .55);          // the wall stands on it
  // overlays: the guide's lanes, what you have picked, the pattern you are about to mow
  if (uGuideOn > 0.) { vec4 o = texture2D(uGuide, stateUv(p)); c = mix(c, o.rgb, o.a * uGuideOn * inside); }
  if (uOverOn > 0.) { vec4 o = texture2D(uOver, stateUv(p)); c = mix(c, o.rgb, o.a * uOverOn * inside); }
  // a finished stripe catches the light: a flash along it, and a glint that runs back down
  for (int i = 0; i < 3; i++) if (uSheenB[i].x > 0.) { vec2 A = uSheen[i].xy, B = uSheen[i].zw, d = B - A; float L = length(d); d /= max(1., L); float a = dot(p - A, d), o = abs(dot(p - A, vec2(-d.y, d.x)));
    float in2 = step(0., a) * step(a, L) * smoothstep(uSheenB[i].z, uSheenB[i].z - .8, o); c = mix(c, vec3(1., .99, .85), in2 * (1. - isTrack) * (1. - isClay) * uSheenB[i].x * (.35 + .9 * exp(-pow((a - (1. - uSheenB[i].y) * L) / 16., 2.)))); }
  float puddle = 0.; if (uWet > .03) { puddle = smoothstep(.60, .66, n1.b * .62 + n2.g * .3 + uWet * .1) * isClay * step(.5, inside) * smoothstep(.0, .3, uWet); c = mix(c, vec3(.52, .60, .66), puddle * .7); }
  return vec4(c, puddle);
}`;

/** A tile of random numbers, the same every time: r fine, g soft, b clumps, a streaks. */
function noiseTexture() {
  const N = 256, D = new Uint8Array(N * N * 4), tile = (x, y, p, s) => { const X = x * p / N, Y = y * p / N, xi = Math.floor(X), yi = Math.floor(Y), u = (v) => v * v * (3 - 2 * v), h = (a, b) => hash2(((a % p) + p) % p, ((b % p) + p) % p, s), a = u(X - xi), b = u(Y - yi); return (h(xi, yi) * (1 - a) + h(xi + 1, yi) * a) * (1 - b) + (h(xi, yi + 1) * (1 - a) + h(xi + 1, yi + 1) * a) * b; };
  const o = (v) => clamp(Math.round(v * 255), 0, 255);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = (y * N + x) * 4; D[i] = o(hash2(x, y, 31)); D[i + 1] = o(tile(x, y, 8, 1) * 0.55 + tile(x, y, 16, 2) * 0.3 + tile(x, y, 32, 3) * 0.15); D[i + 2] = o(tile(x, y, 32, 4) * 0.6 + tile(x, y, 64, 5) * 0.4); D[i + 3] = o(tile(x, y, 128, 6) * 0.6 + hash2(x, y >> 2, 7) * 0.4); }
  const t = new T.DataTexture(D, N, N, T.RGBAFormat); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}

/** Outside the wall, painted once: red paths, green bare yard, blue how long the grass is left. */
function lotTexture() {
  const N = 1024, k = N / LOT.size, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d', { willReadFrequently: true }), X = (x) => (x - LOT.x0) * k, Y = (y) => N - (y - LOT.y0) * k;
  const line = (pts, w, style) => { g.strokeStyle = style; g.lineWidth = w * k; g.lineCap = g.lineJoin = 'round'; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1])))); g.stroke(); };
  g.fillStyle = 'rgb(0,0,255)'; g.fillRect(0, 0, N, N); g.globalCompositeOperation = 'source-over'; g.filter = `blur(${5 * k}px)`;
  // the mown lawn hugs the wall; beyond the ring path the meadow is left long
  const ring = (off, a0 = -Math.PI / 4, a1 = Math.PI / 4, n = 40) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n, r = fenceR(a) + off; return [Math.sin(a) * r, Math.cos(a) * r]; });
  g.fillStyle = '#000'; const lawn = [...ring(48), [292, 190], [236, 20], [186, -84], [110, -160], [-110, -160], [-186, -84], [-262, 10], [-300, 90], [-300, 190]]; g.beginPath(); lawn.forEach((p, i) => (i ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1])))); g.closePath(); g.fill();
  g.filter = `blur(${2.2 * k}px)`; g.globalCompositeOperation = 'lighter';
  const PATH = 'rgb(255,0,0)', YARD = 'rgb(0,255,0)';
  line(ring(34), 11, PATH); line([ring(34)[0], [-292, 226], [-286, 168], [-270, 140]], 11, PATH); line([ring(34)[40], [290, 220], [262, 120], [214, 14], [178, -50]], 11, PATH);   // the walk round the back of the park
  line([[-150, -70], [-120, -128], [-60, -152], [60, -152], [120, -128], [178, -50]], 12, PATH); line([[0, -138], [0, -260]], 28, PATH); line([[-268, 60], [-222, 6], [-150, -70]], 11, PATH);
  g.fillStyle = YARD; g.beginPath(); [[-276, 56], [-186, 50], [-168, 96], [-184, 128], [-236, 100], [-276, 136]].forEach((p, i) => (i ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1])))); g.closePath(); g.fill();
  g.beginPath(); [linePt(1, 226, foulW(226) + 5), linePt(1, 300, foulW(300) + 5), linePt(1, 300, foulW(300) + 22), linePt(1, 226, foulW(226) + 22)].forEach((p, i) => (i ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1])))); g.closePath(); g.fill();   // the bullpen
  g.beginPath(); g.moveTo(X(144), Y(-46)); for (const p of [[194, -46], [194, -84], [144, -84]]) g.lineTo(X(p[0]), Y(p[1])); g.closePath(); g.fillStyle = PATH; g.fill();
  const t = new T.CanvasTexture(c); t.colorSpace = T.NoColorSpace; t.minFilter = T.LinearMipmapLinearFilter; t.anisotropy = 4;
  const D = g.getImageData(0, 0, N, N).data; return { tex: t, at: (x, y) => { const i = Math.floor(X(x)), j = Math.floor(Y(y)); if (i < 0 || j < 0 || i >= N || j >= N) return [0, 0, 1]; const o = (j * N + i) * 4; return [D[o] / 255, D[o + 1] / 255, D[o + 2] / 255]; } };
}

export class Ground {
  constructor(renderer, surface, tier) {
    this.gl = renderer; this.S = surface; this.data = new Uint8Array(GW * GH * 4); this.group = new T.Group();
    this.state = new T.DataTexture(this.data, GW, GH, T.RGBAFormat); this.state.magFilter = T.LinearFilter; this.state.minFilter = T.LinearMipmapLinearFilter; this.state.generateMipmaps = true; this.state.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    this.lot = lotTexture(); this.blank = new T.DataTexture(new Uint8Array(4), 1, 1); this.blank.needsUpdate = true;
    const v4 = (n) => Array.from({ length: n }, () => new T.Vector4());
    this.u = { uState: { value: this.state }, uNoise: { value: noiseTexture() }, uLot: { value: this.lot.tex }, uParch: { value: 0 }, uWet: { value: 0 }, uTime: { value: 0 }, uOver: { value: this.blank }, uGuide: { value: this.blank }, uOverOn: { value: 0 }, uGuideOn: { value: 0 },
      uTuft: { value: new T.Vector4(0, 0, 100, 1) }, uSheen: { value: v4(3) }, uSheenB: { value: v4(3) }, uCentre: { value: new T.Vector2() }, uEye: { value: new T.Vector2() }, uPush: { value: v4(8) }, uWind: { value: 1 }, uStep: { value: 1.3 } };
    this._plane(); this._tufts(tier); this._fill([[0, 0, GW - 1, GH - 1]]); surface.dirty = null; this.state.needsUpdate = true;
  }

  _plane() {
    const mat = new T.MeshLambertMaterial({ color: 0xffffff }); mat.onBeforeCompile = (s) => { Object.assign(s.uniforms, this.u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = (modelMatrix * vec4(position, 1.)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${FIELD_GLSL}${GROUND_GLSL}`).replace('#include <map_fragment>', `vec4 fc = fieldAt(vec2(vAt.x, -vAt.z)); vec3 sc = clamp(fc.rgb, 0., 1.); diffuseColor.rgb = ${toLinear('sc')};`); };
    const flat = new T.PlaneGeometry(5200, 5200, 1, 1); flat.rotateX(-Math.PI / 2); const m = new T.Mesh(flat, mat); m.receiveShadow = true; m.renderOrder = -2; this.group.add(m);
    const bump = new T.CircleGeometry(12, 40, 0, Math.PI * 2), rings = 10, pos = [], idx = []; bump.dispose();
    for (let r = 0; r <= rings; r++) for (let a = 0; a < 40; a++) { const d = 11.2 * r / rings, th = a / 40 * Math.PI * 2, x = MOUND[0] + Math.cos(th) * d, y = MOUND[1] + Math.sin(th) * d; pos.push(x, groundAt(x, y) + (r < rings ? 0.02 : -0.05), -y); if (r < rings) { const i = r * 40 + a, j = r * 40 + (a + 1) % 40; idx.push(i, i + 40, j, j, i + 40, j + 40); } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); const b = new T.Mesh(g, mat); mat.side = T.DoubleSide; b.receiveShadow = true; this.group.add(b); this.mat = mat;
  }

  /** The grass round the camera: a square of tufts that slides along with it, each one always the same tuft where it stands. */
  _tufts(tier) {
    const n = tier > 1 ? 232 : tier > 0 ? 168 : 120, step = tier > 1 ? 1.15 : 1.3; this.R = n * step / 2; this.u.uStep.value = step; this.n = n;
    const pos = [], idx = [], side = [], blades = tier > 0 ? 5 : 4; for (let b = 0; b < blades; b++) { const a = b / blades * Math.PI * 2 + b * 0.7, r = 0.16 + (b % 3) * 0.17, h = 0.72 + ((b * 7) % 5) / 5 * 0.42, w = 0.17, i = pos.length / 3, cx = Math.cos(a) * r, cz = Math.sin(a) * r, tx = -Math.sin(a), tz = Math.cos(a), out = 0.42;
      pos.push(cx - tx * w, 0, cz - tz * w, cx + tx * w, 0, cz + tz * w, cx - tx * w * 0.66 + Math.cos(a) * out * 0.3, h * 0.6, cz - tz * w * 0.66 + Math.sin(a) * out * 0.3, cx + tx * w * 0.66 + Math.cos(a) * out * 0.3, h * 0.6, cz + tz * w * 0.66 + Math.sin(a) * out * 0.3, cx + Math.cos(a) * out, h, cz + Math.sin(a) * out); for (let k = 0; k < 5; k++) side.push(b / blades);
      idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2, i + 2, i + 3, i + 4); }
    const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setAttribute('blade', new T.Float32BufferAttribute(side, 1)); g.setIndex(idx);
    const cell = new Float32Array(n * n * 2); let k = 0; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { cell[k++] = i - n / 2; cell[k++] = j - n / 2; } g.setAttribute('cell', new T.InstancedBufferAttribute(cell, 2)); g.instanceCount = n * n;
    const mat = new T.MeshLambertMaterial({ color: 0xffffff, side: T.DoubleSide }); mat.onBeforeCompile = (s) => { Object.assign(s.uniforms, this.u);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec2 cell; attribute float blade; uniform vec2 uCentre, uEye; uniform float uStep, uWind; uniform vec4 uTuft; uniform vec4 uPush[8]; varying vec3 vCol;\n${FIELD_GLSL}`)
        .replace('#include <begin_vertex>', /* glsl */`
        vec2 id = cell + floor(uCentre / uStep); vec4 rnd = texelFetch(uNoise, ivec2(int(mod(id.x, 256.)), int(mod(id.y, 256.))), 0), rn2 = texelFetch(uNoise, ivec2(int(mod(id.x * 3. + 17., 256.)), int(mod(id.y * 5. + 91., 256.))), 0);
        vec2 p = (id + .5 + (vec2(rnd.r, rn2.r) - .5) * .95) * uStep; vec4 n1 = textureLod(uNoise, p / 61., 0.), n2 = textureLod(uNoise, p / 23. + .37, 0.); float w = wallIn(p), H, tall; vec3 c; vec2 lay = vec2(0.);
        if (w > 0.) { vec4 st = textureLod(uState, stateUv(p), 0.); lay = (st.gb * 255. - 128.) / 127.; float dirt = max(clayIn(p), trackIn(p, w)); tall = smoothstep(.1, .95, st.r); H = dirt > -.12 ? 0. : mix(.42, 2.7 + (n2.b - .5) * 1.6, tall) * (.72 + rn2.g * .3 + rnd.r * .28);
          c = grassCol(st.r, lay, n1.g - .5, n2.b - .5); if (st.a > .3) { c = mix(c, ${col(PAL.chalkWhite)}, st.a); H *= .55; } }
        else { vec4 lot = textureLod(uLot, lotUv(p), 0.); float bare = max(lot.r, lot.g); tall = lot.b; H = bare > .42 || w > -1.6 ? 0. : mix(.62, 2.4 + n2.b * 1.8, tall) * (.7 + rnd.r * .5); c = lawnCol(lot.b, n1.g - .5, n2.b - .5); if (tall > .6 && rn2.r > .93) { H *= 1.2; c = mix(c, rn2.b > .52 ? vec3(.97, .93, .82) : vec3(.93, .75, .32), step(.55, position.y)); } }
        float dc = distance(p, uTuft.xy), fade = 1. - smoothstep(uTuft.z * .62, uTuft.z * .98, dc); H *= fade * smoothstep(3., 9., distance(p, uEye));
        float a = rnd.r * 6.283, ca = cos(a), sa = sin(a), y = position.y; vec2 o = mat2(ca, sa, -sa, ca) * position.xz * mix(1., 1.35, tall); 
        vec2 lean = lay * mix(.95, .35, tall) + vec2(ca, sa) * .16; float gust = sin(uTime * 1.7 + p.x * .045 + p.y * .03) * .5 + sin(uTime * 2.9 + p.x * .11 - p.y * .07 + rnd.r * 2.) * .3; lean += vec2(.24, .1) * gust * uWind * mix(.18, 1., tall);
        for (int i = 0; i < 8; i++) if (uPush[i].z > 0.) { vec2 d = p - uPush[i].xy; float k = 1. - smoothstep(uPush[i].z * .35, uPush[i].z, length(d)); lean += normalize(d + .001) * k * 1.5; H *= 1. - k * .5 * uPush[i].w; }
        o += lean * y * y * H * .62; vec3 transformed = vec3(p.x + o.x * step(.01, H), y * H, -(p.y + o.y * step(.01, H)));
        vCol = c * mix(mix(.9, .66, tall), mix(1.05, 1.13, tall), smoothstep(0., .95, y)) * (.93 + rn2.b * .14); vCol = mix(c, vCol, .35 + .65 * fade); if (H < .02) transformed = vec3(p.x, -4., -p.y);`)
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0., 1., 0.);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCol;').replace('#include <map_fragment>', `vec3 sc = clamp(vCol, 0., 1.); diffuseColor.rgb = ${toLinear('sc')};`).replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;'); };
    const m = this.tufts = new T.Mesh(g, mat); m.frustumCulled = false; m.receiveShadow = true; this.group.add(m);
  }

  _fill(rects) {
    const { rough, scuff, lx, ly, chalk, chalkM, area } = this.S, D = this.data;
    for (const [i0, j0, i1, j1] of rects) for (let j = j0; j <= j1; j++) for (let q = j * GW + i0, e = j * GW + i1, o = q * 4; q <= e; q++, o += 4) { D[o] = area[q] > 3 ? scuff[q] : rough[q]; D[o + 1] = lx[q] + 128; D[o + 2] = ly[q] + 128; D[o + 3] = chalkM[q] ? chalk[q] : 0; }
  }
  /** Send what the tools changed since the last frame, and only that. */
  flush() {
    const rects = this.S.take(); if (!rects) return; this._fill(rects); const gl = this.gl.getContext(), tex = this.gl.properties.get(this.state).__webglTexture, st = this.gl.state;
    if (!tex || rects.some((r) => (r[2] - r[0]) * (r[3] - r[1]) > GW * GH * 0.4)) { this.state.needsUpdate = true; return; }
    st.activeTexture(gl.TEXTURE0); st.bindTexture(gl.TEXTURE_2D, tex); for (const [k, v] of [[gl.UNPACK_FLIP_Y_WEBGL, false], [gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false], [gl.UNPACK_ALIGNMENT, 4], [gl.UNPACK_ROW_LENGTH, GW]]) st.pixelStorei(k, v);
    for (const [i0, j0, i1, j1] of rects) gl.texSubImage2D(gl.TEXTURE_2D, 0, i0, j0, i1 - i0 + 1, j1 - j0 + 1, gl.RGBA, gl.UNSIGNED_BYTE, this.data, (j0 * GW + i0) * 4);
    st.pixelStorei(gl.UNPACK_ROW_LENGTH, 0); gl.generateMipmap(gl.TEXTURE_2D);
  }
  /** Set the grass round `at`, seen from `eye` looking along `dir` (all in feet on the ground); `spread` 0 hides the tufts (from high up). */
  place(at, dir, eye, spread) { const R = this.R, k = 0.55; this.u.uCentre.value.set(at[0] + dir[0] * R * k, at[1] + dir[1] * R * k); this.u.uTuft.value.set(at[0] + dir[0] * R * k, at[1] + dir[1] * R * k, R, spread); this.u.uEye.value.set(eye[0], eye[1]); this.tufts.visible = spread > 0.02; }
}
