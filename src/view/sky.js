// Sky and light: four times of day that melt into one another, one sun with soft shadows that travel with you, clouds that
// drift over the scoreboard, and stars once the towers are on.

import * as T from '../../vendor/three.js';
import { hash2 } from '../surface.js';
import { clamp } from '../geometry.js';
import { Kit, RIM } from './kit.js';

const KEYS = ['morning', 'afternoon', 'golden', 'night'];
/** at: toward the sun (x, y, up). Strengths are three's: about 3.14 on a surface shows its own colour. */
const LIGHT = {
  morning: { at: [0.66, -0.3, 0.62], sun: '#ffe6bd', s: 2.7, sky: '#d3e6f2', earth: '#b8b98a', h: 1.75, top: '#6fb0da', mid: '#a9d3e6', low: '#fdf0d3', fog: '#e4ebdc', far: 1, cloud: '#fffaf0', rim: 0.4 },
  afternoon: { at: [-0.22, -0.34, 0.95], sun: '#fff4dc', s: 2.65, sky: '#d9eaf5', earth: '#bfbd8c', h: 1.6, top: '#4f9fd6', mid: '#93c9e8', low: '#e9f3ea', fog: '#d5e6e2', far: 1, cloud: '#ffffff', rim: 0.35 },
  golden: { at: [-0.84, 0.16, 0.4], sun: '#ffb768', s: 3.2, sky: '#d8b6c4', earth: '#b98a5a', h: 1.45, top: '#6f88bd', mid: '#e9b79c', low: '#ffd79a', fog: '#f0c79f', far: 0.85, cloud: '#ffd9b8', rim: 0.6 },
  night: { at: [-0.3, -0.42, 0.9], sun: '#fff1d2', s: 0.35, sky: '#5a6da8', earth: '#2d3a4e', h: 0.95, top: '#101a3a', mid: '#1d2b55', low: '#40466f', fog: '#2a3460', far: 0.75, cloud: '#3b4674', rim: 0.18 },
};
const P = {}; for (const k of KEYS) { const l = LIGHT[k]; P[k] = {}; for (const c of ['sun', 'sky', 'earth', 'top', 'mid', 'low', 'fog', 'cloud']) P[k][c] = new T.Color(l[c]); }

