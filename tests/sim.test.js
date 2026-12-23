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

/** A new park on day 1. Tests about how jobs work keep the gates out of the way; `clock: true` runs the real day clock. */
function fresh({ clock = false } = {}) { const surface = new Surface(null); surface.initWorn(1948); const events = []; const sim = new Sim(surface, (t, d) => events.push([t, d])); sim.refresh(); sim.start(); if (!clock) sim.gate = Infinity; return { sim, surface, events }; }
/** Open the gates and skip the game; a doubleheader's first game leads back to work, so open and skip again. */
const playOut = (sim) => { sim.openGates(); sim.gameday.skip(); if (sim.mode === 'day') { sim.openGates(); sim.gameday.skip(); } };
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
  const { sim, surface } = fresh(); surface.finishAll(); sim.bucks = 2000;
  assert.equal(sim.gateCheck().unfinished, false); assert.ok(sim.openGates()); assert.equal(sim.mode, 'gameday');
  until(sim, () => sim.gameday.lights >= 1, 60); assert.equal(sim.light, 'night');
  const t = until(sim, () => sim.mode === 'summary', 120); assert.ok(t < 90, `vignette ${t}s`);
  assert.ok(sim.summary.total >= 100); assert.equal(sim.summary.rows.find((r) => r.label.startsWith('Craftsmanship')).v, PAY.craft, 'a perfect field earns the full craftsmanship pay');
  assert.ok(sim.buy('mower') && sim.buy('crew3')); assert.equal(sim.workers.length, 3); assert.equal(sim.buy('mower'), false);
  assert.ok(sim.nextDay()); assert.equal(sim.day, 2); const c = sim.refresh(); assert.ok(c.field > 0.2 && c.field < 0.5, `a night undoes most of a day: morning field ${c.field}`);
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
  for (let d = 1; d <= 40; d++) for (const good of [true, false]) { const { sim, surface } = fresh(); sim.day = d; sim.card = tonight(sim.seed, d); if (good) surface.finishAll(); playOut(sim); if (sim.summary.win) good ? goodWins++ : badWins++; }
  assert.ok(goodWins > badWins + 4, `good ${goodWins} vs worn ${badWins}`);
  const { sim, surface } = fresh(); for (let g = 1; g <= SEASON_GAMES; g++) { sim.gate = Infinity; surface.finishAll(); playOut(sim); if (g < SEASON_GAMES) sim.nextDay(); }
  assert.equal(sim.summary.seasonOver, true); assert.equal(sim.summary.record.w + sim.summary.record.l, SEASON_GAMES); assert.ok(sim.summary.place >= 1 && sim.summary.place <= 6);
  assert.equal(sim.banners.length, sim.summary.pennant ? 1 : 0);
  // a top-two finish plays a home series first; then the new season starts at game one with a clean record
  if (sim.summary.place <= 2) { assert.ok(sim.summary.post); while (sim.post && !sim.post.over) { sim.nextDay(); assert.equal(sim.card.event, 'playoff'); assert.equal(sim.card.season, 1); surface.finishAll(); playOut(sim); } }
  else assert.equal(sim.summary.post, null);
  sim.nextDay(); assert.deepEqual(sim.season, { w: 0, l: 0 }); assert.equal(sim.card.season, 2); assert.equal(sim.card.game, 1);
});

import { stamp, maskOf, countCells, packDesign, unpackDesign, unpackLegacy, shareCode, readShare, PAINTABLE } from '../src/design.js';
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
  assert.deepEqual(sim.mowedDesign, { name: 'Clover', cells: countCells(d), by: 'Gus', code: shareCode(d, 'Clover') }); assert.deepEqual(Array.from(readShare(sim.mowedDesign.code).cells), Array.from(d));
  surface.finishAll(); sim.refresh(); sim.patternDone.outfield = 'design'; assert.equal(sim.blimpStars(), 3); assert.equal(sim.cardMet(), true);
  sim.openGates(); sim.gameday.skip(); assert.ok(sim.summary.rows.some((r) => r.label.startsWith('From the blimp') && r.v === 30)); assert.equal(sim.summary.designed, true); assert.equal(sim.summary.name, 'Clover'); assert.equal(sim.summary.code, sim.mowedDesign.code);
  assert.deepEqual(Array.from(unpackDesign(packDesign(d))), Array.from(d));
});

test('stripes alone top out at two stars; a design is only paintable on outfield grass', () => {
  const { sim, surface } = fresh(); surface.finishAll(); sim.refresh(); assert.equal(sim.blimpStars(), 2);
  assert.ok(PAINTABLE.some((v) => v === 0) && PAINTABLE.some((v) => v === 1));
});

// ---- driving the mower yourself ----------------------------------------------------------------------------------
import { judgeStripe, wrap, designFidelity } from '../src/drive.js';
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
  let minR = Infinity, ph = d.h; for (let i = 0; i < 60; i++) { d.steer([d.x + 60 * Math.cos(d.h - 1.4), d.y + 60 * Math.sin(d.h - 1.4)]); sim.step(FEEL.SIM_DT); const dh = Math.abs(wrap(d.h - ph)); if (dh > 1e-4) minR = Math.min(minR, d.v * FEEL.SIM_DT / dh); ph = d.h; }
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

test('a hand-cut outfield pays, names its pattern, adds its stripes to craftsmanship and earns three stars; the crew\'s cut does not', () => {
  const { sim, surface, events } = fresh(); sim.startDrive('classic'); handCutOutfield(sim, surface);
  assert.ok(sim.cond.areas.outfield >= 0.97, `outfield ${sim.cond.areas.outfield}`); assert.equal(sim.paid['mow:outfield'], true);
  assert.equal(events.find((e) => e[0] === 'jobdone')[1].pay, 40); assert.equal(sim.bucks, 40 + sim.tips + events.filter((e) => e[0] === 'find').reduce((n, e) => n + e[1].pay, 0), 'the job, the tips and the finds, and nothing else');
  const h = sim.handReport(); assert.ok(h.share > 0.9 && h.trueness >= 0.85 && h.bonus >= 25, JSON.stringify(h));
  sim.parkDrive(); assert.equal(sim.patternDone.outfield, 'classic'); assert.equal(sim.outfieldBy, 'You'); assert.match(sim.outfieldLook(), /cut by hand/);
  // true stripes are rolled flat, so the hand-cut outfield shows more light-and-dark than the crew's
  const contrast = (sf) => { let t = 0, n = 0; for (let q = 0; q < sf.area.length; q += 41) if (sf.area[q] === AR.outfield.id) { n++; t += Math.abs(toneOf(sf.lx[q], sf.ly[q]) - 0.5); } return t / n; };
  surface.finishAll(); sim.refresh(); assert.equal(sim.blimpStars(), 3);
  sim.openGates(); sim.gameday.skip(); const row = sim.summary.rows.find((r) => r.label.startsWith('Craftsmanship')); assert.match(row.label, new RegExp(`your stripes ${Math.round(h.trueness * 100)}% true`));
  assert.ok(!sim.summary.rows.some((r) => r.label.startsWith('Cut by hand')), 'the stripes are part of the craft, not a row of their own');
  const crew = fresh(); crew.sim.assign('gus', 'mow:outfield', 'classic'); until(crew.sim, () => !crew.sim.jobs['mow:outfield'], 400); crew.surface.finishAll(); crew.sim.refresh();
  assert.ok(contrast(surface) > contrast(crew.surface) * 1.08, `contrast ${contrast(surface).toFixed(3)} vs crew ${contrast(crew.surface).toFixed(3)}`); assert.equal(crew.sim.handReport().bonus, 0); assert.equal(crew.sim.blimpStars(), 2); crew.sim.openGates(); crew.sim.gameday.skip(); assert.ok(sim.summary.total > crew.sim.summary.total, 'hand-cut done well pays better');
});

test('a design is driven in by hand: one pass up and down the lanes lays the drawing as it goes, and it is yours', () => {
  const { sim, surface } = fresh(); sim.day = 2; sim.setDesign(stamp('heart'), 'Heart'); assert.ok(sim.startDrive('design').ok); assert.equal(sim.drive.stage, 'base');
  // the lanes of a plain cut, up one and down the next: the deck lays the painted squares dark and the rest light, whichever way it runs
  handCutOutfield(sim, surface); sim.refresh(); assert.ok(sim.cond.areas.outfield >= 0.97);
  sim.parkDrive(); assert.deepEqual(sim.mowedDesign && { name: sim.mowedDesign.name, by: sim.mowedDesign.by }, { name: 'Heart', by: 'You' }); assert.equal(sim.patternDone.outfield, 'design');
  const m = maskOf(sim.design); let ok = 0, bad = 0; for (let q = 0; q < surface.area.length; q += 37) if (surface.area[q] === AR.outfield.id) { const i = q % 1240, j = (q / 1240) | 0, want = !m(wx(i), wy(j)); light(surface, q) === want ? ok++ : bad++; }
  assert.ok(bad / (ok + bad) < 0.12, `${bad} of ${ok + bad} texels wrong`);
  // the blimp loves a drawing: three stars a little sooner than true lines, two on a decent field, one on a poor one
  sim.refresh(); sim.cond = { ...sim.cond, field: 0.95 }; assert.equal(sim.blimpStars(), 3); const drawn = sim.mowedDesign; sim.mowedDesign = null; assert.equal(sim.blimpStars(), 2, 'true lines want a near-perfect field');
  sim.cond = { ...sim.cond, field: 0.98 }; assert.equal(sim.blimpStars(), 3, 'true lines on a near-perfect field');
  sim.mowedDesign = drawn; sim.cond = { ...sim.cond, field: 0.86 }; assert.equal(sim.blimpStars(), 2); sim.cond = { ...sim.cond, field: 0.8 }; assert.equal(sim.blimpStars(), 1);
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
  assert.equal(sim3.designName, g.designName); assert.equal(packDesign(sim3.design), packDesign(unpackLegacy(g.design)), 'the old drawing, each square now four'); assert.equal(countCells(sim3.design), countCells(unpackLegacy(g.design))); assert.equal(sim3.designsMowed, g.designsMowed); assert.deepEqual(sim3.hand.list, []);
  // the old light/dark bit becomes the same look in the new lay model
  let lt = 0, ot = 0; for (let q = 0; q < s3.area.length; q += 29) if (s3.area[q] === AR.outfield.id) { ot++; if (light(s3, q)) lt++; } assert.ok(lt / ot > 0.2 && lt / ot < 0.8, `two shades ${lt / ot}`);
  assert.ok(sim3.cond.field > 0.3 && sim3.cond.field <= 1, `field ${sim3.cond.field}`); assert.equal(sim3.tutorial, 5);
});

test('skipping the game pays the same with a hand-cut outfield', () => {
  const a = fresh(), b = fresh(); for (const s of [a, b]) { s.sim.startDrive('classic'); const d = s.sim.drive; until(s.sim, () => d.phase === 'drive', 30); follow(s.sim, [[-12, 130], [-12, 370], [12, 370], [12, 130]]); s.surface.finishAll(); s.sim.openGates(); }
  until(a.sim, () => a.sim.mode === 'summary', 120); b.sim.gameday.skip(); assert.deepEqual(a.sim.summary, b.sim.summary);
});

// ---- Phase 2: a clock and too few hands ------------------------------------------------------------------------
import { cardMet, clockText } from '../src/season.js';
import { DAY, PAY, EVENTS, LIGHT_WORK } from '../src/config.js';
import { toneOf as tone, HAND } from '../src/surface.js';

/** Move a fresh park on to a day through real nights, the field finished each evening. */
function toDay(day, opts) { const f = fresh(opts); while (f.sim.day < day) { f.surface.finishAll(); f.sim.refresh(); playOut(f.sim); f.sim.nextDay(); } if (!opts || !opts.clock) f.sim.gate = Infinity; f.sim.tutorial = 5; return f; }
/** The classic guide's lanes across the outfield: centre x and the outfield's near and far edge on each. */
function outfieldLanes() { const W = FEEL.RIDER_WIDTH, out = []; for (let k = -13; k <= 12; k++) { const x = (k + 0.5) * W; let y0 = null, y1 = null; for (let y = 90; y < 420; y++) if ([-11, 0, 11].some((o) => region(x + o, y) === RG.OUTFIELD)) { y0 ??= y; y1 = y; } if (y0 != null) out.push({ x, y0, y1 }); } return out; }
/** A competent player: thumb held 60 ft up the lane, swung back over the next lane at the wall to turn. Returns seconds per U-turn. */
function playLanes(sim, n = Infinity, secs = 400) {
  const d = sim.drive, L = outfieldLanes(), turns = []; let up = true, t = 0; const step = () => { sim.step(FEEL.SIM_DT); t += FEEL.SIM_DT; };
  until(sim, () => d.phase === 'drive', 30); while (Math.hypot(d.x - L[0].x, d.y - (L[0].y0 - 10)) > 10 && t < secs) { d.steer([L[0].x, L[0].y0 - 10]); step(); }
  for (let i = 0; i < Math.min(n, L.length) && t < secs; i++) { const l = L[i], s = up ? 1 : -1, end = up ? l.y1 + 4 : l.y0 - 4; while ((end - d.y) * s > 0 && t < secs) { d.steer([l.x, d.y + s * 60]); step(); }
    const nx = L[i + 1]; if (!nx || i + 1 >= n) break; const t0 = t; let began = false; while (t < secs) { d.steer([nx.x, d.y - s * 30]); step(); if (d.turn) began = true; if (began && !d.turn) break; } turns.push({ secs: t - t0, x: d.x, want: nx.x, h: d.h, up: !up }); up = !up; }
  d.steer(null); return turns;
}

