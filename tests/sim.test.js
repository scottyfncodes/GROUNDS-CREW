// Headless tests of the simulation: the field changes only where tools go, jobs complete, the day turns over, saves round-trip.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Surface, toneOf } from '../src/surface.js';
const light = (surface, q) => toneOf(surface.lx[q], surface.ly[q]) > 0.5;
import { Sim, ST, JOBS } from '../src/sim.js';
import { region, RG, chalkPaths, AREAS } from '../src/geometry.js';
import { FEEL } from '../src/config.js';

globalThis.btoa ??= (s) => Buffer.from(s, 'binary').toString('base64');
globalThis.atob ??= (s) => Buffer.from(s, 'base64').toString('binary');

function fresh() { const surface = new Surface(null); surface.initWorn(1948); const events = []; const sim = new Sim(surface, (t, d) => events.push([t, d])); sim.refresh(); sim.start(); return { sim, surface, events }; }
const run = (sim, secs) => { for (let i = 0; i < secs / FEEL.SIM_DT; i++) sim.step(FEEL.SIM_DT); };
const until = (sim, fn, max = 900) => { let t = 0; while (!fn() && t < max) { sim.step(FEEL.SIM_DT); t += FEEL.SIM_DT; } return t; };

test('the diamond is where a diamond should be', () => {
  assert.equal(region(0, 0), RG.PLATE); assert.equal(region(0, 60.5), RG.MOUND); assert.equal(region(0, 64), RG.MOUND);
  assert.equal(region(0, 40), RG.INFIELD); assert.equal(region(63.64, 63.64), RG.SKIN); assert.equal(region(0, 127), RG.SKIN);
  assert.equal(region(0, 250), RG.OUTFIELD); assert.equal(region(0, 395), RG.TRACK); assert.equal(region(0, 405), RG.OUT); assert.equal(region(60, 20), RG.FOUL);
  assert.equal(chalkPaths().length, 7);
});

test('a worn field starts in poor but not hopeless shape', () => {
  const { sim } = fresh(); assert.ok(sim.cond.field > 0.15 && sim.cond.field < 0.45, `field ${sim.cond.field}`);
});

test('mowing is progressive, local, and never touches dirt', () => {
  const { sim, surface, events } = fresh(); const before = sim.refresh();
  const r = sim.assign('gus', 'mow:outfield', 'classic'); assert.ok(r.ok); const gus = sim.worker('gus');
  assert.equal(gus.state, ST.ASSIGNED); until(sim, () => gus.state === ST.WORKING, 60); assert.equal(gus.equip, 'rider');
  run(sim, 20); const mid = sim.refresh();
  assert.ok(mid.areas.outfield > before.areas.outfield + 0.05 && mid.areas.outfield < 0.9, 'partly mown');
  assert.equal(mid.areas.infield, before.areas.infield); assert.equal(mid.dirt, before.dirt); assert.equal(mid.lines, before.lines);
  const t = until(sim, () => !sim.jobs['mow:outfield']); assert.ok(t > 30 && t < 200, `took ${t}s`);
  assert.ok(sim.refresh().areas.outfield > 0.995); assert.ok(sim.stripes >= 15); assert.ok(events.some((e) => e[0] === 'stripe')); assert.equal(sim.bucks, 40);
  until(sim, () => gus.state === ST.IDLE && !gus.path, 60); assert.equal(sim.equip.rider, null); assert.equal(region(gus.x, gus.y), RG.OUT);
});

test('all patterns finish and leave two shades', () => {
  for (const p of ['classic', 'diagonal', 'checker']) { const { sim, surface } = fresh(); assert.ok(sim.assign('gus', 'mow:infield', p).ok); until(sim, () => !sim.jobs['mow:infield']);
    let a = 0, b = 0; for (let q = 0; q < surface.area.length; q++) if (surface.area[q] === AREAS.infield.id) { assert.equal(surface.rough[q], 0); light(surface, q) ? a++ : b++; }
    assert.ok(a > 400 && b > 400, `${p}: ${a}/${b}`); }
});

