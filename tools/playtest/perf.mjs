// Frame cost on the busiest scenes at 393x852, DPR 3 (an iPhone). Times every requestAnimationFrame callback
// (sim steps + draw + UI) in the page, so the number is the game's own CPU cost per frame, not vsync.
// Without a graphics card the browser draws in software and the frame waits for it: PIXELS=0.25 shrinks the picture so that
// what is left is the game's own work.
import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)('playwright');
const URL = process.env.URL || 'http://localhost:5173/';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: +(process.env.DPR || 1.5), hasTouch: true, isMobile: true });
const page = await ctx.newPage(); const errors = [];
page.on('console', (m) => { if ((m.type() === 'error' || m.type() === 'warning') && !/GPU stall due to ReadPixels/.test(m.text())) errors.push(m.text()); }); page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => { const raf = window.requestAnimationFrame.bind(window); window.__ft = []; window.requestAnimationFrame = (cb) => raf((t) => { const a = performance.now(); cb(t); window.__ft.push(performance.now() - a); }); });
await page.goto(URL); await page.waitForFunction(() => window.__game && document.getElementById('title').dataset.ready === '1');
await page.click('#start');
if (process.env.PIXELS) await page.evaluate((k) => { const r = window.__game.test.game.renderer; r.steady = true; r.dpr = k; r.gl.setPixelRatio(k); r.gl.setSize(r.vw, r.vh, false); }, +process.env.PIXELS);
const measure = async (name, secs = 5) => { await page.evaluate(() => { window.__ft.length = 0; }); await page.waitForTimeout(secs * 1000); const ft = await page.evaluate(() => window.__ft.slice()); ft.sort((a, b) => a - b); const dpr = await page.evaluate(() => window.__game.test.game.renderer.dpr); const mean = ft.reduce((a, b) => a + b, 0) / ft.length; console.log(`${name.padEnd(22)} frames ${String(ft.length).padStart(4)}  mean ${mean.toFixed(2)} ms  p50 ${ft[ft.length >> 1].toFixed(2)}  p95 ${ft[Math.floor(ft.length * 0.95)].toFixed(2)}  max ${ft[ft.length - 1].toFixed(2)}  fps ${(ft.length / secs).toFixed(0)}  dpr ${dpr}`); return { mean, p95: ft[Math.floor(ft.length * 0.95)] }; };
const scenes = (process.env.SCENES || 'day3,night,fireworks').split(',');
const ev = (fn, a) => page.evaluate(fn, a);
if (scenes.includes('day3')) {
  await ev(() => { const g = window.__game.test.game, s = g.sim; s.bucks = 5000; s.buy('crew3'); s.assign('gus', 'mow:outfield', 'classic'); s.assign('frankie', 'drag:skin'); s.assign('pearl', 'chalk:lines'); });
  await ev(() => window.__game.test.advance(12)); await measure('day, 3 crew working');
}
if (scenes.includes('drive')) {   // you on the mower, turning circles through long grass (blades, clippings, engine), two crew working
  await ev(() => { const g = window.__game.test.game, s = g.sim; s.workers.forEach((w) => { if (w.job) s.cancel(w.id); }); s.bucks = Math.max(s.bucks, 5000); s.buy('crew3'); s.assign('frankie', 'drag:skin'); s.assign('pearl', 'chalk:lines'); window.__game.test.drive.start('classic'); window.__game.test.drive.ready(); });
  await page.waitForTimeout(300); await ev(() => { const k = window.__game.test.game.input.keys; k.add('u'); k.add('l'); });
  await page.waitForTimeout(800); await measure('day, driving + 2 crew'); await ev(() => { window.__game.test.game.input.release(); window.__game.test.drive.park(); });
}
if (scenes.includes('night') || scenes.includes('fireworks')) {
  await ev(() => { const g = window.__game.test.game, s = g.sim; s.workers.forEach((w) => { if (w.job) s.cancel(w.id); }); window.__game.test.finishAll(); s.card = { ...s.card, event: 'fireworks' }; g.openGates(); });
  await page.waitForFunction(() => window.__game.gameday && window.__game.gameday.phase === 'plays', null, { timeout: 120000 });
  if (scenes.includes('night')) await measure('game night, plays');
  if (scenes.includes('fireworks')) { await page.waitForFunction(() => window.__game.gameday && window.__game.gameday.phase === 'fireworks', null, { timeout: 120000 }); await measure('fireworks', 4); }
}
console.log('console errors:', errors.length, errors.slice(0, 3));
await browser.close();
