// On foot: walking the park, fetching a tool, sitting down, and the sticks that drive what you take out.
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { Surface } from '../src/surface.js';
import { Sim, JOBS } from '../src/sim.js';
import { NAV, region, RG, GW, GH } from '../src/geometry.js';
import { FEEL } from '../src/config.js';
import { walkable, slide, inGate, solidAt, BENCHES, SEAT, seatBeside, TREES } from '../src/me.js';

const DT = FEEL.SIM_DT, day = () => { const events = [], s = new Surface(null), sim = new Sim(s, (type, data) => events.push({ type, data })); sim.reseed(1948); s.initWorn(1948); sim.refresh(); sim.start(); return { sim, s, events }; };
const until = (sim, fn, secs = 60) => { for (let i = 0; i < secs / DT && !fn(); i++) sim.step(DT); return !!fn(); };

test('you can stand on the field, in the yard and in the gate, and not in the shed, the stands or a tree', () => {
  assert.ok(walkable(0, 200)); assert.ok(walkable(-210, 92)); assert.ok(inGate(...NAV.gateOut) && walkable(...NAV.gateOut) && walkable(...NAV.gateIn));
  assert.ok(!walkable(-230, 122), 'the shed'); assert.ok(solidAt(0, -100) > 0 && !walkable(0, -100), 'the grandstand'); assert.ok(!walkable(TREES[0][0], TREES[0][1]), 'a tree'); assert.ok(!walkable(0, 900), 'out of the park');
  for (const e of Object.keys(NAV.park)) assert.ok(walkable(...NAV.park[e]), `${e} can be reached`); for (const b of BENCHES) assert.ok(walkable(b.x + Math.cos(b.h) * 7, b.y + Math.sin(b.h) * 7), `${b.id}: room to stand up`);
});

test('a wall turns your step along it and never lets you through', () => {
  const ok = (x) => x < 10; const [x, y] = slide(9.5, 0, 1, 1, ok); assert.ok(x < 10 && y > 0.3, 'slid along'); assert.deepEqual(slide(0, 0, 0, 0, () => true), [0, 0]);
  const { sim } = day(); sim.me.reset([0, 300], Math.PI / 2); sim.me.steer([0, 1]); for (let i = 0; i < 600; i++) { sim.step(DT); assert.ok(walkable(sim.me.x, sim.me.y), 'always somewhere you can stand'); } assert.equal(region(sim.me.x, sim.me.y) === RG.OUT, false);
});

test('a light push strolls, a full one jogs, and letting go stops you', () => {
  const go = (v) => { const { sim } = day(); sim.me.reset([0, 250], 0); sim.me.steer(v); for (let i = 0; i < 60; i++) sim.step(DT); return sim; };
  assert.ok(Math.abs(go([0.5, 0]).me.v - FEEL.ME_WALK * 0.5 / 0.55) < 4); const s = go([1, 0]); assert.ok(Math.abs(s.me.v - FEEL.ME_JOG) < 2); s.me.steer(null); for (let i = 0; i < 30; i++) s.step(DT); assert.equal(s.me.v, 0);
});

test('asked for a tool, you walk over and take it out; the stick calls the walk off', () => {
  for (const key of ['mow:outfield', 'drag:skin', 'rake:mound', 'chalk:lines', 'mow:infield']) {
    const { sim } = day(); sim.me.reset([150, 200], 0); assert.ok(sim.fetch(key, 'classic').ok, key); assert.equal(sim.drive, null, 'not from across the field'); assert.ok(until(sim, () => sim.drive), `${key}: fetched`);
    assert.equal(sim.drive.tool ? sim.drive.key : 'mow:outfield', key);
  }
  const { sim } = day(); sim.me.reset([0, 200], 0); sim.fetch('drag:skin'); sim.step(DT); sim.me.steer([1, 0]); sim.step(DT); sim.me.steer(null); assert.ok(!until(sim, () => sim.drive, 12), 'you changed your mind');
});

test('a tool taken while you walked is not fetched, and the page is told why', () => {
  const { sim, events } = day(); sim.me.reset([0, 300], 0); assert.ok(sim.fetch('drag:skin').ok); assert.ok(sim.assign('gus', 'drag:skin').ok); until(sim, () => events.some((e) => e.type === 'nofetch'), 40);
  const e = events.find((x) => x.type === 'nofetch'); assert.ok(e && e.data.reason); assert.equal(sim.drive, null);
});

