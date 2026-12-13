// The simulation: crew state machines, job scheduling, the day loop, the economy. Fixed timestep, no DOM.
// Everything visible is derived from this state; the renderer and UI only read it.

import { FEEL, PAY, UPGRADES, PATTERNS, SEASON_GAMES, CHARM, HAND_BONUS } from './config.js';
import { tonight, cardMet, seasonOf, league } from './season.js';
import { mulberry } from './rng.js';
import { emptyDesign, maskOf, countCells, packDesign, unpackDesign } from './design.js';
import { AREAS, NAV, region, RG, dist } from './geometry.js';
import { mowRoute, dragRoute, rakeRoute, chalkRoute, routeLength } from './routes.js';
import { GameDay } from './gameday.js';
import { Drive, handPattern, designFidelity } from './drive.js';

export const ST = {
  IDLE: 'IDLE', ASSIGNED: 'ASSIGNED', TO_EQUIP: 'TRAVELING_TO_EQUIPMENT', COLLECT: 'COLLECTING_EQUIPMENT', TO_WORK: 'TRAVELING_TO_WORK',
  WORKING: 'WORKING', FINISHING: 'FINISHING', RETURNING: 'RETURNING_EQUIPMENT', AVAILABLE: 'AVAILABLE',
};

export const JOBS = {
  'mow:outfield': { area: 'outfield', type: 'mow', equip: 'rider', label: 'Mow the outfield', doing: 'Mowing the outfield', patterned: true },
  'mow:infield': { area: 'infield', type: 'mow', equip: 'push', label: 'Mow the infield', doing: 'Mowing the infield', patterned: true },
  'mow:foul': { area: 'foul', type: 'mow', equip: 'rider', label: 'Mow foul territory', doing: 'Mowing foul territory' },
  'drag:skin': { area: 'skin', type: 'drag', equip: 'mat', label: 'Drag the infield', doing: 'Dragging the infield' },
  'rake:mound': { area: 'mound', type: 'rake', equip: 'rake', label: 'Rake mound & plate', doing: 'Raking the mound' },
  'chalk:lines': { area: 'lines', type: 'chalk', equip: 'chalker', label: 'Chalk the lines', doing: 'Chalking the lines' },
};
export const JOB_OF_AREA = Object.fromEntries(Object.entries(JOBS).map(([k, j]) => [j.area, k]));
export const EQUIP_NAME = { rider: 'riding mower', push: 'reel mower', mat: 'drag mat', rake: 'rake', chalker: 'chalker' };

const CREW = [
  { id: 'gus', name: 'Gus', bio: 'Veteran. Unhurried. Proud of his stripes.', pace: 0.94 },
  { id: 'frankie', name: 'Frankie', bio: 'Quick, cheerful, easily distracted.', pace: 1.08 },
  { id: 'pearl', name: 'Pearl', bio: 'Tall, quiet, never misses a spot.', pace: 1.0 },
];

export { mulberry };

const LINES = {
  gus: ['Now that\'s a stripe.', 'Grass don\'t cut itself.', 'Back in \'58 we did this by hand.', 'Coffee\'s gone cold again.', 'Smooth as a church floor.', 'She\'s looking good, boss.'],
  frankie: ['Ooh, look at that!', 'Can I drive next time?', 'Is that a cat on the wall?', 'Done! What\'s next?', 'That line is SO straight.', 'I waved at the scoreboard.'],
  pearl: ['Missed a spot. Kidding.', 'Nice and tidy.', 'Lines are true.', 'Good dirt.', 'Mm. That\'ll play.'],
};

export class Sim {
  constructor(surface, emit = () => {}) {
    this.surface = surface; this.emit = emit;
    this.mode = 'title'; this.day = 1; this.bucks = 0; this.seed = 1948; this.speed = 1; this.time = 0;
    this.upgrades = {}; this.patterns = { outfield: 'classic', infield: 'classic' }; this.tutorial = 0;
    this.jobs = {}; this.equip = { rider: null, push: null, mat: null, rake: null, chalker: null };
    this.paid = {}; this.earned = 0; this.doneToday = 0; this.stripes = 0; this.firstStripe = false; this.light = 'morning';
    this.workers = []; this.gameday = null; this.summary = null; this.gather = null; this.record = { w: 0, l: 0 };
    this.design = emptyDesign(); this.designName = 'Your design'; this.designV = 0; this.mowedDesign = null; this.designsMowed = 0; this.outfieldBy = null;
    this.season = { w: 0, l: 0 }; this.banners = []; this.patternDone = {}; this.wet = 0; this.sayT = 6; this.card = tonight(this.seed, this.day);
    this.rng = mulberry(this.seed); this._statT = 0; this.cond = null;
    this.drive = null; this.hand = { list: [], last: null }; this.handSerial = 0; this.jobSerial = 0;
    this._crew();
  }

