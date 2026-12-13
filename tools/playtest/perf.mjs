// Frame cost on the busiest scenes at 393x852, DPR 3 (an iPhone). Times every requestAnimationFrame callback
// (sim steps + draw + UI) in the page, so the number is the game's own CPU cost per frame, not vsync.
import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)('playwright');
const URL = process.env.URL || 'http://localhost:5173/';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: +(process.env.DPR || 1.5), hasTouch: true, isMobile: true });
const page = await ctx.newPage(); const errors = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text()); }); page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => { const raf = window.requestAnimationFrame.bind(window); window.__ft = []; window.requestAnimationFrame = (cb) => raf((t) => { const a = performance.now(); cb(t); window.__ft.push(performance.now() - a); }); });
await page.goto(URL); await page.waitForFunction(() => window.__game && document.getElementById('title').dataset.ready === '1');
await page.click('#start');
const measure = async (name, secs = 5) => { await page.evaluate(() => { window.__ft.length = 0; }); await page.waitForTimeout(secs * 1000); const ft = await page.evaluate(() => window.__ft.slice()); ft.sort((a, b) => a - b); const dpr = await page.evaluate(() => window.__game.test.game.renderer.dpr); const mean = ft.reduce((a, b) => a + b, 0) / ft.length; console.log(`${name.padEnd(22)} frames ${String(ft.length).padStart(4)}  mean ${mean.toFixed(2)} ms  p50 ${ft[ft.length >> 1].toFixed(2)}  p95 ${ft[Math.floor(ft.length * 0.95)].toFixed(2)}  max ${ft[ft.length - 1].toFixed(2)}  fps ${(ft.length / secs).toFixed(0)}  dpr ${dpr}`); return { mean, p95: ft[Math.floor(ft.length * 0.95)] }; };
const scenes = (process.env.SCENES || 'day3,night,fireworks').split(',');
const ev = (fn, a) => page.evaluate(fn, a);
if (scenes.includes('day3')) {
  await ev(() => { const g = window.__game.test.game, s = g.sim; s.bucks = 5000; s.buy('crew3'); s.assign('gus', 'mow:outfield', 'classic'); s.assign('frankie', 'drag:skin'); s.assign('pearl', 'chalk:lines'); });
  await ev(() => window.__game.test.advance(12)); await measure('day, 3 crew working');
}
if (scenes.includes('drive')) { await ev(() => window.__game.test.drive && window.__game.test.drive.start()); await measure('day, driving'); }
if (scenes.includes('night') || scenes.includes('fireworks')) {
  await ev(() => { const g = window.__game.test.game, s = g.sim; s.workers.forEach((w) => { if (w.job) s.cancel(w.id); }); window.__game.test.finishAll(); s.card = { ...s.card, event: 'fireworks' }; g.openGates(); });
  await page.waitForFunction(() => window.__game.gameday && window.__game.gameday.phase === 'plays', null, { timeout: 120000 });
  if (scenes.includes('night')) await measure('game night, plays');
  if (scenes.includes('fireworks')) { await page.waitForFunction(() => window.__game.gameday && window.__game.gameday.phase === 'fireworks', null, { timeout: 120000 }); await measure('fireworks', 4); }
}
console.log('console errors:', errors.length, errors.slice(0, 3));
await browser.close();
