// Game day: the reward. The crew clears the field, the light goes, the towers come on, the crowd fills in,
// two teams take the field you prepared and play a few scripted moments. Not a baseball engine: a vignette.

import { FIELDERS, DUGOUT, FIRST, SECOND, THIRD, HOME, MOUND, dist } from './geometry.js';
import { PAY, SEASON_GAMES, BLIMP, DAY, PLAYS_NIGHT, STARS, LEAGUE } from './config.js';
import { pickPlays, pickHome, playOf, heldPart, HELD_LINE } from './plays.js';
import { mulberry } from './rng.js';
import { verseBeats, STRETCH } from './song.js';

const BASES = [HOME, FIRST, SECOND, THIRD];
const cardLabel = (c) => ({ art: 'Drawn for the blimp', pattern: 'Special request', rain: 'Dry infield', kids: "Kids' Day lines", fireworks: 'Fireworks Night crowd', rivalry: 'Rivalry infield', daygame: 'Day game grass', heat: 'Watered in the heat', tv: 'Hand-cut for TV', slow: 'Slow infield', double: 'Held up for two games', photo: 'Team photo at 2', inspector: 'Inspector signed off', band: 'Ready for the band', early: 'Early gates, ready', ace: 'Fresh mound for the ace', derby: 'Ready for the Derby', oldtimers: "Old-timers' stripes", allstar: 'All-Star field', playoff: 'Postseason field' }[c.event] || 'Tonight');
/** A count with a thousands comma: 2,400. */
const num = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const NUM = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven'];
const ORD = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth'];

