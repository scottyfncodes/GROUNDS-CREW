// Saving: one versioned JSON document in localStorage. A save that cannot be read is set aside, never trusted.
import { SAVE_KEY, SAVE_VERSION } from './config.js';

const SETTINGS_KEY = SAVE_KEY + '-settings';
const store = () => { try { return window.localStorage; } catch { return null; } };

export function loadSave() {
  const ls = store(); if (!ls) return { data: null, error: null };
  let raw = null;
  try { raw = ls.getItem(SAVE_KEY); if (!raw) return { data: null, error: null };
    const doc = migrate(JSON.parse(raw)); if (!doc) throw new Error('unrecognised save');
    return { data: doc.game, error: null, migrated: doc.from !== SAVE_VERSION ? doc.from : null };
  } catch (err) { try { if (raw) ls.setItem(SAVE_KEY + '-unreadable', raw); ls.removeItem(SAVE_KEY); } catch { /* storage full or blocked */ } return { data: null, error: err }; }
}
/**
 * Bring an older save up to this version, or return null if it is not a save at all. Every version step keeps
 * everything the old one had. v1 → v2: the field's light/dark stripe bit becomes a blade lay (the surface reads the
 * v1 field format itself and gives it the same look), and the onboarding steps were renumbered around driving.
 * v2 → v3: the day has a clock. A morning save starts at 8; a save from after the morning light had gone starts at noon.
 * The gates come from the day's card.
 * v3 → v4: the morning's wear follows the last game played (`lastNight`) and a special request is kept as asked (`asked`).
 * A v3 save has no game on record, so its next morning is an ordinary night, and its request is the one its card deals.
 * v4 → v5: the long arc. Gus's answer for the day is kept as he gave it (`gus`), and the postseason has state: a series under way
 * (`post`), the days series have taken (`offDays`, so the schedule picks up after one) and the titles won. A v4 save is
 * mid-season with none of them. Upgrades it owns stay owned at what they cost then; a save with the Better Mower finds the
 * old red rider still in the yard (the second mower comes with the upgrade, so there is nothing to store).
 */
export function migrate(doc) {
  if (!doc || typeof doc !== 'object' || !doc.game || typeof doc.game !== 'object' || !doc.game.field) return null;
  const from = doc.v; let v = from, game = { ...doc.game };
  if (v === 1) { const t = Number.isFinite(game.tutorial) ? game.tutorial : 0; game.tutorial = t >= 4 ? 5 : t === 3 ? 4 : t >= 1 ? 3 : 0; game.hand = []; v = 2; }
  if (v === 2) { game.clock = game.light === 'afternoon' ? 12 * 60 : 8 * 60; game.watered = 0; game.facts = {}; v = 3; }
  if (v === 3) { game.lastNight = null; v = 4; }
  if (v === 4) { game.gus = null; game.post = null; game.offDays = 0; game.titles = []; v = 5; }
  if (v !== SAVE_VERSION) return null;
  return { v, from, at: doc.at, game };
}
export function writeSave(game) { const ls = store(); if (!ls) return false; try { ls.setItem(SAVE_KEY, JSON.stringify({ v: SAVE_VERSION, at: Date.now(), game })); return true; } catch { return false; } }
export function clearSave() { const ls = store(); if (ls) try { ls.removeItem(SAVE_KEY); } catch { /* nothing to clear */ } }
export function loadSettings() { const d = { volume: 0.7, muted: false, director: true, steer: 'under' }; const ls = store(); if (!ls) return d; try { const s = JSON.parse(ls.getItem(SETTINGS_KEY) || '{}'); return { volume: Number.isFinite(s.volume) ? Math.min(1, Math.max(0, s.volume)) : d.volume, muted: s.muted === true, director: s.director !== false, steer: s.steer === 'on' ? 'on' : 'under' }; } catch { return d; } }
export function writeSettings(s) { const ls = store(); if (ls) try { ls.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch { /* not saved */ } }

/**
 * Save codes: a park written out as text to carry to another device. The code holds the park as of this morning
 * (sim.codeState()): progress, not today's grass. `GC` + the save version + `.`, then the JSON, deflated where the
 * browser can (`z`) or plain (`p`), in URL-safe base64. Reading one never trusts it: it must parse, carry a park, and load.
 */
const b64 = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64 = (str) => { const s = atob(str.replace(/-/g, '+').replace(/_/g, '/')); const out = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i); return out; };
const pipe = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
export async function encodeCode(park) {
  const raw = new TextEncoder().encode(JSON.stringify(park)), z = typeof CompressionStream === 'function';
  return `GC${SAVE_VERSION}.${z ? 'z' : 'p'}${b64(z ? await pipe(raw, new CompressionStream('deflate-raw')) : raw)}`;
}
/** The park a code holds, with its save version, or null if this is not a code we can read. */
export async function decodeCode(text) {
  const m = /^GC(\d+)\.([zp])([A-Za-z0-9_-]{8,20000})$/.exec(String(text || '').replace(/\s+/g, '')); if (!m) return null;
  const v = Number(m[1]); if (v < 5 || v > SAVE_VERSION) return null;
  try { let bytes = unb64(m[3]); if (m[2] === 'z') { if (typeof DecompressionStream !== 'function') return null; bytes = await pipe(bytes, new DecompressionStream('deflate-raw')); }
    if (bytes.length > 200000) return null; const park = JSON.parse(new TextDecoder().decode(bytes)); return park && typeof park === 'object' && Number.isFinite(park.day) && Number.isFinite(park.seed) ? { v, park } : null; }
  catch { return null; }
}
