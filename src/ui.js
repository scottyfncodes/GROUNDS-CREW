// The interface: a compact top bar, a bottom bar, one small sheet at a time. The stadium stays the subject.
import { UPGRADES, PATTERNS, PAY, SEASON_GAMES, EVENTS, DAY, SKILL, PAL, SAVE_VERSION, DESIGN } from './config.js';
import { clockText, seasonNews } from './season.js';
import { AREAS, NAV } from './geometry.js';
import { JOBS, JOB_OF_AREA, ST, isRider, SPLIT_GUIDE, localDate, dailyPrompt } from './sim.js';
import { STAMPS, stamp, emptyDesign, countCells, PAINTABLE, COLS, ROWS, cellCenter, History, letters, cleanLetters, shareCode, readShare, unpackDesign, flatten, LETTERS_MAX, NAME_MAX } from './design.js';
import { region, RG } from './geometry.js';
import { TOOLS, TOOL_OF, HAND_PACE } from './hand.js';
import { FINDS, SETS, setCount, setDone } from './finds.js';
import { drawFind } from './keepsakes.js';
import { GROOVE } from './song.js';
import { makePostcard, sharePostcard } from './postcard.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const X = '<svg viewBox="0 0 18 18" aria-hidden="true"><path d="M3 3l12 12M15 3L3 15"/></svg>';
const touch = matchMedia('(pointer: coarse)').matches;
const gem = '<i class="gem" aria-hidden="true"></i>';
const UNDO = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M7 4L3 8l4 4"/><path d="M3 8h8.5a5 5 0 0 1 0 10H8"/></svg>';
/** The drawing pad: canvas pixels a square (the canvas is scaled to the sheet), the most it zooms, and the brushes in squares. */
const PADZ = 10, PAD_MAX = 6, BRUSH = { 1: 'Fine', 2: 'Medium', 4: 'Broad' };
/** The pad's colours, all from the park's palette: the light ground (a 16 ft checker to count by), dark, cross-cut. */
const TONE = [null, PAL.deepEmerald, PAL.cutDark];
/** A drawing in miniature, one pixel a square, for the stamp tiles and the saved drawings. */
function thumb(cv, d) {
  const g = cv.getContext('2d'), im = g.createImageData(COLS, ROWS), hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), on = [null, hex(PAL.deepEmerald), hex(PAL.cutDark)], off = hex(PAL.sunlit);
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) { const i = r * COLS + c; if (!PAINTABLE[i]) continue; const o = ((ROWS - 1 - r) * COLS + c) * 4, col = on[d[i]] || off; im.data[o] = col[0]; im.data[o + 1] = col[1]; im.data[o + 2] = col[2]; im.data[o + 3] = 255; }
  g.putImageData(im, 0, 0);
}
const word = (kind, c) => (c >= 0.97 ? (kind === 'grass' ? 'Fresh cut' : kind === 'dirt' ? 'Smooth' : 'Crisp') : c >= 0.6 ? (kind === 'grass' ? 'Growing out' : kind === 'dirt' ? 'Scuffed' : 'Fading') : kind === 'grass' ? 'Shaggy' : kind === 'dirt' ? 'Torn up' : 'Faint');
/** The hands-on job a card makes worth doing yourself. */
const HERO = { split: 'Yours today: split the two-way cut. You drive one way, the crew the other, on the two mowers.', trace: 'Yours today: drive the drawing in, one pass up and down the lanes.', touchup: 'Yours today: a quick touch-up of the worn patches.', full: 'Yours today: the full cut, by hand.', crew: 'Yours today: a two-way cut is a crew job. Give them the rider, then take it back for the foul grass.' };
/** Clock minutes as a plain length, to the nearest five: "45 min", "2 h 10 min". */
const dur = (min) => { const m = Math.max(5, Math.round(min / 5) * 5), h = Math.floor(m / 60), r = m % 60; return h ? `${h} h${r ? ` ${r} min` : ''}` : `${r} min`; };
const near5 = (m) => clockText(Math.round(m / 5) * 5);
/** The parts of the field a card can weigh, said the way the card says them. */
const PART = { outfield: 'the outfield', infield: 'the infield grass', foul: 'the foul grass', skin: 'the infield dirt', mound: 'the mound', lines: 'the lines' };
const and = (list) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}` : list[0] || '');
/** Tonight's weights in one line: what counts double, and what barely counts. */
const weighs = (c) => { const x2 = (c.x2 || []).filter((k) => PART[k]), low = PART[c.low]; return x2.length || low ? `<span class="weighs">${x2.length ? `<b>Counts double:</b> ${esc(and(x2.map((k) => PART[k])))}.` : ''}${low ? ` <b>Barely counts:</b> ${esc(low)}.` : ''}</span>` : ''; };
const pips = (c) => `<span class="pips" aria-hidden="true">${[0.2, 0.4, 0.6, 0.8, 0.97].map((t) => `<i class="${c >= t ? 'on' : ''}"></i>`).join('')}</span>`;

export class UI {
  constructor(game) {
    this.game = game; this.kind = null; this.ctx = null; this.cache = {}; this.tick = 0; this.toastT = 0; this.promptKey = ''; this.history = new History(); this.stamps = {};
    const g = game, click = (id, fn) => $(id).addEventListener('click', (e) => { g.sound.unlock(); g.sound.click(); fn(e); });
    click('start', () => g.start()); click('daily', () => { location.href = '?daily'; }); click('tab-draw', () => { if (g.sim.daily && g.sim.daily.done) this.toggle('daily'); else if (this.kind === 'design') this.close(); else this.act('draw'); }); click('leave', () => g.leave());
    this.titleDaily();
    click('tab-crew', () => this.toggle('crew')); click('tab-tasks', () => this.toggle('tasks')); click('tab-shop', () => this.toggle('shop')); click('chip-field', () => this.toggle('tasks'));
    click('settings', () => this.toggle('settings')); click('pause', () => g.togglePause()); click('speed', () => g.cycleSpeed());
    click('open-gates', () => this.gates()); click('d-park', () => g.park()); click('d-guide', () => { const d = g.sim.drive; if (d) d.showGuide = !d.showGuide; }); click('today', () => { this.hideCard(); this.open('tasks'); }); click('skip', () => g.skipGame()); click('recenter', () => g.renderer.reset()); click('map', () => { this.close(); this.showMap(!this.mapOn); }); click('act', () => g.act());
    $('crewstrip').addEventListener('click', (e) => { const b = e.target.closest('[data-w]'); if (!b) return; g.sound.unlock(); g.sound.click(); const w = g.sim.worker(b.dataset.w); if (!w) return; if (w.state === ST.IDLE) this.open('tasks', { worker: w.id }); else this.openWorker(w.id); });
    $('next').addEventListener('click', (e) => { const b = e.target.closest('[data-key]'); if (!b || b.disabled) return; g.sound.unlock(); g.sound.click(); const { who, key } = b.dataset; if (who === 'you') { if (key === 'mow:outfield') g.drive(g.sim.patterns.outfield); else g.hand(key); } else { const res = g.sim.assign(who, key); if (!res.ok) this.toast(res.reason); else g.saveSoon(); } });
    click('finds', () => this.toggle('finds')); click('findcard', () => { $('findcard').hidden = true; this.findT = 0; if (!driving()) this.open('finds'); }); const driving = () => g.sim.drive && g.sim.drive.phase !== 'home';
    $('sheet').addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (!b || b.disabled) return; g.sound.unlock(); g.sound.click(); this.act(b.dataset.act, b.dataset.arg); });
    // what is typed into the drawing table's fields is kept in the sheet's context, so redrawing the sheet never loses it
    $('sheet').addEventListener('input', (e) => { const t = e.target, c = this.ctx || {}; if (t.id === 'volume') g.setVolume(t.value / 100); else if (t.id === 'd-name') c.name = t.value; else if (t.id === 'd-letters') c.letters = t.value; else if (t.id === 'd-paste') { c.paste = t.value; c.msg = null; } });
    $('sheet').addEventListener('keydown', (e) => { if (e.key !== 'Enter' || !this.ctx) return; const id = e.target.id; if (id === 'd-name' || id === 'd-letters') { e.preventDefault(); this.act(id === 'd-name' ? 'gsave' : 'letters'); } });
    $('summary').addEventListener('click', (e) => { if (e.target.closest('#next-day')) { g.sound.click(); g.nextDay(); } else if (e.target.closest('#postcard')) { g.sound.click(); this.postcard(); } });
    this.bindPad();
    addEventListener('keydown', (e) => { if (/^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return; const k = e.key;
      if (g.sim.mode === 'title' && (k === ' ' || k === 'Enter')) { e.preventDefault(); g.sound.unlock(); g.start(); return; }
      const kk = k.toLowerCase(), field = !e.target.closest('button, a, .sheet');
      if (k === 'Escape') { if (this.kind) this.close(); else { this.showMap(false); g.renderer.reset(); } } else if (kk === 'p') g.togglePause(); else if (k === '1' || k === '2' || k === '4') g.setSpeed(+k);
      else if (g.sim.mode === 'gameday' && k === ' ') { e.preventDefault(); if (!e.repeat) g.sing(); }
      else if (g.sim.mode === 'day' && (kk === 'e' || (field && (k === 'Enter' || k === ' ')))) { e.preventDefault(); if (!e.repeat && !this.kind) g.act(); }
      else if (g.sim.mode === 'day' && kk === 'm') { this.close(); this.showMap(!this.mapOn); } else if (g.sim.mode === 'day') { if (kk === 't') this.toggle('tasks'); else if (kk === 'c') this.toggle('crew'); else if (kk === 'b') this.toggle('shop'); else if (kk === 'g') this.gates(); }
      else if (g.sim.mode === 'summary' && k === 'Enter') g.nextDay(); else if (g.sim.mode === 'gameday' && k === 'Enter') g.skipGame(); });
  }

  // ---- sheets ------------------------------------------------------------------------------------------

  toggle(kind) { if (this.kind === kind) this.close(); else this.open(kind); }
  /** Drawing, shopping and settings stop the clock: the grass will wait while you think. */
  holds() { return this.kind === 'design' || this.kind === 'shop' || this.kind === 'settings'; }
  /** The day chip: the time, and a little dial with the time left before the gates shaded brass. */
  clock(sim) {
    // the daily blimp has no gates: the chip counts the mowing time instead
    if (sim.daily) { const t = sim.daily.done ? sim.daily.done.secs : Math.max(0, sim.time - sim.daily.t0), txt = `${Math.floor(t / 60)}:${String(Math.floor(t) % 60).padStart(2, '0')}`; if (this.cache.clk !== txt) { this.cache.clk = txt; $('clock').textContent = txt; $('chip-day').setAttribute('aria-label', `Today's blimp, ${txt} of mowing`); } return; }
    const m = sim.clock, day = sim.mode === 'day', key = day ? Math.floor(m / 5) : -1; if (this.cache.clk === key + ':' + sim.gate) return; this.cache.clk = key + ':' + sim.gate;
    const el = $('chip-day'), d = $('dial'), deg = (t) => ((t % 720) / 720) * 360, left = day ? Math.max(0, sim.gate - m) : 0;
    $('clock').textContent = day ? clockText(m).replace(/ (AM|PM)$/, '') : sim.mode === 'gameday' ? 'GAME' : '';
    d.style.setProperty('--h', deg(m) + 'deg'); d.style.setProperty('--m', ((m % 60) / 60 * 360) + 'deg'); d.style.setProperty('--g0', deg(m) + 'deg'); d.style.setProperty('--gs', Math.min(359, left / 2) + 'deg');
    el.dataset.late = day && left <= DAY.WARN ? '1' : ''; el.setAttribute('aria-label', day ? `Day ${sim.day}, ${clockText(m)}. Gates at ${clockText(sim.gate, true)}.` : `Day ${sim.day}`);
  }
  /** While you drive: one small card per groundskeeper, what they are doing and how far along. A free one asks for a job. */
  strip(sim) {
    const el = $('crewstrip'); let h = '', key = '';
    for (const w of sim.workers) { const free = w.state === ST.IDLE && !w.path && sim.mode === 'day', p = w.job ? sim.jobProgress(w.job) : 0, st = free ? 'Free · tap for a job' : sim.statusOf(w).replace(/ · \d+%$/, '');
      // which mower they are on, once there are two
      const m = sim.upgrades.mower && isRider(w.equip || (w.job && w.job.equip)) ? w.equip || w.job.equip : null, tag = m ? `<em class="mower" data-m="${m}">${m === 'rider2' ? 'RED' : 'GREEN'}</em>` : '';
      key += w.id + st + m + Math.round(p * 20) + '|'; h += `<button class="crewchip" type="button" data-w="${w.id}" data-free="${free ? 1 : ''}" style="--p:${p.toFixed(2)}" aria-label="${esc(w.name)}: ${esc(st)}${m ? `, on the ${sim.mowerName(m)}` : ''}"><b>${esc(w.name)}</b>${tag}<span>${esc(st)}</span><i></i></button>`; }
    if (sim.handoff) { key += 'q'; h += `<button class="crewchip" type="button" disabled><b>Your lanes</b><span>Next free hand</span></button>`; }
    if (this.cache.strip !== key) { this.cache.strip = key; el.innerHTML = h; }
  }
  open(kind, ctx = {}) { this.kind = kind; this.ctx = ctx; this.render(); const s = $('sheet'); s.hidden = false; s.dataset.kind = kind; s.scrollTop = 0; this.game.input.release(); this.sync(); this.game.reframe(); }
  close() { if (!this.kind) return; this.kind = null; this.ctx = null; $('sheet').hidden = true; delete $('sheet').dataset.kind; this.sync(); this.game.reframe(); }
  /** The park from above: yours to look over and pick from, until you go back to walking it. */
  showMap(on) { this.mapOn = !!on && this.game.sim.mode === 'day'; if (this.mapOn) { this.game.input.release(); this.game.renderer.follow = null; } this.sync(); this.game.reframe(); }
  /** How much of the bottom of the screen the open sheet covers (portrait), so the park can be framed above it. */
  cover() { const s = $('sheet'); if (s.hidden || innerWidth > innerHeight) return 0; return innerHeight - s.getBoundingClientRect().top; }
  sync() {
    const r = this.game.renderer, k = this.kind, c = this.ctx || {};
    r.selected = k === 'area' ? c.area : k === 'worker' ? c.id : c.worker || null; r.preview = k === 'design' ? { area: 'outfield', pattern: 'design' } : k === 'area' && JOBS[JOB_OF_AREA[c.area]].patterned ? { area: c.area, pattern: c.pattern } : null; if (k === 'design') r.selected = null;
    r.map = !!this.mapOn || k === 'area' || k === 'design'; $('map').setAttribute('aria-pressed', String(!!this.mapOn));   // choosing a part of the field shows the field
    for (const t of ['crew', 'tasks', 'shop']) $('tab-' + t).setAttribute('aria-expanded', String(k === t));
  }
  openArea(areas, worker) { const area = areas[0], sim = this.game.sim; this.open('area', { area, areas, worker: worker || null, pattern: sim.patterns[area] || 'classic' }); }
  openWorker(id) { this.open('worker', { id }); }

  head(title, sub) { return `<div class="sheet-head"><div><h2>${esc(title)}</h2>${sub ? `<p class="sub">${esc(sub)}</p>` : ''}</div><button class="x" type="button" data-act="close" aria-label="Close">${X}</button></div>`; }

  render() {
    const sim = this.game.sim, c = this.ctx, el = $('sheet'), cond = sim.cond || sim.refresh(); let h = '';
    if (this.kind === 'area') {
      const key = JOB_OF_AREA[c.area], def = JOBS[key], a = AREAS[c.area], v = cond.areas[c.area], active = sim.jobs[key];
      const who = c.worker ? sim.worker(c.worker) : sim.freeWorker(), why = sim.blocked(key, c.worker || undefined);
      h += this.head(a.label, `${word(a.kind, v)} · ${Math.round(v * 100)}%`);
      if (c.areas.length > 1) h += `<div class="tabs" role="tablist">${c.areas.map((k) => `<button class="opt" type="button" role="tab" aria-selected="${k === c.area}" data-act="area" data-arg="${k}">${esc(AREAS[k].label)}</button>`).join('')}</div>`;
      if (def.patterned && !active) { const req = c.area === 'outfield' && sim.card.event === 'pattern' ? sim.card.pattern : null; h += `<div class="opts" role="group" aria-label="Mowing pattern">${sim.patternsOwned(c.area).map((p) => p.id === 'design' ? `<button class="opt" type="button" data-act="draw" aria-pressed="${c.pattern === 'design'}"><i class="swatch swatch--design"></i>${countCells(sim.design) ? esc(sim.designName) : 'Draw your own'}${sim.card.event === 'art' ? '<span class="tag">ASKED</span>' : !sim.designsMowed ? '<span class="tag">NEW</span>' : ''}</button>` : `<button class="opt" type="button" aria-pressed="${p.id === c.pattern}" data-act="pattern" data-arg="${p.id}"><i class="swatch swatch--${p.id}"></i>${esc(p.name)}${p.id === req ? '<span class="tag">ASKED</span>' : ''}</button>`).join('')}${sim.patternsLocked(c.area).map((p) => `<button class="opt" type="button" disabled aria-label="${esc(p.name)}: the outfield needs the Better Mower to cut it in a day"><i class="swatch swatch--${p.id}"></i>${esc(p.name)}<span class="tag">BETTER MOWER</span></button>`).join('')}</div>`; }
      if (active) h += `<p class="sub">${esc(sim.statusOf(active.worker))} (${esc(active.worker.name)})</p><div class="actions"><button class="enamel enamel--quiet" type="button" data-act="watch" data-arg="${active.worker.id}">Watch</button><button class="enamel enamel--quiet" type="button" data-act="cancel" data-arg="${active.worker.id}">Call it off</button></div>`;
      else if (def.equip === 'rider') { const dwhy = sim.driveBlocked(c.pattern === 'design' ? 'design' : null), other = sim.drive && c.area === 'outfield' && sim.drive.guide === c.pattern && SPLIT_GUIDE[c.pattern], send = why ? esc(why) : `Send ${esc(who.name)}${other ? ' the other way' : ''}`;
        // a two-way cut with both mowers in the shed: you take one direction, a groundskeeper the other, side by side
        const split = c.area === 'outfield' && SPLIT_GUIDE[c.pattern] && sim.upgrades.mower && !sim.equip.rider && !sim.equip.rider2 && !why && !dwhy && who;
        if (split) h += `<button class="enamel" type="button" data-act="split">Split it with ${esc(who.name)}</button><p class="sub center">You drive one way on the green mower, ${esc(who.name)} the other way on the red one.</p>`;
        h += `<div class="actions"><button class="enamel enamel--quiet" type="button" data-act="assign" ${why ? 'disabled' : ''}>${why ? 'Send the crew' : send}</button><button class="enamel${split ? ' enamel--quiet' : ''}" type="button" data-act="drive" ${dwhy ? 'disabled' : ''}>${split ? 'Drive it all' : 'Drive it'}</button></div>`;
        if (dwhy || why) h += `<p class="why">${esc(dwhy || why)}.</p>`; else if (sim.paid[key]) h += `<p class="sub center">Already paid for today. Do it again for the love of it.</p>`; else if (def.patterned && sim.tutorial < 5) h += `<p class="sub center">Driving yourself, the pattern shows as faint guide lines.</p>`; }
      else if (TOOL_OF[key]) { const hwhy = sim.handBlocked(key), T = TOOLS[TOOL_OF[key]];   // a hand job: send somebody, or pick the tool up yourself
        if (sim._yours(key)) h += `<p class="sub center">You are on it.</p>`; else { h += `<div class="actions"><button class="enamel enamel--quiet" type="button" data-act="assign" ${why ? 'disabled' : ''}>${why || !who ? 'Send the crew' : `Send ${esc(who.name)}`}</button><button class="enamel" type="button" data-act="hand" ${hwhy ? 'disabled' : ''}>${T.verb} it</button></div>`; if (hwhy && why) h += `<p class="why">${esc(hwhy)}.</p>`; else if (sim.paid[key]) h += `<p class="sub center">Already paid for today. Do it again for the love of it.</p>`; } }
      else { h += `<button class="enamel" type="button" data-act="assign" ${why ? 'disabled' : ''}>${why || !who ? esc(def.label) : `Send ${esc(who.name)}`}</button>`; if (why) h += `<p class="why">${esc(why)}.</p>`; else if (sim.paid[key]) h += `<p class="sub center">Already paid for today. Do it again for the love of it.</p>`; }
      if (!active && v < 0.97 && c.pattern !== 'design') h += `<p class="cost">${this.costLine(key, who, def.patterned ? c.pattern : null)}</p>`;
    } else if (this.kind === 'design') {
      h += this.designSheet(sim, c, cond);
    } else if (this.kind === 'finds') { h += this.findsSheet(sim);
    } else if (this.kind === 'daily') {
      // the daily blimp's result: how it came out, the postcard, and another go or back to the park
      const d = sim.daily, done = d && d.done, rec = this.game.dailyResult || {}; if (!done) { this.kind = null; return; }
      h += this.head('In the grass', d.prompt) + `<p class="daily-name">${esc(done.name)}</p>`;
      h += `<div class="field-line"><span>Mown by <b>${esc(done.by)}</b></span><span>Time <b>${Math.floor(done.secs / 60)}:${String(done.secs % 60).padStart(2, '0')}</b></span><span>True <b>${Math.round(done.fid * 100)}%</b></span></div>`;
      if (rec.streak > 1 || (rec.best && !rec.better)) h += `<p class="sub">${rec.streak > 1 ? `${rec.streak} days in a row. ` : ''}${rec.best && !rec.better ? `Today's best: ${Math.round(rec.best.fid * 100)}% true in ${Math.floor(rec.best.secs / 60)}:${String(rec.best.secs % 60).padStart(2, '0')}.` : ''}</p>`;
      h += `<div class="actions"><button class="enamel enamel--quiet" type="button" data-act="daily-again">Mow it again</button><button class="enamel" type="button" data-act="daily-card">Postcard</button></div>`;
      h += `<p class="sub center">A new prompt tomorrow, the same for everyone.</p>`;
    } else if (this.kind === 'water') {
      const key = 'water:grass', who = c.worker ? sim.worker(c.worker) : sim.freeWorker(), why = sim.blocked(key, c.worker || undefined), job = sim.jobs[key];
      h += this.head('Water the grass', sim.watered ? 'Watered. It will hold up tonight.' : 'Four sprinklers: the outfield patches and the infield.');
      if (job) h += `<p class="sub">${esc(sim.statusOf(job.worker))} (${esc(job.worker.name)})</p>`;
      else { h += `<p class="sub">In a heat wave, grass nobody waters browns by first pitch, and the craft bonus takes the hit.</p><button class="enamel" type="button" data-act="assign-water" ${why ? 'disabled' : ''}>${why || !who ? 'Water the grass' : `Send ${esc(who.name)}`}</button>`; if (why) h += `<p class="why">${esc(why)}.</p>`; }
    } else if (this.kind === 'worker') {
      const w = sim.worker(c.id), lv = sim.level(w.id), story = sim.story(w.id); h += this.head(w.name, w.bio) + `<p class="set"><span id="w-status">${esc(sim.statusOf(w))}</span></p>`;
      // their specialty, how far training has taken it, and their story so far (the newest line first)
      h += `<p class="skill"><b>Specialty: ${esc(w.specName)}</b> <span class="lv" aria-label="${['Untrained', 'Trained', 'Mastered'][lv]}">${'●'.repeat(lv + 1)}${'○'.repeat(2 - lv)}</span> <span>${Math.round((sim.skill(w.id, SKILL.gear[w.spec][0]) - 1) * 100)}% faster ${{ mow: 'on a mower', drag: 'with the drag mat', lines: 'chalking and raking' }[w.spec]}</span></p>`;
      h += `<div class="storyline"><small>${esc(w.name.toUpperCase())}'S STORY · ${story.length} OF 5</small>${story.slice().reverse().map((t, i) => `<p class="${i ? 'old' : ''}">${esc(t)}</p>`).join('')}</div>`;
      h += `<div class="actions">${w.state === ST.IDLE && !w.path && sim.mode === 'day' ? `<button class="enamel" type="button" data-act="give" data-arg="${w.id}">Give a job</button>` : ''}<button class="enamel enamel--quiet" type="button" data-act="watch" data-arg="${w.id}">${this.game.renderer.follow === w.id ? 'Stop watching' : 'Watch'}</button>${w.job ? `<button class="enamel enamel--quiet" type="button" data-act="cancel" data-arg="${w.id}">Call it off</button>` : ''}</div>`;
    } else if (this.kind === 'crew') {
      h += this.head('The crew', `${sim.workers.length} on the clock`) + `<div class="rows">${sim.workers.map((w) => `<button class="row" type="button" data-act="worker" data-arg="${w.id}"><span><b>${esc(w.name)}</b><span data-status="${w.id}">${esc(sim.statusOf(w))}</span></span><span class="state">${w.job ? Math.round(sim.jobProgress(w.job) * 100) + '%' : 'Free'}</span></button>`).join('')}</div>`;
    } else if (this.kind === 'tasks') {
      const forW = c && c.worker ? sim.worker(c.worker) : null;
      h += this.head(forW ? `A job for ${forW.name}` : "Today's work", `Field is at ${Math.round(cond.field * 100)}% · ${clockText(sim.clock)}, gates at ${clockText(sim.gate, true)}`) + (forW ? '' : this.tonightBlock()) + `<p class="plan">${this.planLine()}</p>${forW ? '' : this.gusLine()}<p class="field-line"><span>Grass <b>${Math.round(cond.grass * 100)}%</b></span><span>Dirt <b>${Math.round(cond.dirt * 100)}%</b></span><span>Lines <b>${Math.round(cond.lines * 100)}%</b></span></p><div class="rows">`;
      const todo = sim.todo(), crewW = forW || sim.freeWorker() || sim.workers[0], takes = (key) => { const rider = JOBS[key].equip === 'rider' && !forW; return ` · ${dur(this.jobMins(key, rider ? 'you' : crewW, todo))}${rider ? ' by hand' : ''}`; };
      for (const key in JOBS) { const def = JOBS[key], job = sim.jobs[key];
        if (def.heat) { if (sim.card.event !== 'heat') continue; const v = sim.watered; h += `<button class="row" type="button" data-act="water"><span><b>${esc(def.label)}</b><span>${pips(v ? 1 : 0)}${v ? 'Watered' : 'Dry in the heat' + (job ? '' : takes(key))}</span></span><span class="state ${v && !job ? 'ok' : ''}">${job ? `${esc(job.worker.name)} · ${Math.round(sim.jobProgress(job) * 100)}%` : v ? 'Done' : `${gem}${PAY[key]}`}</span></button>`; continue; }
        const v = cond.areas[def.area], done = v >= 0.97;
        const wt = (sim.card.weights || {})[def.area], tag = wt > 1 ? ' <span class="tag">×2 TONIGHT</span>' : wt < 1 ? ' <span class="tag tag--low">BARELY COUNTS</span>' : '';
        h += `<button class="row" type="button" data-act="goto" data-arg="${def.area}"><span><b>${esc(def.label)}${tag}</b><span>${pips(v)}${esc(word(AREAS[def.area].kind, v))}${done || job ? '' : takes(key)}</span></span><span class="state ${done && !job ? 'ok' : ''}">${job ? `${esc(job.worker.name)} · ${Math.round(sim.jobProgress(job) * 100)}%` : sim._yours(key) ? `You · ${Math.round(sim.drive.progress * 100)}%` : done ? 'Done' : sim.paid[key] ? 'Touch up' : `${gem}${sim.jobPay(key)}`}</span></button>`; }
      h += '</div>';
    } else if (this.kind === 'shop') {
      // the long arc: what is in reach now, and what each locked row waits on (bought first, or a groundskeeper hired)
      const item = (u) => { const own = sim.upgrades[u.id], open = sim.canBuy(u), can = open && sim.bucks >= u.cost, need = u.needs && !sim.upgrades[u.needs] ? UPGRADES.find((x) => x.id === u.needs).name : u.who && !sim.workers.some((w) => w.id === u.who) ? 'Hire Pearl' : null;
        return `<button class="row" type="button" data-act="buy" data-arg="${u.id}" ${own || !can ? 'disabled' : ''}><span><b>${esc(u.name)}</b><span>${esc(need && !own ? `After ${need}. ${u.blurb}` : u.blurb)}</span></span><span class="state ${own ? 'ok' : 'price'}">${own ? 'Owned' : gem + u.cost}</span></button>`; };
      const group = (kind, title) => `<p class="group">${title}</p><div class="rows">${UPGRADES.filter((u) => u.kind === kind).map(item).join('')}</div>`;
      h += this.head('Equipment shed', `You have ${sim.bucks} Grounds Bucks`) + group('equipment', 'Equipment') + group('crew', 'The crew') + group('ballpark', 'Charm') + group('park', `The park · ${sim.fans().toLocaleString('en-US')} seats`) + group('design', 'The drawing table');
    } else if (this.kind === 'settings') {
      const st = this.game.settings; h += this.head('Settings', `Season ${sim.card.season}, game ${sim.card.game} · all-time ${sim.record.w}–${sim.record.l}`);
      h += `<div class="set"><span>Sound</span><button class="opt" type="button" data-act="mute" aria-pressed="${!st.muted}">${st.muted ? 'Off' : 'On'}</button></div><label class="set"><span>Volume</span><input id="volume" type="range" min="0" max="100" value="${Math.round(st.volume * 100)}" aria-label="Volume"></label>`;
      h += `<div class="set"><span>Camera turns with you</span><button class="opt" type="button" data-act="turns" aria-pressed="${this.game.renderer.auto}">${this.game.renderer.auto ? 'On' : 'Off'}</button></div><div class="set"><span>Progress</span><button class="opt" type="button" data-act="${c.confirm ? 'reset-yes' : 'reset'}">${c.confirm ? 'Yes, start over' : 'Start over'}</button></div>`;
      if (c.confirm) h += `<p class="why">This clears your days, bucks, upgrades and the field. Tap again to confirm.</p>`;
      // save codes: this morning's park as text, to carry to another device
      h += `<div class="set"><span>Save code</span><span class="seg"><button class="opt" type="button" data-act="code-out" aria-pressed="${!!c.code}">Copy code</button><button class="opt" type="button" data-act="code-in" aria-pressed="${!!c.load}">Load a code</button></span></div>`;
      if (c.code) { const d = sim.codeState(); h += `<textarea class="code" readonly aria-label="Your save code" rows="3">${esc(c.code)}</textarea><p class="sub">Your park as of this morning: day ${d.day}, ${d.bucks} Grounds Bucks. Keep the code somewhere safe.</p>`; }
      if (c.load) h += `<textarea class="code" id="code-in" aria-label="Paste a save code" rows="3" placeholder="Paste a code that starts with GC${SAVE_VERSION}."></textarea><button class="enamel" type="button" data-act="code-load">Load this park</button><p class="${c.err ? 'why' : 'sub'}">${esc(c.err || 'This replaces the park on this device. Its morning starts afresh.')}</p>`;
      if (this.game.logo) h += `<div class="logo" role="img" aria-label="GROUNDS CREW, Cloverfield Park">${this.game.logo}</div>`;
      h += `<p class="about">${touch ? 'Drag a thumb low on the screen to walk or drive; drag higher up, or with a second finger, to look around. Tap a spot to walk there, a tool to take it out, a groundskeeper to talk.' : 'WASD or arrows to walk and drive, Shift to stroll, drag to look around, wheel to step back. E does the thing in front of you. Click a spot to walk there. Keys: M map, T tasks, C crew, B shop, G gates, P pause, 1/2/4 speed.'}<br><span class="haveanapp-byline" data-haveanapp>GROUNDS CREW <a class="haveanapp-byline__by" href="https://haveanapp.com" rel="noopener" target="_blank">by HaveAnApp</a></span></p>`;
    } else if (this.kind === 'unfinished') {
      const pct = Math.round(c.check.field * 100); h += this.head('Open the gates?', c.check.busy ? 'The crew is still out there.' : `The field is at ${pct}%.`);
      h += `<p class="sub">${c.check.busy ? 'They will put their gear away and clear the field first. ' : ''}${pct < 90 ? 'A rougher field means a smaller craftsmanship bonus, nothing worse.' : 'Looks ready.'}</p><div class="actions"><button class="enamel enamel--quiet" type="button" data-act="close">Keep working</button><button class="enamel" type="button" data-act="gates-yes">Open them</button></div>`;
    }
    el.innerHTML = h; if (this.kind === 'design') { this.drawPad(); this.applyPadZoom(); this.drawThumbs(); } else if (this.kind === 'finds') this._art(el);
  }

  act(act, arg) {
    const g = this.game, sim = g.sim, c = this.ctx;
    switch (act) {
      case 'close': this.close(); break;
      case 'area': c.area = arg; c.pattern = sim.patterns[arg] || 'classic'; this.render(); this.sync(); g.reframe(); break;
      case 'pattern': c.pattern = arg; this.render(); this.sync(); break;
      case 'draw': this.padZ = { s: 1, x: 0, y: 0 }; this.open('design', { worker: c && c.worker, tool: 'dark', brush: 2, tab: 'draw', from: c }); break;
      case 'tool': c.tool = arg === 'cross' && !sim.owns('tone2') ? 'dark' : arg; this.render(); break;
      case 'brush': c.brush = BRUSH[arg] ? +arg : 2; this.render(); break;
      case 'ptab': c.tab = arg; c.msg = null; this.render(); break;
      case 'padzoom': { const v = $('padview'); if (v) this.zoomPad(arg === 'in' ? 1.6 : 1 / 1.6, v.clientWidth / 2, v.clientHeight / 2); break; }
      case 'undo': { const u = this.history.undo(); if (u) { sim.setDesign(u.cells, u.name); this.render(); this.sync(); } break; }
      case 'stamp': if (STAMPS[arg] && sim.owns(STAMPS[arg].pack)) this.change(this.stampOf(arg), STAMPS[arg].name); break;
      case 'letters': { const t = cleanLetters(c.letters); if (!sim.owns('letters') || !t) break; const d = letters(t); if (!d) { c.msg = 'That will not fit on the outfield. Try fewer letters.'; this.render(); break; } c.msg = null; this.change(d, t); break; }
      case 'clear': if (countCells(sim.design)) this.change(emptyDesign(), 'Your design'); break;
      case 'gsave': { const name = (c.name != null ? c.name : sim.designName), ok = countCells(sim.design) && sim.saveDesign(name); c.msg = ok ? null : countCells(sim.design) ? 'The sketchbook is full. Drop one, or find more room in the shed.' : 'Draw something first.'; c.name = null; if (ok) { g.saveGallery(); this.toast(`Saved: ${sim.designName}`); } this.render(); break; }
      case 'gload': { const i = +arg; if (!sim.gallery[i]) break; this.history.push(sim.design, sim.designName); sim.loadDesign(i); c.tab = 'draw'; this.render(); this.sync(); break; }
      case 'gdrop': if (sim.dropDesign(+arg)) { g.saveGallery(); this.render(); } break;
      case 'share-copy': { const code = shareCode(sim.design, sim.designName); c.code = code; this.render(); const ta = $('d-code'); if (ta) ta.select();
        if (navigator.clipboard) navigator.clipboard.writeText(code).then(() => this.toast('Drawing code copied.'), () => this.toast('Select the code and copy it.')); break; }
      case 'share-load': { const got = readShare(c.paste || ''); if (!got) { c.msg = 'That is not a drawing code.'; this.render(); break; } c.paste = ''; c.msg = null; c.tab = 'draw'; this.change(sim.owns('tone2') ? got.cells : flatten(got.cells), got.name); this.toast(`Loaded: ${sim.designName}`); break; }
      case 'frame': sim.setFrame(arg === 'none' ? null : arg); g.saveSoon(); this.render(); break;
      case 'shed': this.open('shop'); break;
      case 'daily-card': this.postcard(); break;
      case 'daily-again': g.dailyAgain(); break;
      case 'leave': g.leave(); break;
      case 'back': { const from = c.from || { areas: ['outfield'], area: 'outfield' }; this.open('area', { ...from, pattern: countCells(sim.design) ? 'design' : sim.patterns.outfield }); break; }
      case 'mow-design': { const res = sim.assign(c.worker || (sim.freeWorker() || {}).id, 'mow:outfield', 'design'); if (res.ok) { this.close(); g.saveSoon(); } else this.toast(res.reason); break; }
      case 'hand': g.hand(JOB_OF_AREA[c.area]); break;
      case 'look': c.look = c.look === arg ? null : arg; this.render(); if (c.look) $('sheet').scrollTop = 0; break;
      case 'drive': g.drive(c.area === 'outfield' ? c.pattern : sim.patterns.outfield); break;
      case 'drive-design': g.drive('design'); break;
      case 'split': { const who = c.worker || (sim.freeWorker() || {}).id; g.splitWith = who; if (!g.drive(c.pattern)) g.splitWith = null; break; }
      case 'water': this.open('water', { worker: c && c.worker }); break;
      case 'assign-water': { const res = sim.assign(c.worker || (sim.freeWorker() || {}).id, 'water:grass'); if (res.ok) { this.close(); g.saveSoon(); } else { this.toast(res.reason); this.render(); } break; }
      case 'assign': { const key = JOB_OF_AREA[c.area], res = sim.assign(c.worker || (sim.freeWorker() || {}).id, key, c.pattern); if (res.ok) { this.close(); g.saveSoon(); } else { this.toast(res.reason); this.render(); } break; }
      case 'cancel': sim.cancel(arg); this.render(); break;
      case 'watch': this.showMap(false); g.renderer.watch(arg); this.close(); break;
      case 'worker': this.openWorker(arg); break;
      case 'give': this.open('tasks', { worker: arg }); break;
      case 'goto': this.openArea([arg], c && c.worker); break;
      case 'buy': if (sim.buy(arg)) { const u = UPGRADES.find((x) => x.id === arg); this.render(); g.saveSoon(); this.toast(u.who ? `${sim.worker(u.who).name}: ${u.name.split(':')[0].toLowerCase()} done.` : `${u.name} is yours.`);
        if (g.renderer.show(arg)) { this.showMap(false); this.close(); } } break;   // something to see: the camera goes to it
      case 'mute': g.setMuted(!g.settings.muted); this.render(); break;
      case 'turns': g.setDirector(!g.renderer.auto); this.render(); break;
      case 'reset': c.confirm = true; this.render(); break;
      case 'reset-yes': g.resetProgress(); break;
      case 'code-out': g.exportCode().then((code) => { c.code = code; c.load = false; this.render(); const ta = $('sheet').querySelector('textarea.code'); if (ta) ta.select();
        if (navigator.clipboard) navigator.clipboard.writeText(code).then(() => this.toast('Save code copied.'), () => this.toast('Select the code and copy it.')); }); break;
      case 'code-in': c.load = !c.load; c.code = null; c.err = null; this.render(); break;
      case 'code-load': { const ta = $('code-in'); if (!ta) break; g.importCode(ta.value).then((res) => { if (!res.ok) { const keep = ta.value; c.err = res.reason; this.render(); const t2 = $('code-in'); if (t2) t2.value = keep; } }); break; }
      case 'gates-yes': this.close(); g.openGates(); break;
      case 'ask-gus': { const sim = g.sim, a = sim.askGus(); g.saveSoon(); sim.say(sim.worker(a.id), "Here's what I'd do, boss.", 3); this.render(); break; }
    }
  }

  /** One plain sentence: does today's work fit before the gates, with you on the riding mower and the crew on the rest? */
  planLine() {
    const sim = this.game.sim, p = sim.dayPlan(), gates = clockText(sim.gate, true), by = near5(p.end);
    if (p.fit === 'done') return '<b>All done.</b> Open the gates whenever you like.';
    // only a day with half an hour to spare can earn the early-gates bonus, so only then is it mentioned
    if (p.fit === 'fits') return `<b>It all fits.</b> You on the riding mower, the crew on the rest: done by about ${by}. Open early on a ready field for a little extra.`;
    if (p.fit === 'tight') return `<b>It fits, just,</b> with you on the riding mower and nobody kept waiting for a job: done by about ${by}.`;
    // more work than daylight is most days: the plan says by how much, and what to leave is the player's call (or Gus's, asked)
    return `<b>More work than daylight,</b> by about ${dur(-p.spare)} before the ${gates} gates.`;
  }
  /** Gus's advice: a button until it is asked for, then his words, kept for the day. */
  gusLine() { const sim = this.game.sim, a = sim.advice(); if (!sim.gus || sim.gus.day !== sim.day) return `<button class="enamel enamel--quiet ask" type="button" data-act="ask-gus">Ask ${esc(a.who)}</button>`;
    return `<p class="gus"><b>${esc(a.who)}:</b> “${esc(sim.gus.text)}”</p>`; }
  /** The estimate's verdict, looked at again every couple of seconds at most (it is only for a prompt). */
  fitSoon() { const sim = this.game.sim, c = this.cache; if (!c.fit || Math.abs(sim.time - c.fit.t) > 2) c.fit = { t: sim.time, v: sim.dayPlan().fit }; return c.fit.v; }
  /** Clock minutes a job takes: the crew's time (for one groundskeeper), or yours on the riding mower, just the long grass. */
  jobMins(key, w, plan = null, pattern = null) { const sim = this.game.sim; if (w === 'you') { const j = (plan || sim.todo()).find((t) => t.key === key); return sim.jobSecs(key, 'you', pattern).done * (j ? j.patchy : 1) * DAY.RATE; } return sim.jobSecs(key, w, pattern).done * DAY.RATE; }
  /** What a job costs in time, picked now: how long, and when it would be done (or that it would not be, before the gates). */
  costLine(key, who, pattern = null) {
    const sim = this.game.sim, gates = clockText(sim.gate, true), when = (m) => (sim.clock + m <= sim.gate ? `done around ${near5(sim.clock + m)}` : `not done before the ${gates} gates`);
    const w = who || sim.workers[0], crew = this.jobMins(key, w, null, pattern), name = who ? esc(who.name) : 'The crew';
    let h = `${name}: about ${dur(crew)}, ${when(crew)}.`;
    if (JOBS[key].equip === 'rider') { const j = sim.todo().find((t) => t.key === key), you = this.jobMins(key, 'you', null, pattern); h += `<br>Driving it${j && j.patchy < 1 ? ', just the long patches' : ''}: about ${dur(you)}, ${when(you)}.`; }
    else if (TOOL_OF[key]) { const you = this.jobMins(key, sim.workers[0], null, pattern) / HAND_PACE; h += `<br>Yourself: about ${dur(you)}, ${when(you)}.`; }
    return h;
  }
  tonightBlock() { const sim = this.game.sim, c = sim.card; if (!c.event) return `<p class="tonight"><b>Tonight:</b> the ${esc(c.opp.name)}. Game ${c.game} of ${SEASON_GAMES}. Gates at ${clockText(sim.gate, true)}.</p>`; const met = sim.cardMet();
    return `<p class="tonight"><b>Tonight, ${esc(c.opp.short)}:</b> ${esc(c.text)}${c.bonus ? ` <span class="${met ? 'ok' : 'no'}">${met ? `✓ +${c.bonus}` : `+${c.bonus} if done`}</span>` : met ? ' <span class="ok">✓</span>' : ''}${weighs(c)}</p>`; }
  /** The title's second button: today's blimp, its prompt, and whether it is done (and how many days in a row). */
  titleDaily() {
    const b = $('daily'); if (!b) return; const d = this.game.dailyRecord || { last: null, streak: 0 }, today = localDate(), done = d.last === today;
    b.innerHTML = `<b>Today's blimp${done ? ' ✓' : ''}</b><small>${esc(done ? (d.streak > 1 ? `Done · ${d.streak} days in a row` : 'Done today · mow it again') : dailyPrompt(today))}</small>`;
  }
  /** Show tonight's card for a few seconds at the start of a day. */
  showCard() { const sim = this.game.sim, c = sim.card, el = $('today'), hero = HERO[c.hero] ? `<em>${HERO[c.hero]}</em>` : ''; const plan = this.planLine(); const news = !c.post && c.game === 1 ? seasonNews(c.season) : null; el.innerHTML = `<b>vs ${esc(c.opp.name)} <span>${c.post ? `POSTSEASON · GAME ${c.post} OF 3${c.post > 1 ? ` · <span class="nw">SERIES ${sim.post.w}–${sim.post.l}</span>` : ''}` : `GAME ${c.game} OF ${SEASON_GAMES}`} · <span class="nw">GATES ${clockText(sim.gate, true)}</span></span></b>${news ? `<p class="news">${esc(news)}</p>` : ''}${sim.night && sim.night.note ? `<p class="night">${esc(sim.night.note)}</p>` : ''}<p>${esc(c.text)}${c.bonus ? ` <strong>+${c.bonus}</strong>` : ''}${weighs(c)}</p>${hero}${plan ? `<p class="plan">${plan}</p>` : ''}`; el.hidden = false; this.cardT = 10; }
  hideCard() { $('today').hidden = true; this.cardT = 0; }
  // ---- the drawing table ---------------------------------------------------------------------------------

  /**
   * The drawing sheet: the pad, always in view, with Undo at its bottom-left corner under the thumb; below it four tabs
   * (draw, stamps, saved drawings, share) and the two ways to get it into the grass.
   */
  designSheet(sim, c, cond) {
    const n = countCells(sim.design), daily = sim.daily, tab = c.tab || 'draw', two = sim.owns('tone2');
    let h = this.head(daily ? 'Today\'s blimp' : 'Draw for the blimp');
    if (daily) h += `<p class="daily-prompt">${esc(daily.prompt)}</p>`;
    // the pad edge to edge, then under it the drawing's size and zoom (Undo is in the bottom row, under the thumb)
    h += `<div class="padview" id="padview"><canvas class="pad" id="pad" width="${COLS * PADZ}" height="${ROWS * PADZ}" aria-label="Outfield drawing pad, ${COLS} by ${ROWS} squares. Paint with a finger, pinch to zoom."></canvas></div>`
      + `<div class="padbar"><p class="padline" id="padline">${esc(this.padLine())}</p>`
      + `<button type="button" class="pz" data-act="padzoom" data-arg="out" aria-label="Zoom out">−</button><button type="button" class="pz" data-act="padzoom" data-arg="in" aria-label="Zoom in">+</button></div>`;
    h += `<div class="seg4" role="tablist" aria-label="Drawing table">${[['draw', 'Draw'], ['stamps', 'Stamps'], ['saved', 'Saved'], ['share', 'Share']].map(([k, t]) => `<button class="opt" type="button" role="tab" aria-selected="${tab === k}" data-act="ptab" data-arg="${k}">${t}</button>`).join('')}</div>`;
    if (tab === 'draw') {
      const tool = c.tool || 'dark', b = c.brush || 2;
      h += `<div class="seg3" role="group" aria-label="Paint with">`
        + `<button class="opt" type="button" data-act="tool" data-arg="dark" aria-pressed="${tool === 'dark'}"><i class="sw sw--dark"></i>Dark</button>`
        + `<button class="opt" type="button" data-act="tool" data-arg="cross" aria-pressed="${tool === 'cross'}" ${two ? '' : 'disabled'}><i class="sw sw--cross"></i>${two ? 'Cross-cut' : 'Cross-cut<i class="lock">In the shed</i>'}</button>`
        + `<button class="opt" type="button" data-act="tool" data-arg="erase" aria-pressed="${tool === 'erase'}"><i class="sw sw--erase"></i>Erase</button></div>`;
      h += `<div class="seg3 seg3--brush" role="group" aria-label="Brush">${Object.entries(BRUSH).map(([k, t]) => `<button class="opt" type="button" data-act="brush" data-arg="${k}" aria-pressed="${b === +k}"><i class="dot" style="--d:${4 + k * 2.5}px"></i>${t}</button>`).join('')}<button class="opt opt--quiet" type="button" data-act="clear" ${n ? '' : 'disabled'}>Clear</button></div>`;
    } else if (tab === 'stamps') {
      const own = Object.entries(STAMPS).filter(([, st]) => sim.owns(st.pack));
      h += `<div class="tiles" role="group" aria-label="Stamps">${own.map(([id, st]) => `<button class="tile" type="button" data-act="stamp" data-arg="${id}"><canvas width="${COLS}" height="${ROWS}" data-stamp="${id}" aria-hidden="true"></canvas><span>${esc(st.name)}</span></button>`).join('')}</div>`;
      if (sim.owns('letters')) h += `<div class="line"><input id="d-letters" class="field" type="text" inputmode="text" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="${LETTERS_MAX}" placeholder="Letters, up to ${LETTERS_MAX}" value="${esc(c.letters || '')}" aria-label="Letters to set on the outfield"><button class="opt" type="button" data-act="letters">Set</button></div>`;
      const more = Object.keys(STAMPS).length - own.length;
      if (more || !sim.owns('letters')) h += `<p class="sub">${more ? `${more} more stamps` : ''}${more && !sim.owns('letters') ? ' and the letter kit' : !sim.owns('letters') ? 'The letter kit' : ''} ${more || !sim.owns('letters') ? 'are' : ''} in the shed.</p>`.replace(' The letter kit are', 'The letter kit is');
    } else if (tab === 'saved') {
      const slots = sim.gallerySlots();
      h += `<div class="line"><input id="d-name" class="field" type="text" autocomplete="off" spellcheck="false" maxlength="${NAME_MAX}" value="${esc(c.name != null ? c.name : sim.designName)}" aria-label="Name this drawing"><button class="opt" type="button" data-act="gsave" ${n ? '' : 'disabled'}>Save</button></div>`;
      h += `<p class="group">Saved · ${sim.gallery.length} of ${slots}</p>`;
      h += sim.gallery.length ? `<div class="saved">${sim.gallery.map((gd, i) => `<div class="savedrow"><button class="tile tile--row" type="button" data-act="gload" data-arg="${i}"><canvas width="${COLS}" height="${ROWS}" data-saved="${i}" aria-hidden="true"></canvas><span>${esc(gd.n)}</span></button><button class="x" type="button" data-act="gdrop" data-arg="${i}" aria-label="Drop ${esc(gd.n)}">${X}</button></div>`).join('')}</div>` : `<p class="sub">Name a drawing and save it to mow again another day.</p>`;
    } else {
      h += `<button class="enamel enamel--quiet" type="button" data-act="share-copy" ${n ? '' : 'disabled'}>Copy this drawing's code</button>`;
      if (c.code) h += `<textarea class="code" id="d-code" readonly rows="2" aria-label="This drawing's code">${esc(c.code)}</textarea>`;
      h += `<p class="group">A friend's drawing</p><textarea class="code" id="d-paste" rows="2" maxlength="2700" autocomplete="off" spellcheck="false" placeholder="Paste a code that starts with GCD1." aria-label="Paste a friend's drawing code">${esc(c.paste || '')}</textarea><button class="enamel enamel--quiet" type="button" data-act="share-load">Mow theirs</button>`;
      const frames = UPGRADES.filter((u) => u.frame && sim.upgrades[u.id]);
      if (frames.length) h += `<p class="group">Postcard frame</p><div class="opts" role="group" aria-label="Postcard frame"><button class="opt" type="button" data-act="frame" data-arg="none" aria-pressed="${!sim.frame}">Plain</button>${frames.map((u) => `<button class="opt" type="button" data-act="frame" data-arg="${u.frame}" aria-pressed="${sim.frame === u.frame}">${esc(u.name.replace('Postcard frame: ', ''))}</button>`).join('')}</div>`;
    }
    if (c.msg) h += `<p class="why">${esc(c.msg)}</p>`;
    // a groundskeeper does it all, or you do: one pass up and down the lanes lays it, the drawing as you go (on an outfield
    // already cut, you go over just the drawing's squares)
    const who = c.worker ? sim.worker(c.worker) : sim.freeWorker(), why = sim.blocked('mow:outfield', c.worker || undefined), dwhy = sim.driveBlocked('design'), laid = cond.areas.outfield >= 0.97;
    if (n && (dwhy || why)) h += `<p class="why">${esc(dwhy || why)}.</p>`;
    h += `<div class="actions actions--stick"><button type="button" class="undo" data-act="undo" aria-label="Undo" ${this.history.size ? '' : 'disabled'}>${UNDO}<span>Undo</span></button><button class="enamel enamel--quiet" type="button" data-act="mow-design" ${why || !n ? 'disabled' : ''}>${who ? `Send ${esc(who.name)}` : 'Crew busy'}</button><button class="enamel" type="button" data-act="drive-design" ${dwhy || !n ? 'disabled' : ''}>${!n ? 'Draw first' : laid ? 'Trace it' : 'Drive it'}</button></div>`;
    return h;
  }
  /** The line under the title: the drawing's name and size, and whether it counts for the stars. */
  padLine() { const sim = this.game.sim, n = countCells(sim.design); return n ? `${sim.designName} · ${n} square${n === 1 ? '' : 's'}${!sim.daily && n < DESIGN.MIN_CELLS ? ` (${DESIGN.MIN_CELLS} for the stars)` : ''}` : 'Paint with a finger. Pinch to zoom.'; }
  /** A change to the drawing that Undo can take back. */
  change(cells, name) { const sim = this.game.sim; this.history.push(sim.design, sim.designName); sim.setDesign(cells, name); this.render(); this.sync(); }
  stampOf(id) { return (this.stamps[id] ||= stamp(id)).slice(); }
  drawThumbs() {
    const el = $('sheet'), sim = this.game.sim;
    el.querySelectorAll('canvas[data-stamp]').forEach((cv) => thumb(cv, this.stamps[cv.dataset.stamp] ||= stamp(cv.dataset.stamp)));
    el.querySelectorAll('canvas[data-saved]').forEach((cv) => { const g = sim.gallery[+cv.dataset.saved]; if (g) thumb(cv, unpackDesign(g.d)); });
  }
  /** The drawing pad: the outfield seen straight down, one square per 8 ft; drag to paint or erase. */
  drawPad() {
    const cv = $('pad'); if (!cv) return; const g = cv.getContext('2d'), d = this.game.sim.design, z = PADZ; g.clearRect(0, 0, cv.width, cv.height);
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) { const i = r * COLS + c, [x, y] = cellCenter(c, r), rg = region(x, y), px = c * z, py = (ROWS - 1 - r) * z;
      let col = null; if (PAINTABLE[i]) col = TONE[d[i]] || PAL.sunlit; else if (rg === RG.TRACK) col = PAL.dustyCinnamon; else if (rg === RG.SKIN || rg === RG.MOUND) col = PAL.groomedEarth; else if (rg === RG.INFIELD || rg === RG.FOUL || rg === RG.OUTFIELD) col = PAL.dryGrass;
      if (!col) continue; g.fillStyle = col; g.fillRect(px, py, z, z);
      if (PAINTABLE[i] && !d[i] && ((c >> 1) + (r >> 1)) & 1) { g.globalAlpha = 0.35; g.fillStyle = PAL.freshCut; g.fillRect(px, py, z, z); g.globalAlpha = 1; }   // a faint 16 ft checker to count by
      if (PAINTABLE[i] && d[i] === 2) { g.strokeStyle = PAL.sunlit; g.lineWidth = 1.5; g.beginPath(); g.moveTo(px, py + z); g.lineTo(px + z, py); g.stroke(); } }
    g.strokeStyle = 'rgba(43,58,85,.10)'; g.lineWidth = 1; for (let c = 2; c < COLS; c += 2) { g.beginPath(); g.moveTo(c * z + 0.5, 0); g.lineTo(c * z + 0.5, cv.height); g.stroke(); } for (let r = 2; r < ROWS; r += 2) { g.beginPath(); g.moveTo(0, r * z + 0.5); g.lineTo(cv.width, r * z + 0.5); g.stroke(); }
    const line = $('padline'); if (line) line.textContent = this.padLine();
    const u = $('sheet').querySelector('.undo'); if (u) u.disabled = !this.history.size;
  }
  /** Zoom the pad around a point in the viewport (px), keeping that point under the finger; the pad always fills the view. */
  zoomPad(f, px, py) {
    const z = this.padZ || (this.padZ = { s: 1, x: 0, y: 0 }), v = $('padview'); if (!v) return; const s2 = Math.min(PAD_MAX, Math.max(1, z.s * f)), k = s2 / z.s;
    z.x = px - (px - z.x) * k; z.y = py - (py - z.y) * k; z.s = s2; this.applyPadZoom();
  }
  applyPadZoom() {
    const z = this.padZ || (this.padZ = { s: 1, x: 0, y: 0 }), v = $('padview'), cv = $('pad'); if (!v || !cv) return; const w = v.clientWidth, h = v.clientHeight;
    z.x = Math.min(0, Math.max(w - w * z.s, z.x)); z.y = Math.min(0, Math.max(h - h * z.s, z.y)); cv.style.transform = `translate(${z.x}px, ${z.y}px) scale(${z.s})`; v.dataset.zoomed = z.s > 1.01 ? '1' : '';
  }
  /**
   * One finger paints with the brush (its squares centred under the finger, every square along the way, however fast the
   * stroke); a second finger turns it into a pinch, takes back what the first finger painted, and nothing paints again until
   * every finger is up. Two fingers zoom and pan; the wheel zooms on a desktop. A finished stroke is one step of Undo.
   */
  bindPad() {
    const sheet = $('sheet'), pts = new Map(); let painting = null, before = null, beforeName = null, pinch = null, last = null, held = false;
    const cellXY = (e) => { const b = $('pad').getBoundingClientRect(); return [(e.clientX - b.left) / b.width * COLS, ROWS - (e.clientY - b.top) / b.height * ROWS]; };
    const dab = (d, fc, fr) => { const b = (this.ctx && this.ctx.brush) || 2, c0 = Math.floor(fc - b / 2 + 0.5), r0 = Math.floor(fr - b / 2 + 0.5); let hit = false;
      for (let r = r0; r < r0 + b; r++) for (let c = c0; c < c0 + b; c++) { if (c < 0 || r < 0 || c >= COLS || r >= ROWS) continue; const i = r * COLS + c; if (PAINTABLE[i] && d[i] !== painting) { d[i] = painting; hit = true; } } return hit; };
    const paint = (e) => { const sim = this.game.sim, [fc, fr] = cellXY(e), from = last || [fc, fr], steps = Math.max(1, Math.ceil(Math.hypot(fc - from[0], fr - from[1]) / 0.5)), d = sim.design.slice(); let hit = false;
      for (let k = 1; k <= steps; k++) hit = dab(d, from[0] + (fc - from[0]) * k / steps, from[1] + (fr - from[1]) * k / steps) || hit;
      last = [fc, fr]; if (!hit) return; sim.setDesign(d, countCells(d) ? sim.designName : 'Your design'); this.drawPad(); this.dirtyPad = true; };
    const local = (p) => { const b = $('padview').getBoundingClientRect(); return [p.x - b.left, p.y - b.top]; };
    const two = () => { const [a, b] = [...pts.values()]; return { mid: local({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }), d: Math.hypot(a.x - b.x, a.y - b.y) }; };
    const inPad = (e) => e.target.closest && e.target.closest('#padview');
    sheet.addEventListener('pointerdown', (e) => { if (!inPad(e)) return; e.preventDefault(); try { e.target.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ }
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); this.game.sound.unlock();
      if (pts.size === 1 && !held) { const t = this.ctx && this.ctx.tool; painting = t === 'erase' ? 0 : t === 'cross' && this.game.sim.owns('tone2') ? 2 : 1; before = this.game.sim.design.slice(); beforeName = this.game.sim.designName; last = null; this.dirtyPad = false; paint(e); }
      else if (pts.size >= 2) { // a second finger: this is a pinch, not a stroke; take back anything the first finger painted
        if (painting !== null && before && this.dirtyPad) { this.game.sim.setDesign(before, beforeName); this.drawPad(); } painting = null; before = null; this.dirtyPad = false; held = true; pinch = two(); } });
    sheet.addEventListener('pointermove', (e) => { const p = pts.get(e.pointerId); if (!p) return; p.x = e.clientX; p.y = e.clientY;
      if (pts.size >= 2 && pinch) { const now = two(), z = this.padZ || (this.padZ = { s: 1, x: 0, y: 0 }); this.zoomPad(now.d / Math.max(1, pinch.d), pinch.mid[0], pinch.mid[1]); z.x += now.mid[0] - pinch.mid[0]; z.y += now.mid[1] - pinch.mid[1]; this.applyPadZoom(); pinch = now; }
      else if (painting !== null) paint(e); });
    const end = (e) => { if (!pts.delete(e.pointerId)) return; if (pts.size < 2) pinch = null; if (!pts.size) held = false; if (painting === null || pts.size) return;
      painting = null; if (this.dirtyPad && before) { this.history.push(before, beforeName); this.dirtyPad = false; this.render(); this.sync(); } before = null; };
    sheet.addEventListener('pointerup', end); sheet.addEventListener('pointercancel', end);
    sheet.addEventListener('wheel', (e) => { if (!inPad(e)) return; e.preventDefault(); const [x, y] = local({ x: e.clientX, y: e.clientY }); this.zoomPad(Math.exp(-e.deltaY * 0.002), x, y); }, { passive: false });
  }
  async postcard() {
    const sim = this.game.sim, d = sim.daily && sim.daily.done, s = d ? { name: d.name, by: d.by, code: sim.mowedDesign && sim.mowedDesign.code, frame: sim.frame, daily: { date: sim.daily.date, prompt: sim.daily.prompt, secs: d.secs, fid: d.fid } } : sim.summary; if (!s) return;
    const b = d ? $('sheet').querySelector('[data-act="daily-card"]') : $('postcard'); if (b) b.disabled = true;
    try { const blob = await makePostcard(sim.surface, s), how = await sharePostcard(blob, d ? `cloverfield-blimp-${sim.daily.date}.png` : `cloverfield-day-${s.day}.png`); if (how === 'saved') this.toast('Postcard saved.'); else if (how === 'shared') this.toast('Postcard sent.'); }
    catch { this.toast('Could not make the postcard.'); } finally { if (b) b.disabled = false; }
  }
  gates() { const g = this.game, check = g.sim.gateCheck(); if (check.unfinished) this.open('unfinished', { check }); else g.openGates(); }
  toast(text) { const t = $('toast'); t.textContent = text; t.hidden = false; this.toastT = 2.6; }
  set(id, text) { if (this.cache[id] !== text) { this.cache[id] = text; $(id).textContent = text; } }

  // ---- the lost and found, the groove, the stretch ----------------------------------------------------------

  /** A find's pictures on the sheet and the card: bright when found, a shadow of itself when not. */
  _art(root) { root.querySelectorAll('canvas[data-find]').forEach((cv) => { const f = FINDS.find((x) => x.id === cv.dataset.find) || this.lastFind; const g = cv.getContext('2d'); g.clearRect(0, 0, cv.width, cv.height); if (f) drawFind(g, f.art, cv.width / 2, cv.height / 2, cv.width / 12, !!cv.dataset.dark); }); }
  /** Something picked up: its picture, its line, and how the set is coming. */
  found(d) {
    const f = this.lastFind = d.find, el = $('findcard'), set = SETS.find((x) => x.id === f.set), n = set && setCount(this.game.sim.found, set.id);
    el.dataset.set = d.set ? '1' : ''; el.innerHTML = `<canvas width="120" height="120" data-find="${f.id}" aria-hidden="true"></canvas><span><small>${d.set ? 'SET COMPLETE' : d.fresh ? 'NEW FIND' : 'FOUND'}<em>+${d.pay}</em></small><b>${esc(d.set ? d.set.giftName : f.name)}</b><span>${esc(d.set ? d.set.done : f.line)}</span>${d.fresh && !d.set ? `<i>${esc(set.name)} · ${n} of 6</i>` : ''}</span>`;
    this._art(el); el.hidden = false; el.classList.remove('in'); void el.offsetWidth; el.classList.add('in'); this.findT = d.set ? 9 : d.fresh ? 5 : 2.6; $('toast').hidden = true; this.toastT = 0;
    if (this.kind === 'finds') this.render();
  }
  findsSheet(sim) {
    const n = FINDS.filter((f) => sim.found[f.id]).length, today = (sim.spots || []).length, got = (sim.spots || []).filter((s) => s.got).length;
    let h = this.head('Lost and found', `${n} of ${FINDS.length} found · ${got} of ${today} picked up today`);
    if (this.ctx.look) { const f = FINDS.find((x) => x.id === this.ctx.look); h += `<div class="look"><canvas width="120" height="120" data-find="${f.id}" aria-hidden="true"></canvas><p><b>${esc(f.name)}</b>${esc(f.line)}<small>Found on day ${sim.found[f.id]}</small></p></div>`; }
    else h += `<p class="sub finds-how">Cut the grass and work the dirt: things turn up. Walk or drive over a glint to pick it up.</p>`;
    for (const s of SETS) { const done = setDone(sim.found, s.id); h += `<p class="group">${esc(s.name)} · ${setCount(sim.found, s.id)} of 6</p><div class="shelf">${FINDS.filter((f) => f.set === s.id).map((f) => { const has = sim.found[f.id]; return `<button type="button" class="slot" data-act="look" data-arg="${f.id}" ${has ? '' : 'disabled'} aria-pressed="${this.ctx.look === f.id}" aria-label="${has ? esc(f.name) : 'Not found yet'}"><canvas width="96" height="96" data-find="${f.id}" ${has ? '' : 'data-dark="1"'}></canvas></button>`; }).join('')}</div><p class="gives ${done ? 'ok' : ''}">${esc(done ? s.done : s.gives)}</p>`; }
    return h;
  }
  /** The stretch comes on: a line with home plate on it, and the words rolling in as baseballs. */
  stretch(d) {
    const el = $('stretch'), lane = $('lane'); if (!d.on) { $('call').textContent = d.hits ? `${d.hits} of ${d.of}` : ''; this.stretchOff = 1.6; return; }
    this.stretchOff = 0; const s = this.game.sim.gameday.stretch; lane.querySelectorAll('.ball').forEach((b) => b.remove());
    this.balls = s.beats.map((b) => { const e = document.createElement('span'); e.className = 'ball'; e.innerHTML = `<b>${esc(b.word)}</b>`; lane.appendChild(e); return { b, e, x: null, hit: null }; }); $('call').textContent = 'Tap on the plate'; el.hidden = false;
  }
  /** What a tap was worth, said over the plate. */
  sung(q) { const c = $('call'), n = this.game.sim.gameday.stretch.combo; c.textContent = q === 'great' ? (n > 3 ? `Right on! ×${n}` : 'Right on!') : q === 'good' ? (n > 3 ? `Good! ×${n}` : 'Good!') : 'Listen for it'; c.className = `call ${q}`; void c.offsetWidth; c.classList.add('hit'); }
  _stretchFrame(dt) {
    const gd = this.game.sim.gameday, on = !!gd && gd.phase === 'stretch'; if (!on) { if (!$('stretch').hidden) $('stretch').hidden = true; return; } if (this.stretchOff > 0 && (this.stretchOff -= dt) <= 0) $('stretch').hidden = true;
    const w = $('lane').clientWidth, plate = w * 0.2, speed = Math.min(210, w * 0.5); for (const o of this.balls || []) { const x = Math.round((plate + (o.b.t - gd.pt) * speed) * 2) / 2, show = x > -60 && x < w + 60 && !(o.b.hit && gd.pt > o.b.t + 0.35);
      if (o.x !== x) { o.x = x; o.e.style.transform = `translateX(${o.b.hit ? plate : x}px)`; o.e.style.visibility = show ? 'visible' : 'hidden'; } if (o.hit !== o.b.hit) { o.hit = o.b.hit; o.e.dataset.hit = o.b.hit || ''; } const late = !o.b.hit && gd.pt > o.b.t + 0.2; if (o.late !== late) { o.late = late; o.e.dataset.late = late ? '1' : ''; } }
  }
  /** The one-tap strip over the bar: the job you could pick up, and one for each groundskeeper standing free. */
  nextStrip(sim) {
    const on = sim.mode === 'day' && !sim.daily && !this.kind && !this.game.paused && !(this.cardT > 0) && !(sim.drive && sim.drive.phase !== 'home') && (sim.tutorial >= 3 || sim.day > 1), n = on ? sim.nextUp() : null, el = $('next');
    const SHORT = { 'mow:outfield': 'Mow the outfield', 'mow:infield': 'Mow the infield', 'mow:foul': 'Mow foul grass', 'drag:skin': 'Drag the dirt', 'rake:mound': 'Rake the mound', 'chalk:lines': 'Chalk the lines', 'water:grass': 'Water the grass' };
    const queued = on && sim.nextTool, list = !on ? [] : [...(queued ? [{ id: 'q', name: 'You, next', key: queued }] : n.you ? [{ id: 'you', name: 'You', key: n.you }] : []), ...n.crew], key = list.map((j) => j.id + j.key).join('|');
    if (this.cache.next === key) return; this.cache.next = key; el.hidden = !list.length; document.body.toggleAttribute('data-next', !!list.length);
    el.innerHTML = list.map((j) => `<button class="crewchip nextchip" type="button" data-who="${j.id}" data-key="${j.key}" ${j.id === 'q' ? 'disabled' : ''}><b>${esc(j.id === 'you' || j.id === 'q' ? j.name : `Send ${j.name}`)}</b><span>${SHORT[j.key]}</span></button>`).join('');
  }

  /** Called every frame; touches the DOM only when something it shows has changed. */
  update(dt) {
    const g = this.game, sim = g.sim, cond = sim.cond, body = document.body;
    if (body.dataset.mode !== sim.mode && body.dataset.mode !== 'loading') { body.dataset.mode = sim.mode; if (sim.mode !== 'day' && this.kind && this.kind !== 'settings') this.close(); this.onMode(); }
    this.set('day-n', sim.daily ? 'BLIMP' : `DAY ${sim.day}`); this.set('bucks', String(sim.bucks)); this.clock(sim); if (cond) this.set('field', `${Math.round(cond.field * 100)}%`);
    this.set('speed', `${g.speed}×`); const paused = g.paused; if (this.cache.paused !== paused) { this.cache.paused = paused; $('pause').setAttribute('aria-pressed', String(paused)); $('pause').setAttribute('aria-label', paused ? 'Resume' : 'Pause'); }
    if (this.toastT > 0 && (this.toastT -= dt) <= 0) $('toast').hidden = true;
    if (this.cardT > 0 && ((this.cardT -= dt) <= 0 || this.kind)) this.hideCard();
    { const on = sim.mode === 'gameday' && sim.gameday && sim.gameday.phase === 'blimp'; if (this.cache.bc !== on) { this.cache.bc = on; const b = $('broadcast'); b.hidden = !on; if (on) { $('bc-look').textContent = sim.gameday.look; const st = sim.gameday.stars; $('bc-stars').textContent = '★'.repeat(st) + '☆'.repeat(3 - st); $('bc-stars').setAttribute('aria-label', `${st} of 3 stars`); const say = sim.gameday.remark; $('bc-say').textContent = say; $('bc-say').hidden = !say; $('bc-say').className = sim.gameday.stripes || ''; } } }
    const gd = sim.gameday, cap = sim.mode === 'gameday' && gd && gd.phase !== 'blimp' ? gd.caption : ''; if (this.cache.cap !== cap) { this.cache.cap = cap; $('caption').textContent = cap; $('caption').hidden = !cap; }
    { const on = !!g.renderer.follow && sim.mode === 'day'; if (this.cache.cam !== on) { this.cache.cam = on; $('recenter').hidden = !on; } }
    // the action button: what E, or a tap, would do from where you stand
    { const n = g.paused || this.cardT > 0 ? null : g.nearby(), key = n ? `${n.kind}${n.label}${n.why ? 1 : ''}` : ''; if (this.cache.act !== key) { this.cache.act = key; const b = $('act'); b.hidden = !n; document.body.toggleAttribute('data-act', !!n); if (n) { b.dataset.off = n.why ? '1' : ''; $('act-t').textContent = n.label; } } }
    // onboarding prompts: one line, tied to what is on the field
    let prompt = '', hint = null;
    const dv = sim.drive;
    if (sim.mode === 'day' && dv && dv.tool && dv.phase !== 'home') {   // a hand tool: one line on how it goes, until you have the hang of it
      if (!this.kind && !paused && dv.phase === 'drive' && dv.progress < 0.3 && sim.day < 4) prompt = { mat: 'Walk the mat over the scuffed dirt. It swings along behind you.', rake: 'Rake the mound, then the dirt round the plate.', push: 'Walk it up and down. It finds its own lanes.', chalker: 'Follow the faded lines. The chalker keeps to them.' }[dv.slot];
    } else if (sim.mode === 'day' && dv && dv.phase !== 'home' && !this.kind && !paused) {
      const n = sim.hand.list.length, a = cond ? cond.areas : {};
      if (dv.phase === 'out') prompt = sim.tutorial <= 1 ? 'Rolling out to the grass…' : '';
      else if (dv.phase === 'drive') {
        if (sim.tutorial === 1) prompt = touch ? 'Push up to drive, lean to steer, pull back to swing round.' : 'W drives, A and D steer, S swings you round.';
        else if (sim.tutorial === 2) prompt = n < 4 ? 'That’s a stripe. Turn at the wall, come back beside it.' : 'Keep it steady and the grass sings. Park it any time: the crew will finish.';
        else if (dv.guide === 'design' && dv.showGuide && a.outfield < 0.97) prompt = 'Drive up and down every lane: the deck lays your drawing as you go.';
        else if (dv.guide === 'design' && dv.showGuide && dv.stage === 'trace' && !sim.mowedDesign) prompt = 'Now drive up and down the lanes over your drawing.';
        else if (a.outfield >= 0.97 && a.foul >= 0.97) prompt = 'All cut. Park it whenever you like.';
      }
    } else if (sim.mode === 'day' && !this.kind && !paused && !(this.cardT > 0)) {
      const f = sim.freeWorker(), busy = Object.keys(sim.jobs).length;
      if (sim.tutorial === 0) { prompt = sim.me.path ? '' : sim.me.near(...NAV.park.rider, 21) ? 'That’s the one. Hop on.' : touch ? 'Walk over to the mower. Drag a thumb down here to go.' : 'Walk over to the mower: WASD to go, drag to look.'; hint = 'outfield'; }
      else if (sim.tutorial === 3 && f) { if (cond && cond.areas.outfield < 0.97 && !sim.equip.rider && !sim.jobs['mow:outfield']) { prompt = `${f.name} can finish the outfield. Have a word, or find it under Tasks.`; hint = 'outfield'; } else { prompt = `${f.name} is free. Send somebody out, or pick up a tool yourself.`; hint = 'skin'; } }
      else if (sim.tutorial === 4 && sim.doneToday >= 2 && !busy && !sim.equip.rider) prompt = `The gates open at ${clockText(sim.gate, true)} on their own.${this.fitSoon() === 'fits' ? ' Ready sooner? Open early for a little extra.' : ' Or open them yourself when you’re happy.'}`;
      else if (sim.dh && sim.clock < sim.gate - 30) { prompt = `Between games. Touch up the patches before ${clockText(sim.gate, true)}.`; hint = cond && cond.areas.outfield < 0.97 && !sim.equip.rider ? 'outfield' : null; }
      else if (sim.tutorial >= 5 && sim.clock < DAY.START + 75 && !busy && !sim.equip.rider && sim.card.hero && cond && cond.areas.outfield < 0.97) { prompt = sim.card.hero === 'trace' ? 'Draw for the blimp tonight: Tasks, then the outfield.' : sim.card.hero === 'touchup' ? 'Cool night. Drive out and touch up the worn patches.' : sim.card.event === 'tv' ? 'Cut the outfield yourself: the cameras want rolled stripes.' : 'Take the mower out yourself, and send the crew elsewhere.'; hint = 'outfield'; }
      else if (sim.tutorial >= 5 && sim.designsOpen() && !sim.designsMowed && !sim.jobs['mow:outfield'] && !sim.equip.rider) { prompt = 'New: draw something for the blimp. Tasks, then the outfield.'; hint = 'outfield'; }
      else if (sim.tutorial >= 5 && !busy && !sim.equip.rider && !sim.dh && cond && cond.field >= 0.9 && sim.gate - sim.clock >= DAY.EARLY_STEP) prompt = `Park’s ready. Open now for a +${Math.min(DAY.EARLY_MAX, Math.floor((sim.gate - sim.clock) / DAY.EARLY_STEP) * DAY.EARLY_PAY)} early bonus.`;
    } else if (paused && sim.mode === 'day' && !this.kind) prompt = 'Paused. The grass will wait.';
    if (this.mapOn && !this.kind && sim.mode === 'day' && !paused) prompt = sim.daily ? 'Tap the outfield to draw.' : 'Tap a part of the field to give out a job.';
    if (this.promptKey !== prompt) { this.promptKey = prompt; const p = $('prompt'); p.textContent = prompt; p.hidden = !prompt; }
    g.renderer.hint = this.kind ? null : hint; { const m = g.renderer.marks; m.length = 0; if (sim.mode === 'day' && !dv) { if (g.goal) m.push({ x: g.goal[0], y: g.goal[1], z: 2, small: true }); if (sim.tutorial === 0 && !sim.me.near(...NAV.park.rider, 21)) m.push({ x: NAV.park.rider[0], y: NAV.park.rider[1], z: 16 }); } }
    { const on = sim.mode === 'day' && !!dv && dv.phase !== 'home'; if (this.cache.drv !== on) { this.cache.drv = on; $('drivebar').hidden = !on; $('crewstrip').hidden = !on; $('bar').hidden = on; document.body.toggleAttribute('data-driving', on); if (on && this.kind && this.kind !== 'settings') this.close(); }
      if (on) this.strip(sim);
      if (on) { const a = cond ? cond.areas : { outfield: 0 }; let len = 0, ql = 0; for (const s of sim.hand.list) if (s.of) { len += s.len; ql += s.len * s.q; }
        this.set('d-l1', dv.tool ? 'DONE' : 'CUT'); this.set('d-l2', dv.tool ? 'PAYS' : 'LINES');
        this.set('d-cut', `${Math.round((dv.tool ? dv.progress : a.outfield) * 100)}%`); this.set('d-true', dv.tool ? (sim.paid[dv.key] ? '–' : String(sim.jobPay(dv.key))) : len ? `${Math.round(ql / len * 100)}%` : '–');
        const home = dv.phase === 'sweep', guide = dv.showGuide && !!dv.guide; if (this.cache.dh !== home) { this.cache.dh = home; $('d-park').disabled = home; $('d-park').textContent = home ? 'All done' : dv.tool ? 'Put it back' : 'Park it'; } if (this.cache.dt !== !!dv.tool) { this.cache.dt = !!dv.tool; if (!home) $('d-park').textContent = dv.tool ? 'Put it back' : 'Park it'; }
        if (this.cache.dg !== guide) { this.cache.dg = guide; $('d-guide').setAttribute('aria-pressed', String(guide)); } $('d-guide').hidden = !dv.guide; } }
    // the groove, the lost and found, the strip of what is next, the stretch
    { const gr = sim.groove, lv = sim.mode === 'day' && dv && dv.driving && !(this.toastT > 0) && !(this.findT > 0) && gr.v > 0.04 ? gr.level : -1, fill = lv < 0 ? '' : `${lv}:${Math.round(gr.v * 40)}`; if (this.cache.gr !== fill) { this.cache.gr = fill; const el = $('groove'); el.hidden = lv < 0; if (lv >= 0) { el.dataset.level = lv; const st = [0, ...GROOVE.STEPS]; [...el.querySelectorAll('i')].forEach((b, i) => b.style.setProperty('--f', Math.max(0, Math.min(1, (gr.v - st[i]) / (st[i + 1] - st[i]))).toFixed(2))); this.set('groove-t', ['Finding the tune', 'Humming along', 'In the groove', 'The grass is singing'][lv]); } } }
    if (this.findT > 0 && (this.findT -= dt) <= 0) $('findcard').hidden = true;
    { const show = sim.mode === 'day' && !sim.daily && !(this.cardT > 0) && !(this.findT > 0), n = FINDS.filter((f) => sim.found[f.id]).length; if (this.cache.fs !== show) { this.cache.fs = show; $('finds').hidden = !show; } if (this.cache.fn !== n) { this.cache.fn = n; $('finds-n').textContent = n; $('finds').setAttribute('aria-label', `Lost and found: ${n} of ${FINDS.length}`); } }
    this._stretchFrame(dt);
    if ((this.nextT = (this.nextT || 0) - dt) <= 0 || !!this.kind !== this.cache.nk || g.paused !== this.cache.np || !!dv !== this.cache.nd) { this.cache.nd = !!dv; this.nextT = 0.3; this.cache.nk = !!this.kind; this.cache.np = g.paused; this.nextStrip(sim); }
    { const raw = !(cond && cond.field >= 0.9); if (this.cache.raw !== raw) { this.cache.raw = raw; $('open-gates').classList.toggle('enamel--quiet', raw); } }   // the gates only call out once the park is ready
    if ((this.tick -= dt) <= 0) { this.tick = 0.4; if (this.kind === 'worker') { const s = $('w-status'); if (s) s.textContent = sim.statusOf(sim.worker(this.ctx.id)); } else if (this.kind === 'tasks' || this.kind === 'crew' || (this.kind === 'area' && sim.jobs[JOB_OF_AREA[this.ctx.area]])) this.render(); }
  }

  /** Something to look forward to: the next thing your bucks can buy and how close it is, and the set nearest done. */
  goalLine(sim) {
    const open = UPGRADES.filter((u) => sim.canBuy(u)).sort((a, b) => a.cost - b.cost), can = open.filter((u) => u.cost <= sim.bucks), u = can.length ? can[can.length - 1] : open[0];
    const near = SETS.map((s) => ({ s, n: setCount(sim.found, s.id) })).filter((o) => o.n > 0 && o.n < 6).sort((a, b) => b.n - a.n)[0]; if (!u && !near) return ''; const bar = (f) => `<i class="goalbar"><i style="width:${Math.round(Math.min(1, f) * 100)}%"></i></i>`;
    return `<div class="goals">${u ? `<div><span>${can.length ? 'You can buy' : 'Saving for'} <b>${esc(u.name)}</b></span><span>${Math.min(sim.bucks, u.cost)} / ${u.cost}</span>${bar(sim.bucks / u.cost)}</div>` : ''}${near ? `<div><span>Lost and found <b>${esc(near.s.name)}</b></span><span>${near.n} / 6</span>${bar(near.n / 6)}</div>` : ''}</div>`;
  }
  onMode() {
    const sim = this.game.sim; if (sim.mode !== 'day') this.showMap(false); $('skip').hidden = sim.mode !== 'gameday'; const sum = $('summary');
    if (sim.mode === 'summary') { const s = sim.summary, row = (r) => `<div><span>${esc(r.label)}</span><b>${gem}${r.v}</b></div>`, ord = (n) => n + (['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) ? 0 : n % 10 < 4 ? n % 10 : 0] || 'th');
      const table = s.table.map((t, i) => `<div class="${t.us ? 'us' : ''}"><span>${i + 1}</span><span>${esc(t.name)}</span><span>${t.w}–${t.l}</span></div>`).join('');
      // the season's end and the postseason: a top-two finish earns a home series; the series ends in a title or a winter
      const p = s.post, series = p && p.g ? `Series ${p.w}–${p.l}` : '', opens = (s.seasonOver && !p) || (p && p.over);
      const nx = s.next, news = opens ? seasonNews(s.season + 1) : null, nextLine = `<div class="nextcard"><small>${opens ? `SEASON ${s.season + 1} OPENS` : nx.post ? `POSTSEASON · GAME ${nx.post} OF 3` : 'TOMORROW'} · VS ${esc(nx.opp.short.toUpperCase())} · GATES ${clockText(nx.gate, true)}</small><b>${nx.event ? esc(EVENTS[nx.event].name) : 'A plain night'}</b><p>${esc(nx.event ? nx.text : `The ${nx.opp.name} are in town.`)}${HERO[nx.hero] ? ` ${esc(HERO[nx.hero])}` : ''}${weighs(nx)}</p>${news ? `<p class="news">${esc(news)}</p>` : ''}</div>`;
      const end = p && p.g ? (p.over ? `<p class="pennant">${p.w > p.l ? `Champions! The Clovers take the series ${p.w}–${p.l}. A banner with a gold star goes up on the right-field wall.` : `The ${esc(p.opp.short)} take the series ${p.l}–${p.w}. Season over, and a good one.`}</p>` : '')
        : s.seasonOver ? `<p class="pennant">${s.pennant ? 'Pennant! A banner goes up on the wall.' : `Season over: ${ord(s.place)} place.`}${p ? ` Top two: a home series against the ${esc(p.opp.short)}, best of three.` : ''}</p><div class="table">${table}</div>` : '';
      sum.innerHTML = `<small>${p && p.g ? `POSTSEASON · GAME ${p.g} · ${series.toUpperCase()}` : `SEASON ${s.season} · GAME ${s.game} OF ${SEASON_GAMES}`}</small><h2>${s.win ? 'Clovers win' : `${esc(s.opp.short)} win`}</h2><p class="score">Clovers ${s.home}, ${esc(s.opp.short)} ${s.away} · ${p && p.g ? series : `${s.record.w}–${s.record.l}, ${ord(s.place)} of 6`}</p>${end}${(s.story || []).length ? `<div class="story"><small>WHAT YOUR FIELD DID TONIGHT</small>${s.story.map((x) => `<p class="${x.good ? 'ok' : x.good === false ? 'no' : 'held'}">${esc(x.text)}</p>`).join('')}</div>` : ''}<div class="ledger">${s.rows.map(row).join('')}<div class="total"><span>Today</span><b>${gem}${s.total}</b></div></div>${this.goalLine(sim)}${nextLine}<div class="actions"><button class="enamel enamel--quiet" id="postcard" type="button">Postcard</button><button class="enamel" id="next-day" type="button">Next morning</button></div>`;
      sum.hidden = false; requestAnimationFrame(() => { sum.dataset.ready = '1'; });
    } else { sum.hidden = true; delete sum.dataset.ready; }
    this.game.reframe();
  }
}