export class GameDay {
  constructor(sim) {
    this.sim = sim; this.part = sim.card.event === 'double' ? (sim.dh ? 2 : 1) : 0; this.rng = mulberry(sim.seed * 31 + sim.day * 977 + this.part * 61);
    // a day game (and a doubleheader's first) is played in the afternoon sun: no tower lights
    this.daylight = sim.card.dayGame && this.part !== 2; this.opp = this.part === 1 ? sim.card.guest : sim.card.opp;
    this.phase = 'clearing'; this.t = 0; this.pt = 0; this.lights = 0; this.crowd = 0; this.crowdTarget = 0; this.cheer = 0;
    this.board = { on: false, home: 0, away: 0, hits: 0, inning: 1 }; this.caption = ''; this.captionT = 0;
    this.actors = []; this.ball = null; this.runners = []; this.queue = []; this.playI = 0; this.done = false; this.bat = 'away';
    // the evening is decided up front, so skipping it pays the same as watching it
    // the field at the gates picks the plays: each part kept well makes its good play, each part left its bad one
    this.field = sim.refresh().field; this.card = sim.card; this.met = sim.cardMet(); this.fireworks = this.card.event === 'fireworks'; this.sparks = 0; this.stars = sim.blimpStars(); this.look = sim.outfieldLook(); this.blimp = 0; this.hand = sim.handReport();
    const c = sim.cond, show = sim.mowedDesign ? { kind: 'design', name: sim.mowedDesign.name } : this.hand.share >= 0.5 ? { kind: 'hand' } : sim.patternDone.outfield && sim.patternDone.outfield !== 'classic' ? { kind: 'pattern', name: this.look } : { kind: 'crew' };
    this.show = show;
    // the visitors bat first: the parts left make their plays. Then the Clovers come to bat, and the parts kept help them.
    const f = { areas: { ...c.areas, lines: c.lines }, x2: this.card.x2, show, stars: this.stars }, x2 = this.card.x2 || [];
    const top = pickPlays(f, this.rng, this.part === 1 ? PLAYS_NIGHT.FIRST_GAME : undefined), bottom = pickHome(f, this.rng, this.part === 1 ? 1 : undefined);
    this.plays = [...top, ...bottom]; this.homeFrom = top.length;
    const book = this.plays.map(playOf), runs = (side) => book.filter((p) => (p.bat || 'away') === side).reduce((n, p) => n + p.runs, 0);
    // a well-kept park is worth something: the Clovers play better at home on a field they are proud of
    // a tougher league each season: the field still decides most of it
    const win = this.rng() < 0.3 + 0.45 * this.field - LEAGUE.HOME * Math.min(2, this.card.season - 1) - (this.card.post ? LEAGUE.POST : 0), ar = runs('away'), hr = runs('home'); let away = ar + Math.floor(this.rng() * 3), home = hr + Math.floor(this.rng() * 3);
    if (win && home <= away) home = away + 1 + Math.floor(this.rng() * 2);
    if (!win && home >= away) away = home + 1 + Math.floor(this.rng() * 2);
    this.final = { home, away };
    // the runs scored away from the plays come in between them, an inning or two at a time
    const spread = (n) => { const at = this.plays.map(() => 0); for (let r = 0; r < n; r++) at[1 + Math.floor(this.rng() * (this.plays.length - 1))]++; return at; };
    this.homeAt = spread(home - hr); this.awayAt = spread(away - ar);
    // how true your stripes ran, if the outfield is yours: the broadcast and the crowd say so
    const judged = this.hand.stripes > 0 && this.hand.share >= STARS.HAND && !sim.mowedDesign, tru = Math.round(this.hand.trueness * 100);
    this.stripes = judged ? (this.hand.trueness >= STARS.TRUE ? 'true' : this.hand.trueness < STARS.WOBBLY ? 'wobbly' : 'fair') : null;
    this.remark = { true: 'Ruler-straight, every stripe. The crowd sees it too.', fair: 'Nearly true, stripe to stripe.', wobbly: 'The stripes wander a little tonight.' }[this.stripes] || '';
    // the lines for the summary: the job left first, then your stripes, then what the kept field gave the Clovers
    const tied = book.filter((p) => p.story), line = (p) => ({ good: p.good !== false, area: p.area, text: p.story(show) });
    const lead = tied.filter((p) => p.good === false).map(line), held = !lead.length && heldPart(f.areas);
    if (held) lead.push({ good: null, area: held, text: HELD_LINE[held] });
    if (this.stripes) lead.push({ good: this.stripes === 'true' ? true : this.stripes === 'wobbly' ? false : null, area: 'stripes',
      text: { true: `Your stripes ran ${tru}% true: ruler-straight from the blimp, and the booth said so.`, fair: `Your stripes ran ${tru}% true: good, not quite blimp-straight.`, wobbly: `Your stripes wandered (${tru}% true). The booth noticed, and so did the crowd.` }[this.stripes] });
    const rest = [...tied.filter((p) => p.bat === 'home'), ...tied.filter((p) => p.good && !p.bat && x2.includes(p.area)), ...tied.filter((p) => p.good && !p.bat)];
    this.story = [...lead, ...[...new Set(rest)].map(line)].slice(0, 3);
    // what the game does to the field, decided with the rest of the evening: it shapes tomorrow morning's wear
    const count = (fn) => book.filter(fn).length;
    this.night = { runs: home + away, hits: count((p) => p.anim === 'hit' || p.anim === 'hr') + Math.round((home + away) * 0.8) + Math.floor(this.rng() * 4), xbh: count((p) => (p.anim === 'hit' && p.bases >= 2) || p.anim === 'hr') + Math.floor(this.rng() * 3), ks: count((p) => p.anim === 'k' || p.anim === 'linefoul') * 2 + 2 + Math.floor(this.rng() * 9), margin: Math.abs(home - away) };
  }