test('the clock runs the day: morning light at 8, the gates open by themselves at the card\'s time', () => {
  const { sim, events } = fresh({ clock: true }); assert.equal(sim.clock, DAY.START); assert.equal(sim.gate, DAY.GATE); assert.equal(sim.light, 'morning'); assert.equal(clockText(sim.clock), '8:00 AM');
  const t = until(sim, () => sim.mode !== 'day', 400); assert.equal(sim.mode, 'gameday'); assert.ok(Math.abs(t - (DAY.GATE - DAY.START) / DAY.RATE) < 1, `day lasted ${t.toFixed(1)} s`);
  const g = events.find((e) => e[0] === 'gates'); assert.ok(g && g[1].auto, 'opened by the clock'); assert.ok(events.some((e) => e[0] === 'hour'), 'someone mentions the last hour'); assert.equal(sim.earlyPay(), 0);
  const mid = fresh({ clock: true }); mid.sim.clock = 14 * 60; const m = mid.sim.sunMix(); assert.ok(m.afternoon > 0.9); mid.sim.clock = 17.9 * 60; assert.ok(mid.sim.sunMix().golden > 0.9, 'golden before the gates');
});

test('opening early on a ready field earns a small bonus; an unready field earns none', () => {
  const a = fresh({ clock: true }); a.surface.finishAll(); a.sim.refresh(); a.sim.clock = 15 * 60; a.sim.openGates(); assert.equal(a.sim.earlyMin, 180); assert.equal(a.sim.earlyPay(), DAY.EARLY_MAX); a.sim.gameday.skip();
  assert.ok(a.sim.summary.rows.some((r) => r.label.startsWith('Gates open early') && r.v === DAY.EARLY_MAX));
  const b = fresh({ clock: true }); b.surface.finishAll(); b.sim.refresh(); b.sim.clock = DAY.GATE - 40; b.sim.openGates(); assert.equal(b.sim.earlyPay(), DAY.EARLY_PAY, 'one half hour');
  const c = fresh({ clock: true }); c.sim.clock = 15 * 60; c.sim.openGates(); assert.equal(c.sim.earlyPay(), 0, 'a worn field opened early is not a bonus'); c.sim.gameday.skip(); assert.ok(!c.sim.summary.rows.some((r) => r.label.startsWith('Gates open early')));
});

test('the cards: never the same two nights running, every season has a drawing, a touch-up and a full cut, and day games open early', () => {
  for (const seed of [1, 7, 99, 1948, 4242]) { let prev = null; for (let d = 1; d <= 12 * 6; d++) { const c = tonight(seed, d); if (c.event) assert.notEqual(c.event, prev, `seed ${seed} day ${d}`); prev = c.event;
      if (c.event === 'daygame' || c.event === 'double') { assert.ok(c.gate < DAY.GATE); assert.equal(c.hero, 'touchup'); } if (c.event === 'early') assert.equal(c.gate, 960); }
    for (let n = 1; n <= 6; n++) { const heroes = new Set(); for (let g = 1; g <= SEASON_GAMES; g++) heroes.add(tonight(seed, (n - 1) * SEASON_GAMES + g).hero); for (const h of ['trace', 'touchup', 'full']) assert.ok(heroes.has(h), `seed ${seed} season ${n} has ${h}`); } }
  assert.ok(Object.keys(EVENTS).length >= 7 + 8, 'at least eight new cards'); assert.equal(tonight(1948, 6).event, 'fireworks');
});

test('fireworks, rivalry and the new cards ask for real things', () => {
  const cond = (o = {}) => { const areas = { outfield: 1, infield: 1, foul: 1, skin: 1, mound: 1, ...o.areas }; return { areas, lines: o.lines ?? 1, field: o.field ?? 1 }; }, met = (event, c, f = {}, pd = {}) => cardMet({ event, at: 900 }, c, pd, f);
  assert.ok(met('fireworks', cond())); assert.ok(!met('fireworks', cond({ field: 0.85 })));
  assert.ok(met('rivalry', cond())); assert.ok(!met('rivalry', cond({ areas: { skin: 0.9 } }))); assert.ok(!met('rivalry', cond({ lines: 0.9 })));
  assert.ok(!met('heat', cond(), { watered: 0 })); assert.ok(met('heat', cond(), { watered: 1 }));
  assert.ok(!met('tv', cond(), { hand: { share: 0.2, trueness: 1 } }), 'the crew\'s cut is not TV'); assert.ok(met('tv', cond(), { hand: { share: 0.9, trueness: 0.9 } }));
  assert.ok(met('slow', cond({ areas: { infield: 0.8 } }), { infieldCut: false })); assert.ok(!met('slow', cond({ areas: { infield: 0.8 } }), { infieldCut: true }), 'a visiting team wants the infield grass left long');
  assert.ok(!met('ace', cond(), { rakedAt: 800 })); assert.ok(met('ace', cond(), { rakedAt: 920 }), 'raked after the ace arrives');
  assert.ok(met('double', cond({ field: 0.8 }), { gateField: 0.92 })); assert.ok(!met('photo', cond(), {})); assert.ok(met('band', cond())); assert.ok(!met('band', cond({ areas: { foul: 0.9 } })));
});

test('driving is never the slow option: a clean hand-cut of the outfield takes no more than 1.3 times the crew\'s', () => {
  const crew = fresh(); crew.sim.assign('gus', 'mow:outfield', 'classic'); const tc = until(crew.sim, () => crew.sim.paid['mow:outfield'], 400);
  const you = fresh(); you.sim.startDrive('classic'); let tp = 0; const step0 = you.sim.step.bind(you.sim); you.sim.step = (dt) => { step0(dt); if (!you.sim.paid['mow:outfield']) tp += dt; };
  const turns = playLanes(you.sim); you.sim.refresh();
  assert.ok(you.sim.paid['mow:outfield'], `outfield ${you.sim.cond.areas.outfield}`); assert.ok(tp <= tc * 1.3, `hand ${tp.toFixed(1)} s vs crew ${tc.toFixed(1)} s`);
  // the U-turn at the wall lands on the next lane, going the other way, in a couple of seconds
  assert.ok(turns.reduce((n, t) => n + t.secs, 0) / turns.length < 2.5, 'quick U-turns on average');
  for (const t of turns) { assert.ok(Math.abs(t.x - t.want) < 4, `landed ${t.x.toFixed(1)} for lane ${t.want}`); assert.ok(t.secs < 4, `turn took ${t.secs.toFixed(2)} s`); assert.ok(Math.sin(t.h) * (t.up ? 1 : -1) > 0.9); }
  const h = you.sim.handReport(); assert.ok(h.share > 0.9 && h.trueness > 0.9 && h.bonus >= 25, JSON.stringify(h));
});

import { mulberry } from '../src/rng.js';
/** A driver who steers like a person. The thumb is an offset from the mower that takes effect a reaction time late; it wobbles,
 *  each lane starts a few feet off its middle, the wall is noticed late, and the swing back for the U-turn overshoots the next
 *  lane by a random amount. Like a person, it carries on from whichever lane it lands on and comes back for what it missed. */
const PERSON = { delay: 0.25, wobble: 3, startOff: 5, late: 8, overshoot: [2, 16] };
function personLanes(sim, seed, h = PERSON, secs = 420) {
  const d = sim.drive, W = FEEL.RIDER_WIDTH, DT = FEEL.SIM_DT, rnd = mulberry(seed), R = (a, b) => a + (b - a) * rnd(), lag = Math.max(1, Math.round(h.delay / DT)), q = [];
  let t = 0, nz = 0; const ph = R(0, 6.28), turns = [];
  const thumb = (x, y) => { q.push([x - d.x, y - d.y]); const o = q.length > lag ? q.shift() : null; d.steer(o ? [d.x + o[0], d.y + o[1]] : null); };
  const step = () => { sim.step(DT); t += DT; }, wob = () => { nz += (R(-1, 1) - nz) * 0.08; return h.wobble * (Math.sin(t * 2.2 + ph) + 0.6 * nz); };
  const goTo = (p, max = 12) => { const t1 = t; while (Math.hypot(p[0] - d.x, p[1] - d.y) > 12 && t - t1 < max) { const dx = p[0] - d.x, dy = p[1] - d.y, n = Math.hypot(dx, dy), a = Math.min(50, n + 10); thumb(d.x + dx / n * a, d.y + dy / n * a); step(); } };
  const L = outfieldLanes(); let up = true; until(sim, () => d.phase === 'drive', 30); goTo([L[0].x, L[0].y0 - 10]);
  for (let i = 0; i < L.length && t < secs; i++) { const l = L[i], s = up ? 1 : -1, end = (up ? l.y1 + 4 : l.y0 - 4) + s * R(0, h.late); let off = R(-h.startOff, h.startOff), pin = 0;
    while ((end - d.y) * s > 0 && t < secs) { off *= 0.985; thumb(l.x + off + wob(), d.y + s * 60); step(); if (d.pinned > 0 ? ++pin > 6 : (pin = 0)) break; }
    const nx = L[i + 1]; if (!nx) break; const over = R(h.overshoot[0], h.overshoot[1]) * Math.sign(nx.x - l.x), t0 = t; let began = false;
    while (t < secs && t - t0 < 8) { thumb(nx.x + over, d.y - s * 30); step(); if (d.turn) began = true; if (began && !d.turn) break; }
    turns.push(t - t0); up = !up; let k = i + 1, bd = 1e9; L.forEach((o, n) => { if (Math.abs(o.x - d.x) < bd) { bd = Math.abs(o.x - d.x); k = n; } }); if (k > i + 1) i = k - 1; }
  // then back for anything still long, along its own lane, the way its stripe runs
  const S = sim.surface; for (let n = 0; n < 40 && t < secs; n++) { sim.refresh(); if (sim.paid['mow:outfield'] && sim.cond.areas.outfield >= 0.97) break; let best = null, bd = 1e9;
    for (let j = 0; j < 1040; j += 8) for (let i = 0; i < 1240; i += 8) { const g = j * 1240 + i; if (S.area[g] !== AR.outfield.id || S.rough[g] < 100) continue; const dd = Math.hypot(wx(i) - d.x, wy(j) - d.y); if (dd < bd) { bd = dd; best = [wx(i), wy(j)]; } }
    if (!best) break; const lx = (Math.floor(best[0] / W) + 0.5) * W, k = L.findIndex((o) => Math.abs(o.x - lx) < 1), dn = k % 2 === 1, top = k >= 0 ? L[k].y1 - 2 : 420;
    let ya = 1e9, yb = -1e9; for (let y = 60; y < 420; y += 4) for (const o of [-8, 0, 8]) { const g = gy(y) * 1240 + gx(lx + o); if (S.area[g] === AR.outfield.id && S.rough[g] >= 100) { ya = Math.min(ya, y); yb = Math.max(yb, y); } }
    goTo([lx, dn ? Math.min(yb + 30, top) : ya - 30]); goTo([lx, dn ? ya - 10 : Math.min(yb + 10, top + 4)], 14); }
  d.steer(null); return turns;
}

test('a driver who steers like a person (late thumb, wobble, overshot turns) still cuts the outfield within 1.3 times the crew', () => {
  const crew = fresh(); crew.sim.assign('gus', 'mow:outfield', 'classic'); const tc = until(crew.sim, () => crew.sim.paid['mow:outfield'], 400);
  for (const seed of [7, 11, 23]) { const you = fresh(); you.sim.startDrive('classic'); let tp = 0; const step0 = you.sim.step.bind(you.sim); you.sim.step = (dt) => { step0(dt); if (!you.sim.paid['mow:outfield']) tp += dt; };
    const turns = personLanes(you.sim, seed); you.sim.refresh(); const h = you.sim.handReport();
    assert.ok(you.sim.paid['mow:outfield'], `seed ${seed}: outfield ${you.sim.cond.areas.outfield.toFixed(3)}`); assert.ok(tp <= tc * 1.3, `seed ${seed}: person ${tp.toFixed(1)} s vs crew ${tc.toFixed(1)} s`);
    assert.ok(Math.max(...turns) < 6, `seed ${seed}: a U-turn took ${Math.max(...turns).toFixed(2)} s`); assert.ok(h.share > 0.85 && h.trueness > 0.8, `seed ${seed}: ${JSON.stringify(h)}`); }
});

