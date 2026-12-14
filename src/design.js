// Outfield designs: what the player draws, and the crew mows in. A design is a grid of 8 ft cells over the outfield.
// A cell is off (the light ground), dark (mown back the other way, the blades laid away from the light) or, with the
// cross-cut tone, mown across, the blades laid side-on to the light so they read halfway between the two.

import { region, RG } from './geometry.js';

export const CELL = 8, DX0 = -256, DY0 = 112, COLS = 64, ROWS = 38;
export const OFF = 0, DARK = 1, CROSS = 2;
export const cellCenter = (c, r) => [DX0 + (c + 0.5) * CELL, DY0 + (r + 0.5) * CELL];
export const cellAt = (x, y) => { const c = Math.floor((x - DX0) / CELL), r = Math.floor((y - DY0) / CELL); return c < 0 || r < 0 || c >= COLS || r >= ROWS ? -1 : r * COLS + c; };

/** Cells that lie (mostly) on outfield grass: only these can be painted. */
export const PAINTABLE = (() => { const ok = new Uint8Array(COLS * ROWS), h = CELL * 0.3;
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) { const [x, y] = cellCenter(c, r); let n = 0; for (const [dx, dy] of [[0, 0], [-h, -h], [h, -h], [-h, h], [h, h]]) if (region(x + dx, y + dy) === RG.OUTFIELD) n++; ok[r * COLS + c] = n >= 4 ? 1 : 0; }
  return ok; })();
const PAINT_LIST = (() => { const l = []; for (let i = 0; i < PAINTABLE.length; i++) if (PAINTABLE[i]) l.push(i); return l; })();

export const emptyDesign = () => new Uint8Array(COLS * ROWS);
export const countCells = (d) => { let n = 0; for (const i of PAINT_LIST) if (d[i]) n++; return n; };
export const hasCross = (d) => PAINT_LIST.some((i) => d[i] === CROSS);
/** A drawing in one tone: the cross-cut squares dark, for a table without the cross-cut. */
export const flatten = (d) => d.map((v) => (v ? DARK : OFF));
/** A mask function for the surface and the router: is the point under a painted cell (of one tone, or of any)? */
export const maskOf = (d, tone = 0) => (x, y) => { const i = cellAt(x, y); return i >= 0 && PAINTABLE[i] === 1 && (tone ? d[i] === tone : d[i] > 0); };
/** The tone of the cell under a point: 0 off, 1 dark, 2 cross-cut. */
export const toneAt = (d, x, y) => { const i = cellAt(x, y); return i >= 0 && PAINTABLE[i] ? d[i] : 0; };

// ---- stamps ------------------------------------------------------------------------------------------------
// Each stamp is a test in world feet that answers a tone; the grid samples it at every cell's centre.

const C = [0, 268];
const inPoly = (pts, x, y) => { let inside = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside; } return inside; };
const segD = (x, y, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy))); return [Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t), t]; };
const at = (x, y) => [x - C[0], y - C[1]];
const star = (() => { const p = []; for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 46 : 118; p.push([C[0] + Math.cos(a) * r, C[1] + Math.sin(a) * r]); } return p; })();
const cloverLeaf = (x, y) => { const [lx, ly] = at(x, y); for (const a of [Math.PI / 2, Math.PI * 7 / 6, -Math.PI / 6]) if (Math.hypot(lx - Math.cos(a) * 50, ly - Math.sin(a) * 50) < 46) return true; return lx > -9 && lx < 9 && ly < -30 && ly > -118; };
const ballSeam = (x, y) => { const seam = (sx) => Math.abs(Math.hypot(x - (C[0] + sx), y - C[1]) - 74) < 13; return seam(-118) || seam(118); };
/** A picture drawn in characters, top row furthest out: '#' dark, '+' cross-cut, anything else off; `ft` feet a character. */
function bitmap(rows, ft = 8) { const h = rows.length, w = Math.max(...rows.map((r) => r.length));
  return (x, y) => { const c = Math.floor((x - C[0]) / ft + w / 2), r = Math.floor(h / 2 - (y - C[1]) / ft); if (r < 0 || r >= h || c < 0 || c >= w) return 0; const ch = rows[r][c]; return ch === '#' ? DARK : ch === '+' ? CROSS : 0; }; }

/**
 * The stamps, by pack. The ten in the 'base' pack come with drawing; the others are sold in the shop (UPGRADES `stamps-*`),
 * and the showpieces are two-tone, so they need the cross-cut tone too.
 */