  _crew() {
    const want = this.upgrades.crew3 ? 3 : 2;
    while (this.workers.length < want) { const c = CREW[this.workers.length], h = NAV.idle[this.workers.length];
      this.workers.push({ ...c, x: h[0], y: h[1], px: h[0], py: h[1], home: h, face: this.workers.length === 1 ? -1 : 1, state: ST.IDLE, job: null, equip: null, path: null, pi: 0, timer: 0, moving: false, heading: [1, 0], step: 0, pose: 'stand', idleT: 2 + this.workers.length * 2.3, workT: 0, hop: 0 }); }
  }

  // ---- reading -----------------------------------------------------------------------------------------

  refresh() { this.cond = this.surface.stats(); return this.cond; }
  worker(id) { return id === 'boss' ? (this.drive ? this.drive.boss : null) : this.workers.find((w) => w.id === id); }
  freeWorker(near) { const free = this.workers.filter((w) => w.state === ST.IDLE); if (!free.length) return null; return near ? free.sort((a, b) => dist([a.x, a.y], near) - dist([b.x, b.y], near))[0] : free[0]; }
  /** Drawing your own design opens after the first game. */
  designsOpen() { return this.day > 1 || this.record.w + this.record.l > 0; }
  patternsOwned(area) { return PATTERNS.filter((p) => !p.hidden && (p.needs === 'designs' ? this.designsOpen() : !p.needs || this.upgrades[p.needs]) && (!p.only || !area || p.only === area)); }
  setDesign(cells, name) { this.design = cells; this.designName = name || 'Your design'; this.designV = (this.designV || 0) + 1; }
  cardMet() { return this.card.event ? cardMet(this.card, this.cond || this.refresh(), this.patternDone) : false; }
  charm() { let c = 0; for (const k in CHARM) if (this.upgrades[k]) c += CHARM[k]; return c; }
  standings() { return league(this.seed, this.card.season, this.card.game - (this.mode === 'summary' ? 0 : 1), this.season); }
  standingsAfter() { return league(this.seed, this.card.season, this.card.game, this.season); }
  nextCard() { return tonight(this.seed, this.day + 1); }
  /** How the field looks from the blimp: one to three stars. Three needs a design, or true lines cut by hand, on a near-perfect field. */
  blimpStars() { const c = this.cond || this.refresh(), d = this.mowedDesign, h = this.handReport(); if (c.field >= 0.95 && ((d && d.cells >= 20) || (h.share >= 0.7 && h.trueness >= 0.85))) return 3; if (c.field >= 0.85 || (d && c.field >= 0.7)) return 2; return 1; }
  /** The name of what is in the outfield tonight. */
  outfieldLook() { if (this.mowedDesign) return this.mowedDesign.name; const p = this.patternDone.outfield, hand = this.outfieldBy === 'You'; if (p === 'freehand') return 'Hand-cut stripes'; return p ? PATTERNS.find((x) => x.id === p).name + (hand ? ', cut by hand' : '') : (this.cond && this.cond.areas.outfield > 0.9 ? 'Fresh stripes' : 'A shaggy outfield'); }
  /** Today's hand-cut outfield: how much of it is yours, and how true your stripes run (length-weighted). */
  handReport() {
    // short wandering touch-up passes (under 100 ft, not lined up with anything) never count against your lines
    let len = 0, ql = 0, n = 0; for (const s of this.hand.list) if (s.of && (s.len >= 100 || s.q >= 0.6)) { len += s.len; ql += s.len * s.q; n++; }
    const share = this.surface.handShare(AREAS.outfield.id), c = this.cond || this.refresh(), trueness = len ? ql / len : 0;
    const bonus = share >= 0.7 && c.areas.outfield >= 0.97 ? Math.round((HAND_BONUS * trueness) / 5) * 5 : 0;
    return { share, trueness, stripes: n, bonus };
  }
  /** A groundskeeper says something, now and then. */
  say(w, text, secs = 3.4) { if (!w || (this.sayT > 0 && !text.force)) return; w.say = { text, t: secs }; this.sayT = 14; }
  chatter(w, kind) { const pool = LINES[w.id]; if (pool && this.rng() < (kind === 'force' ? 1 : 0.45)) this.say(w, pool[Math.floor(this.rng() * pool.length)]); }
  /** Why a job cannot start right now, or null when it can. */
  blocked(key, workerId) {
    const def = JOBS[key]; if (!def) return 'No such job';
    if (this.mode !== 'day') return 'Not during the game';
    if (this.jobs[key]) return `${this.jobs[key].worker.name} is on it`;
    const holder = this.equip[def.equip]; if (holder) return holder === 'boss' ? `You are on the ${EQUIP_NAME[def.equip]}` : `${this.worker(holder).name} has the ${EQUIP_NAME[def.equip]}`;
    const w = workerId ? this.worker(workerId) : this.freeWorker(); if (!w || w.state !== ST.IDLE) return workerId && w ? `${w.name} is busy` : 'Crew is busy';
    return null;
  }
  jobProgress(job) { return job.total ? Math.min(1, job.done / job.total) : 0; }
  statusOf(w) {
    const j = w.job, d = j && JOBS[j.key];
    switch (w.state) {
      case ST.ASSIGNED: case ST.TO_EQUIP: return `Fetching the ${EQUIP_NAME[d.equip]}`;
      case ST.COLLECT: return `Getting the ${EQUIP_NAME[d.equip]} ready`;
      case ST.TO_WORK: return `Heading out to ${AREAS[d.area].label.toLowerCase()}`;
      case ST.WORKING: return `${d.doing} · ${Math.round(this.jobProgress(j) * 100)}%`;
      case ST.FINISHING: return 'Finishing touches';
      case ST.RETURNING: return `Putting the ${EQUIP_NAME[w.equip] || 'gear'} away`;
      case ST.AVAILABLE: return 'Done. Dusting off';
      default: return w.moving ? 'Walking back to the shed' : w.pose === 'sip' ? 'Coffee break' : w.pose === 'stretch' ? 'Stretching' : w.pose === 'wave' ? 'Waving at the scoreboard' : w.pose === 'look' ? 'Looking over the field' : 'Ready for a job';
    }
  }

