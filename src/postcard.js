// A postcard of tonight's field, seen straight down from the blimp: something to keep, or to send to a friend. A drawing
// mown in carries its name and its code, so whoever gets the card can mow it too, and where to find the game.
import { PAL, GAME_URL } from './config.js';
import { BOUNDS, RES, FIRST, SECOND, THIRD, MOUND } from './geometry.js';

const W = 1080, H = 1350, FOOT_Y = H - 128, MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const BODY = '"Barlow Condensed", sans-serif', SLAB = '"Alfa Slab One", serif';

/**
 * Draws the card and resolves with a PNG blob. `s` is the night's summary (or the daily blimp's result, `s.daily`); `s.code`
 * a drawing's share code; `s.frame` the frame bought in the shed (ticket, night, pennant, gold), or none.
 */
export function makePostcard(surface, s) {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), night = s.frame === 'night';
  const ink = night ? PAL.vintageCream : PAL.fadedNavy, soft = night ? PAL.skyBlue : '#5a6478';
  frame(g, s.frame);
  // header: where and when, then the drawing's name (or the look) and the stars, or the day's prompt
  g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  const head = s.daily ? `TODAY'S BLIMP · ${dateText(s.daily.date)}` : `CLOVERFIELD PARK · SEASON ${s.season} · GAME ${s.game}`;
  g.fillStyle = night ? PAL.brassYellow : PAL.brickRed; g.font = `600 30px ${BODY}`; g.fillText(spaced(head.toUpperCase()), W / 2, 122);
  const title = s.name ? (s.name === 'Your design' ? 'A Cloverfield Original' : s.name) : s.look; g.fillStyle = ink; g.font = `${fit(g, title, 88, W - 200)}px ${SLAB}`; g.fillText(title, W / 2, 214);
  if (s.daily) { g.fillStyle = night ? PAL.brassYellow : PAL.brickRed; g.font = `400 ${fitBody(g, `“${s.daily.prompt}”`, 44, W - 220)}px ${BODY}`; g.fillText(`“${s.daily.prompt}”`, W / 2, 272); }
  else { g.fillStyle = PAL.brassYellow; g.font = `52px ${BODY}`; g.fillText('★'.repeat(s.stars) + '☆'.repeat(3 - s.stars), W / 2, 272); }
  // the field, straight down: centre field at the top, home plate at the bottom
  // the footer is measured first (the code as large as it can be in four to six lines), and the field gives up height so nothing below it crowds
  const code = s.code ? codeLines(g, s.code) : null, foot = 62 + (s.daily ? 0 : 44) + (code ? 48 + (code.lines ? code.lines.length * (code.n + 6) : 30) : 0);
  const x0 = -262, x1 = 262, y0 = -34, y1 = 424, fy = 300, fh = Math.min((W - 260) * (y1 - y0) / (x1 - x0), FOOT_Y - foot - fy), fw = fh * (x1 - x0) / (y1 - y0), fx = (W - fw) / 2;
  const si = (x0 - BOUNDS.x0) * RES, sj = (BOUNDS.y1 - y1) * RES, sw = (x1 - x0) * RES, sh = (y1 - y0) * RES;
  g.save(); g.beginPath(); g.rect(fx, fy, fw, fh); g.clip(); g.fillStyle = PAL.lot; g.fillRect(fx, fy, fw, fh); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(surface.picture(), si, sj, sw, sh, fx, fy, fw, fh);
  const P = (x, y) => [fx + (x - x0) / (x1 - x0) * fw, fy + (y1 - y) / (y1 - y0) * fh], k = fw / (x1 - x0);
  g.fillStyle = PAL.chalkWhite; for (const b of [FIRST, SECOND, THIRD]) { const [px, py] = P(b[0], b[1]); g.save(); g.translate(px, py); g.rotate(Math.PI / 4); g.fillRect(-2.2 * k, -2.2 * k, 4.4 * k, 4.4 * k); g.restore(); }
  { const [px, py] = P(0, 0); g.fillRect(px - 2 * k, py - 2 * k, 4 * k, 4 * k); const [mx, my] = P(MOUND[0], MOUND[1]); g.fillRect(mx - 1.6 * k, my - 0.5 * k, 3.2 * k, 1 * k); }
  g.restore(); g.strokeStyle = night ? PAL.brassYellow : PAL.fadedNavy; g.lineWidth = 4; g.strokeRect(fx, fy, fw, fh);
  // footer: the score (or how the blimp's drawing went), who mowed it, then the drawing's code and where the game is
  let y = fy + fh + 62;
  g.fillStyle = ink; g.font = `600 42px ${BODY}`;
  if (s.daily) g.fillText(`Mown by ${s.by} in ${clock(s.daily.secs)} · ${Math.round(s.daily.fid * 100)}% true`, W / 2, y);
  else { g.fillText(`Clovers ${s.home}, ${s.opp.short} ${s.away}`, W / 2, y); y += 44; g.fillStyle = soft; g.font = `400 32px ${BODY}`; g.fillText(s.by ? `Mown by ${s.by} · Day ${s.day}` : `Day ${s.day}`, W / 2, y); }
  if (code) { y += 48; g.fillStyle = soft; g.font = `600 22px ${BODY}`; g.fillText(spaced('MOW THIS ONE: PASTE THE CODE IN THE DRAWING TABLE'), W / 2, y);
    // a code too long for the card is left to the drawing table rather than printed cut short
    g.fillStyle = ink; if (code.lines) { g.font = `400 ${code.n}px ${BODY}`; for (const line of code.lines) { y += code.n + 6; g.fillText(line, W / 2, y); } } else { y += 30; g.font = `400 24px ${BODY}`; g.fillText('(Too long to print: copy it from the Share tab.)', W / 2, y); } }
  g.fillStyle = ink; g.font = `600 26px ${BODY}`; g.fillText(`${spaced('GROUNDS CREW by HaveAnApp')}   ·   ${GAME_URL}`, W / 2, H - 74);
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('could not draw the postcard'))), 'image/png'));
}