export const STAMPS = {
  clover: { name: 'Clover', pack: 'base', test: (x, y) => (cloverLeaf(x, y) ? DARK : 0) },
  heart: { name: 'Heart', pack: 'base', test: (x, y) => { const u = (x - C[0]) / 88, v = (y - C[1]) / 88 + 0.1, t = u * u + v * v - 1; return t * t * t - u * u * v * v * v <= 0 ? DARK : 0; } },
  star: { name: 'Star', pack: 'base', test: (x, y) => (inPoly(star, x, y) ? DARK : 0) },
  ball: { name: 'Baseball', pack: 'base', test: (x, y) => (Math.hypot(...at(x, y)) <= 104 && !ballSeam(x, y) ? DARK : 0) },
  c: { name: 'Big C', pack: 'base', test: (x, y) => { const [lx, ly] = at(x, y), d = Math.hypot(lx, ly), a = Math.atan2(ly, lx); return d > 58 && d < 112 && Math.abs(a) > 0.75 ? DARK : 0; } },
  bat: { name: 'Bat', pack: 'base', test: (x, y) => { const [d, t] = segD(x, y, [-104, 196], [104, 346]); return d < 6 + 12 * t * t || Math.hypot(x + 104, y - 196) < 12 ? DARK : 0; } },
  diamond: { name: 'Diamond', pack: 'base', test: (x, y) => { const [lx, ly] = at(x, y), m = Math.abs(lx) + Math.abs(ly); if (m < 112 && m > 92) return DARK; for (const [bx, by] of [[0, -102], [102, 0], [0, 102], [-102, 0]]) if (Math.abs(lx - bx) + Math.abs(ly - by) < 22) return DARK; return 0; } },
  pennant: { name: 'Pennant', pack: 'base', test: (x, y) => { const [lx, ly] = at(x, y); if (lx > -118 && lx < -104 && ly > -110 && ly < 110) return DARK; return lx >= -104 && lx < 128 && Math.abs(ly - 50) < 58 * (1 - (lx + 104) / 232) ? DARK : 0; } },
  moon: { name: 'Moon', pack: 'base', test: (x, y) => { const [lx, ly] = at(x, y); return Math.hypot(lx, ly) < 100 && Math.hypot(lx - 46, ly - 22) > 82 ? DARK : 0; } },
  wave: { name: 'Wave', pack: 'base', test: (x, y) => { const [lx, ly] = at(x, y); if (Math.abs(lx) > 176) return 0; const c = Math.sin(lx / 34) * 34; return Math.abs(ly - c - 30) < 13 || Math.abs(ly - c + 30) < 13 ? DARK : 0; } },
  // the Ballpark pack
  glove: { name: 'Glove', pack: 'ballpark', test: bitmap(['..##.##.##.......', '..##.##.##.##....', '..##.##.##.##....', '..##.##.##.##....', '..###########....', '#.###########....', '##############...', '.##############..', '..##############.', '..###############', '...##############', '...#############.', '....###########..', '.....#########...', '.....#########...', '......#######....', '......#######....'], 9) },
  cap: { name: 'Ball cap', pack: 'ballpark', test: bitmap(['.......#########........', '.....#############......', '....#######.#######.....', '...########.########....', '...########.########....', '..##################....', '..###################...', '..######################', '..######################', '...#####################'], 9) },
  trophy: { name: 'Trophy', pack: 'ballpark', test: bitmap(['###############', '###############', '.#############.', '##.#########.##', '#..#########..#', '##.#########.##', '.#.#########.#.', '...#########...', '....#######....', '.....#####.....', '......###......', '......###......', '......###......', '.....#####.....', '....#######....', '...#########...', '...#########...'], 9) },
  ticket: { name: 'Ticket', pack: 'ballpark', test: (x, y) => { const [lx, ly] = at(x, y); if (Math.abs(lx) > 150 || Math.abs(ly) > 64) return 0; if (Math.hypot(Math.abs(lx) - 150, ly) < 26) return 0; if (Math.abs(lx - 78) < 4 && Math.floor(ly / 10) & 1) return 0; return Math.abs(lx + 30) < 70 && Math.abs(ly) < 34 && Math.abs(ly) > 18 ? 0 : DARK; } },
  hotdog: { name: 'Hot dog', pack: 'ballpark', test: (x, y) => { const [lx, ly] = at(x, y), bun = Math.abs(ly) < 42 && Math.abs(lx) < 128 - Math.max(0, Math.abs(ly) - 20) * 1.2, dog = segD(lx, ly, [-150, 0], [150, 0])[0] < 18; if (dog && !(Math.abs(ly) < 6 && Math.sin(lx / 14) > 0.3)) return DARK; return bun && Math.abs(ly) > 24 ? DARK : 0; } },
  // the Critters pack
  fox: { name: 'Fox', pack: 'critters', test: bitmap(['#...............#', '##.............##', '###...........###', '####.........####', '#################', '#################', '###..#######..###', '###..#######..###', '#################', '.###############.', '..#############..', '...#####.#####...', '....#########....', '......#####......', '.......###.......'], 11) },
  bird: { name: 'Swallow', pack: 'critters', test: bitmap(['##.....................##', '.###.................###.', '..####.............####..', '...######.......######...', '....#######...#######....', '.....###############.....', '......#############......', '........#########........', '.........#######.........', '.........##...##.........', '........##.....##........', '.......##.......##.......'], 9) },
  fish: { name: 'Fish', pack: 'critters', test: (x, y) => { const [lx, ly] = at(x, y); if (Math.hypot(lx + 56, ly - 14) < 10) return 0; if (((lx - 10) / 110) ** 2 + (ly / 62) ** 2 < 1) return DARK; return lx > 96 && lx < 170 && Math.abs(ly) < (lx - 96) * 0.9 ? DARK : 0; } },
  paw: { name: 'Paw print', pack: 'critters', test: (x, y) => { const [lx, ly] = at(x, y); if ((lx / 66) ** 2 + ((ly + 34) / 54) ** 2 < 1) return DARK; for (const [tx, ty] of [[-74, 34], [-28, 76], [28, 76], [74, 34]]) if (Math.hypot(lx - tx, ly - ty) < 26) return DARK; return 0; } },
  turtle: { name: 'Turtle', pack: 'critters', test: (x, y) => { const [lx, ly] = at(x, y); if ((lx / 90) ** 2 + (ly / 70) ** 2 < 1) return Math.abs(lx) < 6 || Math.abs(ly) < 5 ? 0 : DARK; if (Math.hypot(lx, ly - 96) < 26) return DARK; for (const [tx, ty] of [[-80, 56], [80, 56], [-80, -56], [80, -56]]) if (Math.hypot(lx - tx, ly - ty) < 20) return DARK; return 0; } },
  // the Showpieces: two tones
  ball2: { name: 'Two-tone ball', pack: 'show', test: (x, y) => (Math.hypot(...at(x, y)) > 104 ? 0 : ballSeam(x, y) ? CROSS : DARK) },
  sunburst: { name: 'Sunburst', pack: 'show', test: (x, y) => { const [lx, ly] = at(x, y), d = Math.hypot(lx, ly); if (d < 36) return DARK; if (d > 124) return 0; return Math.floor((Math.atan2(ly, lx) + Math.PI) / (Math.PI / 8)) & 1 ? CROSS : DARK; } },
  bullseye: { name: 'Bullseye', pack: 'show', test: (x, y) => { const d = Math.hypot(...at(x, y)); return d < 26 ? DARK : d < 52 ? CROSS : d < 78 ? DARK : d < 106 ? CROSS : 0; } },
  crest: { name: 'Crest', pack: 'show', test: (x, y) => { const [lx, ly] = at(x, y), shield = Math.abs(lx) < 96 && ly < 104 && (ly > -20 || (lx / 96) ** 2 + ((ly + 20) / 100) ** 2 < 1); if (!shield) return 0; const v = Math.abs(lx) * 0.7 + 20; return ly < v + 16 && ly > v - 16 ? CROSS : Math.abs(lx) > 84 || ly > 92 ? CROSS : DARK; } },
  clover2: { name: 'Clover crest', pack: 'show', test: (x, y) => { const d = Math.hypot(...at(x, y)); return cloverLeaf(x, y) ? DARK : d > 120 && d < 140 ? CROSS : 0; } },
};
/** Which upgrade sells each pack (the base pack comes with drawing). */
export const PACK_UPGRADE = { ballpark: 'stamps-ballpark', critters: 'stamps-critters', show: 'stamps-show' };