  // ---- commands ----------------------------------------------------------------------------------------

  start() { if (this.mode === 'title') { this.mode = 'day'; this.emit('start'); } }

  assign(workerId, key, pattern) {
    const why = this.blocked(key, workerId); if (why) return { ok: false, reason: why };
    const def = JOBS[key], w = workerId ? this.worker(workerId) : this.freeWorker(NAV.door);
    if (def.patterned) { const owned = this.patternsOwned(def.area).map((p) => p.id); pattern = owned.includes(pattern) ? pattern : this.patterns[def.area] || 'classic'; this.patterns[def.area] = pattern; }
    const W = def.equip === 'rider' ? FEEL.RIDER_WIDTH : FEEL.PUSH_WIDTH;
    if (pattern === 'design' && !countCells(this.design)) return { ok: false, reason: 'Draw something first' };
    const designMask = pattern === 'design' ? maskOf(this.design.slice()) : null;
    const plan = def.type === 'mow' ? mowRoute(def.area, pattern, W, NAV.gateIn, designMask) : def.type === 'drag' ? dragRoute() : def.type === 'rake' ? rakeRoute() : chalkRoute();
    this.jobSerial = (this.jobSerial + 2) % 32000;
    const job = { key, type: def.type, area: def.area, areaId: AREAS[def.area].id, pattern, mask: designMask, designName: pattern === 'design' ? this.designName : null, designCells: pattern === 'design' ? countCells(this.design) : 0, worker: w, segs: plan.segs, layAt: plan.layAt, serial: 1 + this.jobSerial, si: 0, sd: 0, pass: 1, total: routeLength(plan.segs), done: 0, age: 0 };
    this.jobs[key] = job; this.equip[def.equip] = w.id; w.job = job; w.state = ST.ASSIGNED; w.timer = FEEL.ASSIGN_HOP; w.hop = 1; w.pose = 'stand'; w.path = null;
    // onboarding: 0 drive the outfield, 1 lay a stripe, 2 keep going or park, 3 send the crew, 4 open the gates when happy, 5 done
    if (this.tutorial <= 3) this.tutorial = 4;
    this.emit('assign', { worker: w, job }); return { ok: true, worker: w, job };
  }

  cancel(workerId) {
    const w = this.worker(workerId); if (!w || !w.job) return false; const job = w.job, def = JOBS[job.key];
    delete this.jobs[job.key]; w.job = null;
    if (w.equip) { w.state = ST.RETURNING; w.path = this._pathTo(w, NAV.park[w.equip]); w.pi = 0; }
    else { this.equip[def.equip] = null; this._goIdle(w); }
    this.emit('cancel', { worker: w, job }); return true;
  }