/** The card stock and its border: plain cream with navy and brass rules, or one of the frames from the shed. */
function frame(g, kind) {
  g.fillStyle = kind === 'night' ? PAL.fadedNavy : PAL.vintageCream; g.fillRect(0, 0, W, H);
  if (kind === 'night') {
    // floodlight towers in the corners, their lamps lit
    g.strokeStyle = PAL.brassYellow; g.lineWidth = 6; g.strokeRect(30, 30, W - 60, H - 60);
    for (const [x, y] of [[92, 74], [W - 92, 74]]) for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { g.fillStyle = PAL.chalkWhite; g.globalAlpha = 0.25; g.beginPath(); g.arc(x - 24 + i * 24, y + j * 22, 16, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1; g.fillStyle = PAL.brassYellow; g.beginPath(); g.arc(x - 24 + i * 24, y + j * 22, 7, 0, Math.PI * 2); g.fill(); }
    return;
  }
  if (kind === 'gold') {
    g.strokeStyle = PAL.brassYellow; g.lineWidth = 22; g.strokeRect(34, 34, W - 68, H - 68); g.strokeStyle = PAL.fadedNavy; g.lineWidth = 3; g.strokeRect(54, 54, W - 108, H - 108); g.strokeRect(20, 20, W - 40, H - 40);
    for (const [x, y] of [[34, 34], [W - 34, 34], [34, H - 34], [W - 34, H - 34]]) { g.save(); g.translate(x, y); g.rotate(Math.PI / 4); g.fillStyle = PAL.brassYellow; g.fillRect(-26, -26, 52, 52); g.strokeStyle = PAL.fadedNavy; g.lineWidth = 3; g.strokeRect(-26, -26, 52, 52); g.fillStyle = PAL.fadedNavy; g.fillRect(-8, -8, 16, 16); g.restore(); }
    return;
  }
  g.strokeStyle = PAL.fadedNavy; g.lineWidth = 10; g.strokeRect(28, 28, W - 56, H - 56); g.strokeStyle = PAL.brassYellow; g.lineWidth = 3; g.strokeRect(46, 46, W - 92, H - 92);
  if (kind === 'ticket') {
    // a ticket stub: half-moon notches in the sides, a perforated tear line near the bottom
    g.fillStyle = PAL.table; for (const x of [0, W]) { g.beginPath(); g.arc(x, H - 112, 40, 0, Math.PI * 2); g.fill(); }
    g.strokeStyle = PAL.fadedNavy; g.lineWidth = 4; g.setLineDash([14, 12]); g.beginPath(); g.moveTo(60, H - 112); g.lineTo(W - 60, H - 112); g.stroke(); g.setLineDash([]);
    g.save(); g.translate(W - 70, H / 2); g.rotate(Math.PI / 2); g.fillStyle = PAL.brickRed; g.font = `600 24px ${BODY}`; g.textAlign = 'center'; g.fillText(spaced('ADMIT ONE · CLOVERFIELD PARK'), 0, 0); g.restore();
  }
  if (kind === 'pennant') {
    // a string of pennants across the top, the park's colours in turn
    const cols = [PAL.brickRed, PAL.vintageCream, PAL.fadedNavy, PAL.brassYellow]; g.strokeStyle = PAL.fadedNavy; g.lineWidth = 3; g.beginPath(); g.moveTo(46, 46); g.quadraticCurveTo(W / 2, 74, W - 46, 46); g.stroke();
    for (let i = 0; i < 17; i++) { const t = (i + 0.5) / 17, x = 46 + t * (W - 92), y = 46 + 4 * t * (1 - t) * 14; g.fillStyle = cols[i % 4]; g.beginPath(); g.moveTo(x - 22, y); g.lineTo(x + 22, y); g.lineTo(x, y + 32); g.closePath(); g.fill(); g.strokeStyle = PAL.fadedNavy; g.lineWidth = 2; g.stroke(); }
  }
}

const spaced = (t) => t.split('').join(' ');
const clock = (secs) => `${Math.floor(secs / 60)}:${String(Math.round(secs) % 60).padStart(2, '0')}`;
function dateText(d) { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || ''); return m ? `${+m[3]} ${MONTHS[+m[2] - 1]} ${m[1]}` : ''; }
function fit(g, text, size, max) { for (let n = size; n > 30; n -= 4) { g.font = `${n}px ${SLAB}`; if (g.measureText(text).width <= max) return n; } return 30; }
function fitBody(g, text, size, max) { for (let n = size; n > 24; n -= 2) { g.font = `400 ${n}px ${BODY}`; if (g.measureText(text).width <= max) return n; } return 24; }
/** The share code at the largest size (22 down to 15) that fits in six lines; `lines` is null when even 15 will not do. */
function codeLines(g, code) { for (let n = 22; n >= 15; n -= 1) { g.font = `400 ${n}px ${BODY}`; const lines = wrap(g, code, W - 240, n > 18 ? 4 : 6); if (lines) return { n, lines }; } return { n: 15, lines: null }; }
/** A code broken into lines that fit (it has no spaces), or null if it needs more than `rows` of them. */
function wrap(g, text, max, rows) { const out = []; let line = ''; for (const ch of text) { if (g.measureText(line + ch).width > max) { out.push(line); line = ''; if (out.length === rows) return null; } line += ch; } if (line) out.push(line); return out; }

/** Share the card where the device can (iPhone: the share sheet, including Save Image), or download it. */
export async function sharePostcard(blob, name) {
  const file = typeof File === 'function' ? new File([blob], name, { type: 'image/png' }) : null;
  if (file && navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: 'Cloverfield Park' }); return 'shared'; } catch (e) { if (e && e.name === 'AbortError') return 'cancelled'; } }
  const url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000); return 'saved';
}