test('the hand-off: lay a few stripes, park, and a groundskeeper finishes the rest in your pattern and your direction', () => {
  const { sim, surface } = fresh(); sim.startDrive('classic'); sim.assign('gus', 'drag:skin'); playLanes(sim, 6); sim.parkDrive();
  const job = sim.jobs['mow:outfield']; assert.ok(job && job.handoff, 'handed off'); assert.equal(job.worker.id, 'frankie'); assert.equal(job.pattern, 'classic'); assert.ok(job.waitRider, 'waits for you to bring the mower back');
  let waited = false; until(sim, () => { waited ||= sim.statusOf(job.worker) === 'Waiting for the mower'; return !sim.drive; }, 60); assert.ok(waited, 'shown waiting for the mower'); assert.equal(sim.equip.rider, 'frankie', 'the mower passes straight to Frankie');
  until(sim, () => !sim.jobs['mow:outfield'], 400); sim.refresh(); assert.ok(sim.cond.areas.outfield >= 0.97); assert.equal(sim.outfieldBy, 'You and Frankie'); assert.equal(sim.patternDone.outfield, 'classic');
  // the lanes keep alternating across the seam between your stripes and hers
  const L = outfieldLanes(); let mine = 0; for (let i = 0; i + 1 < L.length; i++) { const q = (x) => gy(250) * 1240 + gx(x), a = q(L[i].x), b = q(L[i + 1].x); if (surface.area[a] !== AR.outfield.id || surface.area[b] !== AR.outfield.id) continue;
    assert.notEqual(tone(surface.lx[a], surface.ly[a]) > 0.5, tone(surface.lx[b], surface.ly[b]) > 0.5, `lanes ${i} and ${i + 1}`); if (surface.stamp[a] >= HAND) mine++; }
  assert.ok(mine >= 4, 'your lanes are still yours');
  // a share of the work earns a share of the bonus, and stripes alone stay at two stars
  const h = sim.handReport(); assert.ok(h.share > 0.15 && h.share < 0.5, `share ${h.share}`); assert.ok(h.bonus > 0 && h.bonus < 30, `bonus ${h.bonus}`); surface.finishAll(); sim.refresh(); assert.equal(sim.blimpStars(), 2);
});

test('a touch-up morning: only the worn patches need cutting, a quick hand touch-up pays, and light work pays less', () => {
  const day = [...Array(12)].map((_, i) => i + 1).find((d) => tonight(1948, d).hero === 'touchup'); const { sim, surface } = toDay(day); sim.refresh();
  assert.ok(sim.cond.areas.outfield < 0.97 && sim.cond.areas.outfield > 0.85, `outfield ${sim.cond.areas.outfield}`); assert.ok(sim.jobPay('mow:outfield') < PAY['mow:outfield'], 'light work, lighter pay'); assert.ok(sim.jobPay('mow:outfield') >= Math.round(PAY['mow:outfield'] * LIGHT_WORK / 5) * 5);
  sim.startDrive('classic'); const d = sim.drive; until(sim, () => d.phase === 'drive', 30); const t0 = sim.time;
  for (let n = 0; n < 60 && !sim.paid['mow:outfield']; n++) { let best = null, bd = 1e9; for (let j = 0; j < 1040; j += 6) for (let i = 0; i < 1240; i += 6) { const q = j * 1240 + i; if (surface.area[q] !== AR.outfield.id || surface.rough[q] < 90) continue; const x = wx(i), y = wy(j), dd = Math.hypot(x - d.x, y - d.y); if (dd < bd) { bd = dd; best = [x, y]; } }
    if (!best) break; const lx = (Math.floor(best[0] / 24) + 0.5) * 24, dn = Math.round((lx + 300) / 24) % 2 === 1; follow(sim, [[lx, best[1] + (dn ? 40 : -40)], [lx, best[1] + (dn ? -40 : 40)]], 20); sim.refresh(); }
  const secs = sim.time - t0; assert.ok(sim.paid['mow:outfield'], 'paid for the touch-up'); assert.ok(secs > 20 && secs < 100, `touch-up took ${secs.toFixed(1)} s`);
});

test('a heat wave browns unwatered grass and costs craft; the sprinklers save it', () => {
  const dry = fresh(); dry.sim.card = { ...dry.sim.card, event: 'heat' }; assert.equal(fresh().sim.blocked('water:grass', 'gus') ? 1 : 0, 1, 'no watering on an ordinary day');
  dry.surface.finishAll(); dry.sim.refresh(); dry.sim.openGates(); assert.equal(dry.surface.parch, 1); dry.sim.gameday.skip(); assert.ok(dry.sim.summary.rows.some((r) => /browned in the heat/.test(r.label)));
  const wet = fresh(); wet.sim.card = { ...wet.sim.card, event: 'heat' }; assert.equal(wet.sim.blocked('water:grass', 'gus'), null); assert.ok(wet.sim.assign('gus', 'water:grass').ok); until(wet.sim, () => !wet.sim.jobs['water:grass'], 300);
  assert.equal(wet.sim.watered, 1); assert.ok(wet.sim.sprinklers.length >= 3, 'sprinkler heads set'); assert.ok(wet.sim.cardMet()); wet.surface.finishAll(); wet.sim.refresh(); wet.sim.openGates(); assert.equal(wet.surface.parch, 0);
  wet.sim.gameday.skip(); const craft = (s) => s.summary.rows.find((r) => r.label.startsWith('Craftsmanship')).v; assert.ok(craft(wet.sim) > craft(dry.sim));
});

test('a doubleheader: an early game, a short break with fresh wear, then game two; both gates pay', () => {
  const day = [...Array(12)].map((_, i) => i + 1).find((d) => tonight(1948, d).event === 'double'); const { sim, surface } = toDay(day, { clock: true }); surface.finishAll(); sim.refresh();
  assert.equal(sim.gate, 780); sim.openGates(); sim.gameday.skip(); assert.equal(sim.mode, 'day', 'back to work between games'); assert.ok(sim.dh); assert.equal(sim.gate - sim.clock, DAY.BETWEEN); sim.refresh();
  assert.ok(sim.cond.areas.skin < 0.9 && sim.cond.areas.outfield < 0.99, 'the first game left its marks'); const bucks = sim.bucks;
  sim.assign('gus', 'rake:mound'); sim.assign('frankie', 'drag:skin'); until(sim, () => sim.mode !== 'day', 60); assert.equal(sim.mode, 'gameday', 'game two opens on time'); sim.gameday.skip();
  const rows = sim.summary.rows.map((r) => r.label); assert.ok(rows.some((l) => l.startsWith('Gate, game two'))); assert.ok(rows.some((l) => /exhibition|game one/i.test(l)), rows.join(' / ')); assert.ok(sim.bucks > bucks);
});

test('version 3 saves keep the clock; a version 2 save becomes a morning or an afternoon', () => {
  const { sim } = fresh({ clock: true }); run(sim, 30); sim.facts.photo = true; const doc = JSON.parse(JSON.stringify({ v: SAVE_VERSION, at: 1, game: sim.toSave() })), s2 = new Sim(new Surface(null)); s2.fromSave(migrate(doc).game);
  assert.equal(s2.clock, Math.round(sim.clock)); assert.equal(s2.gate, sim.gate); assert.deepEqual(s2.facts, { photo: true });
  const v2 = JSON.parse(JSON.stringify({ v: 2, at: 1, game: sim.toSave() })); delete v2.game.clock; delete v2.game.facts; delete v2.game.watered; v2.game.light = 'afternoon';
  const m = migrate(v2); assert.equal(m.v, SAVE_VERSION); assert.equal(m.game.clock, 720); const s3 = new Sim(new Surface(null)); s3.fromSave(m.game); assert.equal(s3.clock, 720); assert.equal(s3.watered, 0);
  const bad = JSON.parse(JSON.stringify(doc)); bad.game.clock = 'noon'; bad.game.gate = -5; const s4 = new Sim(new Surface(null)); s4.fromSave(migrate(bad).game); assert.ok(s4.clock >= DAY.START && s4.clock <= 24 * 60); assert.ok(s4.gate >= DAY.START);
});

test('skipping the game still pays exactly what watching pays when the clock opens the gates', () => {
  const a = fresh({ clock: true }), b = fresh({ clock: true }); for (const s of [a, b]) { s.sim.assign('gus', 'mow:infield'); s.sim.assign('frankie', 'drag:skin'); until(s.sim, () => s.sim.mode !== 'day', 400); }
  until(a.sim, () => a.sim.mode === 'summary', 200); b.sim.gameday.skip(); assert.deepEqual(a.sim.summary, b.sim.summary);
});

test('a drawing you start and hand to the crew is finished in your drawing, with honest credit', () => {
  const { sim, surface } = fresh(); sim.day = 2; sim.setDesign(stamp('heart'), 'Heart'); assert.ok(sim.startDrive('design').ok);
  playLanes(sim, 12); sim.refresh(); assert.ok(sim.cond.areas.outfield < 0.97 && surface.handShare(AR.outfield.id) > 0.3, 'about half the lanes are yours');
  sim.parkDrive(); until(sim, () => !sim.drive, 60); const job = sim.jobs['mow:outfield']; assert.ok(job && job.handoff && job.pattern === 'design', 'the crew takes over the drawing');
  until(sim, () => !sim.jobs['mow:outfield'], 400); assert.equal(sim.mowedDesign && sim.mowedDesign.by, `You and ${job.worker.name}`); assert.equal(sim.patternDone.outfield, 'design');
  assert.ok(designFidelity(surface, sim.design) >= 0.8, `fidelity ${designFidelity(surface, sim.design).toFixed(2)}`);
});

import { PLAN, FIELD, WEAR } from '../src/config.js';
import { newSeed } from '../src/rng.js';

test('the morning says plainly whether the work fits, and each job\'s estimate is close to the real time', () => {
  // an ordinary day has a little more work than daylight, so something waits: tonight's card says what (on TV, the infield
  // dirt barely counts), and without it the rest fits. A day game and an early gate are short by a real job
  const plain = toDay(4, { clock: true }); plain.sim.refresh(); const p = plain.sim.dayPlan(); assert.equal(plain.sim.card.event, 'tv');
  assert.equal(p.fit, 'over', `ordinary day: done by ${clockText(p.end)}`); assert.ok(p.end < DAY.GATE + 120, 'over by a job, not by hours');
  assert.equal(p.leave, 'drag:skin'); assert.ok(p.restEnd <= DAY.GATE, `the rest done by ${clockText(p.restEnd)}`);
  for (const ev of ['daygame', 'early']) { const day = [...Array(12)].map((_, i) => i + 1).find((d) => tonight(1948, d).event === ev); const f = toDay(day, { clock: true }); f.sim.refresh(); const q = f.sim.dayPlan();
    assert.equal(q.fit, 'over', `${ev}: done by ${clockText(q.end)}, gates ${clockText(f.sim.gate)}`); assert.ok(q.spare < -60, `${ev} is short by a real job, not a few minutes`); }
  // the estimate for each crew job is the time it really takes, give or take a few seconds
  for (const key of ['mow:infield', 'drag:skin', 'chalk:lines', 'rake:mound']) { const { sim } = toDay(3); sim.refresh(); const w = sim.workers[1], est = sim.jobSecs(key, w).done; sim.assign(w.id, key, 'classic'); const real = until(sim, () => !sim.jobs[key], 400);
    assert.ok(Math.abs(est - real) < Math.max(3, real * 0.05), `${key}: estimate ${est.toFixed(1)} s, real ${real.toFixed(1)} s`); }
  // a cool night's touch-up is quicker by hand than the crew's full cut, and the plan knows it
  const day = [...Array(12)].map((_, i) => i + 1).find((d) => tonight(1948, d).hero === 'touchup'); const t = toDay(day); t.sim.refresh(); const j = t.sim.todo().find((x) => x.key === 'mow:outfield');
  assert.ok(j && j.patchy < 0.8, `touch-up share ${j && j.patchy}`); assert.ok(!t.sim.todo().some((x) => x.key === 'mow:infield' || x.key === 'mow:foul'), 'a cool night leaves the infield and foul grass alone');
});

test('the clock bites: the crew alone leaves real work undone, and a job left costs the field what that part is worth', () => {
  // two groundskeepers on their own, jobs handed out in the list's order: the gates open on a field well short of finished
  const { sim } = toDay(4, { clock: true }); const order = ['drag:skin', 'chalk:lines', 'mow:outfield', 'mow:infield', 'mow:foul', 'rake:mound'];
  until(sim, () => { if (sim.mode !== 'day') return true; const c = sim.cond || sim.refresh(); for (const k of order) { const f = sim.freeWorker(); if (!f) break; if (!sim.jobs[k] && c.areas[JOBS[k].area] < 0.97 && !sim.blocked(k, f.id)) sim.assign(f.id, k, 'classic'); } return false; }, 260);
  sim.refresh(); assert.ok(sim.cond.field > 0.6 && sim.cond.field < 0.9, `crew alone: ${sim.cond.field.toFixed(3)} at the gates`);
  // the infield grass and the mound count for their part in a game, not their square feet
  const { surface, sim: s2 } = toDay(4); s2.refresh(); const m = { ...s2.cond.areas }; surface.finishAll(); s2.refresh(); assert.ok(s2.cond.field > 0.999);
  const without = (area) => FIELD[area] * (['skin', 'mound'].includes(area) ? FIELD.DIRT : FIELD.GRASS) * (1 - m[area]);
  for (const area of ['infield', 'mound']) assert.ok(without(area) > 0.05, `leaving the ${area} costs ${(without(area) * 100).toFixed(1)}%`);
  assert.ok(WEAR.GROW > 100 && PLAN.ROOM === DAY.EARLY_STEP);
});