  buy(id) {
    const u = UPGRADES.find((x) => x.id === id); if (!u || this.upgrades[id] || this.bucks < u.cost) return false;
    this.bucks -= u.cost; this.upgrades[id] = true; this._crew();
    const spot = id === 'mower' ? NAV.park.rider : id === 'mat' ? NAV.park.mat : id === 'flowers' ? [-200, 58] : null;
    if (spot) { this.gather = { at: spot, t: 5 }; this.workers.filter((w) => w.state === ST.IDLE).forEach((w, i) => { w.path = this._pathTo(w, [spot[0] + 12 + i * 9, spot[1] - 6 - i * 3]); w.pi = 0; }); }
    this.emit('buy', { id }); return true;
  }

  // ---- driving the mower yourself -------------------------------------------------------------------------

  /** Why you cannot take the riding mower out right now, or null. */
  driveBlocked(guide) {
    if (this.mode !== 'day') return 'Not during the game'; if (this.drive) return 'You are already driving';
    const holder = this.equip.rider; if (holder) return `${this.worker(holder).name} has the riding mower`;
    if (guide === 'design' && !countCells(this.design)) return 'Draw something first';
    return null;
  }
  startDrive(guide) {
    const owned = this.patternsOwned('outfield').map((p) => p.id); guide = owned.includes(guide) ? guide : null;
    const why = this.driveBlocked(guide); if (why) return { ok: false, reason: why };
    this.drive = new Drive(this, guide); this.equip.rider = 'boss'; if (guide) this.patterns.outfield = guide;
    if (this.tutorial === 0) this.tutorial = 1;
    this.emit('drivestart', { worker: this.drive.boss, guide }); return { ok: true };
  }
  parkDrive() { const d = this.drive; if (!d || d.phase === 'home') return false; d.park(); this._handSettle(); if (this.tutorial <= 2) this.tutorial = 3; this.emit('park', { worker: d.boss }); return true; }
  /** A finished hand stripe: count it, celebrate the first one, tell the page. */
  handStripe(boss, pts, res, len, rolled, raw = len) {
    this.stripes++; let first = false;
    if (!this.firstStripe && raw >= 120) { first = this.firstStripe = true; boss.cheer = 1.3; if (this.tutorial === 1) this.tutorial = 2; }
    const a = pts[0], b = pts[pts.length - 1], dl = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    this.emit('stripe', { seg: { a: [a[0], a[1]], b: [b[0], b[1]], dir: [(b[0] - a[0]) / dl, (b[1] - a[1]) / dl], W: FEEL.RIDER_WIDTH, lane: pts.map((p) => [p[0], p[1]]) }, job: { type: 'mow', area: 'outfield' }, worker: boss, first, hand: true, q: res.q, rolled });
  }
  /** Pay for grass you finished yourself, and name the pattern your stripes add up to. */
  _handPay() {
    for (const area of ['outfield', 'foul']) { const key = JOB_OF_AREA[area]; if (this.paid[key] || this.cond.areas[area] < 0.97 || this.jobs[key] || this.surface.handShare(AREAS[area].id) < 0.5) continue;
      const pay = PAY[key]; this.paid[key] = true; this.bucks += pay; this.earned += pay; this.doneToday++; if (area === 'outfield') this._handSettle();
      this.emit('jobdone', { worker: this.drive.boss, job: { key, type: 'mow', area }, pay, hand: true }); }
  }
  _handSettle() {
    if (!this.drive || (this.cond || this.refresh()).areas.outfield < 0.97 || this.surface.handShare(AREAS.outfield.id) < 0.5) return;
    const d = this.drive; let p = null;
    if (d.guide === 'design' && designFidelity(this.surface, this.design) >= 0.8) { p = 'design'; this.mowedDesign = { name: this.designName, cells: countCells(this.design), by: 'You' }; this.designsMowed = (this.designsMowed || 0) + 1; }
    else { p = handPattern(this.hand.list, this.surface); if (this.mowedDesign && this.mowedDesign.by === 'You') this.mowedDesign = null; }
    this.patternDone.outfield = p; this.outfieldBy = 'You';
  }