  /**
   * The seventh-inning stretch: the park sings, and the crew drags the infield in time, as grounds crews do. Tap each word
   * as it lands. A good sing-along leaves a tip; watching (or skipping) costs nothing.
   */
  startStretch() {
    this.clearBases(); this.go('stretch'); this.stretched = true; this.board.inning = 7; for (const a of this.actors.filter((x) => x.team === 'home')) this.send(a, DUGOUT.home, 64);
    const beats = verseBeats(this.sim.day), end = beats[beats.length - 1]; this.stretch = { beats, end: end.t + end.dur, hits: 0, great: 0, taps: 0, combo: 0, done: false, tip: 0 };
    this.say('Seventh-inning stretch! Tap along.', 3); this.sim.emit('stretch', { on: true });
    beats.forEach((b) => this.at(b.t, () => this.sim.emit('sing', { note: b.note, dur: b.dur })));
    // two of the crew bring the mats out from the gate and round the infield arc
    this.sim.workers.slice(0, 2).forEach((w, i) => { w.equip = 'mat'; w.rush = 2.6; w.pose = 'stand'; w.state = 'IDLE'; w.path = [[-185, 106], [-165, 125], ...[2.5, 2.1, 1.7, 1.3, 0.95, 0.7].map((a) => [Math.cos(a) * (84 - i * 15), 60 + Math.sin(a) * (84 - i * 15)])]; w.pi = 0; });
  }
  /** One tap of the sing-along: the nearest word within reach, and how close it was. */
  sing() {
    const s = this.stretch; if (this.phase !== 'stretch' || !s || s.done) return null; s.taps++; let best = null, bd = STRETCH.GOOD; for (const b of s.beats) { const d = Math.abs(b.t - this.pt); if (!b.hit && d <= bd) { bd = d; best = b; } }
    if (!best) { s.combo = 0; this.sim.emit('sung', { q: 'miss' }); return 'miss'; }
    best.hit = bd <= STRETCH.GREAT ? 'great' : 'good'; s.hits++; s.combo++; if (best.hit === 'great') s.great++; this.cheer = Math.min(1, this.cheer + 0.12);
    for (const w of this.sim.workers) w.cheer = Math.max(w.cheer || 0, 0.32); this.sim.emit('sung', { q: best.hit, note: best.note, combo: s.combo, word: best.word }); return best.hit;
  }
  /** The last note: how it went, a tip if you sang, and the Clovers come to bat. */
  _endStretch() {
    const s = this.stretch; if (!s || s.done) return; s.done = true; const n = s.beats.length, k = (s.hits + s.great) / (2 * n);
    s.tip = s.hits ? Math.max(1, Math.round(k * STRETCH.TIP)) : 0; this.cheer = Math.max(this.cheer, 0.5 + k / 2);
    this.say(!s.hits ? 'The whole park sang.' : s.hits === n ? (s.great === n ? 'Note perfect! They heard it downtown.' : 'Every word! What a stretch.') : k > 0.6 ? 'What a sing-along.' : 'The whole park sang along.', 2.6);
    this._crewOff(); this.sim.emit('stretch', { on: false, hits: s.hits, great: s.great, of: n, tip: s.tip });
  }
  _crewOff() { for (const w of this.sim.workers) { if (w.equip === 'mat' && w.rush) { w.path = this.sim._pathTo(w, w.home); w.pi = 0; w.equip = null; } w.rush = 0; } }

  say(text, secs = 2.6) { this.caption = text; this.captionT = secs; this.sim.emit('caption', { text }); }
  at(t, fn) { this.queue.push({ t: this.pt + t, fn }); this.queue.sort((a, b) => a.t - b.t); }
  actor(team, role, from, to, speed = 46) { const a = { team, role, x: from[0], y: from[1], px: from[0], py: from[1], to: to.slice(), speed, face: to[0] >= from[0] ? 1 : -1, pose: 'stand', moving: false, step: 0, id: team + role }; this.actors.push(a); return a; }
  send(a, to, speed) { a.to = to.slice(); if (speed) a.speed = speed; }
  throwBall(from, to, dur, arc) { this.ball = { from: from.slice(), to: to.slice(), t: 0, dur, arc, x: from[0], y: from[1], z: 3 }; }
  /** A fielder: whichever team is in the field now. */
  who(role) { const t = this.bat === 'home' ? 'away' : 'home'; return this.actors.find((a) => a.role === role && a.team === t); }