test('two workers at once; one job per area; equipment is shared honestly', () => {
  const { sim } = fresh(); assert.ok(sim.assign('gus', 'mow:outfield', 'classic').ok); assert.ok(sim.assign('frankie', 'drag:skin').ok);
  assert.match(sim.blocked('mow:outfield'), /Gus is on it/); assert.match(sim.blocked('mow:foul'), /Gus has the riding mower/); assert.match(sim.blocked('chalk:lines'), /busy/i);
  run(sim, 40); assert.equal(sim.worker('gus').state, ST.WORKING); assert.equal(sim.worker('frankie').state, ST.WORKING);
  until(sim, () => !sim.jobs['drag:skin']); assert.ok(sim.refresh().areas.skin > 0.995);
});

test('rake and chalk complete; cancel is safe', () => {
  const { sim } = fresh(); sim.assign('gus', 'chalk:lines'); sim.assign('frankie', 'rake:mound');
  until(sim, () => !sim.jobs['chalk:lines'] && !sim.jobs['rake:mound']); const c = sim.refresh(); assert.ok(c.lines > 0.995, `lines ${c.lines}`); assert.ok(c.areas.mound > 0.995);
  until(sim, () => sim.worker('gus').state === ST.IDLE, 80); sim.assign('gus', 'mow:foul'); run(sim, 30); assert.ok(sim.cancel('gus')); assert.equal(sim.jobs['mow:foul'], undefined);
  until(sim, () => sim.worker('gus').state === ST.IDLE && !sim.worker('gus').path, 80); assert.equal(sim.equip.rider, null);
  assert.ok(sim.assign('gus', 'mow:foul').ok, 'the job can be picked up again');
});

test('a full day: gates, game, summary, next morning with new wear, upgrades, save', () => {
  const { sim, surface } = fresh(); surface.finishAll(); sim.bucks = 1000;
  assert.equal(sim.gateCheck().unfinished, false); assert.ok(sim.openGates()); assert.equal(sim.mode, 'gameday');
  until(sim, () => sim.gameday.lights >= 1, 60); assert.equal(sim.light, 'night');
  const t = until(sim, () => sim.mode === 'summary', 120); assert.ok(t < 90, `vignette ${t}s`);
  assert.ok(sim.summary.total >= 100); assert.equal(sim.summary.rows.find((r) => r.label.startsWith('Craftsmanship')).v, 70);
  assert.ok(sim.buy('mower') && sim.buy('crew3')); assert.equal(sim.workers.length, 3); assert.equal(sim.buy('mower'), false);
  assert.ok(sim.nextDay()); assert.equal(sim.day, 2); const c = sim.refresh(); assert.ok(c.field > 0.4 && c.field < 0.8, `morning field ${c.field}`);
  const saved = JSON.parse(JSON.stringify(sim.toSave())); const s2 = new Surface(null), sim2 = new Sim(s2); sim2.fromSave(saved);
  assert.equal(sim2.day, 2); assert.equal(sim2.bucks, sim.bucks); assert.equal(sim2.workers.length, 3); assert.ok(Math.abs(sim2.cond.field - c.field) < 0.02);
  assert.throws(() => new Sim(new Surface(null)).fromSave({ day: 2, field: { g: 'AAAA', d: 'AAAA', c: 'AAAA' } }));
});

test('skipping the game pays the same', () => {
  const a = fresh(), b = fresh(); for (const s of [a, b]) { s.surface.finishAll(); s.sim.openGates(); }
  until(a.sim, () => a.sim.mode === 'summary', 120); b.sim.gameday.skip(); assert.deepEqual(a.sim.summary, b.sim.summary);
});

import { tonight, seasonOf } from '../src/season.js';
import { SEASON_GAMES } from '../src/config.js';