  /** The field-ready action. Returns what is still unfinished so the UI can ask "open anyway?". */
  gateCheck() { const c = this.refresh(), busy = this.workers.filter((w) => w.job).length + (this.drive ? 1 : 0); return { field: c.field, busy, unfinished: c.field < 0.9 || busy > 0, driving: !!this.drive }; }
  openGates() {
    if (this.mode !== 'day') return false;
    this.workers.forEach((w) => { if (w.job) this.cancel(w.id); }); if (this.drive) this.parkDrive();
    this.tutorial = 5; this.mode = 'gameday'; this.gameday = new GameDay(this); this.emit('gates'); return true;
  }
  nextDay() {
    if (this.mode !== 'summary') return false;
    if (this.summary && this.summary.seasonOver) this.season = { w: 0, l: 0 };
    this.day++; this.card = tonight(this.seed, this.day); this.hand = { list: [], last: null }; this.drive = null; this.surface.wear(this.seed, this.day, this.card.event === 'rain'); this.wet = this.card.event === 'rain' ? 1 : 0; this.patternDone = {}; this.mowedDesign = null; this.paid = {}; this.earned = 0; this.doneToday = 0; this.stripes = 0; this.firstStripe = false; this.gameday = null; this.summary = null; this.light = 'morning'; this.mode = 'day';
    this.workers.forEach((w) => { w.x = w.px = w.home[0]; w.y = w.py = w.home[1]; w.path = null; w.state = ST.IDLE; w.pose = 'stand'; w.moving = false; w.idleT = 1 + this.rng() * 4; });
    this.refresh(); this.emit('newday'); this.sayT = 0;
    const talker = this.workers[this.day % this.workers.length], ev = this.card.event;
    if (ev === 'rain') this.say(talker, 'Infield\'s a swamp, boss.', 4); else if (ev === 'pattern') this.say(talker, `Heard the ${this.card.opp.short} like it fancy.`, 4); else if (ev === 'kids') this.say(talker, 'Kids\' Day! Bright lines!', 4); else if (ev === 'scout') this.say(talker, 'Scout tonight. No pressure.', 4); else this.chatter(talker, 'force');
    return true;
  }

  // ---- the step ----------------------------------------------------------------------------------------

  step(dt) {
    this.time += dt; if (this.sayT > 0) this.sayT -= dt; for (const w of this.workers) if (w.say && (w.say.t -= dt) <= 0) w.say = null;
    if (this.wet > 0 && this.mode === 'day') this.wet = Math.max(this.cond && this.cond.areas.skin > 0.97 ? 0 : 0.25, this.wet - dt / 240);
    for (const w of this.workers) { w.px = w.x; w.py = w.y; this._worker(w, dt); }
    if (this.drive) { this.drive.step(dt); if (this.drive.done) { const b = this.drive.boss; this.drive = null; this.equip.rider = null; this.emit('returned', { worker: b, equip: 'rider' }); } }
    if (this.gather && (this.gather.t -= dt) <= 0) { this.gather = null; this.workers.filter((w) => w.state === ST.IDLE).forEach((w) => this._goIdle(w)); }
    if (this.mode === 'gameday') this.gameday.step(dt);
    if (this.mode === 'day' && this.light === 'morning' && (this.doneToday >= 2 || this.stripes >= 8)) this.light = 'afternoon';
    if ((this._statT -= dt) <= 0) { this._statT = 0.5; this.refresh(); if (this.drive && this.drive.driving && this.mode === 'day') this._handPay(); }
  }

  _inside(w) { return region(w.x, w.y) !== RG.OUT; }
  /** A walkable path: the park is open ground, the wall is crossed only at the gate by the shed. */
  _pathTo(w, target) {
    const inNow = this._inside(w), inThen = region(target[0], target[1]) !== RG.OUT;
    if (inNow === inThen) return [target];
    return inNow ? [NAV.gateIn, NAV.gateOut, target] : [NAV.gateOut, NAV.gateIn, target];
  }
  _goIdle(w) { w.state = ST.IDLE; w.pose = 'stand'; w.path = this._pathTo(w, w.home); w.pi = 0; w.idleT = 1.5 + this.rng() * 3; }

  _move(w, speed, dt) {
    let left = speed * dt; w.moving = true;
    while (left > 0 && w.path && w.pi < w.path.length) { const p = w.path[w.pi], d = Math.hypot(p[0] - w.x, p[1] - w.y);
      if (d <= left) { w.x = p[0]; w.y = p[1]; left -= d; w.pi++; } else { const ux = (p[0] - w.x) / d, uy = (p[1] - w.y) / d; w.x += ux * left; w.y += uy * left; w.heading = [ux, uy]; if (Math.abs(ux) > 0.15) w.face = ux > 0 ? 1 : -1; left = 0; } }
    w.step += speed * dt; if (!w.path || w.pi >= w.path.length) { w.path = null; w.moving = false; return true; } return false;
  }