test('a new park gets its own seed and keeps it; tests and old saves keep theirs', () => {
  const a = newSeed(), b = newSeed(); assert.ok(Number.isInteger(a) && a >= 0 && a < 2 ** 31); assert.notEqual(a, b);
  const { sim } = fresh(); assert.equal(sim.seed, 1948, 'the tests\' park'); sim.reseed(424242); assert.equal(sim.seed, 424242); assert.deepEqual(sim.card, tonight(424242, 1));
  const saved = JSON.parse(JSON.stringify(sim.toSave())), sim2 = new Sim(new Surface(null)); sim2.fromSave(saved); assert.equal(sim2.seed, 424242, 'saved with the park');
  const old = { ...saved }; delete old.seed; const sim3 = new Sim(new Surface(null)); sim3.fromSave(old); assert.equal(sim3.seed, 1948, 'a save from before seeds were random was a 1948 park');
});

import { nightWear } from '../src/season.js';
import { NIGHT, REQUESTABLE } from '../src/config.js';

test('every card weighs the field: one or two parts count double tonight, one barely counts, and the field score follows', () => {
  const parts = ['outfield', 'infield', 'foul', 'skin', 'mound', 'lines'];
  for (const [id, ev] of Object.entries(EVENTS)) { if (id === 'playoff') { assert.deepEqual(ev.x2, ['outfield', 'skin']); assert.equal(ev.low, null, 'in the postseason everything counts'); continue; } assert.ok(ev.x2.length >= 1 && ev.x2.length <= 2 && ev.x2.every((k) => parts.includes(k)), `${id} doubles ${ev.x2}`); assert.ok(parts.includes(ev.low) && !ev.x2.includes(ev.low), `${id} barely counts ${ev.low}`); }
  // TV cares about the outfield, the inspector about the mound and the lines, Kids' Day about the chalk, rain about the infield dirt
  assert.deepEqual([EVENTS.tv.x2, EVENTS.inspector.x2, EVENTS.kids.x2, EVENTS.rain.x2], [['outfield'], ['mound', 'lines'], ['lines'], ['skin']]);
  const day = (ev) => [...Array(12)].map((_, i) => i + 1).find((d) => tonight(1948, d).event === ev), c = tonight(1948, day('tv')); assert.deepEqual(c.weights, { outfield: FIELD.DOUBLE, skin: FIELD.LOW });
  // the same field scores lower on a night that doubles its worst part, and higher on one where that part barely counts
  const { surface } = fresh(); surface.finishAll(); for (let q = 0; q < surface.area.length; q++) if (surface.area[q] === AR.skin.id) surface.scuff[q] = 200;
  const plain = surface.stats().field, hard = surface.stats({ skin: FIELD.DOUBLE }).field, easy = surface.stats({ skin: FIELD.LOW }).field;
  assert.ok(hard < plain - 0.03 && easy > plain + 0.03, `torn-up dirt: ${hard.toFixed(3)} when it counts double, ${plain.toFixed(3)} plain, ${easy.toFixed(3)} when it barely counts`);
  // the card says so, and the morning's plan names the part to leave when that makes the rest fit
  const { sim } = toDay(day('tv'), { clock: true }); sim.refresh(); assert.equal(sim.dayPlan().leave, 'drag:skin');
});

test('last night\'s game wears this morning: runners tear the dirt, strikeouts dig the mound, a blowout wears the outfield', () => {
  const quiet = { runs: 1, hits: 3, xbh: 0, ks: 3, margin: 1 }, slugfest = { runs: 8, hits: 11, xbh: 1, ks: 4, margin: 2 }, dealing = { runs: 2, hits: 4, xbh: 1, ks: 14, margin: 1 }, blowout = { runs: 12, hits: 15, xbh: 5, ks: 5, margin: 9 };
  const first = nightWear(null, 1948, 1); assert.deepEqual([first.skin, first.mound, first.spots, first.chalk, first.blowout, first.note], [1, 1, 1, 1, false, null]);
  assert.deepEqual(nightWear(slugfest, 1948, 5), nightWear(slugfest, 1948, 5), 'the same night wears the same');
  const s = nightWear(slugfest, 1948, 5), d = nightWear(dealing, 1948, 5), b = nightWear(blowout, 1948, 5), q = nightWear(quiet, 1948, 5);
  assert.ok(s.skin > 1.3 && s.skin <= NIGHT.SKIN.hi && s.skin > q.skin + 0.6 && /base paths/.test(s.note), s.note); assert.ok(d.mound > 1.25 && /strikeouts/.test(d.note), d.note);
  assert.ok(b.blowout && /blowout/.test(b.note), b.note); assert.ok(q.chalk > 1.25 && q.skin < 0.7);
  // a torn-up night leaves the base paths worse by morning than a quiet one, from the same field and the same seed
  const morning = (night) => { const { sim, surface } = fresh(); surface.finishAll(); sim.refresh(); playOut(sim); sim.lastNight = night; sim.nextDay(); return sim.refresh().areas; };
  const after = { s: morning(slugfest), q: morning(quiet), d: morning(dealing) }; assert.ok(after.s.skin < after.q.skin - 0.1, `skin ${after.s.skin.toFixed(2)} after a slugfest, ${after.q.skin.toFixed(2)} after a quiet one`); assert.ok(after.d.mound < after.q.mound - 0.05);
});

test('a version 4 save keeps last night\'s game; a version 3 save starts from an ordinary night', () => {
  const { sim } = fresh(); sim.lastNight = { runs: 9, hits: 12, xbh: 3, ks: 7, margin: 4 }; const doc = JSON.parse(JSON.stringify({ v: SAVE_VERSION, at: 1, game: sim.toSave() }));
  const s2 = new Sim(new Surface(null)); s2.fromSave(migrate(doc).game); assert.deepEqual(s2.lastNight, sim.lastNight);
  const v3 = JSON.parse(JSON.stringify(doc)); v3.v = 3; delete v3.game.lastNight; const m = migrate(v3); assert.equal(m.v, SAVE_VERSION); assert.equal(m.game.lastNight, null); const s3 = new Sim(new Surface(null)); s3.fromSave(m.game); assert.equal(s3.lastNight, null); assert.equal(s3.night.skin, 1);
  const bad = JSON.parse(JSON.stringify(doc)); bad.game.lastNight = { runs: 'lots' }; const s4 = new Sim(new Surface(null)); s4.fromSave(migrate(bad).game); assert.equal(s4.lastNight, null);
});

test('checkerboard and diamonds: the outfield takes them once the Better Mower fits them in a day, and then the crew finishes before the gates', () => {
  const { sim } = fresh({ clock: true }); sim.upgrades.patterns = true; sim.refresh();
  assert.deepEqual(sim.patternsLocked('outfield').map((p) => p.id), ['checker', 'diamonds']); assert.ok(sim.patternsOwned('infield').some((p) => p.id === 'checker'), 'the infield takes a checkerboard in a day');
  assert.ok(sim.assign('gus', 'mow:outfield', 'checker').ok); assert.equal(sim.jobs['mow:outfield'].pattern, 'classic', 'not before the Better Mower'); sim.cancel('gus');
  assert.deepEqual(sim.requests(), REQUESTABLE); assert.ok(!REQUESTABLE.includes('checker'));
  for (const p of ['checker', 'diamonds']) { const { sim: s } = fresh({ clock: true }); s.upgrades.patterns = true; s.upgrades.mower = true; assert.deepEqual(s.patternsLocked('outfield'), []);
    assert.ok(s.assign('gus', 'mow:outfield', p).ok); const t = until(s, () => !s.jobs['mow:outfield'], 260); assert.ok(t < 190 && s.mode === 'day', `${p} took ${t.toFixed(1)} s of a 200 s day`); assert.equal(s.patternDone.outfield, p);
    // a two-way cut is a showpiece for the blimp: it holds two stars on a decent field, three on a near-perfect one
    s.cond = { ...s.refresh(), field: 0.86 }; assert.equal(s.blimpStars(), 2, `${p} at 86%`); s.cond = { ...s.cond, field: 0.98 }; assert.equal(s.blimpStars(), 3);
    s.patternDone.outfield = 'classic'; s.cond = { ...s.cond, field: 0.86 }; assert.equal(s.blimpStars(), 2, 'plain stripes at 86%'); s.cond = { ...s.cond, field: 0.84 }; assert.equal(s.blimpStars(), 1, 'plain stripes at 84%'); }
  sim.upgrades.mower = true; assert.ok(sim.requests().includes('checker'), 'a special request may ask for a checkerboard once it fits');
  // a request for one keeps the crew on the rider most of the day, so it pays more than ignoring it costs, and the card says whose job it is
  const day = [...Array(40)].map((_, i) => i + 2).find((d) => tonight(1948, d).event === 'pattern'), big = tonight(1948, day, ['checker']), plain = tonight(1948, day, ['classic']);
  assert.equal(big.pattern, 'checker'); assert.equal(big.bonus, EVENTS.pattern.bigBonus); assert.equal(big.hero, 'split');
  assert.equal(plain.bonus, EVENTS.pattern.bonus); assert.equal(plain.hero, 'full'); assert.ok(EVENTS.pattern.bigBonus > EVENTS.pattern.bonus);
});

test('a doubleheader\'s break wears the outfield patches, and the touch-up between the games is what brings game two back', () => {
  const day = [...Array(12)].map((_, i) => i + 1).find((d) => tonight(1948, d).event === 'double'); const { sim, surface } = toDay(day, { clock: true }); surface.finishAll(); sim.refresh();
  sim.openGates(); sim.gameday.skip(); assert.equal(sim.gate - sim.clock, DAY.BETWEEN); const g2 = sim.refresh().field;
  // the touch-up: the outfield patches cut again (and nothing else)
  for (let q = 0; q < surface.area.length; q++) if (surface.area[q] === AR.outfield.id) surface.rough[q] = 0; surface._mark(0, 0, 1239, 1039); const touched = sim.refresh().field;
  assert.ok(touched - g2 > 0.04, `game two at ${(g2 * 100).toFixed(1)}% untouched, ${(touched * 100).toFixed(1)}% after the touch-up`);
});

test('drawing day: driving the drawing in pays more than skipping it, and never fewer stars', () => {
  const play = (guide) => { const { sim, surface } = toDay(2, { clock: false }); if (guide === 'design') sim.setDesign(stamp('heart'), 'Heart'); assert.ok(sim.startDrive(guide).ok); handCutOutfield(sim, surface); sim.parkDrive(false); until(sim, () => !sim.drive, 60);
    surface.finishAll(); sim.refresh(); sim.openGates(); sim.gameday.skip(); return { total: sim.summary.total, stars: sim.summary.stars, drawn: sim.summary.designed }; };
  const drawn = play('design'), skipped = play('classic'); assert.ok(drawn.drawn && !skipped.drawn);
  assert.ok(drawn.total > skipped.total && drawn.stars >= skipped.stars, `drawing ${drawn.total} (${drawn.stars}★), skipping ${skipped.total} (${skipped.stars}★)`);
});

import { PLAY_BOOK, pickPlays, playOf, heldPart } from '../src/plays.js';
import { PLAYS_NIGHT } from '../src/config.js';
const spoil = (surface, id) => { for (let q = 0; q < surface.area.length; q++) if (surface.area[q] === id) { surface.rough[q] = 255; surface.scuff[q] = 255; } surface._mark(0, 0, 1239, 1039); };

test('the play book: at least 14 plays, a kept and a left play for every part of the field', () => {
  assert.ok(PLAY_BOOK.length >= 14);
  for (const a of ['outfield', 'infield', 'foul', 'skin', 'mound', 'lines']) { assert.ok(PLAY_BOOK.some((p) => p.area === a && p.good), `${a} kept`); assert.ok(PLAY_BOOK.some((p) => p.area === a && p.good === false && p.runs > 0), `${a} left costs a run`); }
  const all = { outfield: 1, infield: 1, foul: 1, skin: 1, mound: 1, lines: 1 }, rng = mulberry(7);
  for (let i = 0; i < 40; i++) { const n = pickPlays({ areas: all, x2: ['outfield'], show: { kind: 'hand' } }, rng); assert.ok(n.length >= PLAYS_NIGHT.COUNT[0] && n.length <= PLAYS_NIGHT.COUNT[1]); assert.ok(n.every((id) => playOf(id).good !== false), 'a kept field makes no bad plays'); }
  // the part left is the play you see first; a middling part makes neither of its plays
  const left = pickPlays({ areas: { ...all, skin: 0.4, mound: 0.6, lines: 0.9 }, x2: ['skin'], show: { kind: 'crew' } }, mulberry(3));
  assert.equal(left[0], 'skin-hop'); assert.ok(left.includes('mound-slip')); assert.ok(!left.some((id) => playOf(id).area === 'lines'));
  assert.equal(pickPlays({ areas: all, x2: [], show: null }, mulberry(1), PLAYS_NIGHT.FIRST_GAME).length, PLAYS_NIGHT.FIRST_GAME);
});