test('the schedule is fixed by the seed; day 1 is plain, day 2 asks for a design, day 3 a pattern', () => {
  assert.equal(tonight(1948, 1).event, null); assert.equal(tonight(1948, 2).event, 'art'); assert.equal(tonight(1948, 3).event, 'pattern'); assert.ok(tonight(1948, 3).pattern);
  assert.deepEqual(tonight(1948, 7), tonight(1948, 7)); assert.equal(tonight(1948, SEASON_GAMES).event, 'fireworks'); assert.deepEqual(seasonOf(SEASON_GAMES + 1), { n: 2, game: 1 });
});

test('a pattern request pays only when the outfield is finished in that pattern', () => {
  for (const right of [true, false]) {
    const { sim, surface } = fresh(); sim.day = 3; sim.card = tonight(sim.seed, 3); const want = sim.card.pattern, other = ['classic', 'diagonal', 'checker'].find((p) => p !== want);
    sim.assign('gus', 'mow:outfield', right ? want : other); until(sim, () => !sim.jobs['mow:outfield']); assert.equal(sim.patternDone.outfield, right ? want : other);
    sim.openGates(); sim.gameday.skip(); const row = sim.summary.rows.find((r) => r.label.startsWith('Special request')); assert.equal(row.v, right ? 40 : 0);
  }
});

test('a better field wins more often, and a season ends in the standings', () => {
  let goodWins = 0, badWins = 0;
  for (let d = 1; d <= 40; d++) for (const good of [true, false]) { const { sim, surface } = fresh(); sim.day = d; sim.card = tonight(sim.seed, d); if (good) surface.finishAll(); sim.openGates(); sim.gameday.skip(); if (sim.summary.win) good ? goodWins++ : badWins++; }
  assert.ok(goodWins > badWins + 4, `good ${goodWins} vs worn ${badWins}`);
  const { sim, surface } = fresh(); for (let g = 1; g <= SEASON_GAMES; g++) { surface.finishAll(); sim.openGates(); sim.gameday.skip(); if (g < SEASON_GAMES) sim.nextDay(); }
  assert.equal(sim.summary.seasonOver, true); assert.equal(sim.summary.record.w + sim.summary.record.l, SEASON_GAMES); assert.ok(sim.summary.place >= 1 && sim.summary.place <= 6);
  assert.equal(sim.banners.length, sim.summary.pennant ? 1 : 0); sim.nextDay(); assert.deepEqual(sim.season, { w: 0, l: 0 }); assert.equal(sim.card.season, 2);
});

import { stamp, maskOf, countCells, packDesign, unpackDesign, PAINTABLE } from '../src/design.js';
import { AREAS as AR } from '../src/geometry.js';
import { wx, wy, gx, gy } from '../src/surface.js';

test('a design is mown in: dark under the drawing, light everywhere else; the blimp gives it three stars', () => {
  const { sim, surface } = fresh(); sim.day = 2; sim.card = tonight(sim.seed, 2); assert.equal(sim.card.event, 'art');
  assert.equal(sim.assign('gus', 'mow:outfield', 'design').ok, false, 'nothing drawn yet');
  const d = stamp('clover'); assert.ok(countCells(d) > 40); sim.setDesign(d, 'Clover'); assert.ok(sim.assign('gus', 'mow:outfield', 'design').ok);
  const t = until(sim, () => !sim.jobs['mow:outfield'], 400); assert.ok(t < 240, `took ${t}s`);
  const m = maskOf(d); let ok = 0, bad = 0; const W = surface.area.length / 1040;
  for (let q = 0; q < surface.area.length; q += 37) if (surface.area[q] === AR.outfield.id) { const i = q % 1240, j = (q / 1240) | 0, want = !m(wx(i), wy(j)); light(surface, q) === want ? ok++ : bad++; }
  assert.ok(bad / (ok + bad) < 0.03, `${bad} of ${ok + bad} texels wrong`);
  assert.deepEqual(sim.mowedDesign, { name: 'Clover', cells: countCells(d), by: 'Gus' });
  surface.finishAll(); sim.refresh(); sim.patternDone.outfield = 'design'; assert.equal(sim.blimpStars(), 3); assert.equal(sim.cardMet(), true);
  sim.openGates(); sim.gameday.skip(); assert.ok(sim.summary.rows.some((r) => r.label.startsWith('From the blimp') && r.v === 30)); assert.equal(sim.summary.designed, true);
  assert.deepEqual(Array.from(unpackDesign(packDesign(d))), Array.from(d));
});