  _speeds(w) {
    const e = w.equip, pace = w.pace;
    const work = e === 'rider' ? FEEL.RIDER_SPEED * (this.upgrades.mower ? FEEL.RIDER_PRO_MULT : 1) : e === 'push' ? FEEL.PUSH_SPEED * pace : e === 'mat' ? FEEL.MAT_SPEED * (this.upgrades.mat ? FEEL.MAT_PRO_MULT : 1) * pace : e === 'rake' ? FEEL.RAKE_SPEED * pace : FEEL.CHALK_SPEED * pace;
    const travel = e === 'rider' ? work : e ? FEEL.CARRY_SPEED * pace : FEEL.WALK_SPEED * pace;
    return { work, travel, link: e === 'rider' ? work * FEEL.TURN_SLOW : e === 'push' ? work : travel };
  }

  _worker(w, dt) {
    const job = w.job, def = job && JOBS[job.key], hurry = this.mode === 'gameday' ? 1.7 : 1; w.moving = false; if (w.hop > 0) w.hop = Math.max(0, w.hop - dt / FEEL.ASSIGN_HOP); if (w.cheer > 0) w.cheer -= dt;
    switch (w.state) {
      case ST.IDLE:
        if (w.path) { this._move(w, FEEL.WALK_SPEED * w.pace * hurry, dt); w.pose = 'stand'; break; }
        if ((w.idleT -= dt) <= 0) this._idle(w); break;
      case ST.ASSIGNED:
        if ((w.timer -= dt) <= 0) { w.state = ST.TO_EQUIP; w.path = this._pathTo(w, NAV.park[def.equip]); w.pi = 0; } break;
      case ST.TO_EQUIP:
        if (this._move(w, FEEL.WALK_SPEED * w.pace, dt)) { w.state = ST.COLLECT; w.timer = FEEL.COLLECT_TIME; } break;
      case ST.COLLECT:
        if ((w.timer -= dt) <= 0) { w.equip = def.equip; w.state = ST.TO_WORK; w.path = this._pathTo(w, job.segs[0].a); w.pi = 0; this.emit('collect', { worker: w }); } break;
      case ST.TO_WORK:
        if (this._move(w, this._speeds(w).travel, dt)) { w.state = ST.WORKING; this.emit('workstart', { worker: w, job }); } break;
      case ST.WORKING: this._work(w, job, dt); break;
      case ST.FINISHING:
        this.surface.finishSweep(job, dt / FEEL.FINISH_TIME);
        if ((w.timer -= dt) <= 0) { this.surface.finishSweep(job, 1); this._complete(w, job); } break;
      case ST.RETURNING:
        if (this._move(w, this._speeds(w).travel * hurry, dt)) { w.state = ST.AVAILABLE; w.timer = FEEL.RETURN_TIME; } break;
      case ST.AVAILABLE:
        if ((w.timer -= dt) <= 0) { if (w.equip) { this.equip[w.equip] = null; this.emit('returned', { worker: w, equip: w.equip }); w.equip = null; } this._goIdle(w); } break;
    }
  }

