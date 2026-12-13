/** A small seeded random number generator (mulberry32). */
export function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
/** A fresh seed for a new park: its own schedule, league and wear. Tests pass a fixed one instead. */
export function newSeed() { const c = globalThis.crypto; if (c && c.getRandomValues) return c.getRandomValues(new Uint32Array(1))[0] % 2 ** 31; return Math.floor(Math.random() * 2 ** 31); }