test('stripes alone top out at two stars; a design is only paintable on outfield grass', () => {
  const { sim, surface } = fresh(); surface.finishAll(); sim.refresh(); assert.equal(sim.blimpStars(), 2);
  assert.ok(PAINTABLE.some((v) => v === 0) && PAINTABLE.some((v) => v === 1));
});

// ---- driving the mower yourself ----------------------------------------------------------------------------------
import { judgeStripe } from '../src/drive.js';
import { migrate } from '../src/save.js';
import { SAVE_VERSION } from '../src/config.js';
import { readFileSync } from 'node:fs';

/** A steady thumb: drive through ground points, resting 40 ft ahead along each leg; a stuck leg is given up after 1.5 s. */
function follow(sim, pts, secs = 900) { const d = sim.drive; let k = 0, t = 0, stuck = 0;
  while (k < pts.length && t < secs) { const p = pts[k], q = pts[k - 1] || [d.x, d.y], L = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1, ux = (p[0] - q[0]) / L, uy = (p[1] - q[1]) / L, along = (d.x - q[0]) * ux + (d.y - q[1]) * uy;
    stuck = d.pinned > 0 ? stuck + FEEL.SIM_DT : 0; if (Math.hypot(p[0] - d.x, p[1] - d.y) < 6 || along > L - 2 || stuck > 1.5) { k++; stuck = 0; continue; }
    const a = Math.min(L + 30, along + 40); d.steer([q[0] + ux * a, q[1] + uy * a]); sim.step(FEEL.SIM_DT); t += FEEL.SIM_DT; }
  d.steer(null); return t; }
/** Up-and-back lanes on the classic guide's lane middles, U-turns between them, then a touch-up of anything left long. */
function handCutOutfield(sim, surface, oneWay = false) {
  const W = FEEL.RIDER_WIDTH, R = W / 2, ok = (x, y) => region(x, y) !== RG.OUT, lanes = []; let up = true;
  for (let x = -300; x <= 300; x += W) { let y0 = null, y1 = null; for (let y = 90; y < 420; y += 2) if ([-R + 1, 0, R - 1].some((o) => region(x + o, y) === RG.OUTFIELD)) { y0 ??= y; y1 = y; } if (y0 == null) continue;
    let top = y0; for (let y = y0; y < 420 && [-R, -R / 2, 0, R / 2, R].every((o) => ok(x + o, y + R + 2)); y++) top = y; y1 = Math.min(y1 + 6, top);
    lanes.push(up ? [[x, y0 - 6], [x, y1]] : [[x, y1], [x, y0 - 6]]); up = oneWay || !up; }
  const pts = []; lanes.forEach((l, i) => { pts.push(l[0], l[1]); const nx = lanes[i + 1]; if (!nx) return; if (oneWay) { pts.push([l[1][0] + 12, l[1][1] - 30], [nx[0][0], nx[0][1] - 30]); return; } const [x, y] = l[1], goingUp = y > l[0][1], cx = (x + nx[0][0]) / 2, r = (nx[0][0] - x) / 2, ey = goingUp ? Math.min(y, nx[0][1]) : Math.max(y, nx[0][1]);
    for (let k = 1; k < 6; k++) { const t = Math.PI * k / 6; pts.push([cx - r * Math.cos(t), ey + (goingUp ? 1 : -1) * Math.abs(r) * Math.sin(t)]); } });
  until(sim, () => sim.drive.phase === 'drive', 30); follow(sim, pts, 900);
  for (let n = 0; n < 80; n++) { sim.refresh(); if (sim.cond.areas.outfield >= 0.985) break; const d = sim.drive; let best = null, bd = 1e9;
    for (let j = 0; j < 1040; j += 8) for (let i = 0; i < 1240; i += 8) { const q = j * 1240 + i; if (surface.area[q] !== AR.outfield.id || surface.rough[q] < 100) continue; const x = wx(i), y = wy(j), dd = Math.hypot(x - d.x, y - d.y); if (dd < bd) { bd = dd; best = [x, y]; } }
    // a careful touch-up runs along the lane it belongs to, the way the stripes go
    if (!best) break; const lx = (Math.floor(best[0] / W) + 0.5) * W, dn = !oneWay && Math.round((lx + 300) / W) % 2 === 1; follow(sim, [[lx, best[1] + (dn ? 50 : -50)], [lx, best[1] + (dn ? -30 : 30)]], 30); }
  sim.step(0.6); sim.refresh();
}