export class Sky {
  constructor(scene, tier) {
    this.scene = scene; this.L = { morning: 1, afternoon: 0, golden: 0, night: 0 }; this.v = {}; for (const c of ['sun', 'sky', 'earth', 'top', 'mid', 'low', 'fog', 'cloud']) this.v[c] = new T.Color();
    this.sun = new T.DirectionalLight('#fff', 2.5); this.sun.castShadow = true; const s = this.sun.shadow; s.mapSize.set(tier ? 2048 : 1024, tier ? 2048 : 1024); s.bias = -0.0006; s.normalBias = 0.35; s.radius = 3; this.hemi = new T.HemisphereLight('#fff', '#888', 1.4); scene.add(this.sun, this.sun.target, this.hemi); scene.fog = new T.Fog('#fff', 260, 2300); this.reach = 0;
    this.u = { top: { value: this.v.top }, mid: { value: this.v.mid }, low: { value: this.v.low }, sunAt: { value: new T.Vector3() }, sunC: { value: new T.Color() }, stars: { value: 0 }, t: { value: 0 }, flash: { value: 0 } };
    this.dome = new T.Mesh(new T.SphereGeometry(3000, 32, 20), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: this.u, vertexShader: 'varying vec3 d; void main() { d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: /* glsl */`uniform vec3 top, mid, low, sunAt, sunC; uniform float stars, t, flash; varying vec3 d; float h3(vec3 p) { return fract(sin(dot(p, vec3(12.9, 78.2, 37.7))) * 43758.5); }
        void main() { vec3 n = normalize(d); float h = max(0., n.y); vec3 c = mix(low, mid, smoothstep(0., .22, h)); c = mix(c, top, smoothstep(.16, .75, h)); float s = max(0., dot(n, sunAt)); c += sunC * (pow(s, 900.) * 3. + pow(s, 24.) * .22 + pow(s, 5.) * .09) * (1. - stars);
        if (stars > .02) { vec3 g = n * 95., i = floor(g), f = fract(g) - .5; float r = h3(i); if (r > .965) c += vec3(1., .96, .86) * smoothstep(.34, .0, length(f - (vec3(h3(i + 3.), h3(i + 7.), h3(i + 9.)) - .5) * .5)) * (.5 + .5 * sin(t * 2. + r * 900.)) * stars * smoothstep(.06, .4, h) * .9; vec3 m = normalize(vec3(.45, .52, -.72)); float q = dot(n, m); c = mix(c, vec3(1., .95, .82), smoothstep(.9988, .9991, q) * stars); c += vec3(.5, .5, .42) * pow(max(0., q), 220.) * stars * .4; }
        gl_FragColor = vec4(c + flash * vec3(.35, .3, .2), 1.); #include <colorspace_fragment> }`.replace('; #include', ';\n#include').replace('> }', '>\n}') })); this.dome.renderOrder = -10; this.dome.frustumCulled = false; scene.add(this.dome);
    this.clouds = new T.Group(); this.cloudMat = new T.MeshLambertMaterial({ color: '#fff', fog: false, emissive: '#fff', emissiveIntensity: 0.42 }); for (let i = 0; i < 13; i++) { const q = new Kit(), n = 5 + Math.floor(hash2(i, 1, 5) * 4), S = 46 + hash2(i, 2, 5) * 44; for (let j = 0; j < n; j++) { const f = (j / (n - 1) - 0.5) * 2, r = S * (0.42 + 0.5 * (1 - f * f)) * (0.8 + hash2(i, j, 6) * 0.4); q.ball(f * S * 2, (hash2(i, j, 7) - 0.5) * S * 0.7, r * 0.35, r * 1.15, r, r * 0.8, '#fff', { seg: 14, rows: 9, grad: 0 }); } const m = new T.Mesh(q.geometry(), this.cloudMat), a = hash2(i, 3, 5) * Math.PI * 2, R = 1100 + hash2(i, 4, 5) * 900; m.userData = { a, R }; m.position.set(Math.sin(a) * R, 330 + hash2(i, 5, 5) * 330, -Math.cos(a) * R); m.rotation.y = -a; this.clouds.add(m); } scene.add(this.clouds);
  }
  /** at: where the shadows are centred, reach: how far round it they fall, eye: where the camera is. */
  update(sim, dt, t, { at, reach, eye, lamps, still, flash, seconds, high = 0 }) {
    const mix = sim.mode === 'day' && !sim.gameday ? sim.sunMix() : null, L = this.L; for (const k of KEYS) { const want = mix ? mix[k] : sim.light === k ? 1 : 0, r = dt / (still ? 0.4 : seconds); L[k] = clamp(L[k] + clamp(want - L[k], -r, r), 0, 1); }
    const sum = KEYS.reduce((n, k) => n + L[k], 0) || 1, w = {}, v = this.v, n = { s: 0, h: 0, far: 0, rim: 0 }, d = [0, 0, 0]; for (const c in v) v[c].setRGB(0, 0, 0); for (const k of KEYS) { w[k] = L[k] / sum; if (!w[k]) continue; for (const c in v) { v[c].r += P[k][c].r * w[k]; v[c].g += P[k][c].g * w[k]; v[c].b += P[k][c].b * w[k]; } for (const q in n) n[q] += LIGHT[k][q] * w[k]; for (let i = 0; i < 3; i++) d[i] += LIGHT[k].at[i] * w[k]; } this.w = w;
    // rain earlier in the day leaves the light softer
    const soft = 1 - 0.3 * clamp(sim.wet || 0, 0, 1), m = Math.hypot(...d) || 1; for (let i = 0; i < 3; i++) d[i] /= m; const lit = w.night * lamps; this.sun.color.copy(v.sun); this.sun.intensity = n.s * soft + lit * 2.9; this.hemi.color.copy(v.sky); this.hemi.groundColor.copy(v.earth); this.hemi.intensity = n.h * (1 + (1 - soft) * 0.5) + lit * 0.6 + flash * 0.6;
    const texel = reach * 2 / this.sun.shadow.mapSize.x, X = Math.round(at[0] / texel / 4) * texel * 4, Y = Math.round(at[1] / texel / 4) * texel * 4; this.sun.target.position.set(X, 0, -Y); this.sun.position.set(X + d[0] * 420, d[2] * 420, -(Y + d[1] * 420)); const c = this.sun.shadow.camera; if (reach !== this.reach) { this.reach = reach; c.left = c.bottom = -reach; c.right = c.top = reach; c.near = 60; c.far = 900; c.updateProjectionMatrix(); this.sun.shadow.normalBias = 0.2 + reach / 700; }
    const f = this.scene.fog; f.color.copy(v.fog); f.near = 240 + high * 2.4; f.far = 2500 * n.far + high * 5; this.clouds.visible = high < 200; RIM.value.copy(v.sun).multiplyScalar(n.rim); this.u.sunAt.value.set(d[0], d[2], -d[1]); this.u.sunC.value.copy(v.sun); this.u.stars.value = w.night; this.u.t.value = still ? 0 : t; this.u.flash.value = flash * 0.4; this.dome.position.set(eye[0], 0, -eye[1]); this.cloudMat.color.copy(v.cloud); this.cloudMat.emissive.copy(v.cloud); for (const m of this.clouds.children) { if (!still) m.userData.a += dt * 0.0022; const { a, R } = m.userData; m.position.x = Math.sin(a) * R; m.position.z = -Math.cos(a) * R; m.rotation.y = -a; } this.clouds.position.copy(this.dome.position); return w;
  }
}