test('the night reacts to the field: a part left costs a run, gets its play and leads the summary', () => {
  const night = (leave) => { const { sim, surface } = fresh(); sim.day = 3; sim.card = tonight(sim.seed, 3); surface.finishAll(); if (leave) spoil(surface, AR[leave].id); sim.refresh(); sim.openGates(); const gd = sim.gameday, plays = gd.plays.slice(), story = gd.story.slice(), fin = { ...gd.final }; gd.skip(); return { plays, story, fin, s: sim.summary }; };
  const kept = night(null), left = night('skin');
  assert.ok(kept.plays.every((id) => playOf(id).good !== false)); assert.ok(kept.story.every((x) => x.good));
  assert.equal(left.plays[0], 'skin-hop'); assert.equal(left.story[0].good, false); assert.match(left.story[0].text, /dirt/);
  assert.ok(left.fin.away >= 1, 'the run is on the board'); assert.deepEqual(left.s.story, left.story); assert.ok(left.s.story.length <= 3 && left.s.story.length >= 2);
  // the evening is decided up front: watching it to the end gives the same plays and score as skipping it
  const watch = (() => { const { sim, surface } = fresh(); sim.day = 3; sim.card = tonight(sim.seed, 3); surface.finishAll(); spoil(surface, AR.skin.id); sim.refresh(); sim.openGates(); const gd = sim.gameday; let k = 0; while (sim.mode === 'gameday' && k++ < 60000) sim.step(FEEL.SIM_DT); return { plays: gd.plays, fin: { home: sim.summary.home, away: sim.summary.away }, total: sim.summary.total }; })();
  assert.deepEqual(watch.plays, left.plays); assert.deepEqual(watch.fin, left.fin); assert.equal(watch.total, left.s.total);
});

test('a job skipped that held up makes no play, but the summary still names it', () => {
  const { sim, surface } = fresh(); sim.day = 3; sim.card = tonight(sim.seed, 3); surface.finishAll();
  let n = 0; for (let q = 0; q < surface.area.length; q++) if (surface.area[q] === AR.skin.id && n++ % 7 === 0) { surface.rough[q] = 255; surface.scuff[q] = 255; }   // about a seventh of the dirt
  surface._mark(0, 0, 1239, 1039); const skin = sim.refresh() && sim.cond.areas.skin;
  assert.ok(skin >= PLAYS_NIGHT.BAD && skin < PLAYS_NIGHT.HELD, `dirt at ${skin}`);
  sim.openGates(); const gd = sim.gameday;
  assert.ok(gd.plays.every((id) => playOf(id).area !== 'skin'), 'middling dirt makes no play');
  assert.equal(gd.story[0].good, null); assert.equal(gd.story[0].area, 'skin'); assert.match(gd.story[0].text, /drag/);
  assert.equal(heldPart({ outfield: 1, infield: 0.85, foul: 0.92, skin: 0.6, mound: 1, lines: 0.88 }), 'infield', 'the worst part that held, not one that failed or was just cut');
});

test('Gus gives advice only when asked: which jobs first and which to leave, in his words', () => {
  const { sim } = toDay(7, { clock: true }); const a = sim.advice(); assert.equal(sim.card.event, 'inspector'); assert.equal(a.who, 'Gus');
  assert.match(a.text, /the mound and the chalk first/); assert.match(a.text, /Leave the foul grass for last/);
  sim.surface.finishAll(); sim.refresh(); sim._todo = null; assert.match(sim.advice().text, /Nothing left but the gates/);
});

test('what a decision is worth: a job pays what its part counts for tonight, and craftsmanship pays for the field', () => {
  const { sim } = toDay(7, { clock: true }); assert.equal(sim.card.event, 'inspector');   // the mound and the lines count double, the foul grass barely
  const base = (key) => { const w = sim.card.weights; sim.card.weights = {}; const v = sim.jobPay(key); sim.card.weights = w; return v; };
  assert.equal(sim.jobPay('chalk:lines'), Math.max(5, Math.round(base('chalk:lines') * FIELD.DOUBLE / 5) * 5)); assert.ok(sim.jobPay('rake:mound') > base('rake:mound'));
  assert.equal(sim.jobPay('mow:foul'), 5, 'the part that barely counts pays a token'); assert.equal(sim.jobPay('drag:skin'), base('drag:skin'));
  // craftsmanship: nothing at PAY.craftFrom, the full rate on a perfect field, so four points of field are worth a job
  const craft = (f) => { const { sim: s, surface } = fresh(); surface.finishAll(); s.refresh(); s.openGates(); const gd = s.gameday; gd.field = f; gd.skip(); return s.summary.rows.find((r) => r.label.startsWith('Craftsmanship')).v; };
  assert.equal(craft(PAY.craftFrom), 0); assert.equal(craft(1), PAY.craft); assert.ok(craft(0.94) - craft(0.9) >= 10, `${craft(0.94)} vs ${craft(0.9)}`);
});

// ---- Phase 3 follow-up: driving skill in the stars, crew-only nights, both teams bat ----
import { pickHome } from '../src/plays.js';
import { STARS, HAND_BONUS } from '../src/config.js';

test('driving skill changes the night: true stripes lift the stars and the craft, wobbly ones cap at two and cost a little', () => {
  const { sim, surface } = fresh(); surface.finishAll(); sim.refresh(); sim.card = { ...sim.card, x2: [], hero: 'full' };
  const hand = (trueness, share = 1) => { sim.handReport = () => ({ share, trueness, stripes: 12, bonus: 0 }); };
  const at = (field) => { sim.cond = { ...sim.cond, field }; return sim.blimpStars(); };
  hand(0.95); assert.equal(at(0.955), 3, 'true lines on a decent field: a third star'); hand(0.88); assert.equal(at(0.955), 2, 'fair lines need a better field');
  hand(0.8); assert.equal(at(0.99), 2, 'a wobbly cut caps the night at two'); assert.equal(at(0.86), 2, 'and never costs a star below what the field earns');
  sim.handReport = Sim.prototype.handReport; assert.equal(at(0.86), 2, 'the crew\'s cut: two stars on a good field'); assert.equal(at(0.84), 1);
  // the craft: a share of HAND_BONUS by how true, nothing at WOBBLY, less than nothing under it
  const bonus = (tru) => { sim.hand.list = [{ of: true, len: 300, q: tru }]; surface.handShare = () => 1; return Sim.prototype.handReport.call(sim).bonus; };
  assert.equal(bonus(0.95), HAND_BONUS); assert.equal(bonus(STARS.WOBBLY), 0); assert.ok(bonus(0.8) < 0, 'a wobbly cut takes some away');
});

test('one star is for something plainly left: a part that counts double tonight under NEGLECT', () => {
  const { sim, surface } = fresh(); surface.finishAll(); sim.refresh(); sim.card = { ...sim.card, x2: ['mound'] };
  sim.cond = { ...sim.cond, field: 0.9 }; assert.equal(sim.blimpStars(), 2);
  sim.cond = { ...sim.cond, areas: { ...sim.cond.areas, mound: STARS.NEGLECT - 0.05 } }; assert.equal(sim.blimpStars(), 1, 'the mound counted double and was left');
  sim.card = { ...sim.card, x2: ['outfield'] }; assert.equal(sim.blimpStars(), 2, 'a part that only counts once can wait');
});

test('both teams bat: the visitors first, then the Clovers, and every night has a moment worth cheering', () => {
  const all = (v) => ({ outfield: v, infield: v, foul: v, skin: v, mound: v, lines: v });
  // a kept field gives the Clovers their plays, double parts first; a field that gave them nothing still gets the home run
  assert.deepEqual(pickHome({ areas: all(1), x2: ['skin'] }, mulberry(1), 2)[0], 'c-bunt'); assert.deepEqual(pickHome({ areas: all(0.5), x2: [] }, mulberry(1)), ['c-hr']);
  assert.ok(pickHome({ areas: all(1), x2: [], stars: 3 }, mulberry(1)).includes('c-hr'), 'a night to remember has its home run');
  for (const leave of [null, 'skin']) { const { sim, surface } = fresh(); sim.day = 3; sim.card = tonight(sim.seed, 3); surface.finishAll(); if (leave) spoil(surface, AR[leave].id); sim.refresh(); sim.openGates();
    const gd = sim.gameday, sides = gd.plays.map((id) => playOf(id).bat || 'away'), home = gd.plays.slice(gd.homeFrom).map(playOf);
    assert.ok(home.length >= 1 && sides.lastIndexOf('away') < sides.indexOf('home'), sides.join()); assert.ok(gd.final.home >= home.reduce((n, p) => n + p.runs, 0));
    // watching it to the end gives the same board and the same pay as skipping it
    const want = { ...gd.final }; let k = 0; while (sim.mode === 'gameday' && k++ < 80000) sim.step(FEEL.SIM_DT);
    assert.deepEqual({ home: sim.summary.home, away: sim.summary.away }, want); }
});

test('the broadcast and the summary say how true your stripes ran', () => {
  const { sim, surface } = fresh(); sim.startDrive('classic'); handCutOutfield(sim, surface); sim.parkDrive(); surface.finishAll(); sim.refresh(); sim.openGates();
  const gd = sim.gameday; assert.equal(gd.stripes, 'true'); assert.match(gd.remark, /Ruler-straight/); assert.ok(gd.story.some((x) => x.area === 'stripes' && x.good === true && /% true/.test(x.text)));
  const crew = fresh(); crew.surface.finishAll(); crew.sim.refresh(); crew.sim.openGates(); assert.equal(crew.sim.gameday.stripes, null); assert.equal(crew.sim.gameday.remark, '');
});

// ---- Phase 4: the long arc ------------------------------------------------------------------------------
import { mowRoute } from '../src/routes.js';
import { teamsOf, rivalOf, strength, seasonBonus, playoffCard } from '../src/season.js';
import { UPGRADES, TIERS, SKILL, NEWCOMERS, LEAGUE } from '../src/config.js';
import { encodeCode, decodeCode } from '../src/save.js';
/** Steer the mower you are on along a list of points, the way a thumb would. */
function steerAlong(sim, pts, secs = 400) { const d = sim.drive; let k = 0, t = 0, stuck = 0;
  while (k < pts.length && t < secs && sim.drive === d) { const p = pts[k], q = pts[k - 1] || [d.x, d.y], L = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1, ux = (p[0] - q[0]) / L, uy = (p[1] - q[1]) / L, along = (d.x - q[0]) * ux + (d.y - q[1]) * uy;
    stuck = d.pinned > 0 ? stuck + FEEL.SIM_DT : 0; if (Math.hypot(p[0] - d.x, p[1] - d.y) < 6 || along > L - 2 || stuck > 1.5) { k++; stuck = 0; continue; }
    const a = Math.min(L + 30, along + 40); d.steer([q[0] + ux * a, q[1] + uy * a]); sim.step(FEEL.SIM_DT); t += FEEL.SIM_DT; }
  if (sim.drive === d) d.steer(null); }
/** Everything but the outfield made ready, the same way in every run, so two runs differ only in how the outfield was cut. */
const readyTheRest = (sim) => { for (const k of ['infield', 'foul']) sim.surface.finishSweep({ type: 'mow', areaId: AREAS[k].id }, 1); for (const k of ['skin', 'mound']) sim.surface.finishSweep({ type: 'drag', areaId: AREAS[k].id }, 1); sim.surface.finishSweep({ type: 'chalk' }, 1); sim.refresh(); };
const night = (sim) => { if (sim.mode === 'day') sim.openGates(); sim.gameday.skip(); return sim.summary; };

test('the second mower: a big request split between you and the crew fits a 200 s day, and pays more than the crew cutting it alone, with no fewer stars', () => {
  const day = [...Array(40)].map((_, i) => i + 2).find((d) => tonight(1948, d).event === 'pattern');
  for (const pattern of ['checker', 'diamonds']) {
    const setup = () => { const { sim } = fresh({ clock: true }); Object.assign(sim.upgrades, { mower: true, patterns: true }); sim.card = { ...tonight(1948, day, [pattern]), gate: sim.gate }; sim.refresh(); return sim; };
    // split: you take the green mower down the first direction, Gus the old red one across
    const a = setup(); assert.ok(a.startDrive(pattern).ok); const job = a.assign('gus', 'mow:outfield', pattern); assert.ok(job.ok); assert.equal(job.job.equip, 'rider2', 'Gus takes the red mower'); assert.ok(a.split, 'the cut is split');
    assert.equal(a.drive.lanes, { checker: 'classic', diamonds: 'diagonal' }[pattern], 'you are shown only your direction');
    until(a, () => a.drive.phase === 'drive', 30); steerAlong(a, mowRoute('outfield', pattern, FEEL.RIDER_WIDTH, [a.drive.x, a.drive.y], null, null, 1).segs.flatMap((s) => [s.a, s.b])); a.parkDrive(false);
    until(a, () => (a.split.done && !a.drive) || a.mode !== 'day', 300); assert.ok(a.split.done && a.mode === 'day', `${pattern}: both directions done, mower parked, before the gates`); assert.ok(a.time < 200, `${pattern}: done in ${a.time.toFixed(0)} s of a 200 s day`);
    assert.equal(a.patternDone.outfield, pattern); readyTheRest(a); const sa = night(a);
    // the crew alone: Gus cuts both directions on his own
    const b = setup(); assert.ok(b.assign('gus', 'mow:outfield', pattern).ok); assert.ok(!b.split); until(b, () => !b.jobs['mow:outfield'] || b.mode !== 'day', 300); readyTheRest(b); const sb = night(b);
    assert.ok(sa.total > sb.total, `${pattern}: split ${sa.total} vs crew alone ${sb.total}`); assert.ok(sa.stars >= sb.stars, `${pattern}: stars ${sa.stars} vs ${sb.stars}`);
    assert.ok(sa.rows.some((r) => /Special request/.test(r.label) && r.v >= EVENTS.pattern.bigBonus), 'the request pays its big bonus');
  }
  // the plan counts the second mower: you and the crew on mowers at once
  const s = fresh({ clock: true }).sim; s.upgrades.mower = true; assert.ok(s.startDrive('classic').ok); assert.equal(s.riderSlot(), 'rider2'); assert.ok(!s.blocked('mow:foul', 'gus'), 'a groundskeeper can take the red mower while you drive');
});