  step(dt) {
    this.t += dt; this.pt += dt; const sim = this.sim;
    if (this.captionT > 0 && (this.captionT -= dt) <= 0) this.caption = '';
    this.crowd += (this.crowdTarget - this.crowd) * Math.min(1, dt * 0.7); this.cheer = Math.max(0, this.cheer - dt * 0.5);
    for (const a of this.actors) { a.px = a.x; a.py = a.y; const d = Math.hypot(a.to[0] - a.x, a.to[1] - a.y); a.moving = d > 0.5;
      if (a.moving) { const g = Math.min(d, a.speed * dt); a.x += (a.to[0] - a.x) / d * g; a.y += (a.to[1] - a.y) / d * g; a.step += g; if (Math.abs(a.to[0] - a.x) > 1) a.face = a.to[0] > a.x ? 1 : -1; } }
    if (this.ball) { const b = this.ball; b.t += dt; const k = Math.min(1, b.t / b.dur); b.x = b.from[0] + (b.to[0] - b.from[0]) * k; b.y = b.from[1] + (b.to[1] - b.from[1]) * k; b.z = 3 + Math.sin(k * Math.PI) * b.arc; if (k >= 1 && !b.hold) this.ball = null; }
    while (this.queue.length && this.queue[0].t <= this.pt) this.queue.shift().fn();

    switch (this.phase) {
      case 'clearing': {
        const clear = sim.workers.every((w) => w.state === 'IDLE' && !w.path) && !sim.drive;
        if (this.pt > 0.8 && (clear || this.pt > 14)) { this.go('dusk'); sim.light = this.daylight ? 'afternoon' : 'golden'; this.crowdTarget = 0.5; this.say(this.part === 2 ? 'Gates open for game two.' : 'Gates are open.', 3); }
        break; }
      case 'dusk': if (this.pt > 4.5 && this.daylight) { this.go('lights'); this.board.on = true; this.cheer = 1; this.crowdTarget = 0.9; this.crowd = Math.max(this.crowd, 0.62); this.say('Play ball at Cloverfield Park.', 3.2); sim.emit('organ', {}); }
        else if (this.pt > 4.5) { this.go('lights'); sim.light = 'night'; for (let i = 0; i < 4; i++) this.at(0.3 + i * 0.55, () => { this.lights = (i + 1) / 4; sim.emit('tower', { i }); if (i === 3) { this.board.on = true; this.cheer = 1; this.crowdTarget = 0.9; this.crowd = Math.max(this.crowd, 0.62); this.say('Lights on at Cloverfield Park.', 3.2); sim.emit('organ', {}); } }); } break;
      case 'lights': if (this.pt > 5.4) { this.go('blimp'); sim.emit('blimp', { stars: this.stars, look: this.look }); } break;
      case 'blimp': this.blimp = Math.min(1, this.pt / 0.6); if (this.pt > 2.2 && !this.oohed) { this.oohed = true; this.cheer = Math.min(1, 0.35 + this.stars * 0.22 + (this.stripes === 'true' ? 0.2 : this.stripes === 'wobbly' ? -0.25 : 0)); sim.emit('ooh', { stars: this.stars, stripes: this.stripes }); } if (this.pt > 6.2) { this.blimp = 0; this.go('players'); this.takeField(); } break;
      case 'players': if (this.pt > 5.2) { this.go('plays'); this.nextPlay(); } break;
      case 'plays': break;
      case 'stretch': if (this.pt > this.stretch.end) this._endStretch(); if (this.pt > this.stretch.end + 2.4) { this.go('plays'); this.nextPlay(); } break;
      case 'final': if (this.pt > 3.4) { if (this.fireworks) { this.go('fireworks'); this.say('Fireworks!', 3); } else this.finish(); } break;
      case 'fireworks': if ((this.sparkT = (this.sparkT || 0) - dt) <= 0) { this.sparkT = 0.35 + this.rng() * 0.5; this.sparks++; sim.emit('firework', { x: (this.rng() - 0.5) * 300, y: 300 + this.rng() * 140, z: 110 + this.rng() * 90, hue: Math.floor(this.rng() * 5) }); this.cheer = Math.max(this.cheer, 0.4); } if (this.pt > 7) this.finish(); break;
    }
  }
  go(phase) { this.phase = phase; this.pt = 0; this.queue.length = 0; }

  // the Clovers take the field they prepared; the visitors bat first
  takeField() {
    Object.entries(FIELDERS).forEach(([role, p], i) => { const a = this.actor('home', role, [DUGOUT.home[0] + i * 2, DUGOUT.home[1] + (i % 3) * 3], DUGOUT.home); this.at(0.2 + i * 0.12, () => this.send(a, p, 52)); });
    this.say('Here come the Clovers.', 3);
  }