test('what is in reach: the mower beside it, the shed at its door, nothing in the middle of the field', () => {
  const { sim } = day(); sim.me.reset([-250, 80], 2.1); assert.equal(sim.me.nearby()[0].kind, 'mower'); sim.me.reset([NAV.door[0], NAV.door[1] - 3], Math.PI / 2); assert.ok(sim.me.nearby().some((n) => n.kind === 'shed'));
  sim.me.reset([40, 260], 0); assert.deepEqual(sim.me.nearby(), []); const w = sim.workers[0]; sim.me.reset([w.x - 6, w.y], 0); assert.ok(sim.me.nearby().some((n) => n.kind === 'talk' && n.id === w.id));
  assert.ok(sim.assign('gus', 'mow:outfield').ok); until(sim, () => sim.equip.rider); sim.me.reset([-250, 80], 2.1); assert.ok(!sim.me.nearby().some((n) => n.kind === 'mower'), 'gone with the crew');
});

test('a bench keeps you until you get up', () => {
  const { sim } = day(); sim.me.sit(BENCHES[1]); for (let i = 0; i < 60; i++) sim.step(DT); assert.equal(sim.me.v, 0); assert.equal(sim.me.nearby()[0].kind, 'stand'); sim.me.steer([1, 0]); assert.equal(sim.me.seat, null);
});

test('parking leaves you on your feet beside the mower, free to walk off', () => {
  const { sim } = day(); assert.ok(sim.startDrive('classic', true).ok); assert.ok(until(sim, () => sim.drive.phase === 'drive')); assert.ok(sim.parkDrive()); assert.ok(until(sim, () => !sim.drive)); assert.ok(walkable(sim.me.x, sim.me.y));
  const at = [sim.me.x, sim.me.y]; sim.me.steer([0.2, -1]); for (let i = 0; i < 45; i++) sim.step(DT); assert.ok(Math.hypot(sim.me.x - at[0], sim.me.y - at[1]) > 20, 'not stuck');
});

test('the mower stick: up runs straight, aside turns that way, back swings you onto the next lane once', () => {
  const out = () => { const { sim } = day(); sim.startDrive(null); until(sim, () => sim.drive.phase === 'drive'); const d = sim.drive; d.x = 0; d.y = 200; d.h = Math.PI / 2; return { sim, d }; };
  { const { sim, d } = out(); for (let i = 0; i < 60; i++) { d.stick(0, 1); sim.step(DT); } assert.ok(Math.abs(d.x) < 1 && d.y > 250); }
  { const { sim, d } = out(); for (let i = 0; i < 20; i++) { d.stick(0.8, 1); sim.step(DT); } assert.ok(d.h > Math.PI / 2 + 0.1, 'left is left'); }
  { const { sim, d } = out(); d.guide = 'classic'; d.x = FEEL.RIDER_WIDTH / 2; for (let i = 0; i < 170; i++) { d.stick(Math.PI, 1); sim.step(DT); } assert.ok(Math.sin(d.h) < -0.999, 'heading back, dead straight'); assert.ok(Math.abs(Math.abs(d.x - FEEL.RIDER_WIDTH / 2) - FEEL.RIDER_WIDTH) < 1, `down the middle of the next lane (${d.x})`); }
});

test('the hand tools walk where the stick points, and can be led by hand on the way out', () => {
  const { sim } = day(); assert.ok(sim.startHand('rake:mound', true).ok); const d = sim.drive, y = d.y; assert.equal(d.phase, 'out'); for (let i = 0; i < 20; i++) { d.walk([0, -1]); sim.step(DT); } assert.ok(d.y < y - 5, 'your way, not its own'); d.walk(null); assert.ok(until(sim, () => sim.drive.phase === 'drive', 40), 'let go and it carries on');
});

test('the field hands over only what changed since it was last asked', () => {
  const { sim, s } = day(); s.take(); assert.equal(s.take(), null); sim.startDrive('classic'); until(sim, () => sim.drive.phase === 'drive'); s.take(); for (let i = 0; i < 20; i++) { sim.drive.stick(0, 1); sim.step(DT); }
  const r = s.take(); assert.ok(r.length > 0); const area = r.reduce((n, q) => n + (q[2] - q[0] + 1) * (q[3] - q[1] + 1), 0); assert.ok(area < GW * GH / 8, `a patch, not the park (${area})`); for (const q of r) assert.ok(q[0] >= 0 && q[1] >= 0 && q[2] < GW && q[3] < GH);
});