test('you and the crew share one riding mower honestly', () => {
  const { sim } = fresh(); assert.equal(sim.tutorial, 0); assert.ok(sim.startDrive('classic').ok); assert.equal(sim.tutorial, 1); assert.equal(sim.equip.rider, 'boss');
  const r = sim.assign('gus', 'mow:outfield', 'classic'); assert.equal(r.ok, false); assert.match(r.reason, /You are on the riding mower/);
  assert.ok(sim.assign('gus', 'drag:skin').ok || sim.assign('gus', Object.keys(JOBS).find((k) => k.startsWith('drag'))).ok, 'the rest of the crew still works');
  assert.equal(sim.startDrive('classic').ok, false, 'one of you');
  sim.parkDrive(); assert.equal(sim.tutorial, 4, 'crew already sent'); until(sim, () => !sim.drive, 60); assert.equal(sim.drive, null); assert.equal(sim.equip.rider, null);
  assert.ok(sim.assign('frankie', 'mow:outfield', 'classic').ok); assert.match(sim.driveBlocked('classic'), /Frankie has the riding mower/);
});

test('the mower has weight and a real turn radius, and the wall stops it', () => {
  const { sim, events } = fresh(); sim.startDrive(null); const d = sim.drive; until(sim, () => d.phase === 'drive', 30);
  // full speed down the middle, then the finger swings hard right: the turn is never tighter than the radius allows
  d.x = 0; d.y = 170; d.h = Math.PI / 2; d.v = FEEL.DRIVE_MAX; d.steer([0, 400]); run(sim, 0.3); const v0 = d.v;
  let minR = Infinity, ph = d.h; for (let i = 0; i < 60; i++) { d.steer([d.x + 60 * Math.cos(d.h - 1.4), d.y + 60 * Math.sin(d.h - 1.4)]); sim.step(FEEL.SIM_DT); const dh = Math.abs(d.h - ph); if (dh > 1e-4) minR = Math.min(minR, d.v * FEEL.SIM_DT / dh); ph = d.h; }
  assert.ok(v0 > FEEL.DRIVE_MAX * 0.9); assert.ok(minR >= FEEL.DRIVE_TURN_R * 0.98, `turn radius ${minR.toFixed(1)} ft`);
  // lift the finger: it rolls on a little before it stops (weight), it does not stop dead
  d.h = Math.PI / 2; d.x = 0; d.y = 160; d.steer([0, 300]); run(sim, 1.5); const vLift = d.v; d.steer(null); sim.step(FEEL.SIM_DT * 3); assert.ok(d.v > vLift * 0.6, 'coasts'); run(sim, 4); assert.ok(d.v < 0.5, 'then stops');
  // drive straight at the centre-field wall: it never ends up beyond it
  d.steer([0, 600]); run(sim, 12); assert.notEqual(region(d.x, d.y), RG.OUT); assert.ok(d.y > 370, `reached the track ${d.y}`); assert.ok(events.some((e) => e[0] === 'bump'));
});

test('the grass lies the way you drive it: away from home is light, toward home is dark', () => {
  const { sim, surface } = fresh(); sim.startDrive(null); const d = sim.drive; until(sim, () => d.phase === 'drive', 30);
  d.x = -60; d.y = 150; d.h = Math.PI / 2; d.v = 30; follow(sim, [[-60, 330]]); d.x = 60; d.y = 330; d.h = -Math.PI / 2; d.v = 30; follow(sim, [[60, 150]]);
  const at = (x, y) => gy(y) * 1240 + gx(x), up = at(-60, 240), down = at(60, 240);
  assert.ok(light(surface, up), 'driven out: light'); assert.ok(!light(surface, down), 'driven home: dark'); assert.ok(surface.rough[up] < 20 && surface.rough[down] < 20);
  assert.ok(surface.stamp[up] >= 32768, 'cut by hand');
});

