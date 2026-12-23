// GROUNDS CREW — boot, the fixed-step loop, saving, and the small API the page and the tests drive.
import { FEEL } from './config.js';
import { clockText } from './season.js';
import { AREAS, areaAt, dist } from './geometry.js';
import { Surface, gx, gy } from './surface.js';
import { Sim, ST, JOBS, EQUIP_NAME, localDate } from './sim.js';
import { newSeed } from './rng.js';
import { Renderer } from './render.js';
import { Sound } from './audio.js';
import { UI } from './ui.js';
import { bindInput } from './input.js';
import { loadSave, writeSave, clearSave, loadSettings, writeSettings, migrate, encodeCode, decodeCode, loadDaily, recordDaily } from './save.js';

const errorBox = document.getElementById('error');
const fail = (msg) => { errorBox.textContent = `Something went wrong: ${msg}. Reloading usually fixes it.`; errorBox.hidden = false; };
addEventListener('error', (e) => fail(e.message || 'unknown error'));
addEventListener('unhandledrejection', (e) => fail((e.reason && e.reason.message) || 'unknown error'));

function boot() {
  const canvas = document.getElementById('game');
  const surface = new Surface((w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; });
  const game = { settings: loadSettings(), speed: 1, paused: false, saveT: 0 };
  const sim = game.sim = new Sim(surface, (type, data) => { game.renderer && game.renderer.on(type, data); game.sound.on(type, data); game.director && game.director(type, data); if (navigator.vibrate) try { if (type === 'stripe' && data.hand) navigator.vibrate(data.first ? [14, 60, 22] : data.q >= 0.75 ? 10 : 6); else if (type === 'bump') navigator.vibrate(18); else if (type === 'find') navigator.vibrate(data.set ? [20, 50, 20, 50, 40] : [12, 40, 16]); else if (type === 'sung' && data.q !== 'miss') navigator.vibrate(data.q === 'great' ? 12 : 7); else if (type === 'jobdone' || (type === 'stripe' && data.first) || type === 'buy') navigator.vibrate(12); } catch { /* not supported */ } if (type === 'jobdone' || type === 'buy' || type === 'newday' || type === 'summary' || (type === 'find' && !sim.drive)) game.saveSoon();   // picked up on the move, a find waits for the next autosave: packing the field would hitch the drive
    if (type === 'find') game.ui.found(data); else if (type === 'toolstart') { game.speed = 1; game.paused = false; } else if (type === 'stretch') game.ui.stretch(data);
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
  surface.flush(true);
  const r = game.renderer = new Renderer(canvas, sim, surface); r.director = game.settings.director !== false;
  game.dailyRecord = loadDaily();   // the title says whether today's blimp is done
  const ui = game.ui = new UI(game);

  const insets = () => { const land = innerWidth > innerHeight, sat = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sat')) || 0, rect = (sel) => { const el = document.querySelector(sel); return el && !el.hidden ? el.getBoundingClientRect() : null; };
    if (sim.mode === 'title') { const sign = rect('.sign'), foot = rect('.title-foot'); if (!sign || !foot) return { top: 120, bottom: 120 };
      if (land && innerHeight < 520) return { top: 64, bottom: 8 };                       // short landscape: sign and button sit beside the park
      // portrait lets the back of the slab tuck under the note, as the chosen frame does; wide screens keep the park clear of both
      return land ? { top: sign.bottom + 12, bottom: Math.max(40, innerHeight - foot.top - 70) } : { top: sign.bottom - 4, bottom: Math.max(60, innerHeight - foot.top - 64) }; }
    if (sim.mode === 'summary') { const b = rect('#summary'); if (b && !(land && innerHeight < 520)) return { top: 54 + sat, bottom: innerHeight - b.top + 10 }; }
    const cover = game.ui ? game.ui.cover() : 0; return { top: 54 + sat, bottom: cover ? cover + 8 : land && innerHeight < 520 ? 20 : 78 }; };
  const layout = () => { r.resize(); r.frame(insets()); };
  game.reframe = () => r.frame(insets());
  addEventListener('resize', layout); addEventListener('orientationchange', () => setTimeout(layout, 120)); if (window.visualViewport) visualViewport.addEventListener('resize', layout);

  game.start = () => { if (sim.mode !== 'title') return; sim.start(); document.body.dataset.mode = 'day'; r.userMoved = false; r.frame(insets());
    if (sim.day === 1 && sim.tutorial === 0 && !sim.daily) game.drive('classic');   // a brand-new park opens on the mower, already rolling out
    if (sim.day > 1 && !sim.daily) ui.showCard(); };
  game.setSpeed = (n) => { game.speed = n; game.paused = false; };
  game.cycleSpeed = () => { game.speed = game.speed === 1 ? 2 : game.speed === 2 ? 4 : 1; game.paused = false; };
  game.togglePause = () => { if (sim.mode === 'title' || sim.mode === 'summary') return; game.paused = !game.paused; };
  game.setVolume = (v) => { game.settings.volume = v; game.sound.applyVolume(); writeSettings(game.settings); };
  game.setDirector = (on) => { game.settings.director = on; r.director = on; r.userMoved = false; r.follow = null; if (!on) r.to = { ...r.home }; writeSettings(game.settings); };
  game.setSteer = (v) => { game.settings.steer = v === 'on' ? 'on' : 'under'; writeSettings(game.settings); };
  game.setMuted = (m) => { game.settings.muted = m; game.sound.applyVolume(); writeSettings(game.settings); };
  game.save = () => { if ((sim.mode === 'title' && !restored) || game.importing || daily) return; writeSave(sim.toSave()); game.saveT = 0; };
  /** Saved drawings belong to the park: from the daily blimp they are written into the park's save, and nothing else is. */
  game.saveGallery = () => { if (!daily) { game.saveSoon(); return; } const s = loadSave(); if (s.data) { s.data.gallery = sim.gallery; writeSave(s.data); } };
  game.leave = () => { location.href = location.pathname; };
  game.dailyAgain = () => { location.reload(); };
  game.saveSoon = () => { game.saveT = Math.max(game.saveT, 19.2); };
  game.openGates = () => { r.reset(); sim.openGates(); game.paused = false; };
  game.skipGame = () => { if (sim.gameday) sim.gameday.skip(); };
  game.nextDay = () => { sim.nextDay(); game.speed = 1; r.reset(); r.walkers.length = 0; game.save(); ui.showCard(); };
  game.resetProgress = () => { clearSave(); location.reload(); };
  /** A save code for this morning's park, and loading one: checked by loading it into a park of its own first. */
  game.exportCode = () => encodeCode(sim.codeState());
  game.importCode = async (text) => {
    const d = await decodeCode(text); if (!d) return { ok: false, reason: 'That doesn\'t look like a park code.' };
    try { const fresh = new Surface(null); fresh.initWorn(Math.floor(d.park.seed) || 1); const doc = migrate({ v: d.v, at: Date.now(), game: { ...d.park, field: fresh.serialize() } }); if (!doc) throw new Error('old');
      new Sim(new Surface(null)).fromSave(doc.game); game.importing = true; if (!writeSave(doc.game)) return { ok: false, reason: 'Could not save it on this device.' }; location.reload(); return { ok: true }; }
    catch { return { ok: false, reason: 'That code could not be read.' }; } };

  /** A tap on the world: a groundskeeper first, then whatever part of the field is under the finger. */
  game.tap = (px, py) => {
    game.sound.unlock(); if (sim.mode !== 'day' || driving()) return;
    { const f = r.findAt(px, py); if (f && sim.collect(f)) return; if (r.dogAt(px, py)) { r.on('pet'); game.sound.on('pet'); return; } }
    if (sim.daily) { game.sound.click(); if (sim.daily.done) ui.open('daily'); else if (!sim.jobs['mow:outfield']) ui.act('draw'); else { const j = sim.jobs['mow:outfield']; ui.openWorker(j.worker.id); } return; }
    let best = null, bd = 30; for (const w of sim.workers) { const b = r.workerBox(w), dx = Math.max(b.x0 - px, 0, px - b.x1), dy = Math.max(b.y0 - py, 0, py - b.y1), d = Math.hypot(dx, dy); if (d < 14 && d < bd) { bd = d; best = w; } }
    if (best) { game.sound.click(); ui.openWorker(best.id); return; }
    const found = [], add = (a) => { if (a && !found.includes(a)) found.push(a); }, rad = 16, [x0, y0] = r.toWorld(px, py); add(areaAt(x0, y0));
    let chalk = false; for (let a = 0; a < 8; a++) { const [x, y] = r.toWorld(px + Math.cos(a * 0.785) * rad, py + Math.sin(a * 0.785) * rad); add(areaAt(x, y)); }
    const R = Math.ceil(rad / r.cam.s * 2), ci = gx(x0), cj = gy(y0); for (let dj = -R; dj <= R && !chalk; dj += 2) for (let di = -R; di <= R; di += 2) { const i = ci + di, j = cj + dj; if (i >= 0 && j >= 0 && i < surface.canvas.width && j < surface.canvas.height && di * di + dj * dj <= R * R && surface.chalkM[j * surface.canvas.width + i]) { chalk = true; break; } }
    if (chalk) add('lines');
    if (!found.length) { ui.close(); return; }
    // the very first morning: tapping the outfield puts you straight on the mower
    if (sim.tutorial === 0 && (found[0] === 'outfield' || found[0] === 'foul') && !sim.driveBlocked('classic')) { game.drive('classic'); return; }
    game.sound.click(); const sel = ui.kind === 'worker' && sim.worker(ui.ctx.id).state === ST.IDLE ? ui.ctx.id : null; ui.openArea(found, sel);
  };
  /** One tap of the seventh-inning sing-along. */
  game.sing = () => { if (!sim.gameday || sim.gameday.phase !== 'stretch' || game.paused) return false; game.sound.unlock(); game.ui.sung(sim.gameday.sing()); return true; };
  addEventListener('pointerdown', (e) => { if (!(e.target.closest && e.target.closest('button, .sheet'))) game.sing(); });
  const driving = () => !!sim.drive && sim.drive.phase !== 'home' && sim.mode === 'day';
  bindInput(canvas, r, game.tap, driving);

  // ---- driving the mower yourself ---------------------------------------------------------------------------
  game.drive = (guide) => { const res = sim.startDrive(guide); if (!res.ok) { ui.toast(res.reason); return false; } ui.close(); game.speed = 1; game.paused = false; r.driveZ = 1; r.driveOff = [0, 0]; r.follow = null; game.sound.unlock(); return true; };
  /** Take a hand tool out yourself. While the mower is still rolling in, the tool waits by the shed. */
  game.hand = (key) => { const res = sim.startHand(key); if (!res.ok) { ui.toast(res.reason); return false; } ui.close(); game.sound.unlock(); if (res.queued) ui.toast(`Mower first, then the ${EQUIP_NAME[JOBS[key].equip]}.`); return true; };
  game.park = () => { if (sim.parkDrive()) { r.finger = null; game.saveSoon(); } };
  // arrow keys or WASD on a desktop: up drives, left and right steer, down slows you to a stop
  const keys = new Set(); addEventListener('keydown', (e) => { if (!driving() || /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return; const k = e.key.toLowerCase(); const map = { arrowup: 'u', w: 'u', arrowdown: 'd', s: 'd', arrowleft: 'l', a: 'l', arrowright: 'r', d: 'r' }; if (map[k]) { keys.add(map[k]); e.preventDefault(); e.stopPropagation(); } }, true);
  addEventListener('keyup', (e) => { const k = e.key.toLowerCase(), map = { arrowup: 'u', w: 'u', arrowdown: 'd', s: 'd', arrowleft: 'l', a: 'l', arrowright: 'r', d: 'r' }; if (map[k]) keys.delete(map[k]); }); addEventListener('blur', () => keys.clear());
  // Steering under the mower (the default on a touch screen): the thumb works a stick whose centre sits a little below the
  // mower, so it never covers the mower or the line ahead. On the mower: the finger is where you want to go.
  const offset = () => r.fingerType !== 'mouse' && game.settings.steer !== 'on';
  r.stickOn = () => driving() && offset() && sim.drive && sim.drive.phase === 'drive';
  const steerFrame = () => { const d = sim.drive; if (!d || !driving()) return;
    if (r.finger && offset()) { const c = r.stickCentre(), dx = r.finger[0] - c[0], dy = r.finger[1] - c[1], px = Math.hypot(dx, dy); if (px < FEEL.STICK_DEAD) { d.steer(null); return; }
      const wx = dx / r.cam.s, wy = -dy / (r.cam.s * 0.8), m = Math.hypot(wx, wy), ft = 4 + Math.min(1.25, px / FEEL.STICK_PX) * FEEL.DRIVE_THROTTLE_FT; d.steer([d.x + wx / m * ft, d.y + wy / m * ft]); return; }
    if (r.finger) { d.steer(r.toWorld(r.finger[0], r.finger[1])); return; }
    if (keys.size && d.tool) { const x = (keys.has('r') ? 1 : 0) - (keys.has('l') ? 1 : 0), y = (keys.has('u') ? 1 : 0) - (keys.has('d') ? 1 : 0), m = Math.hypot(x, y); d.steer(m ? [d.x + x / m * 50, d.y + y / m * 50] : null); return; }   // on foot the keys are simply directions
    if (keys.size && !keys.has('d')) { const turn = (keys.has('l') ? 1 : 0) - (keys.has('r') ? 1 : 0), go = keys.has('u') ? 52 : 12, a = d.h + turn * 0.9; d.steer([d.x + Math.cos(a) * go, d.y + Math.sin(a) * go]); return; }
    d.steer(null); };

  // The very first mowing job: bring the camera in to ride along, then ease back once the first full stripe is down.
  let easeBack = 0;
  game.director = (type, d) => {
    if (type === 'workstart' && sim.tutorial === 1 && d.job.type === 'mow' && !r.userMoved && !r.follow) { r.follow = d.worker.id; r.auto = true; }
    else if (type === 'stripe' && d.first && r.auto) easeBack = 2.6;
  };
  game.tickDirector = (dt) => { if (r.auto && !r.follow) r.auto = false; if (easeBack > 0 && (easeBack -= dt) <= 0 && r.auto) { r.auto = false; r.reset(); } };

  document.addEventListener('visibilitychange', () => { if (document.hidden) { game.save(); game.sound.suspend(true); } else { game.sound.suspend(false); last = performance.now(); } });
  addEventListener('pagehide', () => game.save());

  // ---- the loop: real time in, fixed simulation steps out -------------------------------------------------
  let last = performance.now(), acc = 0;
  const stepSim = (n) => { for (let i = 0; i < n; i++) sim.step(FEEL.SIM_DT); };
  function frame(now) {
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now;
    if ((driving() || (sim.gameday && sim.gameday.phase === 'stretch')) && game.speed !== 1) game.speed = 1;          // you are on the mower: the world runs at your speed
    steerFrame();
    const running = sim.mode !== 'title' && sim.mode !== 'summary' && !game.paused && !(sim.mode === 'day' && ui.holds()), simDt = running ? dt * game.speed : 0;
    acc += simDt; let n = Math.floor(acc / FEEL.SIM_DT); if (n > 14) { n = 14; acc = n * FEEL.SIM_DT; } acc -= n * FEEL.SIM_DT; stepSim(n);
    r.speed = game.paused ? 1 : game.speed; game.tickDirector(dt); r.draw(running ? acc / FEEL.SIM_DT : 1, dt, simDt); ui.update(dt); game.sound.update(sim, dt, !running);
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
    reseed: (n) => { if (sim.mode !== 'title') return false; sim.reseed(n); surface.initWorn(n); sim.refresh(); surface.flush(true); return true; },
    /** Run the day clock forward to a time (minutes after midnight), the crew and the field moving with it. */
    clockTo: (m) => { while (sim.mode === 'day' && sim.clock < m) sim.step(FEEL.SIM_DT); r.clearFx(); },
    // drive: start (with a guide), hold a finger at a ground point, lift, park; follow() drives a list of ground points by itself
    drive: {
      start: (guide = 'classic') => game.drive(guide), hand: (key) => game.hand(key), steer: (x, y) => { if (sim.drive) sim.drive.steer(x == null ? null : [x, y]); }, park: () => game.park(),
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
  if (daily) { document.body.toggleAttribute('data-daily', true); game.start(); ui.act('draw'); }
  if (saved.error) ui.toast('Your saved park could not be read, so this is a fresh one.');
  const ready = () => { document.getElementById('title').dataset.ready = '1'; };
  (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(() => requestAnimationFrame(() => requestAnimationFrame(ready)));
  requestAnimationFrame(frame);
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
}

try { boot(); } catch (err) { fail(err.message); throw err; }