  /** The seventh: the Clovers jog in, the visitors take the field, and the home side comes to bat. */
  comeToBat() {
    this.clearBases(); for (const a of this.actors.filter((x) => x.team === 'home')) this.send(a, DUGOUT.home, 64);
    this.bat = 'home'; this.board.inning = 7; this.say('The Clovers come to bat.', 3.4); this.sim.emit('organ', {});
    Object.entries(FIELDERS).forEach(([role, p], i) => { const a = this.actor('away', role, [DUGOUT.away[0] - i * 2, DUGOUT.away[1] + (i % 3) * 3], DUGOUT.away); this.at(0.4 + i * 0.12, () => this.send(a, p, 60)); });
  }
  batter() { const b = this.actor(this.bat, 'BAT', DUGOUT[this.bat], [-7, 0.5], 40); b.face = 1; this.sim.emit('walkup', {}); return b; }
  retire(a) { this.send(a, DUGOUT[a.team], 36); this.at(5, () => { this.actors = this.actors.filter((x) => x !== a); }); }
  /** Runs on the board for the side at bat: a groan for the visitors', the crowd on its feet for the Clovers'. */
  score(n) { if (n <= 0) return; if (this.bat === 'home') { this.board.home += n; this.cheer = 1; this.sim.emit('score', { n }); } else { this.board.away += n; this.cheer = 0.15; this.sim.emit('groan', { n }); } }
  /** Everyone on base moves up `adv` bases and the batter `bat` bases (0: out). Returns the runs that scored. */
  advance(adv, bat, bases) {
    let runs = 0; const all = this.runners.map((r) => ({ ...r, go: adv })).concat(bat && bases ? [{ a: bat, base: 0, go: bases }] : []), keep = [];
    for (const r of all) { const dest = r.base + r.go, a = r.a; let delay = 0;
      for (let b = r.base + 1; b <= Math.min(4, dest); b++) { const to = BASES[b % 4]; this.at(delay, () => this.send(a, to, 44)); delay += 90 / 44; }
      if (dest >= 4) { runs++; this.at(delay + 0.3, () => this.retire(a)); } else { r.base = dest; keep.push({ a, base: dest }); } }
    this.runners = keep; return runs;
  }
  clearBases() { for (const r of this.runners) this.retire(r.a); this.runners = []; }

  nextPlay() {
    this.clearBases();
    if (this.playI >= this.plays.length) { this.go('final'); this.board.home = this.final.home; this.board.away = this.final.away; this.board.inning = 9;
      this.say(this.final.home > this.final.away ? `Clovers win, ${this.final.home}–${this.final.away}.` : `The ${this.opp.short} take it, ${this.final.away}–${this.final.home}.`, 3.4); this.cheer = 1; this.sim.emit('final', { win: this.final.home > this.final.away }); return; }
    if (this.playI === this.homeFrom && this.bat === 'away' && this.part !== 1 && !this.stretched) { this.startStretch(); return; }
    if (this.playI === this.homeFrom && this.bat === 'away') { this.comeToBat(); this.at(5.6, () => this.nextPlay()); return; }
    const i = this.playI++, play = playOf(this.plays[i]); this.pt = 0;
    this.board.inning = i >= this.homeFrom ? 7 + (i - this.homeFrom) : Math.min(6, 1 + Math.round(i * 5 / Math.max(1, this.homeFrom - 1)));
    // the Clovers' half: runs come in off screen, said in a line, before the visitors bat again
    const add = this.homeAt[i], them = this.awayAt[i], o0 = add || them ? 2.4 : 0, inn = ORD[Math.max(1, this.board.inning - 1)], N = (n) => NUM[n] || String(n);
    if (them) { this.board.away += them; this.sim.emit('groan', { n: them }); }
    if (add) { this.board.home += add; this.cheer = 1; this.sim.emit('score', { n: add }); }
    if (add || them) this.say([add ? `Clovers ${add > 1 ? `plate ${N(add)}` : 'score one'}` : '', them ? `the ${this.opp.short} ${add ? 'get' : 'push across'} ${N(them)}` : ''].filter(Boolean).join(', ').replace(/^t/, 'T') + ` in the ${inn}.`, 2.4);
    this.at(o0, () => this.play(play));
  }