test('a stripe is judged on how straight and how true it runs', () => {
  const line = (f) => Array.from({ length: 50 }, (_, i) => { const y = 150 + i * 4; return [f(y), y, Math.PI / 2]; });
  const straight = judgeStripe(line(() => 12), 'classic', null), wobbly = judgeStripe(line((y) => 12 + 4 * Math.sin(y / 18)), 'classic', null), skew = judgeStripe(line((y) => 12 + (y - 150) * 0.2), 'classic', null);
  assert.ok(straight.q >= 0.95, `straight ${straight.q}`); assert.ok(wobbly.q < 0.6, `wobbly ${wobbly.q}`); assert.ok(skew.straight > 0.95 && skew.q < 0.7, `skewed off the guide ${skew.q}`);
  assert.ok(judgeStripe(line((y) => 12 + (y - 150) * 0.2), null, { ax: Math.atan2(1, 0.2), arc: false }).q > 0.95, 'no guide: parallel to the last stripe is true');
});

test('a hand-cut outfield pays, names its pattern, earns the hand bonus and three stars; the crew\'s cut does not', () => {
  const { sim, surface } = fresh(); sim.startDrive('classic'); handCutOutfield(sim, surface);
  assert.ok(sim.cond.areas.outfield >= 0.97, `outfield ${sim.cond.areas.outfield}`); assert.equal(sim.paid['mow:outfield'], true); assert.equal(sim.bucks, 40);
  const h = sim.handReport(); assert.ok(h.share > 0.9 && h.trueness >= 0.85 && h.bonus >= 25, JSON.stringify(h));
  sim.parkDrive(); assert.equal(sim.patternDone.outfield, 'classic'); assert.equal(sim.outfieldBy, 'You'); assert.match(sim.outfieldLook(), /cut by hand/);
  // true stripes are rolled flat, so the hand-cut outfield shows more light-and-dark than the crew's
  const contrast = (sf) => { let t = 0, n = 0; for (let q = 0; q < sf.area.length; q += 41) if (sf.area[q] === AR.outfield.id) { n++; t += Math.abs(toneOf(sf.lx[q], sf.ly[q]) - 0.5); } return t / n; };
  surface.finishAll(); sim.refresh(); assert.equal(sim.blimpStars(), 3);
  sim.openGates(); sim.gameday.skip(); const row = sim.summary.rows.find((r) => r.label.startsWith('Cut by hand')); assert.ok(row && row.v === h.bonus);
  const crew = fresh(); crew.sim.assign('gus', 'mow:outfield', 'classic'); until(crew.sim, () => !crew.sim.jobs['mow:outfield'], 400); crew.surface.finishAll(); crew.sim.refresh();
  assert.ok(contrast(surface) > contrast(crew.surface) * 1.08, `contrast ${contrast(surface).toFixed(3)} vs crew ${contrast(crew.surface).toFixed(3)}`); assert.equal(crew.sim.handReport().bonus, 0); assert.equal(crew.sim.blimpStars(), 2); crew.sim.openGates(); crew.sim.gameday.skip(); assert.ok(sim.summary.total > crew.sim.summary.total, 'hand-cut done well pays better');
});