  _work(w, job, dt) {
    const sp = this._speeds(w), S = this.surface; let budget = dt; w.workT += dt; job.age += dt;
    while (budget > 1e-6 && job.si < job.segs.length) {
      const seg = job.segs[job.si], len = dist(seg.a, seg.b), speed = seg.work ? sp.work : seg.fast ? sp.work * 1.6 : sp.link, room = len - job.sd, go = Math.min(room, speed * budget);
      const ux = len ? (seg.b[0] - seg.a[0]) / len : 0, uy = len ? (seg.b[1] - seg.a[1]) / len : 0, d0 = job.sd, d1 = job.sd + go;
      if (seg.work && seg.pass === 2 && job.pass === 1) job.pass = 2;
      const serial = job.serial + (seg.pass === 2 || seg.pass === 3 ? 1 : 0);
      w.x = seg.a[0] + ux * d1; w.y = seg.a[1] + uy * d1; if (len) { w.heading = [ux, uy]; if (Math.abs(ux) > 0.15) w.face = ux > 0 ? 1 : -1; }
      if (seg.work) {
        if (job.type === 'mow' && seg.arc) { const x0 = seg.a[0] + ux * (d0 - 0.8), y0 = seg.a[1] + uy * (d0 - 0.8), x1 = seg.a[0] + ux * (d1 + 0.8), y1 = seg.a[1] + uy * (d1 + 0.8); S.cutArc(job.areaId, seg.W, seg.arc.k, Math.atan2(x0, y0), Math.atan2(x1, y1), serial); }
        else if (job.type === 'mow' && seg.pass === 3) { const va = seg.a[0] * seg.dir[0] + seg.a[1] * seg.dir[1], sgn = (ux * seg.dir[0] + uy * seg.dir[1]) >= 0 ? 1 : -1; S.invertLane(job.areaId, seg.dir, seg.W, seg.k, va + sgn * (d0 - 0.6), va + sgn * (d1 + 0.6), job.mask, serial); }
        else if (job.type === 'mow') { const va = seg.a[0] * seg.dir[0] + seg.a[1] * seg.dir[1], sgn = (ux * seg.dir[0] + uy * seg.dir[1]) >= 0 ? 1 : -1; S.cutLane(job.areaId, seg.dir, seg.W, seg.k, va + sgn * (d0 - 0.6), va + sgn * (d1 + 0.6), seg.pass, serial); }
        else if (job.type === 'drag') S.groom(job.areaId, w.x - ux * 3.5, w.y - uy * 3.5, this.upgrades.mat ? FEEL.MAT_PRO_RADIUS : FEEL.MAT_RADIUS);
        else if (job.type === 'rake') S.groom(job.areaId, w.x, w.y, 6.8);
        else S.chalkAt(w.x, w.y, 1.7);
      }
      job.sd = d1; job.done += go; budget -= speed > 0 ? go / speed : budget; w.step += go; w.moving = true; w.working = seg.work;
      if (job.sd >= len - 1e-6) {
        if (seg.work && seg.endOfLane) { let first = false;
          if (job.type === 'mow') { this.stripes++; job.lanes = (job.lanes || 0) + 1;
            // the first full-length stripe of the day is the moment: the short corner passes before it do not count
            if (!this.firstStripe && (seg.lane ? 140 : len) >= 140) { first = this.firstStripe = true; w.cheer = 1.3; this.sayT = 0; this.say(w, w.id === 'gus' ? 'Now that\'s a stripe.' : 'Look at that stripe!'); if (this.tutorial === 1) this.tutorial = 2; } }
          this.emit('stripe', { seg, job, worker: w, first }); }
        job.si++; job.sd = 0;
      }
    }
    if (job.si >= job.segs.length) { w.state = ST.FINISHING; w.timer = FEEL.FINISH_TIME; w.working = false; w.pose = 'stand'; }
  }

  _complete(w, job) {
    delete this.jobs[job.key]; w.job = null; this.doneToday++;
    const pay = this.paid[job.key] ? 0 : PAY[job.key]; this.paid[job.key] = true; this.bucks += pay; this.earned += pay;
    w.state = ST.RETURNING; w.path = this._pathTo(w, NAV.park[w.equip]); w.pi = 0; w.cheer = 1.6;
    this.refresh(); if (job.type === 'mow' && job.pattern && this.cond.areas[job.area] >= 0.97) { this.patternDone[job.area] = job.pattern; if (job.area === 'outfield') { this.mowedDesign = job.pattern === 'design' ? { name: job.designName, cells: job.designCells, by: w.name } : null; this.outfieldBy = w.name; if (job.pattern === 'design') this.designsMowed = (this.designsMowed || 0) + 1; } } if (job.area === 'skin') this.wet = 0;
    this.emit('jobdone', { worker: w, job, pay }); this.chatter(w);
  }

  _idle(w) {                                                          // small unsynchronised idle business
    const r = this.rng(), others = this.workers.filter((o) => o !== w && o.state === ST.IDLE && !o.path);
    if (w.pose !== 'stand') { w.pose = 'stand'; w.idleT = 3 + this.rng() * 6; return; }
    if (w.id === 'gus') w.pose = r < 0.45 ? 'sip' : r < 0.75 ? 'look' : 'lean';
    else if (w.id === 'frankie') w.pose = r < 0.35 ? 'stretch' : r < 0.7 ? 'wave' : 'look';
    else w.pose = r < 0.4 ? 'look' : r < 0.7 ? 'stretch' : 'sip';
    if (w.pose === 'sip' && others.length && this.rng() < 0.5) { const o = others[0]; o.pose = 'sip'; o.idleT = 3.2; o.face = o.x < w.x ? 1 : -1; w.face = -o.face; this.emit('break', {}); }
    if (w.pose === 'look' || w.pose === 'wave') w.face = 1;
    if (this.mode === 'day' && this.rng() < 0.12) this.chatter(w);
    w.idleT = 2.4 + this.rng() * 1.8;
  }

