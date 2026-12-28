// A little model kit: boxes, balls, cylinders and tubes in the park's own axes (x, y on the ground, z up; for a figure or a
// machine, x is forward and y is to its left), each a flat paint colour, glued into one mesh.

import * as T from '../../vendor/three.js';

const C = new T.Color(), V = new T.Vector3(), M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), S = new T.Vector3(1, 1, 1);
/** Paint: flat matte colour, with a soft warm edge where the light wraps round, so things read as made, not rendered. */
export function paint(o = {}) {
  const m = new T.MeshLambertMaterial({ vertexColors: true, ...o }); m.onBeforeCompile = (s) => { s.uniforms.uRim = RIM; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uRim;').replace('#include <opaque_fragment>', 'float rim = pow(1. - clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0., 1.), 3.); outgoingLight += diffuseColor.rgb * uRim * rim;\n#include <opaque_fragment>'); }; return m;
}
export const RIM = { value: new T.Color(0.35, 0.33, 0.28) };
export const PAINT = paint(), PAINT2 = paint({ side: T.DoubleSide });

export class Kit {
  constructor() { this.p = []; this.n = []; this.c = []; }
  /** A three.js geometry (already in three's own axes, y up), placed at x, y, z and turned; `grad` darkens it toward its foot. */
  geo(g, x, y, z, color, o = {}) {
    if (g.index) g = g.toNonIndexed(); const P = g.attributes.position, Nn = g.attributes.normal; E.set(o.roll || 0, o.yaw || 0, o.pitch || 0, 'YZX'); Q.setFromEuler(E); M.compose(V.set(x, z, -y), Q, S);
    let lo = Infinity, hi = -Infinity; for (let i = 0; i < P.count; i++) { const v = P.getY(i); if (v < lo) lo = v; if (v > hi) hi = v; } const k = o.grad ?? 0.14, h = Math.max(1e-3, hi - lo); C.set(color);
    for (let i = 0; i < P.count; i++) { const f = 1 - k * (1 - Math.min(1, (P.getY(i) - lo) / h * 1.4)); V.fromBufferAttribute(P, i).applyMatrix4(M); this.p.push(V.x, V.y, V.z); V.fromBufferAttribute(Nn, i).applyQuaternion(Q); this.n.push(V.x, V.y, V.z); this.c.push(C.r * f, C.g * f, C.b * f); }
    return this;
  }
  /** A box standing on z, centred on x, y: w along x, d along y, h up; `r` rounds its edges. */
  box(x, y, z, w, d, h, color, o = {}) { const g = o.r ? new T.RoundedBoxGeometry(w, h, d, o.seg || 2, Math.min(o.r, w / 2, h / 2, d / 2) * 0.99) : new T.BoxGeometry(w, h, d); return this.geo(g, x, y, z + h / 2, color, o); }
  /** A ball, centred at x, y, z. */
  ball(x, y, z, rx, ry, rz, color, o = {}) { const g = new T.SphereGeometry(1, o.seg || 14, o.rows || 10, 0, Math.PI * 2, 0, o.cut || Math.PI); g.scale(rx, rz, ry); g.computeVertexNormals(); return this.geo(g, x, y, z, color, o); }
  /** A cylinder standing on z (or lying along x or y, centred): `r2` its top radius. */
  cyl(x, y, z, r, h, color, o = {}) {
    const g = new T.CylinderGeometry(o.r2 ?? r, r, h, o.seg || 14, 1, !!o.open); if (o.axis === 'x') g.rotateZ(-Math.PI / 2); else if (o.axis === 'y') g.rotateX(-Math.PI / 2); return this.geo(g, x, y, o.axis ? z : z + h / 2, color, o); }
  /** A rod from a to b, each [x, y, z]; rounded when `cap`. */
  rod(a, b, r, color, o = {}) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d) || 1, g = o.cap ? new T.CapsuleGeometry(r, L, 4, o.seg || 9) : new T.CylinderGeometry(o.r2 ?? r, r, L, o.seg || 8); Q.setFromUnitVectors(V.set(0, 1, 0), new T.Vector3(d[0] / L, d[2] / L, -d[1] / L)); g.applyQuaternion(Q);
    return this.geo(g, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, color, { grad: 0, ...o }); }
  tri(a, b, c, color, shade = [1, 1, 1]) { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], L = Math.hypot(...n) || 1; C.set(color);
    [a, b, c].forEach((v, i) => { this.p.push(v[0], v[2], -v[1]); this.n.push(n[0] / L, n[2] / L, -n[1] / L); this.c.push(C.r * shade[i], C.g * shade[i], C.b * shade[i]); }); return this; }
  /** Four corners in order, seen counter-clockwise from the side that shows. */
  quad(a, b, c, d, color, low = 1) { this.tri(a, b, c, color, [low, low, 1]); return this.tri(a, c, d, color, [low, 1, 1]); }
  /** An upright face along a line of [x, y] points, showing on the side the line has on its right. */
  wall(pts, z0, z1, color, o = {}) { const z = (v, i) => (typeof v === 'function' ? v(i) : v); for (let i = 0; i < pts.length - 1; i++) { let a = pts[i], b = pts[i + 1], ia = i, ib = i + 1; if (o.flip) { [a, b] = [b, a]; [ia, ib] = [ib, ia]; } this.quad([a[0], a[1], z(z0, ia)], [b[0], b[1], z(z0, ib)], [b[0], b[1], z(z1, ib)], [a[0], a[1], z(z1, ia)], color, o.low ?? 0.82); } return this; }
  /** A flat band between two lines of points at height z, facing up. */
  band(inner, outer, z, color) { for (let i = 0; i < inner.length - 1; i++) { const a = [...inner[i], z], b = [...inner[i + 1], z], c = [...outer[i + 1], z], d = [...outer[i], z], up = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]) > 0; if (up) this.quad(a, b, c, d, color); else this.quad(d, c, b, a, color); } return this; }
  geometry() { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3)); g.computeBoundingSphere(); return g; }
  mesh(o = {}) { const m = new T.Mesh(this.geometry(), o.mat || (o.two ? PAINT2 : PAINT)); m.castShadow = o.cast !== false; m.receiveShadow = o.receive !== false; if (o.at) m.position.set(o.at[0], o.at[2], -o.at[1]); return m; }
}
/** Lettering painted on a board: a canvas texture on a flat plane. `draw(g, w, h)` paints it. */
export function sign(w, h, px, draw, o = {}) {
  const c = document.createElement('canvas'); c.width = Math.round(w * px); c.height = Math.round(h * px); const g = c.getContext('2d'), t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; const paintIt = () => { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); draw(g, c.width, c.height); t.needsUpdate = true; }; paintIt();
  const m = new T.Mesh(new T.PlaneGeometry(w, h), new (o.lit === false ? T.MeshBasicMaterial : T.MeshLambertMaterial)({ map: t, transparent: !!o.clear, side: o.two ? T.DoubleSide : T.FrontSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, fog: o.fog !== false })); m.userData.repaint = paintIt; m.receiveShadow = true; return m;
}
/** Stand a sign up at x, y, z (its middle), facing the way `a` points on the ground. */
export const face = (m, x, y, z, a) => { m.position.set(x, z, -y); m.rotation.set(0, a + Math.PI / 2, 0); return m; };