test('your seat for the game is in the stands, with room for the crew beside you', () => {
  assert.ok(solidAt(...SEAT.at) > 0); const all = [SEAT.at, seatBeside(0), seatBeside(1), seatBeside(2)]; for (let i = 0; i < all.length; i++) for (let j = 0; j < i; j++) assert.ok(Math.hypot(all[i][0] - all[j][0], all[i][1] - all[j][1]) > 5); assert.ok(Object.keys(JOBS).length);
});

test('the daily blimp opens for somebody who has never saved a park', () => {
  const sim = new Sim(new Surface(null), () => {}); sim.startDaily('2026-12-28', null, [], null);
  assert.equal(sim.daily.date, '2026-12-28'); assert.deepEqual(sim.upgrades, {}); for (let i = 0; i < 30; i++) sim.step(FEEL.SIM_DT);
});

test('every 3D module loads, and names only what it imports or declares', async () => {
  const dir = new URL('../src/view/', import.meta.url), geo = Object.keys(await import('../src/geometry.js')), me = Object.keys(await import('../src/me.js')), cfg = Object.keys(await import('../src/config.js'));
  for (const f of readdirSync(dir)) {
    await import(new URL(f, dir)); const code = readFileSync(new URL(f, dir), 'utf8').replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, '').replace(/'[^'\n]*'/g, "''");
    const imported = new Set([...code.matchAll(/import\s*\{([^}]*)\}/g)].flatMap((m) => m[1].split(',').map((n) => n.trim())));
    for (const n of [...geo, ...me, ...cfg]) if (!imported.has(n) && !new RegExp(`(?:const|let|function|class|[,(]) *${n}\\b`).test(code)) assert.ok(!new RegExp(`(?:(?<![\\w$.])|(?<=\\.\\.\\.))${n}(?![\\w$]| *:)`).test(code), `${f} uses ${n} without importing it`);
  }
});

test('the front of the mower stops at the wall, and pulling back still brings it round', () => {
  const { sim } = day(); assert.ok(sim.startDrive('classic').ok); assert.ok(until(sim, () => sim.drive.phase === 'drive')); const d = sim.drive; d.x = 30; d.y = 300; d.h = Math.PI / 2;
  for (let i = 0; i < 400; i++) { d.stick(0, 1); sim.step(DT); assert.ok(region(d.x + Math.cos(d.h) * 6, d.y + Math.sin(d.h) * 6) !== RG.OUT, 'the nose is not in the wall'); }
  assert.ok(d.y > 340, 'it did reach the track'); assert.ok(until(sim, () => { d.stick(Math.PI, 1); return Math.sin(d.h) < -0.98 && !d.turn; }, 5), 'swung round'); assert.ok(until(sim, () => { d.stick(0, 1); return d.y < 320; }, 4), 'and came back down');
});

test('the wheel is calm: a thumb a little off runs straight, a small lean is a small turn, and only a real pull back swings round', () => {
  const lean = (deg, guide = null, m = 1) => { const { sim } = day(); sim.startDrive(guide); until(sim, () => sim.drive.phase === 'drive'); const d = sim.drive; d.x = 12; d.y = 150; d.h = Math.PI / 2; for (let i = 0; i < 30; i++) { d.stick(0, 1); sim.step(DT); }
    const h = d.h; let turned = false; for (let i = 0; i < 30; i++) { d.stick(deg * Math.PI / 180, m); sim.step(DT); turned = turned || !!d.turn; } return { by: (d.h - h) * 180 / Math.PI, turned }; };
  assert.ok(Math.abs(lean(8).by) < 0.5, 'nearly up is up'); const a = lean(20).by, b = lean(45).by, c = lean(90).by; assert.ok(a > 2 && a < 15, `20 degrees of lean: ${a}`); assert.ok(b > 25 && b < 50, `45: ${b}`); assert.ok(c > 60 && c < 90, `90: ${c}`);
  assert.ok(Math.abs(lean(-45).by + b) < 0.5, 'the same both ways'); assert.ok(lean(45, null, 0.5).by < b / 2, 'half over turns less');
  assert.ok(Math.abs(lean(45, 'classic').by - b) < 1, 'a guide lane does not fight a lean'); for (const g of [null, 'classic']) { assert.ok(!lean(115, g).turned, 'a slack thumb is not a pull back'); assert.ok(lean(150, g).turned, 'a pull back is'); }
});
