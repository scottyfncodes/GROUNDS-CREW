// GROUNDS CREW — boot, the fixed-step loop, saving, and the small API the page and the tests drive.
import { FEEL } from './config.js';
import { clockText } from './season.js';
import { areaAt, dist, GW, GH, NAV } from './geometry.js';
import { Surface, gx, gy } from './surface.js';
import { Sim, ST, JOBS, EQUIP_NAME, localDate } from './sim.js';
import { walkable, BENCHES } from './me.js';
import { TOOLS } from './hand.js';
import { newSeed } from './rng.js';
import { Stage } from './view/stage.js';
import { Sound } from './audio.js';
import { UI } from './ui.js';
import { Input } from './input.js';
import { wrap } from './drive.js';
import { loadSave, writeSave, clearSave, loadSettings, writeSettings, migrate, encodeCode, decodeCode, loadDaily, recordDaily } from './save.js';

const errorBox = document.getElementById('error');
const fail = (msg) => { errorBox.textContent = `Something went wrong: ${msg}. Reloading usually fixes it.`; errorBox.hidden = false; };
addEventListener('error', (e) => fail(e.message || 'unknown error'));
addEventListener('unhandledrejection', (e) => fail((e.reason && e.reason.message) || 'unknown error'));

function boot() {
  const canvas = document.getElementById('game');
  const surface = new Surface((w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; });
  const game = { settings: loadSettings(), speed: 1, paused: false, saveT: 0 };
  const sim = game.sim = new Sim(surface, (type, data) => { game.renderer && game.renderer.on(type, data); game.sound.on(type, data); if (navigator.vibrate) try { if (type === 'stripe' && data.hand) navigator.vibrate(data.first ? [14, 60, 22] : data.q >= 0.75 ? 10 : 6); else if (type === 'bump') navigator.vibrate(18); else if (type === 'find') navigator.vibrate(data.set ? [20, 50, 20, 50, 40] : [12, 40, 16]); else if (type === 'sung' && data.q !== 'miss') navigator.vibrate(data.q === 'great' ? 12 : 7); else if (type === 'jobdone' || (type === 'stripe' && data.first) || type === 'buy') navigator.vibrate(12); } catch { /* not supported */ } if (type === 'jobdone' || type === 'buy' || type === 'newday' || type === 'summary' || (type === 'find' && !sim.drive)) game.saveSoon();   // picked up on the move, a find waits for the next autosave: packing the field would hitch the drive
    if (type === 'find') game.ui.found(data); else if (type === 'toolstart') { game.speed = 1; game.paused = false; } else if (type === 'stretch') game.ui.stretch(data);
    if (type === 'nofetch') game.ui.toast(data.reason); else if (type === 'queue') game.ui.toast(data.key === 'mow:outfield' ? 'Putting this away first, then the mower.' : `Mower first, then the ${EQUIP_NAME[JOBS[data.key].equip]}.`);
    else if (type === 'drivestart' && game.splitWith) { const w = game.splitWith; game.splitWith = null; const res = sim.assign(w, 'mow:outfield', data.guide); if (!res.ok) game.ui.toast(res.reason); game.saveSoon(); }
    if (type === 'drivestart' || type === 'toolstart' || type === 'gates') { game.ui.showMap(false); game.goal = null; }
    if (type === 'gates' && data && data.auto) { r.reset(); game.ui.toast(`${clockText(sim.gate, true)}. The gates are open.`); }
    else if (type === 'gates' && data && data.early >= 30 && sim.earlyPay()) game.ui.toast(`Opened early on a ready field: +${sim.earlyPay()}`);
    else if (type === 'between') { r.reset(); game.ui.toast(`${data.win ? 'Won' : 'Lost'} the exhibition. ${clockText(sim.gate, true)} for game two.`); }
    else if (type === 'split') game.ui.toast(`${data.pattern === 'checker' ? 'Checkerboard' : 'Diamonds'} done: you one way, ${data.worker ? data.worker.name : 'the crew'} the other.`);
    else if (type === 'daily') { game.dailyResult = recordDaily(sim.daily.date, data); game.ui.open('daily'); }
    else if (type === 'photo') game.ui.toast(data.ok ? 'Team photo: the outfield looks a picture.' : 'Team photo at 2. The outfield was not ready.'); });
  game.sound = new Sound(game.settings);
  const saved = loadSave(); let restored = false;
  // the daily blimp (?daily): today's fresh outfield, nothing from the park but its drawing table, and the park's save untouched
  const daily = new URLSearchParams(location.search).has('daily'); game.daily = daily;
  if (daily) sim.startDaily(localDate(), saved.data && saved.data.upgrades, saved.data && Array.isArray(saved.data.gallery) ? saved.data.gallery : [], saved.data && saved.data.frame);
  else if (saved.data) { try { sim.fromSave(saved.data); restored = true; } catch (err) { saved.error = err; clearSave(); } }
  if (!restored && !daily) { sim.reseed(newSeed()); surface.initWorn(sim.seed); sim.refresh(); }   // a saved park keeps its own seed
  let r; try { r = game.renderer = new Stage(canvas, document.getElementById('hud'), sim, surface); } catch (err) { throw new Error(`this browser could not start 3D graphics (${err.message})`); }
  r.auto = game.settings.director !== false; r.camera.yaw = sim.me.h;
  game.dailyRecord = loadDaily();   // the title says whether today's blimp is done
  const ui = game.ui = new UI(game);

  const insets = () => { const land = innerWidth > innerHeight, sat = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sat')) || 0, rect = (sel) => { const el = document.querySelector(sel); return el && !el.hidden ? el.getBoundingClientRect() : null; };
    if (sim.mode === 'summary') { const b = rect('#summary'); if (b && !(land && innerHeight < 520)) return { top: 54 + sat, bottom: innerHeight - b.top + 10 }; }
    const cover = game.ui ? game.ui.cover() : 0; 
    // on a wide screen a sheet takes the right-hand side; on a phone on its side, the buttons do
    const short = land && innerHeight < 520, sheet = land && game.ui && game.ui.kind ? rect('#sheet') : null, right = sheet ? innerWidth - sheet.left : short && sim.mode === 'day' && !r.map ? innerWidth * 0.26 : 0;
    return { top: 54 + sat, right, bottom: cover ? cover + 8 : short ? 20 : land && sim.mode === 'day' && !r.map ? 150 : 78 }; };
  const layout = () => { r.resize(); r.frame(insets()); };
  game.reframe = () => r.frame(insets());
  addEventListener('resize', layout); addEventListener('orientationchange', () => setTimeout(layout, 120)); if (window.visualViewport) visualViewport.addEventListener('resize', layout);

  game.start = () => { if (sim.mode !== 'title') return; sim.start(); document.body.dataset.mode = 'day'; if (sim.tutorial === 0 && !sim.daily) sim.me.reset([-204, 87], 3.08);   // the very first morning you are already looking at the mower
    r.behind(sim.me.h); r.frame(insets());   // a day starts at the shed door, the mower just across the yard
    if (sim.day > 1 && !sim.daily) ui.showCard(); };
  game.setSpeed = (n) => { game.speed = n; game.paused = false; };
  game.cycleSpeed = () => { game.speed = game.speed === 1 ? 2 : game.speed === 2 ? 4 : 1; game.paused = false; };
  game.togglePause = () => { if (sim.mode === 'title' || sim.mode === 'summary') return; game.paused = !game.paused; };
  game.setVolume = (v) => { game.settings.volume = v; game.sound.applyVolume(); writeSettings(game.settings); };
  game.setDirector = (on) => { game.settings.director = on; r.auto = on; writeSettings(game.settings); };
  game.setMuted = (m) => { game.settings.muted = m; game.sound.applyVolume(); writeSettings(game.settings); };
  game.save = () => { if ((sim.mode === 'title' && !restored) || game.importing || daily) return; writeSave(sim.toSave()); game.saveT = 0; };
  /** Saved drawings belong to the park: from the daily blimp they are written into the park's save, and nothing else is. */
  game.saveGallery = () => { if (!daily) { game.saveSoon(); return; } const s = loadSave(); if (s.data) { s.data.gallery = sim.gallery; writeSave(s.data); } };
  game.leave = () => { location.href = location.pathname; };
  game.dailyAgain = () => { location.reload(); };
  game.saveSoon = () => { game.saveT = Math.max(game.saveT, 19.2); };
  game.openGates = () => { r.reset(); sim.openGates(); game.paused = false; };
  game.skipGame = () => { if (sim.gameday) sim.gameday.skip(); };
  game.nextDay = () => { sim.nextDay(); game.speed = 1; r.reset(); r.behind(sim.me.h); r.cast.walkers.length = 0; game.goal = null; game.save(); ui.showCard(); };
  game.resetProgress = () => { clearSave(); location.reload(); };
  /** A save code for this morning's park, and loading one: checked by loading it into a park of its own first. */
  game.exportCode = () => encodeCode(sim.codeState());
  game.importCode = async (text) => {
    const d = await decodeCode(text); if (!d) return { ok: false, reason: 'That doesn\'t look like a park code.' };
    try { const fresh = new Surface(null); fresh.initWorn(Math.floor(d.park.seed) || 1); const doc = migrate({ v: d.v, at: Date.now(), game: { ...d.park, field: fresh.serialize() } }); if (!doc) throw new Error('old');
      new Sim(new Surface(null)).fromSave(doc.game); game.importing = true; if (!writeSave(doc.game)) return { ok: false, reason: 'Could not save it on this device.' }; location.reload(); return { ok: true }; }
    catch { return { ok: false, reason: 'That code could not be read.' }; } };

  /**
   * A tap on the park. On the map it picks a part of the field. Standing in the park it means "that": pick it up, talk to
   * them, take that out, or just walk over there.
   */
  game.tap = (px, py) => {
    game.sound.unlock(); if (sim.mode !== 'day') return; if (r.map) { mapTap(px, py); return; } if (ui.kind) { ui.close(); return; } if (driving()) return;
    const hit = r.pick(px, py), at = r.toWorld(px, py); if (hit && hit.worker) { game.sound.click(); ui.openWorker(hit.worker); return; }
    if (hit && hit.dog) { petDog(); return; } const to = hit && hit.find ? [hit.find.x, hit.find.y] : at; if (!to || Math.hypot(to[0] - sim.me.x, to[1] - sim.me.y) > 280) return;
    if (!hit) for (const e of ['rider', 'rider2', 'rake', 'mat', 'push', 'chalker']) { const g = NAV.park[e]; if (sim.equip[e] || (e === 'rider2' && !sim.upgrades.mower) || Math.hypot(to[0] - g[0], to[1] - g[1]) > (e.startsWith('rider') ? 11 : 7)) continue; if (e.startsWith('rider')) game.drive(sim.patterns.outfield); else game.hand(TOOLS[e].key); return; }
    if (walkable(to[0], to[1], sim.upgrades)) { game.goal = to; sim.me.go(to, () => { game.goal = null; }, 3); }
  };
  const mapTap = (px, py) => {
    const p = r.toWorld(px, py); if (!p) { ui.close(); return; } if (sim.daily) { game.sound.click(); if (sim.daily.done) ui.open('daily'); else ui.act('draw'); return; }
    const found = [], add = (a) => { if (a && !found.includes(a)) found.push(a); }, rad = 16; add(areaAt(...p)); for (let a = 0; a < 8; a++) { const q = r.toWorld(px + Math.cos(a * 0.785) * rad, py + Math.sin(a * 0.785) * rad); if (q) add(areaAt(...q)); }
    const e = r.toWorld(px + rad, py), R = Math.ceil((e ? Math.hypot(e[0] - p[0], e[1] - p[1]) : 12) * 2), ci = gx(p[0]), cj = gy(p[1]); let chalk = false;
    for (let dj = -R; dj <= R && !chalk; dj += 2) for (let di = -R; di <= R; di += 2) { const i = ci + di, j = cj + dj; if (i >= 0 && j >= 0 && i < GW && j < GH && di * di + dj * dj <= R * R && surface.chalkM[j * GW + i]) { chalk = true; break; } }
    if (chalk) add('lines'); if (!found.length) { ui.close(); return; } game.sound.click(); const sel = ui.kind === 'worker' && sim.worker(ui.ctx.id).state === ST.IDLE ? ui.ctx.id : null; ui.openArea(found, sel);
  };
  const petDog = () => { r.on('pet'); game.sound.on('pet'); };
  /** The one thing the action button would do from where you stand, or null. */
  game.nearby = () => {
    if (sim.mode !== 'day' || ui.kind || r.map || r.follow || r.visit) return null; const d = sim.drive; if (d) return d.phase === 'drive' && !d.tool ? { kind: 'turn', label: 'Swing round' } : null;
    const list = sim.me.nearby(), dog = r.cast.dog; if (sim.gift('biscuit') && !sim.me.seat && sim.me.near(dog.x, dog.y, 13) && !(dog.petT > 0)) list.unshift({ kind: 'pet', label: 'Pet Biscuit' }); return (sim.tutorial === 0 && !sim.daily ? list.find((n) => n.kind === 'mower') : list[0]) || null;
  };
  /** Do it. */
  game.act = () => {
    const n = game.nearby(); if (!n) return false; game.sound.unlock(); if (n.why) { ui.toast(`${n.why}.`); return true; }
    if (n.kind === 'turn') sim.drive.turnRound(0); else if (n.kind === 'mower') game.drive(sim.patterns.outfield || 'classic'); else if (n.kind === 'tool') game.hand(n.key); else if (n.kind === 'pet') petDog();
    else if (n.kind === 'shed') { game.sound.click(); ui.open('shop'); } else if (n.kind === 'talk') { /* the two of you side by side, the sheet beside or below */ game.sound.click(); const w = sim.worker(n.id), a = Math.atan2(w.y - sim.me.y, w.x - sim.me.x); sim.me.h = a; r.camera.face(a - 0.85); ui.openWorker(n.id); } else if (n.kind === 'bench') sim.me.sit(BENCHES.find((b) => b.id === n.id)); else if (n.kind === 'stand') { const me = sim.me, h = me.h; me.reset([me.x + Math.cos(h) * 7, me.y + Math.sin(h) * 7], h); }
    return true;
  };
  /** One tap of the seventh-inning sing-along. */
  game.sing = () => { if (!sim.gameday || sim.gameday.phase !== 'stretch' || game.paused) return false; game.sound.unlock(); game.ui.sung(sim.gameday.sing()); return true; };
  addEventListener('pointerdown', (e) => { if (!(e.target.closest && e.target.closest('button, .sheet'))) game.sing(); });
  const driving = () => !!sim.drive && sim.drive.phase !== 'home' && sim.mode === 'day';
  const input = game.input = new Input(canvas, {
    mode: () => (sim.mode === 'gameday' ? 'look' : sim.mode !== 'day' ? 'off' : r.map ? 'map' : ui.kind ? 'off' : driving() ? 'drive' : 'foot'),
    look: (dx, dy) => { if (sim.mode === 'day' || sim.mode === 'gameday') r.camera.look(dx, dy); }, zoom: (f) => r.camera.zoomBy(f), tap: (x, y) => game.tap(x, y),
    moved: () => { if (r.map && !ui.kind) ui.showMap(false); r.follow = null; },
  });

  // ---- going out yourself --------------------------------------------------------------------------------------
  // from a sheet or a tap you walk over to the mower or the tool first, and take it out when you get there
  const fetched = (res) => { if (!res.ok) { ui.toast(res.reason); return false; } ui.close(); ui.showMap(false); r.follow = null; game.paused = false; game.sound.unlock(); return true; };
  game.drive = (guide) => fetched(sim.fetch('mow:outfield', guide));
  game.hand = (key) => fetched(sim.fetch(key));
  game.park = () => { if (sim.parkDrive()) game.saveSoon(); };
  /** The stick, put to use: up is away from you on foot; on the mower it is straight ahead. */
  const steerFrame = () => {
    const v = ui.kind || r.map ? null : input.move(); r.hud.stick = sim.mode === 'day' ? input.drawn : null; if (sim.mode !== 'day') return; if (v) { r.follow = null; game.goal = null; }
    const d = sim.drive, c = Math.cos(r.yaw), s = Math.sin(r.yaw), w = v && [c * v[1] + s * v[0], s * v[1] - c * v[0]];
    if (!d) { if (v || sim.me.input) sim.me.steer(w); return; } if (d.tool) { d.walk(w); return; } if (!v) { d.stick(0, 0); return; }
    // with the camera riding behind you, the mower's own nose is "up"; with it held still, the screen is
    d.stick(r.auto ? Math.atan2(-v[0], v[1]) : wrap(Math.atan2(w[1], w[0]) - d.h), Math.hypot(v[0], v[1]), !r.auto);
  };

  document.addEventListener('visibilitychange', () => { if (document.hidden) { game.save(); game.sound.suspend(true); } else { game.sound.suspend(false); last = performance.now(); } });
  addEventListener('pagehide', () => game.save());

  // ---- the loop: real time in, fixed simulation steps out -------------------------------------------------
  let last = performance.now(), acc = 0;
  const stepSim = (n) => { for (let i = 0; i < n; i++) sim.step(FEEL.SIM_DT); };
  function frame(now) {
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now;
    if ((driving() || (sim.gameday && sim.gameday.phase === 'stretch')) && game.speed !== 1) game.speed = 1;          // you are on the mower: the world runs at your speed
    steerFrame();
    const running = sim.mode !== 'title' && sim.mode !== 'summary' && !game.paused && !(sim.mode === 'day' && ui.holds()), simDt = running ? dt * (sim.me.input && !sim.drive ? 1 : game.speed) : 0;   // on your own feet it goes at your pace too
    acc += simDt; let n = Math.floor(acc / FEEL.SIM_DT); if (n > 14) { n = 14; acc = n * FEEL.SIM_DT; } acc -= n * FEEL.SIM_DT; stepSim(n);
    r.draw(running ? acc / FEEL.SIM_DT : 1, dt, simDt); ui.update(dt); game.sound.update(sim, dt, !running);
    if (sim.mode !== 'title' && (game.saveT += dt) > 20) game.save();
    requestAnimationFrame(frame);
  }

  // ---- state for tests, captures and PLAYCRAFT ---------------------------------------------------------------
  const test = {
    assign: (who, type, pattern) => { const key = Object.keys(JOBS).find((k) => k === type || k.startsWith(type + ':')); return sim.assign(who, key, pattern).ok; },
    advance: (secs) => { stepSim(Math.round(secs / FEEL.SIM_DT)); r.clearFx(); },
    advanceTo: (what) => { for (let i = 0; i < 9000; i++) { const j = sim.jobs['mow:outfield'], seg = j && j.segs[j.si]; if (what === 'before-first-stripe' && seg && j.worker.state === ST.WORKING && seg.work && dist(seg.a, seg.b) >= 140 && dist(seg.a, seg.b) - j.sd < 70) break; sim.step(FEEL.SIM_DT); } r.clearFx(); r.snap(); },
    finishAll: () => { sim.workers.forEach((w) => { if (w.job) sim.cancel(w.id); }); surface.finishAll(); sim.refresh(); },
    skipGame: () => game.skipGame(), give: (n) => { sim.bucks += n; }, game,
    /** Before the first morning: make this a park with a known seed (the screenshots use the tests' 1948). */
    reseed: (n) => { if (sim.mode !== 'title') return false; sim.reseed(n); surface.initWorn(n); sim.refresh(); return true; },
    /** Run the day clock forward to a time (minutes after midnight), the crew and the field moving with it. */
    clockTo: (m) => { while (sim.mode === 'day' && sim.clock < m) sim.step(FEEL.SIM_DT); r.clearFx(); },
    // drive: start (with a guide), hold a finger at a ground point, lift, park; follow() drives a list of ground points by itself
    drive: {
      start: (guide = 'classic') => { const res = sim.startDrive(guide); if (res.ok) { ui.close(); game.paused = false; } return res.ok; }, hand: (key) => { const res = sim.startHand(key); if (res.ok) ui.close(); return res.ok; }, steer: (x, y) => { if (sim.drive) sim.drive.steer(x == null ? null : [x, y]); }, park: () => game.park(),
      until: (fn, secs = 60) => { for (let i = 0; i < secs / FEEL.SIM_DT && !fn(); i++) sim.step(FEEL.SIM_DT); return !!fn(); },
      ready: () => test.drive.until(() => sim.drive && sim.drive.phase === 'drive', 30),
      /** Drive through ground points like a steady thumb resting 40 ft ahead along the line. */
      follow: (pts, secs = 600) => { const d = sim.drive; if (!d) return false; let k = 0; for (let i = 0; i < secs / FEEL.SIM_DT && k < pts.length; i++) { const p = pts[k], q = pts[k - 1] || [d.x, d.y], L = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1, ux = (p[0] - q[0]) / L, uy = (p[1] - q[1]) / L, t = (d.x - q[0]) * ux + (d.y - q[1]) * uy;
        if (Math.hypot(p[0] - d.x, p[1] - d.y) < 6 || t > L - 2) { k++; continue; } const a = Math.min(L, t + 40); d.steer([q[0] + ux * a, q[1] + uy * a]); sim.step(FEEL.SIM_DT); } d.steer(null); r.clearFx(); return k >= pts.length; },
    },
  };
  window.__game = {
    get state() { return sim.mode; }, get playing() { return sim.mode === 'day' || sim.mode === 'gameday'; }, get day() { return sim.day; }, get score() { return sim.bucks; }, get bucks() { return sim.bucks; }, get time() { return sim.time; }, get speed() { return game.paused ? 0 : game.speed; },
    get stats() { const c = sim.cond || sim.refresh(); return { grass: c.grass, dirt: c.dirt, lines: c.lines, field: c.field, stripes: sim.stripes, firstStripe: sim.firstStripe, jobsDone: sim.doneToday, areas: c.areas }; },
    get card() { const c = sim.card; return { season: c.season, game: c.game, opp: c.opp.id, event: c.event, pattern: c.pattern, met: sim.cardMet() }; },
    get gameday() { const g = sim.gameday; return g ? { phase: g.phase, lights: g.lights, crowd: g.crowd, home: g.board.home, away: g.board.away } : null; },
    get workers() { return sim.workers.map((w) => ({ id: w.id, state: w.state, x: w.x, y: w.y, equip: w.equip, job: w.job ? w.job.key : null })); },
    get drive() { const d = sim.drive; return d ? { phase: d.phase, x: d.x, y: d.y, heading: d.h, speed: d.v, blades: d.blades, guide: d.guide, stage: d.stage, stripes: sim.hand.list.length, last: sim.hand.last } : null; },
    get me() { const m = sim.me; return { x: m.x, y: m.y, heading: m.h, speed: m.v, seat: m.seat ? m.seat.id : null, near: game.nearby(), going: !!m.path }; },
    get hand() { return sim.handReport(); }, get finds() { return { found: Object.keys(sim.found), spots: sim.spots }; }, get groove() { return { v: sim.groove.v, level: sim.groove.level, tips: sim.tips }; },
    get stretch() { const s = sim.gameday && sim.gameday.phase === 'stretch' ? sim.gameday : null; return s ? { at: s.pt, beats: s.stretch.beats.map((b) => b.t), hits: s.stretch.hits } : null; }, get tutorial() { return sim.tutorial; },
    get clock() { return { minutes: sim.clock, text: clockText(sim.clock), gate: sim.gate, gateText: clockText(sim.gate, true), light: sim.light, between: !!sim.dh }; },
    get crew() { return sim.workers.map((w) => ({ id: w.id, status: sim.statusOf(w), progress: w.job ? sim.jobProgress(w.job) : 0 })); },
    test,
  };

  // identity: the approved palette drives the page chrome, the logo is shown in Settings
  fetch('assets/brand/palette.json').then((res) => (res.ok ? res.json() : null)).then((pal) => { if (!pal) return; const ok = (v) => /^#[0-9a-f]{6}$/i.test(v), root = document.documentElement.style;
    if (ok(pal.background)) { root.setProperty('--table', pal.background); const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = pal.background; } if (ok(pal.primary)) root.setProperty('--navy', pal.primary); if (ok(pal.accent)) root.setProperty('--brass', pal.accent); }).catch(() => {});
  fetch('assets/brand/logo.svg').then((res) => (res.ok ? res.text() : '')).then((svg) => { if (svg.includes('<svg') && !/<script|onload=|javascript:/i.test(svg)) game.logo = svg; }).catch(() => {});

  document.body.dataset.mode = 'title'; layout();
  // the daily blimp starts straight at the drawing table
  if (daily) { document.body.toggleAttribute('data-daily', true); game.start(); r.snap(); ui.act('draw'); }
  if (saved.error) ui.toast('Your saved park could not be read, so this is a fresh one.');
  const ready = () => { document.getElementById('title').dataset.ready = '1'; };
  (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(() => requestAnimationFrame(() => requestAnimationFrame(ready)));
  requestAnimationFrame(frame);
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
}

try { boot(); } catch (err) { fail(err.message); throw err; }