export function stamp(id) { const d = emptyDesign(), t = STAMPS[id].test; for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) { const i = r * COLS + c; if (PAINTABLE[i]) d[i] = t(...cellCenter(c, r)) || 0; } return d; }

// ---- lettering --------------------------------------------------------------------------------------------
/** A 5 × 7 type for the letter kit: each glyph is seven rows of five bits. */
const FONT = {
  A: [14, 17, 17, 31, 17, 17, 17], B: [30, 17, 17, 30, 17, 17, 30], C: [14, 17, 16, 16, 16, 17, 14], D: [30, 17, 17, 17, 17, 17, 30], E: [31, 16, 16, 30, 16, 16, 31],
  F: [31, 16, 16, 30, 16, 16, 16], G: [14, 17, 16, 23, 17, 17, 15], H: [17, 17, 17, 31, 17, 17, 17], I: [14, 4, 4, 4, 4, 4, 14], J: [7, 2, 2, 2, 2, 18, 12],
  K: [17, 18, 20, 24, 20, 18, 17], L: [16, 16, 16, 16, 16, 16, 31], M: [17, 27, 21, 21, 17, 17, 17], N: [17, 17, 25, 21, 19, 17, 17], O: [14, 17, 17, 17, 17, 17, 14],
  P: [30, 17, 17, 30, 16, 16, 16], Q: [14, 17, 17, 17, 21, 18, 13], R: [30, 17, 17, 30, 20, 18, 17], S: [15, 16, 16, 14, 1, 1, 30], T: [31, 4, 4, 4, 4, 4, 4],
  U: [17, 17, 17, 17, 17, 17, 14], V: [17, 17, 17, 17, 17, 10, 4], W: [17, 17, 17, 21, 21, 21, 10], X: [17, 17, 10, 4, 10, 17, 17], Y: [17, 17, 10, 4, 4, 4, 4], Z: [31, 1, 2, 4, 8, 16, 31],
  0: [14, 17, 19, 21, 25, 17, 14], 1: [4, 12, 4, 4, 4, 4, 14], 2: [14, 17, 1, 2, 4, 8, 31], 3: [31, 2, 4, 2, 1, 17, 14], 4: [2, 6, 10, 18, 31, 2, 2],
  5: [31, 16, 30, 1, 1, 17, 14], 6: [6, 8, 16, 30, 17, 17, 14], 7: [31, 1, 2, 4, 8, 8, 8], 8: [14, 17, 17, 14, 17, 17, 14], 9: [14, 17, 17, 15, 1, 2, 12],
  '&': [12, 18, 20, 8, 21, 18, 13], '!': [4, 4, 4, 4, 4, 0, 4], '?': [14, 17, 1, 2, 4, 0, 4], '.': [0, 0, 0, 0, 0, 12, 12], '-': [0, 0, 0, 31, 0, 0, 0], "'": [4, 4, 8, 0, 0, 0, 0], ' ': [0, 0, 0, 0, 0, 0, 0],
};
export const LETTERS_MAX = 8;
/** Only what the letter kit can set: up to LETTERS_MAX of A–Z, 0–9 and a little punctuation. */
export const cleanLetters = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9&!?.\-' ]/g, '').replace(/\s+/g, ' ').trim().slice(0, LETTERS_MAX);
/**
 * Lettering laid over the outfield, centred, at the biggest size where every letter lands on grass (three, two or one
 * cells a type pixel). Null when it cannot fit at all.
 */