test('the park grows: bleachers, a scoreboard and an upper deck fill more seats and pay a bigger gate, each after the last', () => {
  const { sim } = fresh(); const g0 = sim.gatePay(), f0 = sim.fans(); assert.equal(f0, TIERS.base);
  const byId = (id) => UPGRADES.find((u) => u.id === id); assert.ok(!sim.canBuy(byId('scoreboard')), 'the scoreboard waits for the bleachers'); assert.ok(!sim.canBuy(byId('upperdeck')));
  sim.bucks = 1e5; let fans = f0, gate = g0; for (const id of ['bleachers', 'scoreboard', 'upperdeck']) { assert.ok(sim.buy(id), id); assert.ok(sim.fans() > fans && sim.gatePay() > gate, id); fans = sim.fans(); gate = sim.gatePay(); }
  assert.equal(sim.fans(), TIERS.base + TIERS.bleachers.fans + TIERS.scoreboard.fans + TIERS.upperdeck.fans);
  // the ladder: every rung costs something, and one costs more than the one before it in its line
  const total = UPGRADES.reduce((n, u) => n + u.cost, 0); assert.ok(total > 12000, `three seasons of saving: ${total}`); for (const u of UPGRADES) if (u.needs) assert.ok(UPGRADES.find((x) => x.id === u.needs), u.id);
});

test('crew skills: each groundskeeper is quicker at a specialty, training and mastery make them quicker still, and the story grows with them', () => {
  const { sim } = fresh(); sim.bucks = 1e5; const byId = (id) => UPGRADES.find((u) => u.id === id);
  assert.equal(sim.skill('gus', 'rider'), 1 + SKILL.BASE); assert.equal(sim.skill('gus', 'mat'), 1, 'not his specialty'); assert.equal(sim.skill('frankie', 'mat'), 1 + SKILL.BASE);
  const t0 = sim.jobSecs('mow:infield', sim.workers.find((w) => w.id === 'gus')).done, s0 = sim.story('gus').length;
  assert.ok(!sim.canBuy(byId('master-gus')), 'mastery after training'); assert.ok(sim.buy('train-gus')); assert.ok(sim.buy('master-gus')); assert.equal(sim.level('gus'), 2);
  assert.equal(sim.skill('gus', 'rider'), 1 + SKILL.BASE + 2 * SKILL.STEP); assert.ok(sim.jobSecs('mow:infield', sim.workers.find((w) => w.id === 'gus')).done < t0 * 0.85, 'Gus mows quicker');
  assert.ok(sim.story('gus').length > s0, 'more of his story'); assert.ok(!sim.canBuy(byId('train-pearl')), 'Pearl is not on the crew yet'); assert.ok(sim.buy('crew3')); assert.ok(sim.canBuy(byId('train-pearl')));
});

test('the tools: the tarp keeps a rain day dry, the sprinklers water a heat wave, the line machine chalks twice as fast', () => {
  const dayOf = (sim, ev) => [...Array(60)].map((_, i) => i + 2).find((d) => sim._cardFor(d).event === ev);
  const morning = (tools, ev) => { const { sim } = fresh(); Object.assign(sim.upgrades, tools); const d = dayOf(sim, ev); sim.surface.finishAll(); sim.day = d - 1; sim.mode = 'summary'; assert.ok(sim.nextDay()); assert.equal(sim.card.event, ev); return sim; };
  const wet = morning({}, 'rain'), dry = morning({ tarp: true }, 'rain'); assert.ok(wet.wet > 0 && dry.wet === 0); assert.ok(dry.cond.areas.skin > wet.cond.areas.skin + 0.05, `skin ${dry.cond.areas.skin} vs ${wet.cond.areas.skin}`);
  const hot = morning({}, 'heat'), cool = morning({ sprinklers: true }, 'heat'); assert.equal(hot.watered, 0); assert.equal(cool.watered, 1);
  const { sim } = fresh(), w = sim.workers[0], c0 = sim.jobSecs('chalk:lines', w).done; sim.upgrades.liner = true; const c1 = sim.jobSecs('chalk:lines', w).done; assert.ok(c1 < c0 * 0.75, `chalk ${c0.toFixed(0)} → ${c1.toFixed(0)} s`);
});

test('seasons get tougher: newcomers join, the rival changes, the league is stronger, and requests pay more', () => {
  const ids = (n) => teamsOf(n).map((t) => t.id); assert.ok(!ids(1).some((id) => NEWCOMERS.some((c) => c.id === id)));
  for (const c of NEWCOMERS) { assert.ok(ids(c.joins).includes(c.id), `${c.id} joins in season ${c.joins}`); assert.ok(!ids(c.joins).includes(c.replaces)); }
  assert.notEqual(rivalOf(1).id, rivalOf(2).id); assert.ok(strength(3, 0, false) > strength(1, 0, false)); assert.ok(strength(2, 0, true) >= strength(2, 4, false) + LEAGUE.RIVAL - 1e-9);
  assert.ok(seasonBonus(40, 3) > seasonBonus(40, 2) && seasonBonus(40, 2) > seasonBonus(40, 1)); assert.equal(seasonBonus(40, 9), seasonBonus(40, 1) * 1.5);
  const evs = (n) => [...Array(12)].map((_, i) => tonight(1948, (n - 1) * 12 + i + 1).event); assert.ok(!evs(1).some((e) => ['derby', 'oldtimers', 'allstar'].includes(e)));
  assert.ok(evs(2).some((e) => e === 'derby' || e === 'oldtimers'), 'season two brings new cards'); assert.ok(evs(3).includes('allstar'), 'season three brings the All-Star night');
  const p = playoffCard(1, 2, rivalOf(1)); assert.equal(p.event, 'playoff'); assert.equal(p.post, 2);
});

test('version 5 saves keep Gus\'s answer for the day, the postseason and the titles; a version 4 save starts with none', () => {
  const { sim } = fresh(); sim.day = 14; const a = sim.askGus(); sim.post = { season: 1, g: 1, w: 1, l: 0, opp: { id: 'foxes' }, over: false }; sim.offDays = 1; sim.titles = [1];
  const doc = JSON.parse(JSON.stringify({ v: SAVE_VERSION, at: 1, game: sim.toSave() })), s2 = new Sim(new Surface(null)); s2.fromSave(migrate(doc).game);
  assert.deepEqual(s2.gus, { day: sim.day, text: a.text }); assert.equal(s2.post.w, 1); assert.equal(s2.offDays, 1); assert.deepEqual(s2.titles, [1]);
  const old = JSON.parse(JSON.stringify(doc)); old.game.gus.day = sim.day - 1; const s3 = new Sim(new Surface(null)); s3.fromSave(migrate(old).game); assert.equal(s3.gus, null, 'yesterday\'s answer is not today\'s');
  const v4 = JSON.parse(JSON.stringify(doc)); v4.v = 4; for (const k of ['gus', 'post', 'offDays', 'titles', 'dawn']) delete v4.game[k]; const m = migrate(v4); assert.equal(m.v, SAVE_VERSION);
  const s4 = new Sim(new Surface(null)); s4.fromSave(m.game); assert.equal(s4.gus, null); assert.equal(s4.post, null); assert.equal(s4.offDays, 0); assert.deepEqual(s4.titles, []);
  const bad = JSON.parse(JSON.stringify(doc)); bad.game.post = { season: 1, opp: { id: 'nobody' } }; bad.game.titles = 'many'; const s5 = new Sim(new Surface(null)); s5.fromSave(migrate(bad).game); assert.equal(s5.post, null); assert.deepEqual(s5.titles, []);
});

test('a save code carries this morning\'s park to another device, and anything else is turned away', async () => {
  const { sim } = fresh(); sim.bucks = 777; sim.upgrades.bunting = true; sim.day = 5; sim.dawn = sim.snapshot(); sim.bucks = 900;
  const code = await encodeCode(sim.codeState()); assert.match(code, new RegExp(`^GC${SAVE_VERSION}\\.[zp][A-Za-z0-9_-]+$`)); assert.ok(code.length < 4000, `${code.length} characters`);
  const d = await decodeCode(` ${code.slice(0, 40)}\n${code.slice(40)} `); assert.equal(d.v, SAVE_VERSION); assert.equal(d.park.day, 5); assert.equal(d.park.bucks, 777, 'the morning\'s purse, not this afternoon\'s'); assert.equal(d.park.upgrades.bunting, true);
  for (const bad of ['', 'hello', 'GC4.zAAAAAAAAAA', 'GC9.pAAAAAAAAAA', 'GC5.p' + btoa('{"day":"x"}'), code.slice(0, -6) + '!!!!!!']) assert.equal(await decodeCode(bad), null, bad);
});

// ---- Phase 5: the drawing table ----------------------------------------------------------------------------------------
import * as DZ from '../src/design.js';
import { dateSeed, dailyPrompt } from '../src/sim.js';
import { DESIGN, DAILY_PROMPTS, UPGRADES as ALL_UPGRADES } from '../src/config.js';

/** A drawing is a design the game can show: known tones, only on outfield grass, and a clean name of the right length. */
const okDesign = (got) => got && got.cells instanceof Uint8Array && got.cells.length === DZ.COLS * DZ.ROWS && got.cells.every((v, i) => v <= 2 && (!v || DZ.PAINTABLE[i])) && DZ.countCells(got.cells) > 0
  && typeof got.name === 'string' && got.name.length > 0 && [...got.name].length <= DZ.NAME_MAX && !/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/.test(got.name);

test('the drawing table: twice as fine each way, two tones, and ten free stamps plus fifteen sold in packs', () => {
  assert.equal(DZ.COLS, 64); assert.equal(DZ.ROWS, 38); assert.equal(DZ.CELL, 8);
  const ids = Object.keys(DZ.STAMPS); assert.ok(ids.length >= 15, `${ids.length} stamps`); assert.equal(ids.filter((id) => DZ.STAMPS[id].pack === 'base').length, 10);
  for (const id of ids) { const d = DZ.stamp(id), n = DZ.countCells(d); assert.ok(n >= DESIGN.MIN_CELLS, `${id}: ${n} squares`); assert.ok(d.every((v, i) => !v || DZ.PAINTABLE[i]), `${id} stays on the grass`);
    assert.equal(DZ.hasCross(d), DZ.STAMPS[id].pack === 'show', `${id}: only the showpieces are two-tone`); const pack = DZ.STAMPS[id].pack; if (pack !== 'base') assert.ok(ALL_UPGRADES.some((u) => u.id === DZ.PACK_UPGRADE[pack]), `${id}'s pack is sold`); }
  // lettering fits as large as it can, and turns away what cannot fit or set
  assert.ok(DZ.countCells(DZ.letters('HOME')) > DZ.countCells(DZ.letters('GO FOXES')), 'fewer letters, set larger'); assert.ok(DZ.letters('GO FOXES')); assert.equal(DZ.letters('<>{}'), null); assert.equal(DZ.cleanLetters('go\u202efoxes!!!<b>'), 'GOFOXES!');
  // undo: each change is one step back, oldest dropped past the limit
  const h = new DZ.History(3), a = DZ.stamp('star'), b = DZ.stamp('moon'); h.push(a, 'Star'); h.push(b, 'Moon'); assert.equal(h.size, 2); assert.deepEqual(h.undo().name, 'Moon'); assert.equal(h.undo().cells[DZ.PAINTABLE.indexOf(1)], a[DZ.PAINTABLE.indexOf(1)]); assert.equal(h.undo(), null);
  for (let i = 0; i < 5; i++) h.push(a, `n${i}`); assert.equal(h.size, 3); assert.equal(h.undo().name, 'n4');
  a[0] = 9; h.push(a, 'x'); a[0] = 0; assert.equal(h.undo().cells[0], 9, 'history keeps a copy, not the live drawing');
});

test('design codes round-trip every stamp, random drawings and lettering, in the save and as share codes', () => {
  let rnd = 7; const r = () => { rnd = (rnd * 1103515245 + 12345) & 0x7fffffff; return rnd / 0x7fffffff; };
  const cases = Object.keys(DZ.STAMPS).map((id) => [DZ.stamp(id), DZ.STAMPS[id].name]).concat([[DZ.letters('CLOVERS'), 'Clovers']]);
  for (let k = 0; k < 40; k++) { const d = DZ.emptyDesign(); for (let i = 0; i < d.length; i++) if (DZ.PAINTABLE[i] && r() < k / 40) d[i] = r() < 0.5 ? 1 : 2; d[DZ.PAINTABLE.indexOf(1)] = 1; cases.push([d, `Random ${k} ✿ \u00fcn\u00ef`]); }
  let longest = 0;
  for (const [d, name] of cases) { assert.deepEqual(Array.from(DZ.unpackDesign(DZ.packDesign(d))), Array.from(d)); const code = DZ.shareCode(d, name), got = DZ.readShare(code); longest = Math.max(longest, code.length);
    assert.match(code, /^GCD1\.[A-Za-z0-9_-]+$/); assert.ok(okDesign(got), name); assert.deepEqual(Array.from(got.cells), Array.from(d)); assert.equal(got.name, name); }
  assert.ok(longest <= DZ.SHARE_MAX, `the noisiest drawing's code is ${longest} characters`);
  // a stamp's code is short enough to paste in a message
  assert.ok(DZ.shareCode(DZ.stamp('clover'), 'Clover').length < 120);
});