  /** One at-bat, shown from the play book: who is on, the pitch, what the field does with the ball, and the caption. */
  play(p) {
    const s = this.show, set = p.set ? p.set(s) : '', o = set ? 1.3 : 0, F = (r) => this.who(r), home = (a, r) => this.at(1.2, () => this.send(a, FIELDERS[r], 30));
    const end = (t) => this.at(t, () => { this.pt = 0; this.queue.length = 0; this.nextPlay(); });
    if (set) this.say(set, 2.4);
    this.runners = p.on.map((b) => { const a = this.actor(this.bat, 'R' + b, DUGOUT[this.bat], BASES[b], 60); return { a, base: b }; });
    this.pt = 0; const bat = this.batter(), P = F('P'); let t = o + 1.9;
    const pitch = (at) => { this.at(at, () => { if (P) P.pose = 'throw'; this.throwBall(MOUND, [0, 1], 0.5, 1.5); this.sim.emit('pitch', {}); }); this.at(at + 0.45, () => { bat.pose = 'swing'; if (P) P.pose = 'stand'; }); };
    const hit = (at, to, dur, arc) => this.at(at, () => { this.throwBall([0, 1], to, dur, arc); this.sim.emit('crack', {}); });
    const good = (at) => this.at(at, () => { this.cheer = 0.8; this.sim.emit('clap', {}); });
    if (p.pre === 'drop') {   // a pop foul nobody can find in the long grass, then the next pitch
      pitch(t); hit(t + 0.52, p.dropAt, 2.1, 60); this.at(t + 0.6, () => { bat.pose = 'stand'; this.send(F('3B'), p.dropAt, 46); this.say(p.say(s), 4.4); }); this.at(t + 3.2, () => this.send(F('3B'), FIELDERS['3B'], 30)); t += 3.4; }
    if (p.anim !== 'wild') pitch(t); const c = t + 0.52;
    switch (p.anim) {
      case 'k': this.at(c + 0.1, () => { this.sim.emit('whiff', {}); if (!p.pre) this.say(p.say(s), 3.2); }); good(c + 0.4); this.at(c + 1.2, () => { bat.pose = 'stand'; this.retire(bat); }); end(c + 3); break;
      case 'linefoul': hit(c, [-134, 116], 1.2, 8); this.at(c + 0.1, () => { bat.pose = 'stand'; this.say(p.say(s), 4.2); this.send(F('3B'), [-96, 90], 40); }); home(F('3B'), '3B');
        pitch(c + 2); this.at(c + 2.6, () => this.sim.emit('whiff', {})); good(c + 2.9); this.at(c + 3.4, () => this.retire(bat)); end(c + 5.2); break;
      case 'wild': this.at(t, () => { if (P) P.pose = 'throw'; this.sim.emit('pitch', {}); }); this.at(c - 0.4, () => { if (P) P.pose = 'stand'; this.throwBall(MOUND, [10, -30], 0.9, 2); this.say(p.say(s), 3.6); this.send(F('C'), [10, -30], 40); });
        this.at(c, () => { bat.pose = 'stand'; this.score(this.advance(1, null, 0)); }); this.at(c + 2.6, () => this.send(F('C'), FIELDERS.C, 30)); this.at(c + 2.4, () => this.retire(bat)); end(c + 4.6); break;
      case 'bunt': { const spot = [8, 22]; hit(c, spot, 1.1, 0.6);   // a squeeze: the bunt dies on the dirt, the runner comes home
        this.at(c + 0.1, () => { bat.pose = 'stand'; this.say(p.say(s), 4); this.send(bat, FIRST, 40); if (P) this.send(P, spot, 40); this.score(this.advance(1, null, 0)); });
        this.at(c + 1.25, () => this.throwBall(spot, FIELDERS['1B'], 0.6, 5)); this.at(c + 1.9, () => { this.retire(bat); if (P) home(P, 'P'); }); end(c + 4.4); break; }
      case 'hr': { const land = [-196, 342]; let n = 0; hit(c, land, 2.6, 130);   // over the wall, and a trot around the bases
        this.at(c + 0.1, () => { bat.pose = 'stand'; this.say(p.say(s), 5); this.send(F('LF'), [-170, 296], 56); n = this.advance(4, bat, 4); });
        this.at(c + 2.6, () => { this.score(n); this.sim.emit('organ', {}); }); this.at(c + 3.4, () => home(F('LF'), 'LF')); end(c + 9.4); break; }
      case 'fly': hit(c, p.spot, 2.3, 70); this.at(c + 0.1, () => { bat.pose = 'stand'; this.send(F(p.fielder), p.spot, 44); this.send(bat, FIRST, 40); this.say(p.say(s), 3.6); });
        this.at(c + 2.4, () => { this.sim.emit('clap', {}); this.cheer = 0.7; this.retire(bat); home(F(p.fielder), p.fielder); }); end(c + 4.5); break;
      case 'ground': { const at = FIELDERS[p.fielder]; hit(c, at, 0.85, 1.5); this.at(c + 0.1, () => { bat.pose = 'stand'; this.send(bat, FIRST, 40); this.say(p.say(s), 3.4); });
        this.at(c + 1, () => this.throwBall(at, FIELDERS['1B'], 0.7, 7)); this.at(c + 1.8, () => { this.sim.emit('clap', {}); this.cheer = 0.6; this.retire(bat); }); end(c + 3.8); break; }
      case 'dp': { const ss = FIELDERS.SS, r = this.runners[0]; hit(c, ss, 0.8, 1.5); this.at(c + 0.1, () => { bat.pose = 'stand'; this.send(bat, FIRST, 40); if (r) this.send(r.a, SECOND, 40); this.send(F('2B'), SECOND, 40); this.say(p.say(s), 3.8); });
        this.at(c + 0.95, () => this.throwBall(ss, SECOND, 0.45, 4)); this.at(c + 1.45, () => { this.throwBall(SECOND, FIELDERS['1B'], 0.55, 5); if (r) this.retire(r.a); this.runners = []; });
        this.at(c + 2.05, () => { this.sim.emit('clap', {}); this.cheer = 1; this.retire(bat); home(F('2B'), '2B'); }); end(c + 4.4); break; }
      default: { // a hit: the ball to its spot (a bad hop kicks off the dirt first), the fielder after it, everyone moves up
        const F1 = F(p.fielder); if (p.hop) { hit(c, [-24, 120], 0.45, 2); this.at(c + 0.45, () => this.throwBall([-24, 120], p.spot, 1.1, 9)); } else hit(c, p.spot, 1.5, 20);
        this.at(c + 0.1, () => { bat.pose = 'stand'; if (F1) this.send(F1, p.spot, 50); if (!p.pre) this.say(p.say(s), 4); this.score(this.advance(p.adv, bat, p.bases)); });
        this.at(c + 2.4, () => { this.throwBall(p.spot, FIELDERS.SS, 0.9, 10); if (F1) home(F1, p.fielder); }); end(c + 5.2); }
    }
  }

