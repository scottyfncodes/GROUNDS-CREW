// Plays a full season through the real UI at 393x852 and records timings.
// Time is advanced through the game's own fixed-step sim (window.__game.test.advance) in 0.25 s slices,
// which is exactly what 1x real time does, so "seconds" below are seconds a player would wait at 1x.
import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)('playwright');
import fs from 'node:fs';
import { UPGRADES } from '../../src/config.js';

const URL = process.env.URL || 'http://localhost:5173/';
const DAYS = +(process.env.DAYS || 12);
const OUT = process.env.OUT || 'playtest-out';
const SHOTS = process.env.SHOTS || '';
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: +(process.env.DPR || 1), hasTouch: true, isMobile: true });
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`${m.type()}: ${m.text()}`); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
await page.goto(URL); await page.waitForFunction(() => window.__game && document.getElementById('title').dataset.ready === '1');
const shot = async (name) => { if (!SHOTS) return; const p2 = await ctx.browser().newContext({}); await p2.close(); await page.screenshot({ path: `${SHOTS}/${name}.png` }); };

const S = (fn, arg) => page.evaluate(fn, arg);
const tick = async (secs = 0.25) => { await S((s) => window.__game.test.advance(s), secs); await page.waitForTimeout(5); };
const click = async (sel) => { await page.locator(sel).first().click(); await page.waitForTimeout(30); };
let taps = 0; const tap = async (sel) => { taps++; await click(sel); };

if (SHOTS) { await page.waitForTimeout(600); await page.screenshot({ path: `${SHOTS}/title.png` }); }
await tap('#start');
// a new park opens on the mower; this script measures the crew's season, so the mower goes straight back
await S(() => { const t = window.__game.test; t.drive.park(); t.drive.until(() => !window.__game.drive, 40); });
const log = []; const t0 = await S(() => window.__game.time);
let firstStripeAt = null;

const ORDER = ['crew3', 'mower', 'mat', 'patterns', 'ivy', 'flowers', 'bunting'];
for (let d = 1; d <= DAYS; d++) {
  const day = { day: d, taps0: taps };
  const card = await S(() => window.__game.card); day.card = card.event || 'none';
  // shop first thing in the morning
  const bucks0 = await S(() => window.__game.bucks); day.bucksStart = bucks0; day.bought = [];
  for (const id of ORDER) { const can = await S(([id, cost]) => { const s = window.__game.test.game.sim; return !s.upgrades[id] && s.bucks >= cost; }, [id, UPGRADES.find((u) => u.id === id).cost]); if (can) { await tap('#tab-shop'); await tap(`[data-act=buy][data-arg=${id}]`); day.bought.push(id); await S(() => window.__game.test.game.ui.close()); } }
  const ds = await S(() => window.__game.time);
  let wait = 0, waitRun = 0, longest = 0, decisions = 0;
  const pri = () => { const base = ['outfield', 'skin', 'lines', 'infield', 'foul', 'mound']; if (card.event === 'rain') return ['skin', ...base.filter((a) => a !== 'skin')]; if (card.event === 'kids') return ['lines', ...base.filter((a) => a !== 'lines')]; return base; };
  for (let guard = 0; guard < 4000; guard++) {
    const st = await S((pri) => { const sim = window.__game.test.game.sim, c = sim.refresh(); const JOB = { outfield: 'mow:outfield', infield: 'mow:infield', foul: 'mow:foul', skin: 'drag:skin', mound: 'rake:mound', lines: 'chalk:lines' };
      const val = (a) => (a === 'lines' ? c.lines : c.areas[a]);
      const todo = pri.filter((a) => val(a) < 0.97 && !sim.jobs[JOB[a]]); const doable = todo.filter((a) => !sim.blocked(JOB[a]));
      return { todo, doable, busy: Object.keys(sim.jobs).length, free: sim.workers.filter((w) => w.state === 'IDLE').length, first: sim.firstStripe }; }, pri());
    if (st.first && firstStripeAt === null) firstStripeAt = (await S(() => window.__game.time)) - t0;
    if (!st.todo.length && !st.busy) break;
    if (st.doable.length) {
      waitRun = 0; const a = st.doable[0]; decisions++;
      await tap('#tab-tasks'); await tap(`[data-act=goto][data-arg=${a}]`);
      if (a === 'outfield' && card.event === 'art') { await tap('[data-act=draw]'); await tap('[data-act=stamp][data-arg=clover]'); if (SHOTS && d === 2) await page.screenshot({ path: `${SHOTS}/design-pad.png` }); await tap('[data-act=mow-design]'); }
      else { if (a === 'outfield' && card.event === 'pattern') await tap(`[data-act=pattern][data-arg=${card.pattern}]`); await tap('[data-act=assign]'); }
      await S(() => window.__game.test.game.ui.close());
      continue;
    }
    await tick(0.25); wait += 0.25; waitRun += 0.25; longest = Math.max(longest, waitRun);
    if (SHOTS && d === 1 && Math.abs(wait - 30) < 0.13) await page.screenshot({ path: `${SHOTS}/day.png` });
  }
  day.dayTime = (await S(() => window.__game.time)) - ds; day.waiting = wait; day.longestWait = longest; day.decisions = decisions;
  const field = await S(() => window.__game.stats.field); day.field = Math.round(field * 100);
  if (await S(() => window.__game.state) === 'day') { await tap('#open-gates'); if (await page.locator('[data-act=gates-yes]').count()) await tap('[data-act=gates-yes]'); }   // else the clock got there first
  const gs = await S(() => window.__game.time); let shotNight = false;
  for (let g = 0; g < 2000; g++) { const m = await S(() => window.__game.state); if (m === 'summary') break; await tick(0.25);
    if (SHOTS && d === 1 && !shotNight) { const ph = await S(() => window.__game.gameday && window.__game.gameday.phase); if (ph === 'plays') { await tick(3); await page.waitForTimeout(200); await page.screenshot({ path: `${SHOTS}/game-night.png` }); shotNight = true; } } }
  day.gameTime = (await S(() => window.__game.time)) - gs;
  await page.waitForTimeout(400);
  const sum = await S(() => { const s = window.__game.test.game.sim.summary; return { total: s.total, win: s.win, rows: s.rows.map((r) => [r.label, r.v]), place: s.place, bucks: s.bucks }; }); day.summary = sum;
  if (SHOTS && d === 1) await page.screenshot({ path: `${SHOTS}/summary.png` });
  day.taps = taps - day.taps0; delete day.taps0;
  log.push(day); console.log(JSON.stringify({ d, card: day.card, dayTime: day.dayTime.toFixed(1), wait: day.waiting.toFixed(1), longest: day.longestWait.toFixed(1), game: day.gameTime.toFixed(1), total: sum.total, bucks: sum.bucks, bought: day.bought, field: day.field, taps: day.taps }));
  if (d < DAYS) { await tap('#next-day'); await page.waitForTimeout(50); }
}
fs.writeFileSync(`${OUT}/season.json`, JSON.stringify({ log, firstStripeAt, errors }, null, 1));
console.log('firstStripeAt', firstStripeAt, 'errors', errors.length, errors.slice(0, 5));
await browser.close();