test('share codes are safe to paste: anything that is not exactly a drawing is turned away quietly', () => {
  const good = DZ.shareCode(DZ.stamp('heart'), 'Heart'), body = good.slice(5), b64 = (bytes) => Buffer.from(bytes).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const sum = (bytes) => bytes.reduce((n, x) => (n + x) & 255, 0), make = (bytes) => 'GCD1.' + b64([...bytes, sum(bytes)]);
  const raw = [...Buffer.from(body.replace(/-/g, '+').replace(/_/g, '/'), 'base64')], runs = raw.slice(2 + raw[1], -1);
  const hostile = [
    undefined, null, 0, 1e9, NaN, true, {}, [], [good], { toString: () => good }, Symbol.for ? 'Symbol' : '', '', ' ', '\n\t', 'GCD1', 'GCD1.', 'gcd1.' + body, 'GCD2.' + body, 'GCD1:' + body, 'GC6.' + body,
    good + '=', good + '!', good.slice(0, -1), good.slice(0, -4), good + 'AAAA', good.replace(/.$/, (c) => (c === 'A' ? 'B' : 'A')), good.slice(0, 20) + '%' + good.slice(21),
    'GCD1.' + 'A'.repeat(3000), 'GCD1.' + 'A'.repeat(DZ.SHARE_MAX + 1), 'x'.repeat(1e6), 'GCD1.' + '/'.repeat(40), 'GCD1.' + '+'.repeat(40),
    '<script>alert(1)</script>', 'GCD1.<img src=x onerror=alert(1)>', 'javascript:alert(1)', '"; DROP TABLE designs; --', '{"__proto__":{"x":1}}', 'GCD1.' + Buffer.from('{"__proto__":1}').toString('base64'),
    '\u0000GCD1.' + body, 'GCD1.' + body + '\u0000', '\uff27\uff23\uff24\uff11\uff0e' + body, 'GCD1.' + body.replace(/A/g, '\u0391'), '\u202eGCD1.' + body, 'GCD1.' + '\ud800'.repeat(20),
    make([2, 5, ...Buffer.from('Heart'), ...runs]), make([1, 200, ...Buffer.from('Heart'), ...runs]), make([1, 5, ...Buffer.from('Heart')]), make([1, 0, ...runs.slice(0, -1)]),
    make([1, 0, ...runs, 0]), make([1, 0, 0xc0 | 63, ...runs]), make([1, 0, ...Array(30).fill(63)]), make([1, 0, ...runs.map((x) => x | 0xc0)]), make([1, 3, 0xff, 0xfe, 0xfd, ...runs]),
    make([1, 0, ...Array(Math.ceil(1308 / 64)).fill(63).map((x, i, a) => (i === a.length - 1 ? 1308 - 64 * (a.length - 1) - 1 : x))]),   // the right size, but nothing drawn
  ];
  for (const h of hostile) { let got; assert.doesNotThrow(() => { got = DZ.readShare(h); }, String(h).slice(0, 40)); assert.equal(got, null, `accepted: ${String(h).slice(0, 60)}`); }
  // what is accepted: the code itself, however it was pasted (spaces, line breaks, a zero-width joiner from a chat app)
  for (const ok of [good, ` ${good} `, good.slice(0, 10) + '\n' + good.slice(10), good.slice(0, 7) + '\u200b' + good.slice(7), '\ufeff' + good]) assert.ok(okDesign(DZ.readShare(ok)), JSON.stringify(ok).slice(0, 40));
  // a name that tries anything is shown as plain text, short, with nothing that turns text around or hides it
  const sneaky = DZ.readShare(make([1, ...((n) => [n.length, ...n])([...Buffer.from('\u202eevil\u0000\u200b<b>x</b> '.repeat(3))]), ...runs]));
  assert.ok(okDesign(sneaky)); assert.equal(sneaky.name, 'evil<b>x</b> evil<b>x</b', 'shown as the plain text it is, cut to 24');
  assert.equal(DZ.readShare(make([1, 0, ...runs])).name, 'A friend\'s design', 'no name: a friendly one');
  // and any one change to a good code: either turned away, or still exactly a drawing (never a crash, never garbage)
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_=+/.!~ ';
  let rnd = 11; const r = (n) => { rnd = (rnd * 1103515245 + 12345) & 0x7fffffff; return rnd % n; };
  for (let k = 0; k < 3000; k++) { const at = r(good.length), m = r(3), c = alphabet[r(alphabet.length)], s = m === 0 ? good.slice(0, at) + c + good.slice(at + 1) : m === 1 ? good.slice(0, at) + good.slice(at + 1) : good.slice(0, at) + c + good.slice(at);
    const got = DZ.readShare(s); assert.ok(got === null || okDesign(got), s); }
  // saves are held to the same rule: a bad packed drawing loads as an empty pad
  for (const h of [undefined, 42, 'v2.', 'v2.!!!', 'v2.' + 'A'.repeat(5000), 'AAAA', { length: 3 }]) assert.equal(DZ.countCells(DZ.unpackDesign(h)), 0);
});

test('a version 5 save draws on the finer grid: the old drawing, each square now four; saved drawings and frames start empty', () => {
  const { sim } = fresh(); sim.day = 3; const doc = JSON.parse(JSON.stringify({ v: SAVE_VERSION, at: 1, game: sim.toSave() }));
  const old = Buffer.from(Uint8Array.from({ length: 76 }, (_, i) => (i > 30 && i < 50 ? 0xff : 0))).toString('base64');   // a band of 16 ft squares
  const v5 = JSON.parse(JSON.stringify(doc)); v5.v = 5; v5.game.design = old; v5.game.mowedDesign = { name: 'Band', cells: 30, by: 'Gus' }; delete v5.game.gallery; delete v5.game.frame;
  const m = migrate(v5); assert.equal(m.v, SAVE_VERSION); assert.equal(m.from, 5); assert.deepEqual(m.game.gallery, []); assert.equal(m.game.frame, null); assert.equal(m.game.mowedDesign.cells, 120);
  const s2 = new Sim(new Surface(null)); s2.fromSave(m.game); const up = DZ.unpackLegacy(old); assert.ok(DZ.countCells(up) > 0); assert.deepEqual(Array.from(s2.design), Array.from(up));
  // each old square is now a 2 x 2 block of the new grid
  for (let r = 0; r < DZ.ROWS; r += 2) for (let c = 0; c < DZ.COLS; c += 2) { const v = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([dc, dr]) => ((r + dr) * DZ.COLS + c + dc)).filter((i) => DZ.PAINTABLE[i]).map((i) => s2.design[i]); assert.ok(v.every((x) => x === v[0]), `block ${c},${r}`); }
  // hostile saved drawings and frames: what loads is clean, and only as much as the sketchbooks hold
  const bad = JSON.parse(JSON.stringify(doc)); bad.game.gallery = [...Array(40)].map((_, i) => ({ n: `\u202eDrawing ${i}\u0000`.repeat(3), d: DZ.packDesign(DZ.stamp('star')) })).concat([null, 7, { n: 'x' }, { d: 'v2.' + 'A'.repeat(9000) }]); bad.game.frame = 'gold';
  const s3 = new Sim(new Surface(null)); s3.fromSave(bad.game); assert.equal(s3.gallery.length, DESIGN.GALLERY); assert.ok(s3.gallery.every((g) => !/[\u202e\u0000]/.test(g.n) && [...g.n].length <= 24)); assert.equal(s3.frame, null, 'a frame not bought is not used');
});

test('the crew mows any drawing true: lopsided ones, lettering, and both tones', () => {
  const left = DZ.emptyDesign(); for (let r = 0; r < DZ.ROWS; r++) for (let c = 0; c < DZ.COLS; c++) { const [x, y] = DZ.cellCenter(c, r), i = r * DZ.COLS + c; if (DZ.PAINTABLE[i] && x < -60 && x > -170 && y > 250 && y < 330) left[i] = 1; }
  for (const [d, name] of [[left, 'Left field'], [DZ.letters('GO'), 'GO'], [DZ.stamp('sunburst'), 'Sunburst'], [DZ.stamp('bat'), 'Bat']]) {
    const { sim, surface } = fresh(); sim.day = 2; sim.upgrades.tone2 = true; sim.setDesign(d, name); assert.ok(sim.assign('gus', 'mow:outfield', 'design').ok);
    until(sim, () => !sim.jobs['mow:outfield'], 500); const f = designFidelity(surface, sim.design); assert.ok(f >= 0.95, `${name}: ${f.toFixed(3)} true`); assert.equal(sim.mowedDesign.name, name); }
  // the cross-cut lies side-on to the light, halfway between the stripes
  const { sim, surface } = fresh(); sim.day = 2; const d = DZ.stamp('bullseye'); sim.setDesign(d, 'Bullseye'); sim.assign('gus', 'mow:outfield', 'design'); until(sim, () => !sim.jobs['mow:outfield'], 500);
  const tones = [[], [], []]; for (let q = 0; q < surface.area.length; q += 23) if (surface.area[q] === AR.outfield.id) { const t = DZ.toneAt(d, wx(q % 1240), wy((q / 1240) | 0)); tones[t].push(toneOf(surface.lx[q], surface.ly[q])); }
  const mean = (a) => a.reduce((n, x) => n + x, 0) / a.length; assert.ok(mean(tones[0]) > 0.75 && mean(tones[1]) < 0.25 && Math.abs(mean(tones[2]) - 0.5) < 0.06, tones.map(mean).map((x) => x.toFixed(2)).join(' / '));
});

test('a two-tone drawing driven by hand: the deck lays the cross-cut side-on as it goes', () => {
  const { sim, surface } = fresh(); sim.day = 2; sim.upgrades.tone2 = true; sim.setDesign(DZ.stamp('ball2'), 'Two-tone ball'); assert.ok(sim.startDrive('design').ok);
  handCutOutfield(sim, surface); sim.refresh(); sim.parkDrive(); assert.ok(designFidelity(surface, sim.design) >= 0.95); assert.equal(sim.mowedDesign && sim.mowedDesign.by, 'You');
  // big enough for the stars (80 squares, the old minimum on the finer grid)
  assert.ok(DZ.countCells(sim.design) >= DESIGN.MIN_CELLS);
});

test('the daily blimp: one prompt and one field a calendar date, the same for everyone; no clock, no season', () => {
  assert.equal(dateSeed('2026-12-14'), dateSeed('2026-12-14')); assert.notEqual(dateSeed('2026-12-14'), dateSeed('2026-12-15')); assert.equal(dailyPrompt('2026-12-14'), dailyPrompt('2026-12-14'));
  // every prompt comes round before any repeats, and two days running never share one
  const seen = new Set(); for (let k = 0; k < DAILY_PROMPTS.length; k++) seen.add(dailyPrompt(new Date(Date.UTC(2027, 0, 1 + k)).toISOString().slice(0, 10))); assert.equal(seen.size, DAILY_PROMPTS.length);
  for (let k = 0; k < 400; k++) { const a = new Date(Date.UTC(2026, 0, 1 + k)).toISOString().slice(0, 10), b = new Date(Date.UTC(2026, 0, 2 + k)).toISOString().slice(0, 10); assert.notEqual(dailyPrompt(a), dailyPrompt(b)); }
  assert.equal(dailyPrompt('not a date'), DAILY_PROMPTS[0]);
  const day = (owned, gallery) => { const surface = new Surface(null), ev = []; const sim = new Sim(surface, (t, d) => ev.push([t, d])); sim.startDaily('2026-12-14', owned, gallery); sim.start(); return { sim, surface, ev }; };
  const a = day({ mower: true, 'stamps-critters': true, crew3: true, tone2: true }, [{ n: 'Saved', d: DZ.packDesign(DZ.stamp('fox')) }, { n: 'bad', d: 7 }]), b = day({});
  assert.deepEqual(Array.from(a.surface.rough), Array.from(b.surface.rough), 'the same field for everyone'); assert.equal(a.sim.daily.prompt, dailyPrompt('2026-12-14'));
  assert.deepEqual(Object.keys(a.sim.upgrades).sort(), ['stamps-critters', 'tone2'], 'only the drawing table comes along: nobody mows faster'); assert.equal(a.sim.workers.length, 2); assert.deepEqual(a.sim.gallery.map((g) => g.n), ['Saved']);
  const c0 = a.sim.clock; a.sim.setDesign(DZ.stamp('fox'), 'Fox'); assert.ok(a.sim.assign('gus', 'mow:outfield', 'design').ok); until(a.sim, () => a.sim.daily.done, 600);
  assert.equal(a.sim.clock, c0, 'no clock'); assert.equal(a.sim.mode, 'day', 'no gates'); const done = a.sim.daily.done; assert.ok(done && done.fid >= 0.95 && done.by === 'Gus' && done.secs > 60 && done.secs < 400, JSON.stringify(done));
  assert.equal(a.ev.filter(([t]) => t === 'daily').length, 1); assert.equal(a.sim.mowedDesign.code, DZ.shareCode(DZ.stamp('fox'), 'Fox'));
});