  // ---- persistence -------------------------------------------------------------------------------------

  toSave() { return { day: this.day, bucks: this.bucks, seed: this.seed, upgrades: this.upgrades, patterns: this.patterns, tutorial: this.tutorial, paid: this.paid, earned: this.earned, doneToday: this.doneToday, light: this.light === 'afternoon' ? 'afternoon' : 'morning', record: this.record, season: this.season, banners: this.banners, patternDone: this.patternDone, wet: this.wet, design: packDesign(this.design), designName: this.designName, mowedDesign: this.mowedDesign, designsMowed: this.designsMowed, outfieldBy: this.outfieldBy, hand: this.hand.list.map((h) => [h.ax, h.len, h.q, h.arc ? 1 : 0, h.of ? 1 : 0]), field: this.surface.serialize() }; }
  fromSave(s) {
    const num = (v, lo, hi, d) => (Number.isFinite(v) && v >= lo && v <= hi ? v : d);
    this.day = Math.floor(num(s.day, 1, 1e6, 1)); this.bucks = Math.floor(num(s.bucks, 0, 1e9, 0)); this.seed = Math.floor(num(s.seed, 0, 2 ** 31, 1948));
    this.upgrades = {}; for (const u of UPGRADES) if (s.upgrades && s.upgrades[u.id] === true) this.upgrades[u.id] = true;
    const ok = this.patternsOwned().map((p) => p.id); for (const a of ['outfield', 'infield']) this.patterns[a] = s.patterns && ok.includes(s.patterns[a]) ? s.patterns[a] : 'classic';
    this.tutorial = Math.floor(num(s.tutorial, 0, 5, 0)); this.paid = {}; for (const k in JOBS) if (s.paid && s.paid[k]) this.paid[k] = true;
    this.earned = Math.floor(num(s.earned, 0, 1e9, 0)); this.doneToday = Math.floor(num(s.doneToday, 0, 99, 0)); this.light = s.light === 'afternoon' ? 'afternoon' : 'morning';
    this.record = { w: Math.floor(num(s.record && s.record.w, 0, 1e6, 0)), l: Math.floor(num(s.record && s.record.l, 0, 1e6, 0)) };
    this.season = { w: Math.floor(num(s.season && s.season.w, 0, SEASON_GAMES, 0)), l: Math.floor(num(s.season && s.season.l, 0, SEASON_GAMES, 0)) };
    this.banners = Array.isArray(s.banners) ? s.banners.filter((b) => Number.isInteger(b) && b > 0 && b < 1000).slice(0, 12) : [];
    this.patternDone = {}; if (s.patternDone && PATTERNS.some((p) => p.id === s.patternDone.outfield)) this.patternDone.outfield = s.patternDone.outfield;
    this.wet = num(s.wet, 0, 1, 0); this.card = tonight(this.seed, this.day);
    this.designsMowed = Math.floor(num(s.designsMowed, 0, 1e6, 0));
    this.design = unpackDesign(s.design); this.designName = typeof s.designName === 'string' ? s.designName.slice(0, 24) : 'Your design';
    this.mowedDesign = s.mowedDesign && typeof s.mowedDesign.name === 'string' && Number.isFinite(s.mowedDesign.cells) ? { name: s.mowedDesign.name.slice(0, 24), cells: Math.max(0, Math.min(999, Math.floor(s.mowedDesign.cells))), by: typeof s.mowedDesign.by === 'string' ? s.mowedDesign.by.slice(0, 12) : null } : null;
    this.outfieldBy = typeof s.outfieldBy === 'string' ? s.outfieldBy.slice(0, 12) : null;
    this.hand = { list: Array.isArray(s.hand) ? s.hand.filter((h) => Array.isArray(h) && h.length === 5 && h.every(Number.isFinite)).slice(-400).map((h) => ({ ax: num(h[0], 0, Math.PI, 0), len: num(h[1], 0, 2000, 0), q: num(h[2], 0, 1, 0), arc: h[3] === 1, of: h[4] === 1 })) : [], last: null };
    this.hand.last = this.hand.list[this.hand.list.length - 1] || null;
    this.surface.deserialize(s.field); this.rng = mulberry(this.seed + this.day * 7919); this._crew(); this.refresh();
  }
}