test('a design is traced by hand: out to the wall lays the ground, home over the drawing paints it', () => {
  const { sim, surface } = fresh(); sim.day = 2; sim.setDesign(stamp('heart'), 'Heart'); assert.ok(sim.startDrive('design').ok); assert.equal(sim.drive.stage, 'base');
  handCutOutfield(sim, surface, true); assert.equal(sim.drive.stage, 'trace');
  // trace: drive home up and down every column of the drawing (blades drop only over painted squares heading home)
  const m = maskOf(sim.design), cols = new Set(); for (let x = -300; x <= 300; x += 8) for (let y = 120; y < 420; y += 8) if (m(x, y)) cols.add(Math.round(x / 24) * 24);
  for (const x of [...cols].sort((a, b) => a - b)) { follow(sim, [[x, 395 - 20], [x + 12, 395 - 20]]); follow(sim, [[x, 360], [x, 110]]); }
  sim.parkDrive(); assert.deepEqual(sim.mowedDesign && { name: sim.mowedDesign.name, by: sim.mowedDesign.by }, { name: 'Heart', by: 'You' });
  let ok = 0, bad = 0; for (let q = 0; q < surface.area.length; q += 37) if (surface.area[q] === AR.outfield.id) { const i = q % 1240, j = (q / 1240) | 0, want = !m(wx(i), wy(j)); light(surface, q) === want ? ok++ : bad++; }
  assert.ok(bad / (ok + bad) < 0.12, `${bad} of ${ok + bad} texels wrong`);
});

test('saves keep the hand-cut field and stripes; a version 1 save loads with nothing lost', () => {
  const { sim, surface } = fresh(); sim.startDrive('classic'); const d = sim.drive; until(sim, () => d.phase === 'drive', 30); follow(sim, [[-12, 130], [-12, 370]]);
  sim.parkDrive(); until(sim, () => !sim.drive, 60);
  const doc = JSON.parse(JSON.stringify({ v: 2, at: 1, game: sim.toSave() })), back = migrate(doc), s2 = new Surface(null), sim2 = new Sim(s2); sim2.fromSave(back.game);
  assert.equal(sim2.hand.list.length, sim.hand.list.length); assert.ok(sim2.hand.list.length >= 1); assert.equal(sim2.tutorial, 3);
  let same = 0, n = 0; for (let q = 0; q < surface.area.length; q += 53) if (surface.area[q]) { n++; if (light(surface, q) === light(s2, q)) same++; } assert.ok(same / n > 0.97, `${same}/${n}`);
  // a real version 1 save from the browser
  const v1 = JSON.parse(readFileSync(new URL('./fixtures/save-v1.json', import.meta.url), 'utf8')), m = migrate(v1); assert.equal(m.from, 1); assert.equal(m.v, SAVE_VERSION);
  const s3 = new Surface(null), sim3 = new Sim(s3); sim3.fromSave(m.game); const g = v1.game ?? v1;
  assert.equal(sim3.day, g.day); assert.equal(sim3.bucks, g.bucks); assert.deepEqual(sim3.upgrades, g.upgrades); assert.deepEqual(sim3.record, g.record); assert.deepEqual(sim3.banners, g.banners);
  assert.equal(sim3.designName, g.designName); assert.equal(packDesign(sim3.design), g.design); assert.equal(sim3.designsMowed, g.designsMowed); assert.deepEqual(sim3.hand.list, []);
  // the old light/dark bit becomes the same look in the new lay model
  let lt = 0, ot = 0; for (let q = 0; q < s3.area.length; q += 29) if (s3.area[q] === AR.outfield.id) { ot++; if (light(s3, q)) lt++; } assert.ok(lt / ot > 0.2 && lt / ot < 0.8, `two shades ${lt / ot}`);
  assert.ok(sim3.cond.field > 0.3 && sim3.cond.field <= 1, `field ${sim3.cond.field}`); assert.equal(sim3.tutorial, 5);
});

test('skipping the game pays the same with a hand-cut outfield', () => {
  const a = fresh(), b = fresh(); for (const s of [a, b]) { s.sim.startDrive('classic'); const d = s.sim.drive; until(s.sim, () => d.phase === 'drive', 30); follow(s.sim, [[-12, 130], [-12, 370], [12, 370], [12, 130]]); s.surface.finishAll(); s.sim.openGates(); }
  until(a.sim, () => a.sim.mode === 'summary', 120); b.sim.gameday.skip(); assert.deepEqual(a.sim.summary, b.sim.summary);
});