test('the drawing table in the shed: cosmetic only, in order, enough to buy through season five', () => {
  const items = ALL_UPGRADES.filter((u) => u.kind === 'design'), total = items.reduce((n, u) => n + u.cost, 0);
  assert.ok(items.length >= 10 && total >= 15000, `${items.length} items, ${total} bucks`);
  const { sim } = fresh(); sim.day = 2; sim.bucks = 1e6; const pace = (s) => JSON.stringify(sim._speeds({ equip: 'rider', pace: 1, id: 'gus' })) + sim.fans() + sim.jobPay('mow:outfield') + sim.gallerySlots(); const p0 = pace();
  assert.equal(sim.buy('stamps-show'), false, 'the showpieces need the cross-cut first'); assert.equal(sim.buy('gallery2'), false);
  assert.equal(sim.gallerySlots(), DESIGN.GALLERY); for (const u of items) assert.ok(sim.buy(u.id) || sim.buy(u.needs) && sim.buy(u.id), u.id);
  assert.equal(sim.gallerySlots(), DESIGN.GALLERY + 16); assert.equal(sim.frame, 'gold', 'a frame bought goes straight on');
  assert.equal(pace().replace(String(DESIGN.GALLERY + 16), String(DESIGN.GALLERY)), p0, 'nothing in it mows faster, pays more or fills seats');
  // saved drawings: by name, over a saved one of the same name, until the book is full
  const { sim: s2 } = fresh(); s2.setDesign(DZ.stamp('star'), 'Star'); assert.ok(s2.saveDesign()); assert.ok(s2.saveDesign('star')); assert.equal(s2.gallery.length, 1);
  for (const n of ['A', 'B']) { s2.setDesign(DZ.stamp('moon'), n); assert.ok(s2.saveDesign()); } s2.setDesign(DZ.stamp('wave'), 'C'); assert.equal(s2.saveDesign(), false, 'the book is full');
  assert.ok(s2.loadDesign(0)); assert.equal(s2.designName, 'star'); assert.ok(s2.dropDesign(0)); assert.equal(s2.gallery.length, 2);
  // a two-tone drawing on a table without the cross-cut comes in as one tone
  s2.setDesign(DZ.stamp('wave'), 'W'); s2.gallery.push({ n: 'Two', d: DZ.packDesign(DZ.stamp('sunburst')) }); s2.loadDesign(2); assert.equal(DZ.hasCross(s2.design), false); assert.equal(DZ.countCells(s2.design), DZ.countCells(DZ.stamp('sunburst')));
  s2.setFrame('gold'); assert.equal(s2.frame, null, 'only a frame you own');
});

// ---- hands-on jobs, the groove, the lost and found, the stretch ------------------------------------------------------

import { TOOL_OF, HAND_PACE } from '../src/hand.js';
import { Groove, GROOVE, TIP_CAP, STRETCH, verseBeats } from '../src/song.js';
import { FINDS, SETS, FIND_PAY, SPOTS_A_DAY, INK, dealFinds, setDone } from '../src/finds.js';
import { GW, GH } from '../src/geometry.js';

/** Works a hand tool the way a person does: picks undone ground near by, more or less ahead, and goes there before looking up again. */
function workByHand(sim, key, max = 200) {
  const S = sim.surface, d = sim.drive, id = AREAS[d.area].id, chalk = d.area === 'lines', grass = id <= 3, un = (q) => (chalk ? S.chalkM[q] && S.chalk[q] < 200 : S.area[q] === id && (grass ? S.rough[q] > 60 : S.scuff[q] > 40)); let T = null, t = 0;
  while (sim.drive === d && d.phase !== 'home' && t < max) {
    if (d.phase === 'drive' && (!T || !un(T[2]) || Math.hypot(T[0] - d.x, T[1] - d.y) < 4)) { let bd = 1e9; T = null; const [hx, hy] = d.boss.heading; for (let j = 0; j < GH; j += 5) for (let i = 0; i < GW; i += 5) { const q = j * GW + i; if (!un(q)) continue; const x = wx(i), y = wy(j), dx = x - d.x, dy = y - d.y, L = Math.hypot(dx, dy) + 0.01, c = L * (1.6 - (dx * hx + dy * hy) / L); if ((L > 6 || chalk) && c < bd) { bd = c; T = [x, y, q]; } } }
    if (T) { const L = Math.hypot(T[0] - d.x, T[1] - d.y) || 1; d.steer([d.x + (T[0] - d.x) / L * 40, d.y + (T[1] - d.y) / L * 40]); } sim.step(FEEL.SIM_DT); t += FEEL.SIM_DT; }
  return t;
}

test('every field job but the watering can be done by hand: it finishes, pays its price once, and beats the crew to it', () => {
  for (const key of Object.keys(TOOL_OF)) {
    const { sim, events } = fresh(); const area = JOBS[key].area; assert.ok(sim.startHand(key).ok, key); assert.equal(sim.nextUp().you, null, 'your hands are full');
    until(sim, () => sim.drive.phase === 'drive', 60); const t = workByHand(sim, key); assert.ok(sim.refresh().areas[area] >= 0.97, `${key}: ${sim.cond.areas[area]} after ${t.toFixed(0)}s`);
    const done = events.filter((e) => e[0] === 'jobdone'); assert.equal(done.length, 1, key); assert.equal(done[0][1].pay, PAY[key]); assert.equal(sim.paid[key], true);
    until(sim, () => !sim.drive, 60); assert.equal(sim.drive, null); assert.ok(Object.values(sim.equip).every((v) => !v), `${key}: tool back on its hook`);
    const crew = fresh().sim; crew.assign('gus', key); const tc = until(crew, () => !crew.jobs[key]); assert.ok(t < tc, `${key}: you ${t.toFixed(0)}s, crew ${tc.toFixed(0)}s`);
  }
  assert.ok(HAND_PACE > 1);
});

test('a tool half way through goes back on its hook, and one asked for while the mower is out waits for it', () => {
  const { sim } = fresh(); sim.startDrive('classic'); until(sim, () => sim.drive.phase === 'drive', 30);
  assert.equal(sim.startHand('drag:skin').ok, false, 'not while you are mowing'); sim.parkDrive(); const r = sim.startHand('drag:skin'); assert.ok(r.ok && r.queued); assert.equal(sim.nextTool, 'drag:skin');
  until(sim, () => sim.drive && sim.drive.tool, 60); assert.equal(sim.drive.key, 'drag:skin'); assert.equal(sim.nextTool, null);
  until(sim, () => sim.drive.phase === 'drive', 60); sim.parkDrive(); until(sim, () => !sim.drive, 60); assert.equal(sim.equip.mat, null); assert.ok(!sim.paid['drag:skin'], 'unfinished is unpaid');
  sim.assign('gus', 'drag:skin'); assert.match(sim.handBlocked('drag:skin'), /Gus/); assert.equal(sim.startHand('drag:skin').ok, false);
});

test('gear held when the gates open is back in the shed the next morning', () => {
  const { sim } = fresh(); sim.startHand('rake:mound'); until(sim, () => sim.drive.phase === 'drive', 60); sim.assign('gus', 'drag:skin'); run(sim, 5); playOut(sim); sim.nextDay();
  assert.equal(sim.drive, null); assert.ok(Object.values(sim.equip).every((v) => !v)); assert.ok(sim.workers.every((w) => !w.equip)); assert.ok(sim.startHand('rake:mound').ok);
});

test('the groove climbs with steady work, waits out a turn, ebbs when you stop, and its tips are capped for the day', () => {
  const g = new Groove(), dt = FEEL.SIM_DT; for (let t = 0; t < GROOVE.FULL + 2; t += dt) g.step(1, dt); assert.equal(g.level, 3);
  const v = g.v; for (let t = 0; t < 1.5; t += dt) g.step(0, dt); assert.equal(g.v, v, 'a turn costs nothing'); for (let t = 0; t < GROOVE.EBB + GROOVE.HOLD + 2; t += dt) g.step(0, dt); assert.equal(g.level, 0);
  const { sim, surface } = fresh(); sim.startDrive('classic'); handCutOutfield(sim, surface); assert.ok(sim.tips > 0 && sim.tips <= TIP_CAP, `tips ${sim.tips}`);
  const idle = fresh().sim; idle.startDrive('classic'); until(idle, () => idle.drive.phase === 'drive', 30); run(idle, 40); assert.equal(idle.tips, 0, 'standing still earns nothing');
});

test('finds: twenty-four drawn, four sets of six, dealt alike for the same park, and gone once picked up', () => {
  assert.equal(FINDS.length, 24); assert.equal(new Set(FINDS.map((f) => f.id)).size, 24); for (const s of SETS) assert.equal(FINDS.filter((f) => f.set === s.id).length, 6);
  for (const f of FINDS) { assert.equal(f.art.length, 10, f.id); for (const row of f.art) { assert.equal(row.length, 10, f.id); for (const c of row) assert.ok(c === '.' || c === ' ' || INK[c], `${f.id}: ink ${c}`); } }
  for (let day = 1; day < 40; day++) { const a = dealFinds(1948, day, {}); assert.deepEqual(a, dealFinds(1948, day, {})); assert.equal(a.length, SPOTS_A_DAY); for (const s of a) assert.ok(![RG.OUT, RG.TRACK].includes(region(s.x, s.y)), `day ${day}: ${s.id} at ${s.x},${s.y}`); }
  const { sim, surface, events } = fresh(); const s = sim.spots[0]; assert.equal(sim.spotShown(s), false, 'hidden in the long grass'); assert.ok(!sim.collect(s), 'cannot take what does not show');
  surface.finishAll(); sim.refresh(); assert.ok(sim.spotShown(s)); const b = sim.bucks; assert.ok(sim.collect(s)); assert.equal(sim.bucks, b + FIND_PAY.fresh); assert.equal(sim.found[s.id], 1); assert.ok(!sim.collect(s), 'once'); assert.equal(events.filter((e) => e[0] === 'find').length, 1);
});

test('the last of a set brings its gift for good, through a save; a tampered shelf is swept clean', () => {
  const { sim, surface } = fresh(); surface.finishAll(); sim.refresh(); const [last, ...rest] = FINDS.filter((f) => f.set === 'grass'); for (const f of rest) sim.found[f.id] = 1; assert.ok(!sim.gift('biscuit'));
  sim.spots = [{ id: last.id, x: 0, y: 250, got: false }]; const b = sim.bucks; assert.ok(sim.collect(sim.spots[0])); assert.equal(sim.bucks, b + FIND_PAY.fresh + FIND_PAY.set); assert.ok(sim.gift('biscuit') && setDone(sim.found, 'grass'));
  const save = JSON.parse(JSON.stringify(sim.toSave())), two = fresh().sim; two.fromSave(save); assert.ok(two.gift('biscuit')); assert.deepEqual(two.found, sim.found);
  save.found = { ...save.found, nonsense: 3, __proto__x: 1, bell: 'lots' }; save.spots = [{ id: 'nope', x: 1, y: 2 }, { id: 'bell', x: 'a', y: 2 }, 7]; save.tips = 1e9; const three = fresh().sim; three.fromSave(save);
  assert.ok(!('nonsense' in three.found) && !three.found.bell); assert.ok(three.spots.every((s) => FINDS.some((f) => f.id === s.id) || s.id === 'foul')); assert.ok(three.spots.every((s) => Number.isFinite(s.x))); assert.ok(three.tips <= TIP_CAP);
  const old = JSON.parse(JSON.stringify(sim.toSave())); delete old.found; delete old.spots; delete old.tips; const four = fresh().sim; four.fromSave(old); assert.deepEqual(four.found, {}, 'a park from before the lost and found opens fine');
});

test('the seventh-inning stretch: sung well it tips, missed it costs nothing, and it never touches the score', () => {
  const night = (sing) => { const { sim, surface } = fresh(); surface.finishAll(); sim.refresh(); sim.openGates(); const g = sim.gameday; until(sim, () => g.phase === 'stretch' || sim.mode === 'summary', 400); assert.equal(g.phase, 'stretch');
    const beats = verseBeats(sim.day); assert.ok(beats.length >= 8); let i = 0; while (g.phase === 'stretch') { sim.step(FEEL.SIM_DT); const b = g.stretch.beats[i]; if (sing && b && g.pt >= b.t - 0.01) { assert.equal(g.sing(), 'great'); i++; } }
    const s = g.stretch; until(sim, () => sim.mode === 'summary', 400); return { sim, s, r: sim.summary }; };
  const sung = night(true), quiet = night(false); assert.equal(sung.s.hits, sung.s.beats.length); assert.equal(sung.s.tip, STRETCH.TIP); assert.equal(quiet.s.tip, 0);
  assert.equal(sung.r.total, quiet.r.total + STRETCH.TIP); assert.ok(sung.r.rows.some((x) => /stretch/i.test(x.label))); assert.ok(!quiet.r.rows.some((x) => /stretch/i.test(x.label)));
  const { sim, surface } = fresh(); surface.finishAll(); sim.refresh(); sim.openGates(); sim.gameday.skip(); assert.equal(sim.summary.total, quiet.r.total, 'skipping is the same as not singing'); assert.deepEqual(sim.summary.result ?? null, quiet.r.result ?? null);
});
