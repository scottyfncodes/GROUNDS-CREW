// The simulation: crew state machines, job scheduling, the day loop, the economy. Fixed timestep, no DOM.
// Everything visible is derived from this state; the renderer and UI only read it.

import { FEEL, PAY, UPGRADES, PATTERNS, SEASON_GAMES, CHARM, HAND_BONUS, DAY, LIGHT_WORK, LAY, PLAN, REQUESTABLE, STARS } from './config.js';
import { tonight, cardMet, seasonOf, league, nightWear, cardText, clockText } from './season.js';
import { mulberry } from './rng.js';
import { emptyDesign, maskOf, countCells, packDesign, unpackDesign } from './design.js';
import { AREAS, NAV, region, RG, dist, areaAt, FIELDERS } from './geometry.js';
import { mowRoute, dragRoute, rakeRoute, chalkRoute, waterRoute, routeLength, PATTERN_DIRS } from './routes.js';
import { GameDay } from './gameday.js';
import { Drive, handPattern, designFidelity, handAxis } from './drive.js';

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
  'water:grass': { area: 'grass', type: 'water', equip: 'hose', label: 'Water the grass', doing: 'Setting the sprinklers', heat: true },
};
export const JOB_OF_AREA = Object.fromEntries(Object.entries(JOBS).map(([k, j]) => [j.area, k]));
export const EQUIP_NAME = { rider: 'riding mower', push: 'reel mower', mat: 'drag mat', rake: 'rake', chalker: 'chalker', hose: 'hose reel' };
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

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
    this.jobs = {}; this.equip = { rider: null, push: null, mat: null, rake: null, chalker: null, hose: null };
    this.paid = {}; this.earned = 0; this.doneToday = 0; this.stripes = 0; this.firstStripe = false; this.light = 'morning';
    this.workers = []; this.gameday = null; this.summary = null; this.gather = null; this.record = { w: 0, l: 0 };
    this.design = emptyDesign(); this.designName = 'Your design'; this.designV = 0; this.mowedDesign = null; this.designsMowed = 0; this.outfieldBy = null;
    this.season = { w: 0, l: 0 }; this.banners = []; this.patternDone = {}; this.wet = 0; this.sayT = 6; this.card = tonight(this.seed, this.day);
    this.rng = mulberry(this.seed); this._statT = 0; this.cond = null;
    this.drive = null; this.hand = { list: [], last: null }; this.handSerial = 0; this.jobSerial = 0;
    // the clock: from the first coffee to the gates, which open by themselves at the card's time
    this.clock = DAY.START; this.gate = this.card.gate; this.watered = 0; this.sprinklers = []; this.facts = {}; this.morning = null; this.earlyMin = 0; this.dh = null; this.handoff = null;
    this.lastNight = null; this.night = nightWear(null, this.seed, this.day);
    this._crew();
  }

  /** A brand-new park takes its own seed (saved with it): its season's cards, its league, the wear of its nights. */
  reseed(seed) { this.seed = seed; this.card = tonight(this.seed, this.day); this.gate = this.card.gate; this.rng = mulberry(this.seed); }

  _crew() {
    const want = this.upgrades.crew3 ? 3 : 2;
    while (this.workers.length < want) { const c = CREW[this.workers.length], h = NAV.idle[this.workers.length];
      this.workers.push({ ...c, x: h[0], y: h[1], px: h[0], py: h[1], home: h, face: this.workers.length === 1 ? -1 : 1, state: ST.IDLE, job: null, equip: null, path: null, pi: 0, timer: 0, moving: false, heading: [1, 0], step: 0, pose: 'stand', idleT: 2 + this.workers.length * 2.3, workT: 0, hop: 0 }); }
  }

  // ---- reading -----------------------------------------------------------------------------------------

  refresh() { this.cond = this.surface.stats(this.card.weights); return this.cond; }
  worker(id) { return id === 'boss' ? (this.drive ? this.drive.boss : null) : this.workers.find((w) => w.id === id); }
  freeWorker(near) { const free = this.workers.filter((w) => w.state === ST.IDLE); if (!free.length) return null; return near ? free.sort((a, b) => dist([a.x, a.y], near) - dist([b.x, b.y], near))[0] : free[0]; }
  /** Drawing your own design opens after the first game. */
  designsOpen() { return this.day > 1 || this.record.w + this.record.l > 0; }
  patternsOwned(area) { return this._patternsFor(area).filter((p) => !this._tooBig(p, area)); }
  /** Patterns you have that this area can't take in a day yet: a crossing cut of the outfield before the Better Mower. */
  patternsLocked(area) { return this._patternsFor(area).filter((p) => this._tooBig(p, area)); }
  _patternsFor(area) { return PATTERNS.filter((p) => !p.hidden && (p.needs === 'designs' ? this.designsOpen() : !p.needs || this.upgrades[p.needs]) && (!p.only || !area || p.only === area)); }
  _tooBig(p, area) { return !!p.big && area === 'outfield' && !this.upgrades.mower; }
  setDesign(cells, name) { this.design = cells; this.designName = name || 'Your design'; this.designV = (this.designV || 0) + 1; }
  cardMet() { return this.card.event ? cardMet(this.card, this.cond || this.refresh(), this.patternDone, this.cardFacts()) : false; }
  cardFacts() { return { ...this.facts, watered: this.watered, hand: this.handReport(), infieldCut: !!this.paid['mow:infield'] }; }
  /** The light at this time of day: morning, then afternoon, then golden toward six. Weights add up to one. */
  sunMix() { const m = this.clock, mo = 1 - smooth(9.5 * 60, 12 * 60, m), go = smooth(16 * 60, 17.75 * 60, m); return { morning: mo, afternoon: Math.max(0, 1 - mo - go), golden: go, night: 0 }; }
  /** How much a job pays today: the full rate for a full job, less when the morning left little to do (a touch-up). */
  /** A job's pay: the full rate for a part that needed it (a touch-up pays less), times what that part counts for tonight. */
  jobPay(key) { const area = JOBS[key] && JOBS[key].area, m = this.morning && this.morning[area], w = (this.card.weights || {})[area] || 1; if (m == null || area === 'grass') return PAY[key];
    const f = Math.min(1, Math.max(LIGHT_WORK, (0.97 - m) / 0.25)); return Math.max(5, Math.round(PAY[key] * f * w / 5) * 5); }
  charm() { let c = 0; for (const k in CHARM) if (this.upgrades[k]) c += CHARM[k]; return c; }
  /** Who the Clovers are playing right now: a doubleheader's first game is an exhibition with another club. */
  opponent() { return this.gameday && this.gameday.part === 1 ? this.card.guest : this.card.opp; }
  standings() { return league(this.seed, this.card.season, this.card.game - (this.mode === 'summary' ? 0 : 1), this.season); }
  standingsAfter() { return league(this.seed, this.card.season, this.card.game, this.season); }
  nextCard() { return tonight(this.seed, this.day + 1, this.requests()); }
  /** The cuts a special request may ask for: a checkerboard too, once the Better Mower can cut one in a day. */
  requests() { return this.upgrades.mower ? [...REQUESTABLE, 'checker'] : REQUESTABLE; }
  /**
   * How the field looks from the blimp: one to three stars. Two is a good ordinary night. Three is a night to remember:
   * a showpiece (true lines cut by hand, a drawing, a checkerboard or diamonds) on a near-perfect field; a drawing gets
   * there a little sooner. A two-way cut, which keeps the crew on the rider all day, holds two stars on a decent field.
   */
  blimpStars() {
    const c = this.cond || this.refresh(), p = PATTERNS.find((x) => x.id === this.patternDone.outfield), drawn = !!(this.mowedDesign && this.mowedDesign.cells >= 20), big = !!(p && p.big), h = this.handReport();
    // a hand-cut outfield is read through its stripes: true lines lift the reading, wobbly ones cap the night at two
    const hand = h.stripes > 0 && h.share >= STARS.HAND, wobbly = hand && !drawn && h.trueness < STARS.WOBBLY;
    const lift = hand ? STARS.STRIPE * Math.max(0, h.trueness - STARS.WOBBLY) * Math.min(1, h.share / 0.9) : 0, look = c.field + lift;
    const show = drawn || big || (hand && !wobbly), left = (this.card.x2 || []).some((a) => (a === 'lines' ? c.lines : c.areas[a]) < STARS.NEGLECT);
    if (!wobbly && ((show && look >= STARS.THREE) || (drawn && look >= STARS.DRAWING))) return 3;
    if (look >= STARS.TWO && !left) return 2;
    return 1;
  }
  /** The name of what is in the outfield tonight. */
  outfieldLook() { if (this.mowedDesign) return this.mowedDesign.name; const p = this.patternDone.outfield, hand = this.outfieldBy && this.outfieldBy.startsWith('You'); if (p === 'freehand') return 'Hand-cut stripes'; return p ? PATTERNS.find((x) => x.id === p).name + (hand ? ', cut by hand' : '') : (this.cond && this.cond.areas.outfield > 0.9 ? 'Fresh stripes' : 'A shaggy outfield'); }
  /** Today's hand-cut outfield: how much of it is yours, and how true your stripes run (length-weighted). */
  handReport() {
    // short wandering touch-up passes (under 100 ft, not lined up with anything) never count against your lines
    // a touch-up day is patch work, not stripes: there are no lines to judge
    let len = 0, ql = 0, n = 0; if (this.card.hero !== 'touchup') for (const s of this.hand.list) if (s.of && (s.len >= 100 || s.q >= 0.6)) { len += s.len; ql += s.len * s.q; n++; }
    const share = this.surface.handShare(AREAS.outfield.id), c = this.cond || this.refresh(), trueness = len ? ql / len : 0;
    // what your stripes add to craftsmanship: more the more of the outfield is yours (all of it from 90%) and the truer the
    // lines run; nothing at WOBBLY, and less than nothing under it. A cut left unfinished adds nothing.
    const q = Math.max(-0.5, Math.min(1, (trueness - STARS.WOBBLY) / (0.95 - STARS.WOBBLY))), w = HAND_BONUS * Math.min(1, share / 0.9) * q;
    const bonus = share < 0.15 || !len || (w > 0 && c.areas.outfield < 0.97) ? 0 : Math.round(w / 5) * 5;
    return { share, trueness, stripes: n, bonus };
  }
  /** A groundskeeper says something, now and then. */
  say(w, text, secs = 3.4) { if (!w || (this.sayT > 0 && !text.force)) return; for (const o of this.workers) o.say = null; w.say = { text, t: secs }; this.sayT = 14; }   // one voice at a time
  chatter(w, kind) { const pool = LINES[w.id]; if (pool && this.rng() < (kind === 'force' ? 1 : 0.45)) this.say(w, pool[Math.floor(this.rng() * pool.length)]); }
  /** Why a job cannot start right now, or null when it can. */
  blocked(key, workerId) {
    const def = JOBS[key]; if (!def) return 'No such job';
    if (this.mode !== 'day') return 'Not during the game';
    if (def.heat && this.card.event !== 'heat') return 'Only in a heat wave';
    if (def.heat && this.watered >= 1) return 'Already watered';
    if (this.jobs[key]) return `${this.jobs[key].worker.name} is on it`;
    const holder = this.equip[def.equip]; if (holder) return holder === 'boss' ? `You are on the ${EQUIP_NAME[def.equip]}` : `${this.worker(holder).name} has the ${EQUIP_NAME[def.equip]}`;
    const w = workerId ? this.worker(workerId) : this.freeWorker(); if (!w || w.state !== ST.IDLE) return workerId && w ? `${w.name} is busy` : 'Crew is busy';
    return null;
  }
  jobProgress(job) { return job.total ? Math.min(1, job.done / job.total) : 0; }
  /** The route a job would take now (mowing in `pick`, or the area's current pattern). Geometry never changes, so routes are kept. */
  _route(key, pick = null, drawing = this.design) {
    const def = JOBS[key], pattern = def.patterned ? pick || this.patterns[def.area] || 'classic' : '', design = pattern === 'design';
    const id = key + pattern + (design ? packDesign(drawing) : ''), cache = (this._routes ||= new Map()); if (cache.has(id)) return cache.get(id);
    const segs = def.type === 'mow' ? mowRoute(def.area, pattern, def.equip === 'rider' ? FEEL.RIDER_WIDTH : FEEL.PUSH_WIDTH, NAV.gateIn, design ? maskOf(drawing.slice()) : null).segs : def.type === 'drag' ? dragRoute().segs : def.type === 'rake' ? rakeRoute().segs : def.type === 'water' ? waterRoute().segs : chalkRoute().segs;
    if (cache.size > 24) cache.clear(); cache.set(id, segs); return segs;
  }
  /**
   * About how long a job takes from a standing start, in simulation seconds: `done` when the work is finished, `free` when the
   * gear is back in the shed. A groundskeeper walks to the gear, out to the work, does it, and brings it back; you on the
   * riding mower just drive (about the crew's pace: a clean hand cut runs level with them).
   */
  jobSecs(key, w = this.workers[0], pattern = null, drawing = this.design) {
    // you drive a drawing in one pass, the deck laying it as you go: the lanes of a plain cut
    const def = JOBS[key], you = w === 'you', mine = def.patterned && (pattern || this.patterns[def.area]) === 'design' && you ? 'classic' : pattern, segs = this._route(key, mine, drawing), sp = this._speeds({ equip: def.equip, pace: you ? 1 : w.pace }), park = NAV.park[def.equip];
    // you on the Better Mower: quicker down the lanes (DRIVE_PRO), no quicker round the turns, which the turning circle sets
    if (you && this.upgrades.mower) { sp.work = FEEL.RIDER_SPEED * FEEL.DRIVE_PRO; sp.link = FEEL.RIDER_SPEED * FEEL.TURN_SLOW; }
    let t = 0; for (const sg of segs) t += dist(sg.a, sg.b) / (sg.work ? sp.work : sp.link);
    if (you) return { done: t, free: t };
    const from = w.job ? NAV.door : [w.x, w.y], walk = (dist(from, park) / (FEEL.WALK_SPEED * w.pace) + dist(park, segs[0].a) / sp.travel) * PLAN.DETOUR;
    const done = FEEL.ASSIGN_HOP + FEEL.COLLECT_TIME + walk + t + FEEL.FINISH_TIME; return { done, free: done + (dist(segs[segs.length - 1].b, park) / sp.travel) * PLAN.DETOUR + FEEL.RETURN_TIME };
  }
  /** What is still to do today: each job that needs doing, how long it takes, and how much is left of it. */
  todo() {
    const c = this.cond || this.refresh(); if (this._todo && this._todo.at === this.time && this._todo.c === c && this._todo.n === this.jobSerial) return this._todo.out; const out = [];
    for (const key in JOBS) { const def = JOBS[key], job = this.jobs[key];
      if (def.heat) { if (this.card.event !== 'heat' || this.watered >= 1) continue; } else if (c.areas[def.area] >= 0.97 && !job) continue;
      const v = def.heat ? 0 : c.areas[def.area], m = def.heat ? 0 : Math.min(v, (this.morning && this.morning[def.area]) ?? v);
      // a job under way has its own progress; grass you are cutting by hand is as far along as the area is
      const left = job ? 1 - this.jobProgress(job) : def.equip === 'rider' && this.drive && m < 0.97 ? Math.min(1, Math.max(0, (0.97 - v) / (0.97 - m))) : 1;
      // by hand you cut only what is long: a morning of worn patches is a quick touch-up, though the crew still mow it all
      const patchy = def.equip === 'rider' && !job ? Math.min(1, PLAN.PATCH_BASE + PLAN.PATCH_K * this.surface.longShare(AREAS[def.area].id)) : 1;
      out.push({ key, area: def.area, rider: def.equip === 'rider', job, left, patchy }); }
    this._todo = { at: this.time, c, n: this.jobSerial, out }; return out;   // one answer per moment: a sheet asks several times a render
  }
  /**
   * Does today's work fit before the gates? The best split: you take the riding mower's jobs one after another, the crew
   * the hand jobs, longest first, each to whoever is free soonest. `end` is the clock when the last job would be done.
   */
  dayPlan() {
    const todo = this.todo(), all = this._plan(todo), low = this.card.low, lowJob = low && todo.find((j) => j.area === low);
    // over, but it all fits leaving the part that barely counts tonight: the plan says so, and when the rest would be done
    if (all.fit === 'over' && lowJob) { const rest = this._plan(todo.filter((j) => j !== lowJob)); if (rest.spare >= 0) return { ...all, leave: lowJob.key, restEnd: rest.end }; }
    return all;
  }
  /**
   * Gus's advice for the day, asked for: which jobs to start the crew on and which to leave, in his words. The morning card
   * only says what counts tonight and whether it fits; the advice is a hint the player chooses to take.
   */
  advice() {
    const p = this.dayPlan(), c = this.card, gus = this.workers.find((w) => w.id === 'gus') || this.workers[0], todo = this.todo(), clock = (m) => clockText(Math.round(m / 5) * 5);
    const NAME = { 'mow:infield': 'the infield grass', 'mow:foul': 'the foul grass', 'drag:skin': 'the drag', 'rake:mound': 'the mound', 'chalk:lines': 'the chalk', 'mow:outfield': 'the outfield' };
    const WAIT = { lines: 'Nobody looks at chalk tonight.', mound: "Nobody's watching it tonight.", skin: 'The dirt barely counts tonight.', infield: "Nobody's watching it tonight.", foul: 'Nobody looks at it tonight.' };
    const list = (a) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}` : a[0]);
    let text;
    if (p.fit === 'done') text = "Nothing left but the gates, boss. Let 'em in.";
    else if (p.fit === 'fits') text = 'Plenty of daylight today, boss. Get it done and open early: the gate pays a little extra.';
    else if (p.fit === 'tight') text = "It'll all fit if nobody's left standing around. Keep us busy, boss.";
    else {
      const x2 = todo.filter((j) => !j.rider && (c.x2 || []).includes(j.area)).map((j) => NAME[j.key]), mine = todo.some((j) => j.rider && (c.x2 || []).includes(j.area));
      const low = c.low && todo.find((j) => j.area === c.low), first = x2.length ? `Put us on ${list(x2)} first: that's what counts tonight.` : mine ? "What counts tonight is yours, on the mower. Put us on the rest." : 'Put us on the long jobs first.';
      const last = low ? ` Leave ${NAME[low.key]} for last. ${WAIT[c.low] || ''}` : ' Leave whatever counts least for last.';
      const end = p.leave ? ` We'll have the rest done by about ${clock(p.restEnd)}.` : " Even so, something waits for tomorrow.";
      text = `${first}${last}${end}`.replace(/\s+/g, ' ');
    }
    return { who: gus.name, id: gus.id, text };
  }
  _plan(todo) {
    // each groundskeeper: `t` when they are free again, `d` when their last job's work is done
    const crew = this.workers.map((w) => ({ w, t: 0, d: 0 })), give = (k, e, f = 1) => { k.d = k.t + e.done * f; k.t += e.free * f; }, hand = [];
    // you: the riding mower's jobs one after another, starting once a groundskeeper out on it has brought it back
    let you = 0, wait = 0; const drive = (j) => { you += this.jobSecs(j.key, 'you').done * j.left * j.patchy; };
    for (const j of todo) {
      if (j.job) { const k = crew.find((c) => c.w === j.job.worker); if (k) { give(k, this.jobSecs(j.key, k.w), j.left); if (j.rider) wait = k.t; } else drive(j); continue; }   // else a hand-off queued behind you
      if (j.rider) drive(j); else hand.push(j);
    }
    if (you) you += wait;
    hand.map((j) => ({ j, s: this.jobSecs(j.key, this.workers[0]).free })).sort((a, b) => b.s - a.s).forEach(({ j }) => { const k = crew.reduce((a, b) => (b.t < a.t ? b : a)); k.t += PLAN.REACT; give(k, this.jobSecs(j.key, k.w)); });
    if (you && !this.drive) you += PLAN.ROLL;
    const secs = Math.max(you, ...crew.map((c) => c.d)), end = this.clock + secs * DAY.RATE, spare = this.gate - end;
    return { todo, secs, end, spare, fit: !todo.length ? 'done' : spare >= PLAN.ROOM ? 'fits' : spare >= 0 ? 'tight' : 'over' };
  }
  statusOf(w) {
    const j = w.job, d = j && JOBS[j.key];
    switch (w.state) {
      case ST.ASSIGNED: case ST.TO_EQUIP: return `Fetching the ${EQUIP_NAME[d.equip]}`;
      case ST.COLLECT: return j.waitRider ? 'Waiting for the mower' : `Getting the ${EQUIP_NAME[d.equip]} ready`;
      case ST.TO_WORK: return d.area === 'grass' ? 'Heading out with the sprinklers' : `Heading out to ${AREAS[d.area].label.toLowerCase()}`;
      case ST.WORKING: return `${d.doing} · ${Math.round(this.jobProgress(j) * 100)}%`;
      case ST.FINISHING: return 'Finishing touches';
      case ST.RETURNING: return `Putting the ${EQUIP_NAME[w.equip] || 'gear'} away`;
      case ST.AVAILABLE: return 'Done. Dusting off';
      default: return w.moving ? 'Walking back to the shed' : w.pose === 'sip' ? 'Coffee break' : w.pose === 'stretch' ? 'Stretching' : w.pose === 'wave' ? 'Waving at the scoreboard' : w.pose === 'look' ? 'Looking over the field' : 'Ready for a job';
    }
  }

  // ---- commands ----------------------------------------------------------------------------------------

  start() { if (this.mode === 'title') { this.mode = 'day'; if (!this.morning) this.morning = { ...this.refresh().areas }; this.emit('start'); } }

  /**
   * Send a groundskeeper. `pattern` for a mowing job; `handoff` ({ flip }) when they finish an outfield you started:
   * only the lanes still long, in your pattern, laid your way round, on the mower you are bringing back.
   */
  assign(workerId, key, pattern, handoff = null) {
    const hold = handoff && this.equip.rider === 'boss';
    const why = hold ? (this.jobs[key] ? 'Already on it' : null) : this.blocked(key, workerId); if (why) return { ok: false, reason: why };
    const def = JOBS[key], w = workerId ? this.worker(workerId) : this.freeWorker(NAV.door);
    if (!w || w.state !== ST.IDLE) return { ok: false, reason: 'Crew is busy' };
    if (def.patterned && !handoff) { const owned = this.patternsOwned(def.area).map((p) => p.id); pattern = owned.includes(pattern) ? pattern : owned.includes(this.patterns[def.area]) ? this.patterns[def.area] : 'classic'; this.patterns[def.area] = pattern; }
    const W = def.equip === 'rider' ? FEEL.RIDER_WIDTH : FEEL.PUSH_WIDTH;
    if (pattern === 'design' && !countCells(this.design)) return { ok: false, reason: 'Draw something first' };
    const designMask = pattern === 'design' ? maskOf(this.design.slice()) : null, S = this.surface;
    // a hand-off skips grass you cut today, and the drawing's squares already traced dark
    const need = handoff ? { long: (x, y) => S.roughAt(x, y) > 60, untraced: (x, y) => S.roughAt(x, y) > 60 || S.toneAt(x, y) > 0.42, flip: handoff.flip } : null;
    const plan = def.type === 'mow' ? mowRoute(def.area, pattern, W, NAV.gateIn, designMask, need) : def.type === 'drag' ? dragRoute() : def.type === 'rake' ? rakeRoute() : def.type === 'water' ? waterRoute() : chalkRoute();
    if (handoff && !plan.segs.some((sg) => sg.work)) return { ok: false, reason: 'Nothing left to cut' };
    this.jobSerial = (this.jobSerial + 2) % 32000;
    const job = { key, type: def.type, area: def.area, areaId: AREAS[def.area] ? AREAS[def.area].id : 0, pattern, mask: pattern === 'design' ? designMask : null, designName: pattern === 'design' ? this.designName : null, designCells: pattern === 'design' ? countCells(this.design) : 0, worker: w, segs: plan.segs, layAt: plan.layAt, serial: 1 + this.jobSerial, si: 0, sd: 0, pass: 1, total: routeLength(plan.segs), done: 0, age: 0, handoff: !!handoff, waitRider: hold };
    this.jobs[key] = job; if (!hold) this.equip[def.equip] = w.id; w.job = job; w.state = ST.ASSIGNED; w.timer = FEEL.ASSIGN_HOP; w.hop = 1; w.pose = 'stand'; w.path = null;
    // onboarding: 0 drive the outfield, 1 lay a stripe, 2 keep going or park, 3 send the crew, 4 open the gates when happy, 5 done
    if (this.tutorial <= 3 && !handoff) this.tutorial = 4;   // a hand-off is not you sending the crew: the onboarding still asks for that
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
  parkDrive(handoff = true) {
    const d = this.drive; if (!d || d.phase === 'home') return false; d.park(); this._handSettle(); if (this.tutorial <= 2) this.tutorial = 3;
    if (handoff) { this.handoff = this._handoffPlan(); this._handoffNext(); }
    this.emit('park', { worker: d.boss, handoff: this.handoff || (this.jobs['mow:outfield'] && this.jobs['mow:outfield'].handoff ? this.jobs['mow:outfield'] : null) }); return true;
  }
  /**
   * What a groundskeeper needs to finish the outfield you started: your guide's pattern (or the one your stripes run
   * in), and whether your lanes lie light and dark the other way round from the book. Null when there is nothing to finish.
   */
  _handoffPlan() {
    const d = this.drive, c = this.refresh(), S = this.surface, id = AREAS.outfield.id; if (!d || c.areas.outfield >= 0.97 || S.handShare(id) < 0.04 || this.jobs['mow:outfield']) return null;
    let pattern = d.guide;
    if (!pattern) { const ax = handAxis(this.hand.list); pattern = ax == null ? 'classic' : Math.abs(ax - Math.PI / 4) < 0.2 && this.patternsOwned('outfield').some((p) => p.id === 'diagonal') ? 'diagonal' : 'classic'; }
    if (pattern === 'design' && !countCells(this.design)) pattern = 'classic';
    const flip = pattern === 'design' ? false : pattern === 'arcs' ? S.handFlip(id, null, FEEL.RIDER_WIDTH) : S.handFlip(id, (PATTERN_DIRS[pattern] || PATTERN_DIRS.classic)[0], FEEL.RIDER_WIDTH);
    return { pattern, flip };
  }
  /** Give a waiting hand-off to the first groundskeeper free. */
  _handoffNext() {
    const h = this.handoff; if (!h || this.mode !== 'day') return; if (this.jobs['mow:outfield'] || (this.cond || this.refresh()).areas.outfield >= 0.97) { this.handoff = null; return; }
    const w = this.freeWorker(NAV.park.rider); if (!w || (this.equip.rider && this.equip.rider !== 'boss')) return;
    const r = this.assign(w.id, 'mow:outfield', h.pattern, h); this.handoff = null;
    if (r.ok) { this.sayT = 0; this.say(w, w.id === 'gus' ? 'I\'ll finish her off, boss.' : w.id === 'frankie' ? 'My turn! I\'ll match your lines.' : 'I\'ll finish it your way.'); }
  }
  /** A finished hand stripe: count it, celebrate the first one, tell the page. */
  handStripe(boss, pts, res, len, rolled, raw = len) {
    this.stripes++; let first = false;
    if (!this.firstStripe && raw >= 120) { first = this.firstStripe = true; boss.cheer = 1.3; if (this.tutorial === 1) this.tutorial = 2; }
    const a = pts[0], b = pts[pts.length - 1], dl = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    this.emit('stripe', { seg: { a: [a[0], a[1]], b: [b[0], b[1]], dir: [(b[0] - a[0]) / dl, (b[1] - a[1]) / dl], W: FEEL.RIDER_WIDTH, lane: pts.map((p) => [p[0], p[1]]) }, job: { type: 'mow', area: 'outfield' }, worker: boss, first, hand: true, q: res.q, rolled });
  }
  /** Pay for grass you finished yourself, and name the pattern your stripes add up to. */
  _handPay() {
    // yours when you cut most of what was cut there today: the whole outfield, or on a touch-up morning just the patches
    for (const area of ['outfield', 'foul']) { const key = JOB_OF_AREA[area]; if (this.paid[key] || this.cond.areas[area] < 0.97 || this.jobs[key] || this.surface.todayShare(AREAS[area].id) < 0.5) continue;
      const pay = this.jobPay(key); this.paid[key] = true; this.bucks += pay; this.earned += pay; this.doneToday++; if (area === 'outfield') this._handSettle();
      this.emit('jobdone', { worker: this.drive.boss, job: { key, type: 'mow', area }, pay, hand: true }); }
  }
  _handSettle() {
    if (!this.drive || (this.cond || this.refresh()).areas.outfield < 0.97) return;
    const d = this.drive, share = this.surface.handShare(AREAS.outfield.id);
    // a drawing you drove in is yours, and still yours (with credit) when you traced it over grass a groundskeeper cut
    if (d.guide === 'design' && designFidelity(this.surface, this.design) >= 0.8) {
      const prior = this.outfieldBy && !this.outfieldBy.startsWith('You') ? this.outfieldBy : null, by = share >= 0.5 || !prior ? 'You' : `You and ${prior}`;
      if (!(this.mowedDesign && this.mowedDesign.by.startsWith('You'))) this.designsMowed = (this.designsMowed || 0) + 1;
      this.mowedDesign = { name: this.designName, cells: countCells(this.design), by }; this.patternDone.outfield = 'design'; this.outfieldBy = by; return;
    }
    if (share < 0.5) return;
    const p = handPattern(this.hand.list, this.surface); if (this.mowedDesign && this.mowedDesign.by.startsWith('You')) this.mowedDesign = null;
    this.patternDone.outfield = p; this.outfieldBy = 'You';
  }

  /** The field-ready action. Returns what is still unfinished so the UI can ask "open anyway?". */
  gateCheck() { const c = this.refresh(), busy = this.workers.filter((w) => w.job).length + (this.drive ? 1 : 0); return { field: c.field, busy, unfinished: c.field < 0.9 || busy > 0, driving: !!this.drive }; }
  /** Open the gates: by hand, early if you like (a ready field opened early earns a little), or by themselves at the card's time. */
  openGates(auto = false) {
    if (this.mode !== 'day') return false;
    const check = this.gateCheck(), early = auto || check.unfinished ? 0 : Math.max(0, this.gate - this.clock); if (!this.dh) this.earlyMin = early;
    this.workers.forEach((w) => { if (w.job) this.cancel(w.id); }); if (this.drive) this.parkDrive(false); this.handoff = null;
    this.facts.gateField = check.field; if (this.card.event === 'heat' && this.watered < 1) { this.surface.parch = 1; this.surface.flush(true); }
    this.tutorial = 5; this.mode = 'gameday'; this.gameday = new GameDay(this); this.emit('gates', { auto, early }); return true;
  }
  /** The bonus for opening early on a ready field: a little for each half hour. */
  earlyPay() { return Math.min(DAY.EARLY_MAX, Math.floor(this.earlyMin / DAY.EARLY_STEP) * DAY.EARLY_PAY); }
  /** A doubleheader: the first game is over, the field takes its knocks, and there are two hours before the second: time for one touch-up. */
  betweenGames(first) {
    this.dh = first; this.mode = 'day'; this.gameday = null; this.clock = first.end; this.gate = first.end + DAY.BETWEEN; this.light = 'afternoon';
    this.surface.gameWear(this.seed, this.day); this.refresh(); this.workers.forEach((w) => { if (!w.path) { w.state = ST.IDLE; w.pose = 'stand'; } });
    this.sayT = 0; this.say(this.workers[0], 'Quick, boss. The patches out there!', 4); this.emit('between', first);
  }
  nextDay() {
    if (this.mode !== 'summary') return false;
    if (this.summary && this.summary.seasonOver) this.season = { w: 0, l: 0 };
    this.day++; this.card = tonight(this.seed, this.day, this.requests()); this.hand = { list: [], last: null }; this.drive = null;
    // a touch-up morning follows a cool night: the grass barely grew, only the worn patches stand out
    this.night = nightWear(this.lastNight, this.seed, this.day);
    this.surface.parch = 0; this.surface.wear(this.seed, this.day, this.card.event === 'rain', this.card.hero === 'touchup' ? DAY.TOUCHUP : 1, this.night); this.wet = this.card.event === 'rain' ? 1 : 0; this.patternDone = {}; this.mowedDesign = null; this.paid = {}; this.earned = 0; this.doneToday = 0; this.stripes = 0; this.firstStripe = false; this.gameday = null; this.summary = null; this.light = 'morning'; this.mode = 'day';
    this.clock = DAY.START; this.gate = this.card.gate; this.watered = 0; this.sprinklers = []; this.facts = {}; this.earlyMin = 0; this.dh = null; this.handoff = null; this.outfieldBy = null;
    this.workers.forEach((w) => { w.x = w.px = w.home[0]; w.y = w.py = w.home[1]; w.path = null; w.state = ST.IDLE; w.pose = 'stand'; w.moving = false; w.idleT = 1 + this.rng() * 4; });
    this.morning = { ...this.refresh().areas }; this.emit('newday'); this.sayT = 0;
    const talker = this.workers[this.day % this.workers.length], ev = this.card.event;
    if (ev === 'rain') this.say(talker, 'Infield\'s a swamp, boss.', 4); else if (ev === 'heat') this.say(talker, 'Hot one. Grass\'ll want water.', 4); else if (this.card.hero === 'touchup') this.say(talker, 'Cool night. Just the worn spots today.', 4); else if (ev === 'tv') this.say(talker, 'TV cameras tonight. Make it pretty, boss.', 4); else if (ev === 'pattern') this.say(talker, `Heard the ${this.card.opp.short} like it fancy.`, 4); else if (ev === 'kids') this.say(talker, 'Kids\' Day! Bright lines!', 4); else if (ev === 'scout') this.say(talker, 'Scout tonight. No pressure.', 4); else this.chatter(talker, 'force');
    return true;
  }

  // ---- the step ----------------------------------------------------------------------------------------

  step(dt) {
    this.time += dt; if (this.sayT > 0) this.sayT -= dt; for (const w of this.workers) if (w.say && (w.say.t -= dt) <= 0) w.say = null;
    if (this.wet > 0 && this.mode === 'day') this.wet = Math.max(this.cond && this.cond.areas.skin > 0.97 ? 0 : 0.25, this.wet - dt / 240);
    for (const w of this.workers) { w.px = w.x; w.py = w.y; this._worker(w, dt); }
    if (this.drive) { this.drive.step(dt); if (this.drive.done) { const b = this.drive.boss, wait = Object.values(this.jobs).find((j) => j.waitRider); this.drive = null; this.equip.rider = wait ? wait.worker.id : null; if (wait) wait.waitRider = false; this.emit('returned', { worker: b, equip: 'rider' }); } }
    if (this.handoff) this._handoffNext();
    if (this.gather && (this.gather.t -= dt) <= 0) { this.gather = null; this.workers.filter((w) => w.state === ST.IDLE).forEach((w) => this._goIdle(w)); }
    if (this.mode === 'gameday') this.gameday.step(dt);
    if (this.mode === 'day') this._clock(dt);
    if ((this._statT -= dt) <= 0) { this._statT = 0.5; this.refresh(); if (this.drive && this.drive.driving && this.mode === 'day') this._handPay(); }
  }

  /** The day clock: the light follows it, someone mentions the hour before the gates, and at the card's time they open. */
  _clock(dt) {
    const before = this.clock; this.clock += dt * DAY.RATE; const mix = this.sunMix(); this.light = mix.golden > 0.5 ? 'golden' : mix.morning > 0.5 ? 'morning' : 'afternoon';
    const g = this.gate, at = this.card.at, crossed = (t) => before < t && this.clock >= t;
    if (crossed(g - DAY.WARN) && !this.dh) { this.sayT = 0; const w = this.workers.find((o) => o.state === ST.IDLE) || this.workers[0]; this.say(w, 'An hour to the gates, boss.', 3.6); this.emit('hour', {}); }
    if (this.card.event === 'photo' && crossed(at)) { this.facts.photo = (this.cond || this.refresh()).areas.outfield >= 0.97; this.emit('photo', { ok: this.facts.photo }); }
    if (this.wet > 0 && this.card.event === 'heat') this.wet = 0;
    if (this.clock >= g) this.openGates(true);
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
    const work = e === 'rider' ? FEEL.RIDER_SPEED * (this.upgrades.mower ? FEEL.RIDER_PRO_MULT : 1) : e === 'push' ? FEEL.PUSH_SPEED * pace : e === 'mat' ? FEEL.MAT_SPEED * (this.upgrades.mat ? FEEL.MAT_PRO_MULT : 1) * pace : e === 'rake' ? FEEL.RAKE_SPEED * pace : e === 'hose' ? FEEL.HOSE_SPEED * pace : FEEL.CHALK_SPEED * pace;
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
        if (job.waitRider) { w.timer = FEEL.COLLECT_TIME; w.pose = 'look'; w.face = -1; break; }   // waiting for you to bring the mower back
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
      const seg = job.segs[job.si], len = dist(seg.a, seg.b), speed = seg.work ? sp.work : sp.link, room = len - job.sd, go = Math.min(room, speed * budget);
      const ux = len ? (seg.b[0] - seg.a[0]) / len : 0, uy = len ? (seg.b[1] - seg.a[1]) / len : 0, d0 = job.sd, d1 = job.sd + go;
      if (seg.work && seg.pass === 2 && job.pass === 1) job.pass = 2;
      const serial = job.serial + (seg.pass === 2 || seg.pass === 3 ? 1 : 0);
      w.x = seg.a[0] + ux * d1; w.y = seg.a[1] + uy * d1; if (len) { w.heading = [ux, uy]; if (Math.abs(ux) > 0.15) w.face = ux > 0 ? 1 : -1; }
      if (seg.work) {
        if (job.type === 'mow' && seg.arc) { const x0 = seg.a[0] + ux * (d0 - 0.8), y0 = seg.a[1] + uy * (d0 - 0.8), x1 = seg.a[0] + ux * (d1 + 0.8), y1 = seg.a[1] + uy * (d1 + 0.8); S.cutArc(job.areaId, seg.W, seg.arc.k, Math.atan2(x0, y0), Math.atan2(x1, y1), serial, seg.flip, seg.only); }
        else if (job.type === 'mow' && seg.pass === 3) { const va = seg.a[0] * seg.dir[0] + seg.a[1] * seg.dir[1], sgn = (ux * seg.dir[0] + uy * seg.dir[1]) >= 0 ? 1 : -1; S.invertLane(job.areaId, seg.dir, seg.W, seg.k, va + sgn * (d0 - 0.6), va + sgn * (d1 + 0.6), job.mask, serial); }
        else if (job.type === 'mow') { const va = seg.a[0] * seg.dir[0] + seg.a[1] * seg.dir[1], sgn = (ux * seg.dir[0] + uy * seg.dir[1]) >= 0 ? 1 : -1; S.cutLane(job.areaId, seg.dir, seg.W, seg.k, va + sgn * (d0 - 0.6), va + sgn * (d1 + 0.6), seg.pass, serial, seg.flip, seg.only); }
        else if (job.type === 'water') { if (seg.spot != null && !this.sprinklers.includes(seg.spot)) { this.sprinklers.push(seg.spot); this.emit('sprinkler', { spot: seg.spot }); } }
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
    const pay = this.paid[job.key] ? 0 : this.jobPay(job.key); this.paid[job.key] = true; this.bucks += pay; this.earned += pay;
    if (job.type === 'rake') this.facts.rakedAt = this.clock; if (job.type === 'water') this.watered = 1;
    w.state = ST.RETURNING; w.path = this._pathTo(w, NAV.park[w.equip]); w.pi = 0; w.cheer = 1.6;
    this.refresh(); if (job.type === 'mow' && job.pattern && this.cond.areas[job.area] >= 0.97) { this.patternDone[job.area] = job.pattern; if (job.area === 'outfield') { const yours = job.handoff && this.surface.handShare(AREAS.outfield.id) >= 0.15; this.mowedDesign = job.pattern === 'design' ? { name: job.designName, cells: job.designCells, by: yours ? `You and ${w.name}` : w.name } : null; this.outfieldBy = yours ? `You and ${w.name}` : w.name; if (job.pattern === 'design') this.designsMowed = (this.designsMowed || 0) + 1; } } if (job.area === 'skin') this.wet = 0;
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

  toSave() { return { day: this.day, bucks: this.bucks, seed: this.seed, upgrades: this.upgrades, patterns: this.patterns, tutorial: this.tutorial, paid: this.paid, earned: this.earned, doneToday: this.doneToday, light: ['afternoon', 'golden'].includes(this.light) ? this.light : 'morning', record: this.record, season: this.season, banners: this.banners, patternDone: this.patternDone, wet: this.wet, design: packDesign(this.design), designName: this.designName, mowedDesign: this.mowedDesign, designsMowed: this.designsMowed, outfieldBy: this.outfieldBy, hand: this.hand.list.map((h) => [h.ax, h.len, h.q, h.arc ? 1 : 0, h.of ? 1 : 0]),
    clock: Math.round(this.clock), gate: this.gate, watered: this.watered, sprinklers: this.sprinklers, facts: this.facts, morning: this.morning, earlyMin: this.earlyMin, dh: this.dh,
    asked: this.card.pattern, lastNight: this.lastNight, field: this.surface.serialize() }; }
  fromSave(s) {
    const num = (v, lo, hi, d) => (Number.isFinite(v) && v >= lo && v <= hi ? v : d);
    this.day = Math.floor(num(s.day, 1, 1e6, 1)); this.bucks = Math.floor(num(s.bucks, 0, 1e9, 0)); this.seed = Math.floor(num(s.seed, 0, 2 ** 31, 1948));
    this.upgrades = {}; for (const u of UPGRADES) if (s.upgrades && s.upgrades[u.id] === true) this.upgrades[u.id] = true;
    for (const a of ['outfield', 'infield']) { const ok = this.patternsOwned(a).map((p) => p.id); this.patterns[a] = s.patterns && ok.includes(s.patterns[a]) ? s.patterns[a] : 'classic'; }
    this.tutorial = Math.floor(num(s.tutorial, 0, 5, 0)); this.paid = {}; for (const k in JOBS) if (s.paid && s.paid[k]) this.paid[k] = true;
    this.earned = Math.floor(num(s.earned, 0, 1e9, 0)); this.doneToday = Math.floor(num(s.doneToday, 0, 99, 0)); this.light = ['afternoon', 'golden'].includes(s.light) ? s.light : 'morning';
    this.record = { w: Math.floor(num(s.record && s.record.w, 0, 1e6, 0)), l: Math.floor(num(s.record && s.record.l, 0, 1e6, 0)) };
    this.season = { w: Math.floor(num(s.season && s.season.w, 0, SEASON_GAMES, 0)), l: Math.floor(num(s.season && s.season.l, 0, SEASON_GAMES, 0)) };
    this.banners = Array.isArray(s.banners) ? s.banners.filter((b) => Number.isInteger(b) && b > 0 && b < 1000).slice(0, 12) : [];
    this.patternDone = {}; if (s.patternDone && PATTERNS.some((p) => p.id === s.patternDone.outfield)) this.patternDone.outfield = s.patternDone.outfield;
    // today's card, with the cut a special request asked for this morning (buying the Better Mower since does not change it)
    this.wet = num(s.wet, 0, 1, 0); this.card = tonight(this.seed, this.day, this.requests());
    if (this.card.event === 'pattern' && [...REQUESTABLE, 'checker'].includes(s.asked) && s.asked !== this.card.pattern) this.card = { ...this.card, pattern: s.asked, text: cardText(this.card.opp, 'pattern', s.asked, null) };
    this.designsMowed = Math.floor(num(s.designsMowed, 0, 1e6, 0));
    this.design = unpackDesign(s.design); this.designName = typeof s.designName === 'string' ? s.designName.slice(0, 24) : 'Your design';
    this.mowedDesign = s.mowedDesign && typeof s.mowedDesign.name === 'string' && Number.isFinite(s.mowedDesign.cells) ? { name: s.mowedDesign.name.slice(0, 24), cells: Math.max(0, Math.min(999, Math.floor(s.mowedDesign.cells))), by: typeof s.mowedDesign.by === 'string' ? s.mowedDesign.by.slice(0, 24) : null } : null;
    this.outfieldBy = typeof s.outfieldBy === 'string' ? s.outfieldBy.slice(0, 24) : null;
    this.hand = { list: Array.isArray(s.hand) ? s.hand.filter((h) => Array.isArray(h) && h.length === 5 && h.every(Number.isFinite)).slice(-400).map((h) => ({ ax: num(h[0], 0, Math.PI, 0), len: num(h[1], 0, 2000, 0), q: num(h[2], 0, 1, 0), arc: h[3] === 1, of: h[4] === 1 })) : [], last: null };
    this.hand.last = this.hand.list[this.hand.list.length - 1] || null;
    // the clock (version 3): a save from before it starts the morning at 8, with the gates at the card's time
    this.gate = Math.floor(num(s.gate, DAY.START, 24 * 60, this.card.gate)); this.clock = num(s.clock, DAY.START, this.gate, DAY.START); this.watered = s.watered === 1 ? 1 : 0;
    this.sprinklers = Array.isArray(s.sprinklers) ? s.sprinklers.filter((i) => Number.isInteger(i) && i >= 0 && i < 8).slice(0, 8) : [];
    const f = s.facts || {}; this.facts = {}; if (f.photo === true || f.photo === false) this.facts.photo = f.photo; if (Number.isFinite(f.rakedAt)) this.facts.rakedAt = num(f.rakedAt, 0, 24 * 60, 0); if (Number.isFinite(f.gateField)) this.facts.gateField = num(f.gateField, 0, 1, 0);
    this.morning = null; if (s.morning && typeof s.morning === 'object') { this.morning = {}; for (const k in AREAS) if (Number.isFinite(s.morning[k])) this.morning[k] = num(s.morning[k], 0, 1, 0.6); }
    this.earlyMin = Math.floor(num(s.earlyMin, 0, 24 * 60, 0));
    this.dh = s.dh && Number.isFinite(s.dh.home) && Number.isFinite(s.dh.away) && Number.isFinite(s.dh.end) ? { home: Math.floor(num(s.dh.home, 0, 99, 0)), away: Math.floor(num(s.dh.away, 0, 99, 0)), win: s.dh.home > s.dh.away, end: num(s.dh.end, DAY.START, 24 * 60, 15 * 60), field: num(s.dh.field, 0, 1, 0) } : null;
    this.handoff = null;
    // the last game played (version 4): what it did to the field this morning. Older saves had none: an ordinary night
    const ln = s.lastNight, int = (v, hi) => Math.floor(num(v, 0, hi, 0)); this.lastNight = ln && typeof ln === 'object' && ['runs', 'hits', 'xbh', 'ks', 'margin'].every((k) => Number.isFinite(ln[k])) ? { runs: int(ln.runs, 99), hits: int(ln.hits, 99), xbh: int(ln.xbh, 99), ks: int(ln.ks, 99), margin: int(ln.margin, 99) } : null;
    this.night = nightWear(this.lastNight, this.seed, this.day);
    this.surface.deserialize(s.field); this.rng = mulberry(this.seed + this.day * 7919); this._crew(); this.refresh();
  }
}