export function letters(text, tone = DARK) {
  const t = cleanLetters(text); if (!t) return null;
  for (const s of [3, 2, 1]) { const w = (t.length * 6 - 1) * s, h = 7 * s, c0 = Math.round(32 - w / 2);
    // as near the middle of the outfield as it fits, nudged up or down a row at a time
    for (let k = 0; k < ROWS; k++) { const r0 = Math.round(22 - h / 2) + (k & 1 ? -1 : 1) * ((k + 1) >> 1), d = setText(t, s, c0, r0, tone); if (d) return d; } }
  return null;
}
function setText(t, s, c0, r0, tone) { const d = emptyDesign();
  for (let k = 0; k < t.length; k++) { const g = FONT[t[k]]; for (let gy = 0; gy < 7; gy++) for (let gx = 0; gx < 5; gx++) { if (!(g[gy] & (16 >> gx))) continue;
    for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++) { const c = c0 + (k * 6 + gx) * s + dx, r = r0 + (6 - gy) * s + (s - 1 - dy), i = r * COLS + c; if (c < 0 || c >= COLS || r < 0 || r >= ROWS || !PAINTABLE[i]) return null; d[i] = tone; } } }
  return d;
}

// ---- undo ------------------------------------------------------------------------------------------------------
/** What the pad can take back: each finished stroke, stamp, lettering or clear, newest last. */
export class History {
  constructor(max = 40) { this.max = max; this.list = []; }
  push(cells, name) { this.list.push({ cells: cells.slice(), name }); if (this.list.length > this.max) this.list.shift(); }
  undo() { return this.list.pop() || null; }
  get size() { return this.list.length; }
  clear() { this.list.length = 0; }
}