  /** The day summary: what the gate pays, a bonus for how good the field looked, tonight's card, the league. */
  finish() {
    if (this.done) return; if (this.stretch && !this.stretch.done) this._endStretch(); this.done = true; const sim = this.sim, card = this.card;
    // a doubleheader's first game: the exhibition's gate is paid, the score kept for the summary, then back to work
    if (this.part === 1) { const pay = sim.gatePay(); sim.bucks += pay; this.phase = 'over'; this.caption = ''; sim.betweenGames({ home: this.final.home, away: this.final.away, win: this.final.home > this.final.away, end: sim.gate + DAY.FIRST_GAME, field: this.field, paid: pay }); return; }
    this.board.on = true; this.board.home = this.final.home; this.board.away = this.final.away; this.lights = 1; this.crowd = this.crowdTarget = 0.9; sim.light = 'night';
    const parched = card.event === 'heat' && sim.watered < 1, cf = parched ? this.field * 0.85 : this.field;
    let craft = Math.round(Math.max(0, (cf - PAY.craftFrom) / (1 - PAY.craftFrom)) * PAY.craft / 5) * 5; const win = this.final.home > this.final.away, post = card.post ? sim.post : null;
    // a postseason game counts for the series, not the season's record (the all-time record counts everything)
    if (win) sim.record.w++; else sim.record.l++; if (post) { if (win) post.w++; else post.l++; } else if (win) sim.season.w++; else sim.season.l++;
    const dh = sim.dh, rows = [{ label: sim.tips || (sim.spots || []).some((s) => s.got) ? 'Jobs, tips and finds' : 'Jobs done today', v: sim.earned }];
    if (dh) rows.push({ label: `Exhibition gate · ${dh.win ? 'won' : 'lost'} ${Math.max(dh.home, dh.away)}–${Math.min(dh.home, dh.away)} vs ${card.guest.short}`, v: dh.paid });
    // the gate grows with the park's seats; a postseason night is a full house, twice the gate
    const fans = sim.fans(), gate = sim.gatePay() * (post ? 2 : 1); rows.push({ label: `${post ? 'Postseason gate · a full house' : dh ? 'Gate, game two' : 'Gate'} · ${num(fans)} in the stands`, v: gate });
    if (sim.earlyMin && sim.earlyPay()) rows.push({ label: `Gates open early · ${sim.earlyMin >= 60 ? Math.floor(sim.earlyMin / 60) + ' h ' : ''}${Math.round(sim.earlyMin % 60) ? Math.round(sim.earlyMin % 60) + ' min' : ''}`.trim(), v: sim.earlyPay() });
    // your stripes are part of the craft: true lines add to it, wobbly ones take some away
    const stripes = this.hand.bonus ? `, your stripes ${Math.round(this.hand.trueness * 100)}% true` : ''; craft = Math.max(0, craft + this.hand.bonus);
    if (card.event === 'scout' && this.met) { craft *= 2; rows.push({ label: `Craftsmanship × 2 · the scout noticed${stripes}`, v: craft }); } else rows.push({ label: `Craftsmanship · field ${Math.round(this.field * 100)}%${parched ? ', browned in the heat' : ''}${stripes}`, v: craft });
    if (card.event && card.event !== 'scout') rows.push({ label: this.met ? cardLabel(card) : `${cardLabel(card)} · missed`, v: this.met ? card.bonus : 0 });
    rows.push({ label: `From the blimp · ${'★'.repeat(this.stars)}${'☆'.repeat(3 - this.stars)}`, v: BLIMP[this.stars] });
    if (this.stretch && this.stretch.tip) rows.push({ label: `Seventh-inning stretch · ${this.stretch.hits} of ${this.stretch.beats.length} words`, v: this.stretch.tip });
    const charm = sim.charm(); if (charm) rows.push({ label: 'Park charm', v: charm });
    const total = rows.reduce((n, r) => n + r.v, 0), paid = total - sim.earned - (dh ? dh.paid : 0); sim.bucks += paid;
    const seasonOver = card.game === SEASON_GAMES && !post, table = sim.standingsAfter(), place = table.findIndex((t) => t.us) + 1, pennant = seasonOver && place === 1;
    if (pennant) sim.banners.push(card.season);
    // a top-two finish: a best-of-three home series against the other club in the top two
    if (seasonOver && place <= LEAGUE.TOP) { const o = table.find((t, i) => !t.us && i < LEAGUE.TOP); sim.post = { season: card.season, g: 0, w: 0, l: 0, opp: o.team, over: false }; }
    if (post && (post.w >= LEAGUE.WINS || post.l >= LEAGUE.WINS)) { post.over = true; if (post.w >= LEAGUE.WINS) sim.titles.push(card.season); }
    sim.summary = { day: sim.day, season: card.season, game: card.game, opp: card.opp, home: this.final.home, away: this.final.away, win, field: this.field, rows, total, bucks: sim.bucks, record: { ...sim.season }, place, table: table.slice(0, 6), seasonOver, pennant, post: sim.post ? { ...sim.post } : null, next: sim.nextCard(), stars: this.stars, look: this.look, by: sim.mowedDesign ? sim.mowedDesign.by : sim.outfieldBy, designed: !!sim.mowedDesign, name: sim.mowedDesign ? sim.mowedDesign.name : null, code: sim.mowedDesign ? sim.mowedDesign.code : null, frame: sim.frame, story: this.story, plays: this.plays.slice() };
    sim.lastNight = this.night; sim.mode = 'summary'; this.phase = 'over'; this.caption = ''; sim.emit('summary', sim.summary);
  }
  skip() { this.finish(); }
}
