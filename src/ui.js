// The interface: a compact top bar, a bottom bar, one small sheet at a time. The stadium stays the subject.
import { UPGRADES, PATTERNS, PAY, SEASON_GAMES, EVENTS, DAY, SKILL } from './config.js';
import { clockText, seasonNews } from './season.js';
import { AREAS } from './geometry.js';
import { JOBS, JOB_OF_AREA, ST, isRider, SPLIT_GUIDE } from './sim.js';
import { STAMPS, stamp, emptyDesign, countCells, PAINTABLE, COLS, ROWS, cellCenter } from './design.js';
import { region, RG } from './geometry.js';
import { makePostcard, sharePostcard } from './postcard.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const X = '<svg viewBox="0 0 18 18" aria-hidden="true"><path d="M3 3l12 12M15 3L3 15"/></svg>';
const gem = '<i class="gem" aria-hidden="true"></i>';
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
    this.game = game; this.kind = null; this.ctx = null; this.cache = {}; this.tick = 0; this.toastT = 0; this.promptKey = '';
    const g = game, click = (id, fn) => $(id).addEventListener('click', (e) => { g.sound.unlock(); g.sound.click(); fn(e); });
    click('start', () => g.start());
    click('tab-crew', () => this.toggle('crew')); click('tab-tasks', () => this.toggle('tasks')); click('tab-shop', () => this.toggle('shop')); click('chip-field', () => this.toggle('tasks'));
    click('settings', () => this.toggle('settings')); click('pause', () => g.togglePause()); click('speed', () => g.cycleSpeed());
    click('open-gates', () => this.gates()); click('d-park', () => g.park()); click('d-guide', () => { const d = g.sim.drive; if (d) d.showGuide = !d.showGuide; }); click('today', () => { this.hideCard(); this.open('tasks'); }); click('skip', () => g.skipGame()); click('recenter', () => { const m = $('recenter').dataset.mode; if (m === 'wide') g.setDirector(false); else if (m === 'follow') g.setDirector(true); else g.renderer.reset(); });
    $('crewstrip').addEventListener('click', (e) => { const b = e.target.closest('[data-w]'); if (!b) return; g.sound.unlock(); g.sound.click(); const w = g.sim.worker(b.dataset.w); if (!w) return; if (w.state === ST.IDLE) this.open('tasks', { worker: w.id }); else this.openWorker(w.id); });
    $('sheet').addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (!b || b.disabled) return; g.sound.unlock(); g.sound.click(); this.act(b.dataset.act, b.dataset.arg); });
    $('sheet').addEventListener('input', (e) => { if (e.target.id === 'volume') g.setVolume(e.target.value / 100); });
    $('summary').addEventListener('click', (e) => { if (e.target.closest('#next-day')) { g.sound.click(); g.nextDay(); } else if (e.target.closest('#postcard')) { g.sound.click(); this.postcard(); } });
    this.bindPad();
    addEventListener('keydown', (e) => { if (/^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return; const k = e.key;
      if (g.sim.mode === 'title' && (k === ' ' || k === 'Enter')) { e.preventDefault(); g.sound.unlock(); g.start(); return; }
      if (k === 'Escape') this.close(); else if (k === ' ') { e.preventDefault(); g.togglePause(); } else if (k === '1' || k === '2' || k === '4') g.setSpeed(+k); else if (k === '0') g.renderer.reset();
      else if (g.sim.mode === 'day' && !e.target.closest('button, a')) { const kk = k.toLowerCase(); if (k === 'Enter' || kk === 't') this.toggle('tasks'); else if (kk === 'c') this.toggle('crew'); else if (kk === 's') this.toggle('shop'); else if (kk === 'g') this.gates(); }
      else if (g.sim.mode === 'summary' && k === 'Enter') g.nextDay(); else if (g.sim.mode === 'gameday' && k === 'Enter') g.skipGame(); });
  }

  // ---- sheets ------------------------------------------------------------------------------------------

  toggle(kind) { if (this.kind === kind) this.close(); else this.open(kind); }
  /** Drawing, shopping and settings stop the clock: the grass will wait while you think. */
  holds() { return this.kind === 'design' || this.kind === 'shop' || this.kind === 'settings'; }
  /** The day chip: the time, and a little dial with the time left before the gates shaded brass. */
  clock(sim) {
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
  open(kind, ctx = {}) { this.kind = kind; this.ctx = ctx; this.render(); const s = $('sheet'); s.hidden = false; s.dataset.kind = kind; s.scrollTop = 0; this.sync(); this.game.reframe(); }
  close() { if (!this.kind) return; this.kind = null; this.ctx = null; $('sheet').hidden = true; delete $('sheet').dataset.kind; this.sync(); this.game.reframe(); }
  /** How much of the bottom of the screen the open sheet covers (portrait), so the park can be framed above it. */
  cover() { const s = $('sheet'); if (s.hidden || innerWidth > innerHeight) return 0; return innerHeight - s.getBoundingClientRect().top; }
  sync() {
    const r = this.game.renderer, k = this.kind, c = this.ctx || {};
    r.selected = k === 'area' ? c.area : k === 'worker' ? c.id : c.worker || null; r.preview = k === 'design' ? { area: 'outfield', pattern: 'design' } : k === 'area' && JOBS[JOB_OF_AREA[c.area]].patterned ? { area: c.area, pattern: c.pattern } : null; if (k === 'design') r.selected = null;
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
      else { h += `<button class="enamel" type="button" data-act="assign" ${why ? 'disabled' : ''}>${why || !who ? esc(def.label) : `Send ${esc(who.name)}`}</button>`; if (why) h += `<p class="why">${esc(why)}.</p>`; else if (sim.paid[key]) h += `<p class="sub center">Already paid for today. Do it again for the love of it.</p>`; }
      if (!active && v < 0.97 && c.pattern !== 'design') h += `<p class="cost">${this.costLine(key, who, def.patterned ? c.pattern : null)}</p>`;
    } else if (this.kind === 'design') {
      const n = countCells(sim.design), who = c.worker ? sim.worker(c.worker) : sim.freeWorker(), why = sim.blocked('mow:outfield', c.worker || undefined);
      h += this.head('Draw for the blimp', 'Paint with a finger. Pinch to zoom in.') + `<div class="padview" id="padview"><canvas class="pad" id="pad" width="${COLS * 20}" height="${ROWS * 20}" aria-label="Outfield drawing pad. Pinch to zoom."></canvas><div class="padzoom"><button type="button" class="pz" data-act="padzoom" data-arg="out" aria-label="Zoom out">−</button><button type="button" class="pz" data-act="padzoom" data-arg="in" aria-label="Zoom in">+</button></div></div>`;
      h += `<div class="opts" role="group" aria-label="Brush"><button class="opt" type="button" data-act="tool" data-arg="paint" aria-pressed="${c.tool !== 'erase'}">Paint</button><button class="opt" type="button" data-act="tool" data-arg="erase" aria-pressed="${c.tool === 'erase'}">Erase</button>${Object.entries(STAMPS).map(([id, st]) => `<button class="opt" type="button" data-act="stamp" data-arg="${id}">${esc(st.name)}</button>`).join('')}<button class="opt" type="button" data-act="clear">Clear</button></div>`;
      // a groundskeeper does it all, or you do: one pass up and down the lanes lays it, the drawing as you go (on an outfield
      // already cut, you go over just the drawing's squares)
      const dwhy = sim.driveBlocked('design'), laid = cond.areas.outfield >= 0.97;
      h += `<div class="actions"><button class="enamel enamel--quiet" type="button" data-act="back">Back</button><button class="enamel enamel--quiet" type="button" data-act="mow-design" ${why || !n ? 'disabled' : ''}>${!n || why ? 'Send the crew' : `${esc(who.name)} does it all`}</button></div>`
        + `<div class="actions"><button class="enamel" type="button" data-act="drive-design" ${dwhy || !n ? 'disabled' : ''}>${!n ? 'Draw first' : laid ? 'Trace it yourself' : 'Drive it yourself'}</button></div>`;
      if (n && (dwhy || why)) h += `<p class="why">${esc(dwhy || why)}.</p>`;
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
      h += `<div class="actions"><button class="enamel enamel--quiet" type="button" data-act="watch" data-arg="${w.id}">${this.game.renderer.follow === w.id ? 'Stop watching' : 'Watch'}</button>${w.job ? `<button class="enamel enamel--quiet" type="button" data-act="cancel" data-arg="${w.id}">Call it off</button>` : ''}</div>`;
      if (w.state === ST.IDLE && sim.mode === 'day') h += `<p class="sub" style="text-align:center;margin-top:12px">Tap part of the field to give ${esc(w.name)} a job.</p>`;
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
        h += `<button class="row" type="button" data-act="goto" data-arg="${def.area}"><span><b>${esc(def.label)}${tag}</b><span>${pips(v)}${esc(word(AREAS[def.area].kind, v))}${done || job ? '' : takes(key)}</span></span><span class="state ${done && !job ? 'ok' : ''}">${job ? `${esc(job.worker.name)} · ${Math.round(sim.jobProgress(job) * 100)}%` : done ? 'Done' : sim.paid[key] ? 'Touch up' : `${gem}${sim.jobPay(key)}`}</span></button>`; }
      h += '</div>';
    } else if (this.kind === 'shop') {
      // the long arc: what is in reach now, and what each locked row waits on (bought first, or a groundskeeper hired)
      const item = (u) => { const own = sim.upgrades[u.id], open = sim.canBuy(u), can = open && sim.bucks >= u.cost, need = u.needs && !sim.upgrades[u.needs] ? UPGRADES.find((x) => x.id === u.needs).name : u.who && !sim.workers.some((w) => w.id === u.who) ? 'Hire Pearl' : null;
        return `<button class="row" type="button" data-act="buy" data-arg="${u.id}" ${own || !can ? 'disabled' : ''}><span><b>${esc(u.name)}</b><span>${esc(need && !own ? `After ${need}. ${u.blurb}` : u.blurb)}</span></span><span class="state ${own ? 'ok' : 'price'}">${own ? 'Owned' : gem + u.cost}</span></button>`; };
      const group = (kind, title) => `<p class="group">${title}</p><div class="rows">${UPGRADES.filter((u) => u.kind === kind).map(item).join('')}</div>`;
      h += this.head('Equipment shed', `You have ${sim.bucks} Grounds Bucks`) + group('equipment', 'Equipment') + group('crew', 'The crew') + group('ballpark', 'Charm') + group('park', `The park · ${sim.fans().toLocaleString('en-US')} seats`);
    } else if (this.kind === 'settings') {
      const st = this.game.settings; h += this.head('Settings', `Season ${sim.card.season}, game ${sim.card.game} · all-time ${sim.record.w}–${sim.record.l}`);
      h += `<div class="set"><span>Sound</span><button class="opt" type="button" data-act="mute" aria-pressed="${!st.muted}">${st.muted ? 'Off' : 'On'}</button></div><label class="set"><span>Volume</span><input id="volume" type="range" min="0" max="100" value="${Math.round(st.volume * 100)}" aria-label="Volume"></label>`;
      h += `<div class="set"><span>Steering</span><span class="seg"><button class="opt" type="button" data-act="steer" data-arg="under" aria-pressed="${st.steer !== 'on'}">Under the mower</button><button class="opt" type="button" data-act="steer" data-arg="on" aria-pressed="${st.steer === 'on'}">On it</button></span></div>`;
      h += `<div class="set"><span>Camera</span><button class="opt" type="button" data-act="recenter">Whole park</button></div><div class="set"><span>Progress</span><button class="opt" type="button" data-act="${c.confirm ? 'reset-yes' : 'reset'}">${c.confirm ? 'Yes, start over' : 'Start over'}</button></div>`;
      if (c.confirm) h += `<p class="why">This clears your days, bucks, upgrades and the field. Tap again to confirm.</p>`;
      // save codes: this morning's park as text, to carry to another device
      h += `<div class="set"><span>Save code</span><span class="seg"><button class="opt" type="button" data-act="code-out" aria-pressed="${!!c.code}">Copy code</button><button class="opt" type="button" data-act="code-in" aria-pressed="${!!c.load}">Load a code</button></span></div>`;
      if (c.code) { const d = sim.codeState(); h += `<textarea class="code" readonly aria-label="Your save code" rows="3">${esc(c.code)}</textarea><p class="sub">Your park as of this morning: day ${d.day}, ${d.bucks} Grounds Bucks. Keep the code somewhere safe.</p>`; }
      if (c.load) h += `<textarea class="code" id="code-in" aria-label="Paste a save code" rows="3" placeholder="Paste a code that starts with GC5."></textarea><button class="enamel" type="button" data-act="code-load">Load this park</button><p class="${c.err ? 'why' : 'sub'}">${esc(c.err || 'This replaces the park on this device. Its morning starts afresh.')}</p>`;
      if (this.game.logo) h += `<div class="logo" role="img" aria-label="GROUNDS CREW, Cloverfield Park">${this.game.logo}</div>`;
      h += `<p class="about">Tap the field or a groundskeeper. Drag to look around, pinch to zoom, double-tap to see the whole park. Keys: Enter or T tasks, C crew, S shop, G gates, Space pause, 1/2/4 speed.<br><span class="haveanapp-byline" data-haveanapp>GROUNDS CREW <a class="haveanapp-byline__by" href="https://haveanapp.com" rel="noopener" target="_blank">by HaveAnApp</a></span></p>`;
    } else if (this.kind === 'unfinished') {
      const pct = Math.round(c.check.field * 100); h += this.head('Open the gates?', c.check.busy ? 'The crew is still out there.' : `The field is at ${pct}%.`);
      h += `<p class="sub">${c.check.busy ? 'They will put their gear away and clear the field first. ' : ''}${pct < 90 ? 'A rougher field means a smaller craftsmanship bonus, nothing worse.' : 'Looks ready.'}</p><div class="actions"><button class="enamel enamel--quiet" type="button" data-act="close">Keep working</button><button class="enamel" type="button" data-act="gates-yes">Open them</button></div>`;
    }
    el.innerHTML = h; if (this.kind === 'design') { this.drawPad(); this.applyPadZoom(); }
  }

  act(act, arg) {
    const g = this.game, sim = g.sim, c = this.ctx;
    switch (act) {
      case 'close': this.close(); break;
      case 'area': c.area = arg; c.pattern = sim.patterns[arg] || 'classic'; this.render(); this.sync(); g.reframe(); break;
      case 'pattern': c.pattern = arg; this.render(); this.sync(); break;
      case 'draw': this.padZ = { s: 1, x: 0, y: 0 }; this.open('design', { worker: c.worker, tool: 'paint', from: c }); g.renderer.focus([0, 250]); g.renderer.userMoved = false; break;
      case 'tool': c.tool = arg; this.render(); this.drawPad(); break;
      case 'padzoom': { const v = $('padview'); if (v) this.zoomPad(arg === 'in' ? 1.6 : 1 / 1.6, v.clientWidth / 2, v.clientHeight / 2); break; }
      case 'stamp': sim.setDesign(stamp(arg), STAMPS[arg].name); this.render(); this.drawPad(); this.sync(); break;
      case 'clear': sim.setDesign(emptyDesign(), 'Your design'); this.render(); this.drawPad(); this.sync(); break;
      case 'back': { const from = c.from || { areas: ['outfield'], area: 'outfield' }; this.open('area', { ...from, pattern: countCells(sim.design) ? 'design' : sim.patterns.outfield }); break; }
      case 'mow-design': { const res = sim.assign(c.worker || (sim.freeWorker() || {}).id, 'mow:outfield', 'design'); if (res.ok) { this.close(); g.saveSoon(); } else this.toast(res.reason); break; }
      case 'drive': g.drive(c.area === 'outfield' ? c.pattern : sim.patterns.outfield); break;
      case 'drive-design': g.drive('design'); break;
      case 'split': { const who = c.worker || (sim.freeWorker() || {}).id; if (!g.drive(c.pattern)) break; const res = sim.assign(who, 'mow:outfield', c.pattern); if (!res.ok) this.toast(res.reason); g.saveSoon(); break; }
      case 'water': this.open('water', { worker: c && c.worker }); break;
      case 'assign-water': { const res = sim.assign(c.worker || (sim.freeWorker() || {}).id, 'water:grass'); if (res.ok) { this.close(); g.saveSoon(); } else { this.toast(res.reason); this.render(); } break; }
      case 'steer': g.setSteer(arg); this.render(); break;
      case 'assign': { const key = JOB_OF_AREA[c.area], res = sim.assign(c.worker || (sim.freeWorker() || {}).id, key, c.pattern); if (res.ok) { this.close(); g.saveSoon(); } else { this.toast(res.reason); this.render(); } break; }
      case 'cancel': sim.cancel(arg); this.render(); break;
      case 'watch': g.renderer.follow = g.renderer.follow === arg ? null : arg; if (g.renderer.follow) { g.renderer.userMoved = true; this.close(); } else { g.renderer.reset(); this.render(); } break;
      case 'worker': g.renderer.focus([sim.worker(arg).x, sim.worker(arg).y]); this.openWorker(arg); break;
      case 'goto': g.renderer.focus(AREAS[arg].focus); this.openArea([arg], c && c.worker); break;
      case 'buy': if (sim.buy(arg)) { const u = UPGRADES.find((x) => x.id === arg); this.render(); g.saveSoon(); this.toast(u.who ? `${sim.worker(u.who).name}: ${u.name.split(':')[0].toLowerCase()} done.` : `${u.name} is yours.`);
        // something to see: the camera goes to it (training and the pattern book stay in the shed)
        const at = { bunting: [0, -90], flowers: [0, -120], ivy: [0, 330], crew3: [-205, 80], tarp: [0, 90], sprinklers: [0, 250], bleachers: [0, 400], scoreboard: [0, 440], upperdeck: [0, -100], mower: [-245, 96], mat: [-215, 96], liner: [-215, 96] }[arg];
        if (at) { this.close(); g.renderer.focus(at, g.renderer.home.s * (arg === 'bleachers' || arg === 'upperdeck' ? 1.2 : 1.7)); } } break;
      case 'mute': g.setMuted(!g.settings.muted); this.render(); break;
      case 'recenter': g.renderer.reset(); this.close(); break;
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
    return h;
  }
  tonightBlock() { const sim = this.game.sim, c = sim.card; if (!c.event) return `<p class="tonight"><b>Tonight:</b> the ${esc(c.opp.name)}. Game ${c.game} of ${SEASON_GAMES}. Gates at ${clockText(sim.gate, true)}.</p>`; const met = sim.cardMet();
    return `<p class="tonight"><b>Tonight, ${esc(c.opp.short)}:</b> ${esc(c.text)}${c.bonus ? ` <span class="${met ? 'ok' : 'no'}">${met ? `✓ +${c.bonus}` : `+${c.bonus} if done`}</span>` : met ? ' <span class="ok">✓</span>' : ''}${weighs(c)}</p>`; }
  /** Show tonight's card for a few seconds at the start of a day. */
  showCard() { const sim = this.game.sim, c = sim.card, el = $('today'), hero = HERO[c.hero] ? `<em>${HERO[c.hero]}</em>` : ''; const plan = this.planLine(); const news = !c.post && c.game === 1 ? seasonNews(c.season) : null; el.innerHTML = `<b>vs ${esc(c.opp.name)} <span>${c.post ? `POSTSEASON · GAME ${c.post} OF 3${c.post > 1 ? ` · <span class="nw">SERIES ${sim.post.w}–${sim.post.l}</span>` : ''}` : `GAME ${c.game} OF ${SEASON_GAMES}`} · <span class="nw">GATES ${clockText(sim.gate, true)}</span></span></b>${news ? `<p class="news">${esc(news)}</p>` : ''}${sim.night && sim.night.note ? `<p class="night">${esc(sim.night.note)}</p>` : ''}<p>${esc(c.text)}${c.bonus ? ` <strong>+${c.bonus}</strong>` : ''}${weighs(c)}</p>${hero}${plan ? `<p class="plan">${plan}</p>` : ''}`; el.hidden = false; this.cardT = 10; }
  hideCard() { $('today').hidden = true; this.cardT = 0; }
  /** The drawing pad: the outfield seen straight down, one square per 16 ft; drag to paint or erase. */
  drawPad() {
    const cv = $('pad'); if (!cv) return; const g = cv.getContext('2d'), d = this.game.sim.design, z = 20; g.clearRect(0, 0, cv.width, cv.height);
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) { const i = r * COLS + c, [x, y] = cellCenter(c, r), rg = region(x, y), px = c * z, py = (ROWS - 1 - r) * z;
      let col = null; if (PAINTABLE[i]) col = d[i] ? '#4b8a3e' : ((c + r) & 1 ? '#9fcb6c' : '#95c264'); else if (rg === RG.TRACK) col = '#a8623f'; else if (rg === RG.SKIN || rg === RG.MOUND) col = '#cf8c5c'; else if (rg === RG.INFIELD || rg === RG.FOUL || rg === RG.OUTFIELD) col = '#86b85c';
      if (!col) continue; g.fillStyle = col; g.fillRect(px, py, z, z); if (PAINTABLE[i] && d[i]) { g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(px, py + z - 3, z, 3); } }
    g.strokeStyle = 'rgba(43,58,85,.12)'; g.lineWidth = 1; for (let c = 1; c < COLS; c++) { g.beginPath(); g.moveTo(c * z + 0.5, 0); g.lineTo(c * z + 0.5, cv.height); g.stroke(); } for (let r = 1; r < ROWS; r++) { g.beginPath(); g.moveTo(0, r * z + 0.5); g.lineTo(cv.width, r * z + 0.5); g.stroke(); }
    const sub = $('sheet').querySelector('.sub'); if (sub) sub.textContent = countCells(d) ? `${countCells(d)} square${countCells(d) === 1 ? '' : 's'}. Pinch to zoom in.` : 'Paint with a finger. Pinch to zoom in.';
  }
  /** Zoom the pad around a point in the viewport (px), keeping that point under the finger; the pad always fills the view. */
  zoomPad(f, px, py) {
    const z = this.padZ || (this.padZ = { s: 1, x: 0, y: 0 }), v = $('padview'); if (!v) return; const s2 = Math.min(4, Math.max(1, z.s * f)), k = s2 / z.s;
    z.x = px - (px - z.x) * k; z.y = py - (py - z.y) * k; z.s = s2; this.applyPadZoom();
  }
  applyPadZoom() {
    const z = this.padZ || (this.padZ = { s: 1, x: 0, y: 0 }), v = $('padview'), cv = $('pad'); if (!v || !cv) return; const w = v.clientWidth, h = v.clientHeight;
    z.x = Math.min(0, Math.max(w - w * z.s, z.x)); z.y = Math.min(0, Math.max(h - h * z.s, z.y)); cv.style.transform = `translate(${z.x}px, ${z.y}px) scale(${z.s})`; v.dataset.zoomed = z.s > 1.01 ? '1' : '';
  }
  /** One finger paints; two fingers pinch to zoom and drag to pan; the wheel zooms on a desktop. */
  bindPad() {
    const sheet = $('sheet'), pts = new Map(); let painting = null, before = null, pinch = null;
    const at = (e) => { const cv = $('pad'), b = cv.getBoundingClientRect(), c = Math.floor((e.clientX - b.left) / b.width * COLS), r = ROWS - 1 - Math.floor((e.clientY - b.top) / b.height * ROWS); return c >= 0 && r >= 0 && c < COLS && r < ROWS ? r * COLS + c : -1; };
    const paint = (e) => { const i = at(e), sim = this.game.sim; if (i < 0 || !PAINTABLE[i] || sim.design[i] === painting) return; const d = sim.design.slice(); d[i] = painting; sim.setDesign(d, countCells(d) ? (sim.designName === 'Your design' || !sim.designName ? 'Your design' : sim.designName) : 'Your design'); this.drawPad(); this.dirtyPad = true; };
    const local = (p) => { const b = $('padview').getBoundingClientRect(); return [p.x - b.left, p.y - b.top]; };
    const two = () => { const [a, b] = [...pts.values()]; return { mid: local({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }), d: Math.hypot(a.x - b.x, a.y - b.y) }; };
    const inPad = (e) => e.target.closest && e.target.closest('#padview') && !e.target.closest('.padzoom');
    sheet.addEventListener('pointerdown', (e) => { if (!inPad(e)) return; e.preventDefault(); try { e.target.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ }
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); this.game.sound.unlock();
      if (pts.size === 1) { painting = this.ctx && this.ctx.tool === 'erase' ? 0 : 1; before = this.game.sim.design.slice(); paint(e); }
      else if (pts.size === 2) { // a second finger: this is a pinch, not a stroke; take back anything the first finger painted
        if (painting !== null && before) { this.game.sim.setDesign(before, this.game.sim.designName); this.drawPad(); } painting = null; this.dirtyPad = false; pinch = two(); } });
    sheet.addEventListener('pointermove', (e) => { const p = pts.get(e.pointerId); if (!p) return; p.x = e.clientX; p.y = e.clientY;
      if (pts.size >= 2 && pinch) { const now = two(), z = this.padZ || (this.padZ = { s: 1, x: 0, y: 0 }); this.zoomPad(now.d / Math.max(1, pinch.d), pinch.mid[0], pinch.mid[1]); z.x += now.mid[0] - pinch.mid[0]; z.y += now.mid[1] - pinch.mid[1]; this.applyPadZoom(); pinch = now; }
      else if (painting !== null) paint(e); });
    const end = (e) => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; if (painting === null || pts.size) return; painting = null; before = null; if (this.dirtyPad) { this.dirtyPad = false; this.render(); this.drawPad(); this.sync(); } };
    sheet.addEventListener('pointerup', end); sheet.addEventListener('pointercancel', end);
    sheet.addEventListener('wheel', (e) => { if (!inPad(e)) return; e.preventDefault(); const [x, y] = local({ x: e.clientX, y: e.clientY }); this.zoomPad(Math.exp(-e.deltaY * 0.002), x, y); }, { passive: false });
  }
  async postcard() {
    const s = this.game.sim.summary; if (!s) return; const b = $('postcard'); b.disabled = true;
    try { const blob = await makePostcard(this.game.sim.surface, s), how = await sharePostcard(blob, `cloverfield-day-${s.day}.png`); if (how === 'saved') this.toast('Postcard saved.'); else if (how === 'shared') this.toast('Postcard sent.'); }
    catch { this.toast('Could not make the postcard.'); } finally { b.disabled = false; }
  }
  gates() { const g = this.game, check = g.sim.gateCheck(); if (check.unfinished) this.open('unfinished', { check }); else g.openGates(); }
  toast(text) { const t = $('toast'); t.textContent = text; t.hidden = false; this.toastT = 2.6; }
  set(id, text) { if (this.cache[id] !== text) { this.cache[id] = text; $(id).textContent = text; } }

  /** Called every frame; touches the DOM only when something it shows has changed. */
  update(dt) {
    const g = this.game, sim = g.sim, cond = sim.cond, body = document.body;
    if (body.dataset.mode !== sim.mode && body.dataset.mode !== 'loading') { body.dataset.mode = sim.mode; if (sim.mode !== 'day' && this.kind && this.kind !== 'settings') this.close(); this.onMode(); }
    this.set('day-n', `DAY ${sim.day}`); this.set('bucks', String(sim.bucks)); this.clock(sim); if (cond) this.set('field', `${Math.round(cond.field * 100)}%`);
    this.set('speed', `${g.speed}×`); const paused = g.paused; if (this.cache.paused !== paused) { this.cache.paused = paused; $('pause').setAttribute('aria-pressed', String(paused)); $('pause').setAttribute('aria-label', paused ? 'Resume' : 'Pause'); }
    if (this.toastT > 0 && (this.toastT -= dt) <= 0) $('toast').hidden = true;
    if (this.cardT > 0 && ((this.cardT -= dt) <= 0 || this.kind)) this.hideCard();
    { const on = sim.mode === 'gameday' && sim.gameday && sim.gameday.phase === 'blimp'; if (this.cache.bc !== on) { this.cache.bc = on; const b = $('broadcast'); b.hidden = !on; if (on) { $('bc-look').textContent = sim.gameday.look; const st = sim.gameday.stars; $('bc-stars').textContent = '★'.repeat(st) + '☆'.repeat(3 - st); $('bc-stars').setAttribute('aria-label', `${st} of 3 stars`); const say = sim.gameday.remark; $('bc-say').textContent = say; $('bc-say').hidden = !say; $('bc-say').className = sim.gameday.stripes || ''; } } }
    const gd = sim.gameday, cap = sim.mode === 'gameday' && gd && gd.phase !== 'blimp' ? gd.caption : ''; if (this.cache.cap !== cap) { this.cache.cap = cap; $('caption').textContent = cap; $('caption').hidden = !cap; }
    // one camera chip: back to the whole park, or back to following the crew
    { const r = g.renderer, working = sim.workers.some((w) => w.job), zoomed = r.cam.s > r.home.s * 1.12; let mode = '';
      if (sim.mode === 'day' || sim.mode === 'gameday') { if (r.userMoved || r.follow) mode = 'park'; else if (sim.mode === 'day' && r.director && zoomed) mode = 'wide'; else if (sim.mode === 'day' && !r.director && working) mode = 'follow'; }
      if (cap || this.toastT > 0 || this.cardT > 0 || sim.drive) mode = ''; if (this.cache.cam !== mode) { this.cache.cam = mode; const b = $('recenter'); b.hidden = !mode; b.textContent = mode === 'follow' ? 'Follow the crew' : 'Whole park'; b.dataset.mode = mode; } }
    // onboarding prompts: one line, tied to what is on the field
    let prompt = '', hint = null;
    const dv = sim.drive;
    if (sim.mode === 'day' && dv && !this.kind && !paused) {
      const n = sim.hand.list.length, a = cond ? cond.areas : {};
      if (dv.phase === 'out') prompt = sim.tutorial <= 1 ? 'Rolling out to the grass…' : '';
      else if (dv.phase === 'drive') {
        if (sim.tutorial === 1) prompt = 'Hold a finger ahead of the mower to drive. Lift it to stop.';
        else if (sim.tutorial === 2) prompt = n < 4 ? 'That’s a stripe. Turn at the wall, come back beside it.' : 'Mow it all, or Park it and let the crew finish.';
        else if (dv.guide === 'design' && dv.showGuide && a.outfield < 0.97) prompt = 'Drive up and down every lane: the deck lays your drawing as you go.';
        else if (dv.guide === 'design' && dv.showGuide && dv.stage === 'trace' && !sim.mowedDesign) prompt = 'Now drive up and down the lanes over your drawing.';
        else if (a.outfield >= 0.97 && a.foul >= 0.97) prompt = 'All cut. Park it whenever you like.';
      }
    } else if (sim.mode === 'day' && !this.kind && !paused && !(this.cardT > 0)) {
      const f = sim.freeWorker(), busy = Object.keys(sim.jobs).length;
      if (sim.tutorial === 0) { prompt = 'Tap the outfield. You’re driving.'; hint = 'outfield'; }
      else if (sim.tutorial === 3 && f) { if (cond && cond.areas.outfield < 0.97 && !sim.equip.rider && !sim.jobs['mow:outfield']) { prompt = `${f.name} can finish the outfield. Tap it.`; hint = 'outfield'; } else { prompt = `${f.name} is free. The infield dirt could use a drag.`; hint = 'skin'; } }
      else if (sim.tutorial === 4 && sim.doneToday >= 2 && !busy && !sim.equip.rider) prompt = `The gates open at ${clockText(sim.gate, true)} on their own.${this.fitSoon() === 'fits' ? ' Ready sooner? Open early for a little extra.' : ' Or open them yourself when you’re happy.'}`;
      else if (sim.dh && sim.clock < sim.gate - 30) { prompt = `Between games. Touch up the patches before ${clockText(sim.gate, true)}.`; hint = cond && cond.areas.outfield < 0.97 && !sim.equip.rider ? 'outfield' : null; }
      else if (sim.tutorial >= 5 && sim.clock < DAY.START + 75 && !busy && !sim.equip.rider && sim.card.hero && cond && cond.areas.outfield < 0.97) { prompt = sim.card.hero === 'trace' ? 'Draw for the blimp tonight. Tap the outfield.' : sim.card.hero === 'touchup' ? 'Cool night. Drive out and touch up the worn patches.' : sim.card.event === 'tv' ? 'Cut the outfield yourself: the cameras want rolled stripes.' : 'Tap the outfield to cut it yourself, and send the crew elsewhere.'; hint = 'outfield'; }
      else if (sim.tutorial >= 5 && sim.designsOpen() && !sim.designsMowed && !sim.jobs['mow:outfield'] && !sim.equip.rider) { prompt = 'New: draw something for the blimp. Tap the outfield.'; hint = 'outfield'; }
      else if (sim.tutorial >= 5 && !busy && !sim.equip.rider && !sim.dh && cond && cond.field >= 0.9 && sim.gate - sim.clock >= DAY.EARLY_STEP) prompt = `Park’s ready. Open now for a +${Math.min(DAY.EARLY_MAX, Math.floor((sim.gate - sim.clock) / DAY.EARLY_STEP) * DAY.EARLY_PAY)} early bonus.`;
    } else if (paused && sim.mode === 'day' && !this.kind) prompt = 'Paused. The grass will wait.';
    if (this.promptKey !== prompt) { this.promptKey = prompt; const p = $('prompt'); p.textContent = prompt; p.hidden = !prompt; }
    g.renderer.hint = this.kind ? null : hint;
    { const on = sim.mode === 'day' && !!dv; if (this.cache.drv !== on) { this.cache.drv = on; $('drivebar').hidden = !on; $('crewstrip').hidden = !on; $('bar').hidden = on; document.body.toggleAttribute('data-driving', on); if (on && this.kind && this.kind !== 'settings') this.close(); }
      if (on) this.strip(sim);
      if (on) { const a = cond ? cond.areas : { outfield: 0 }; let len = 0, ql = 0; for (const s of sim.hand.list) if (s.of) { len += s.len; ql += s.len * s.q; }
        this.set('d-cut', `${Math.round(a.outfield * 100)}%`); this.set('d-true', len ? `${Math.round(ql / len * 100)}%` : '–');
        const home = dv.phase === 'home', guide = dv.showGuide && !!dv.guide; if (this.cache.dh !== home) { this.cache.dh = home; $('d-park').disabled = home; $('d-park').textContent = home ? 'Heading in' : 'Park it'; }
        if (this.cache.dg !== guide) { this.cache.dg = guide; $('d-guide').setAttribute('aria-pressed', String(guide)); } $('d-guide').hidden = !dv.guide; } }
    if ((this.tick -= dt) <= 0) { this.tick = 0.4; if (this.kind === 'worker') { const s = $('w-status'); if (s) s.textContent = sim.statusOf(sim.worker(this.ctx.id)); } else if (this.kind === 'tasks' || this.kind === 'crew' || (this.kind === 'area' && sim.jobs[JOB_OF_AREA[this.ctx.area]])) this.render(); }
  }

  onMode() {
    const sim = this.game.sim; $('skip').hidden = sim.mode !== 'gameday'; const sum = $('summary');
    if (sim.mode === 'summary') { const s = sim.summary, row = (r) => `<div><span>${esc(r.label)}</span><b>${gem}${r.v}</b></div>`, ord = (n) => n + (['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) ? 0 : n % 10 < 4 ? n % 10 : 0] || 'th');
      const table = s.table.map((t, i) => `<div class="${t.us ? 'us' : ''}"><span>${i + 1}</span><span>${esc(t.name)}</span><span>${t.w}–${t.l}</span></div>`).join('');
      // the season's end and the postseason: a top-two finish earns a home series; the series ends in a title or a winter
      const p = s.post, series = p && p.g ? `Series ${p.w}–${p.l}` : '', opens = (s.seasonOver && !p) || (p && p.over);
      const nx = s.next, news = opens ? seasonNews(s.season + 1) : null, nextLine = `<div class="nextcard"><small>${opens ? `SEASON ${s.season + 1} OPENS` : nx.post ? `POSTSEASON · GAME ${nx.post} OF 3` : 'TOMORROW'} · VS ${esc(nx.opp.short.toUpperCase())} · GATES ${clockText(nx.gate, true)}</small><b>${nx.event ? esc(EVENTS[nx.event].name) : 'A plain night'}</b><p>${esc(nx.event ? nx.text : `The ${nx.opp.name} are in town.`)}${HERO[nx.hero] ? ` ${esc(HERO[nx.hero])}` : ''}${weighs(nx)}</p>${news ? `<p class="news">${esc(news)}</p>` : ''}</div>`;
      const end = p && p.g ? (p.over ? `<p class="pennant">${p.w > p.l ? `Champions! The Clovers take the series ${p.w}–${p.l}. A banner with a gold star goes up on the right-field wall.` : `The ${esc(p.opp.short)} take the series ${p.l}–${p.w}. Season over, and a good one.`}</p>` : '')
        : s.seasonOver ? `<p class="pennant">${s.pennant ? 'Pennant! A banner goes up on the wall.' : `Season over: ${ord(s.place)} place.`}${p ? ` Top two: a home series against the ${esc(p.opp.short)}, best of three.` : ''}</p><div class="table">${table}</div>` : '';
      sum.innerHTML = `<small>${p && p.g ? `POSTSEASON · GAME ${p.g} · ${series.toUpperCase()}` : `SEASON ${s.season} · GAME ${s.game} OF ${SEASON_GAMES}`}</small><h2>${s.win ? 'Clovers win' : `${esc(s.opp.short)} win`}</h2><p class="score">Clovers ${s.home}, ${esc(s.opp.short)} ${s.away} · ${p && p.g ? series : `${s.record.w}–${s.record.l}, ${ord(s.place)} of 6`}</p>${end}${(s.story || []).length ? `<div class="story"><small>WHAT YOUR FIELD DID TONIGHT</small>${s.story.map((x) => `<p class="${x.good ? 'ok' : x.good === false ? 'no' : 'held'}">${esc(x.text)}</p>`).join('')}</div>` : ''}<div class="ledger">${s.rows.map(row).join('')}<div class="total"><span>Today</span><b>${gem}${s.total}</b></div></div>${nextLine}<div class="actions"><button class="enamel enamel--quiet" id="postcard" type="button">Postcard</button><button class="enamel" id="next-day" type="button">Next morning</button></div>`;
      sum.hidden = false; requestAnimationFrame(() => { sum.dataset.ready = '1'; });
    } else { sum.hidden = true; delete sum.dataset.ready; }
    this.game.reframe();
  }
}