// ---- codes -----------------------------------------------------------------------------------------------------
// One codec for the save and for sharing: the paintable cells in order, as runs of a tone. A run is one byte: the tone
// in the top two bits, the length less one in the low six (a longer run is written as several).

function runs(d) { const out = []; let v = -1, n = 0; const flush = () => { while (n > 0) { const k = Math.min(64, n); out.push((v << 6) | (k - 1)); n -= k; } };
  for (const i of PAINT_LIST) { const t = d[i] > 2 ? 0 : d[i]; if (t === v) n++; else { flush(); v = t; n = 1; } } flush(); return out; }
/** Cells from runs, or null unless they are exactly a design: known tones, and as many cells as the outfield has. */
function fromRuns(bytes) { const d = emptyDesign(); let p = 0;
  for (const b of bytes) { const v = b >> 6, n = (b & 63) + 1; if (v > 2 || p + n > PAINT_LIST.length) return null; if (v) for (let k = 0; k < n; k++) d[PAINT_LIST[p + k]] = v; p += n; }
  return p === PAINT_LIST.length ? d : null; }
const b64u = (bytes) => { let s = ''; for (const x of bytes) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64u = (s) => { const raw = atob(s.replace(/-/g, '+').replace(/_/g, '/')); const out = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i); return out; };

/** Save packing: the runs, URL-safe base64, behind a 'v2.' so an old one-bit save can be told apart. */
export function packDesign(d) { return 'v2.' + b64u(runs(d)); }
export function unpackDesign(s) { if (typeof s !== 'string' || s.length > 4000 || !s.startsWith('v2.') || !/^[A-Za-z0-9_-]*$/.test(s.slice(3))) return emptyDesign(); try { return fromRuns(unb64u(s.slice(3))) || emptyDesign(); } catch { return emptyDesign(); } }
/** A save from before Phase 5: one bit per 16 ft cell over a 32 × 19 grid, each now four cells. */
export function unpackLegacy(s) { const d = emptyDesign(); if (typeof s !== 'string' || s.length > 200) return d; let raw; try { raw = atob(s); } catch { return d; }
  for (let i = 0; i < 32 * 19; i++) { if (!((raw.charCodeAt(i >> 3) || 0) & (1 << (i & 7)))) continue; const c = (i % 32) * 2, r = Math.floor(i / 32) * 2;
    for (const [dc, dr] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const j = (r + dr) * COLS + c + dc; if (PAINTABLE[j]) d[j] = DARK; } }
  return d; }

export const NAME_MAX = 24;
/** A name as the game will show it: no control or direction-changing characters, single spaces, at most NAME_MAX long. */
export const cleanName = (s) => [...String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff\ufff0-\uffff]/g, '').replace(/\s+/g, ' ').trim()].slice(0, NAME_MAX).join('').trim();

/**
 * Share codes: `GCD1.` and URL-safe base64 of [1, name length, the name in UTF-8, the runs, a check byte]. A friend
 * pastes it to mow your design. The check byte is the sum of everything before it.
 */
export const SHARE_MAX = 2600;
export function shareCode(d, name) { const nm = new TextEncoder().encode(cleanName(name)).slice(0, 72), body = [1, nm.length, ...nm, ...runs(d)]; let sum = 0; for (const b of body) sum = (sum + b) & 255; return 'GCD1.' + b64u([...body, sum]); }
/** The design and name a code holds, or null for anything else: wrong shape, wrong size, a bad check, a bad name. */
export function readShare(text) {
  if (typeof text !== 'string' || text.length > SHARE_MAX + 64) return null;
  const s = text.replace(/[\s\u200b-\u200d\ufeff]+/g, ''); const m = /^GCD1\.([A-Za-z0-9_-]{8,2600})$/.exec(s); if (!m || m[1].length % 4 === 1) return null;
  let b; try { b = unb64u(m[1]); } catch { return null; }
  if (b.length < 4 || b[0] !== 1) return null; const n = b[1]; if (n > 72 || 2 + n + 2 > b.length) return null;
  let sum = 0; for (let i = 0; i < b.length - 1; i++) sum = (sum + b[i]) & 255; if (sum !== b[b.length - 1]) return null;
  let name; try { name = new TextDecoder('utf-8', { fatal: true }).decode(b.subarray(2, 2 + n)); } catch { return null; }
  const cells = fromRuns(b.subarray(2 + n, b.length - 1)); if (!cells || !countCells(cells)) return null;
  return { cells, name: cleanName(name) || 'A friend\'s design' };
}
