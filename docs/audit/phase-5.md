# Phase 5: the drawing table

The design tool is twice as fine each way and has a second tone, undo, 25 stamps, lettering, a sketchbook of named
drawings and share codes. The postcard prints the drawing's name, its code and the game's address. The daily blimp
opens from the title screen, and the shed sells cosmetics for after the ladder runs out. The save is version 6.

Numbers come from the headless harness (seed 1948) and from Playwright at 393×852, unless stated.

## 1. The design tool

| | Before (main) | Now |
|---|---|---|
| Grid | 32×19, 16 ft squares | **64×38, 8 ft squares** (1,308 on grass) |
| Tones | on/off | **dark, cross-cut, off** (cross-cut is bought in the shed) |
| Undo | none | **40 steps**, strokes, stamps, loads and clears alike |
| Stamps | 5 | **25**: 10 free, 15 in three packs (Ballpark, Critters, Showpiece two-tone) |
| Lettering | none | **Letter kit**: up to 8 letters, set as big as the outfield allows (scale 3, 2 or 1) |
| Saved drawings | one slot | **a sketchbook of named drawings**: 3, plus 4 + 4 + 8 from the shed |
| Sharing | none | **share codes**: `GCD1.` plus 69–249 characters for the stamps |

- **The cross-cut tone** is mown across the lanes (`CROSS_DIR`). It lays the grass side-on to the light, so it reads
  halfway between the light ground and the dark drawing. The crew mows a two-tone drawing in three passes: ground,
  dark, cross. When you drive it, the deck lays each square's own tone as you go. The pad, the guide overlay and the
  broadcast all show cross-cut squares hatched.
- **Fidelity.** The crew mows every stamp and lettering at 100% true. The bat, GO, Two-tone ball, Sunburst and Clover
  were each measured. Driving the two-tone ball by hand comes out 97.6% true (the test holds it to 95%).
- **Crew time:**

  | Drawing | Fresh Gus | Gus mastered, Better Mower |
  |---|---|---|
  | One-tone stamp (Clover, Star, Heart) | 143–150 s (main: 144–146 s) | n/a |
  | HOME (lettering) | 162 s | n/a |
  | Two-tone showpieces | 190–237 s | 102–126 s |

  A one-tone drawing costs the same as before at the finer grid. The two-tone showpieces need a third pass, so a fresh
  Gus can't finish one inside a 200 s day. In both five-season runs, those stamps come after mastery and the Better
  Mower, when they take about two minutes.

## 2. The pad at 393×852

| Measure | CSS px |
|---|---|
| Pad | 329 × 195 |
| **Cell at default zoom** | **5.14** |
| Medium brush (2×2, the default) | 10.3, the old 16 ft square exactly |
| Broad brush (4×4) | 20.6 |
| Cell at 6× zoom (where Fine is meant for) | 30.8 |

- **Cells are not tap targets.** The brush's footprint is centred under the finger, and a stroke is filled every half
  cell, so a fast swipe leaves no gaps. Medium is the default, so the first strokes feel like the old pad. Fine is
  for detail work after zooming in.
- **Undo is in thumb reach.** It is a 56×52 button at the left of the sticky action row (x 30–86, y 706–758), which
  never scrolls away. The zoom buttons moved off the pad into the bar below it, so nothing covers paintable cells.
- **No accidental strokes when pinching** (CDP multi-touch on the real page):
  - a one-finger stroke painted 55 cells, with undo 1;
  - in a pinch, the first finger had already painted 7 cells, and the second finger reverted them. After the pinch the
    pad still held 55 cells, undo was still 1, and zoom reached 6×;
  - two fingers landing together painted nothing;
  - the finger left on the glass after a pinch paints nothing until every finger is up;
  - Undo then cleared it to 0.
- **Short landscape (852×393):** the drawing table takes the right edge, top to bottom, while it is open. The pad
  (280×166, 4.4 px cells) and Undo are both on screen; the tools scroll below.

## 3. Share codes are safe to paste

`readShare` (in `src/design.js`) accepts a code only if every check below passes:

1. After stripping white space and zero-width characters, the code is `GCD1.` plus 8–2,600 characters, using only
   `A–Z a–z 0–9 - _`. A length that base64 can't produce is turned away.
2. The version byte is right, the name length is in range, and the checksum adds up.
3. The name decodes as strict UTF-8.
4. The runs add up to exactly 1,308 squares, with no tone above 2, and at least one square is drawn.
5. The name is then cleaned: control and bidi characters are removed, and it is cut to 24 characters.

Anything else returns `null`, and the pad says "That is not a drawing code." in one line. The text box also limits
pasted text to 2,700 characters, so a huge paste can't stall the page. Saved drawings in a save file go through the
same rule.

The tests throw these at it:

- `undefined`, objects, arrays and a `toString` trick;
- `<script>`, an `onerror` image, `javascript:`, SQL and `__proto__` JSON;
- a 1 MB string, NUL bytes, full-width look-alikes, a Greek capital alpha in place of A, an RTL override and lone
  surrogates;
- wrong versions, wrong lengths, bad checksums, too many and too few squares, and an empty drawing;
- 3,000 random one-character edits to a good code. Each is either refused or still exactly a drawing; none crashes.

What a person would paste is accepted:

- a code with spaces around it;
- a code split across lines;
- a code with a zero-width space from a chat app, or a byte-order mark in front.

A hostile name (`‮evil␀​<b>x</b>`) comes out as the plain text `evil<b>x</b> evil<b>x</b`, escaped wherever it is
shown.

## 4. The daily blimp

- **Today's blimp** on the title screen loads `/?daily` without loading a season day. It is a fresh field whose wear
  is seeded from the calendar date (FNV-1a of `YYYY-MM-DD`).
- **The prompt.** One of 31 prompts ("Something with wings"), chosen by the day number with a stride of 7, so the same
  prompt never comes back within a month.
- **The rules.** Everyone gets the same prompt and the same field on the same date. No clock runs and no bucks are
  paid. Stamps and frames you own come with you.
- **The result.** Draw it, send the crew or drive it, and the result sheet shows the name, who mowed it, the time and
  how true it came out, with **Mow it again** and **Postcard**. The record (`grounds-crew-daily`: last date, streak,
  best by trueness then time) is kept apart from the park.
- **The park save is untouched** (checked key by key in the e2e run). The one exception is drawings saved to the
  sketchbook from the daily, which are kept.
- **Back on the title,** the button reads "Today's blimp ✓ Done today · mow it again".
- **Measured on 14 December 2026:**
  - the crew mowed the swallow at 100% true in 2:12;
  - driving it by hand came out 98% true in 3:25.

## 5. Somewhere for bucks after the ladder

The shed has a new group, **The drawing table**: cosmetic only, with no effect on pay, stars or time.

| Item | Price |
|---|---|
| Cross-cut (second tone) | 1,200 |
| Ballpark stamps | 900 |
| Critter stamps | 1,400 |
| Letter kit | 2,000 |
| Showpiece stamps (needs Cross-cut) | 2,600 |
| Sketchbook / Bigger sketchbook / Design archive | 600 / 1,200 / 2,000 |
| Postcard frames: Ticket stub / Night game / Pennant / Gold leaf | 700 / 1,000 / 1,400 / 3,000 |
| **All of it** | **18,000** |

Five seasons played (60 nights plus the postseasons), buying the ladder first and then the drawing table:

| Driver | Ladder done | Drawing table bought by the end of season 5 | Left |
|---|---|---|---|
| Perfect | Day 35 (the morning after S3 game 5) | 15,000 of 18,000 (last: Showpiece stamps, S5 game 9) | Gold leaf, about a week into season 6 |
| Person-like | Day 43 (after the S3 playoffs) | 10,400 of 18,000 | 7,600, about two more seasons |

Even the perfect driver has something to save for through season five.

## 6. Save version 6

- **The v5 → v6 migration** puts the old drawing on the finer grid: each old square becomes four. The night's
  mowed-drawing record is scaled to match. Saved drawings and the postcard frame start empty.
- **Loading** validates the gallery (no more entries than slots, names cleaned, drawings repacked). A frame you don't
  own is dropped, and a stored share code must pass `readShare`.
- **Save codes** now start with `GC6`.

## 7. Tests

`npm test`: **67 pass, 0 fail.** The suite had 59 tests; it now has 8 new ones, and the v5 tests were updated for v6.
The new tests cover:

- the grid, the stamps, the lettering and the undo history;
- codec round trips: all 25 stamps, 40 random drawings and lettering, both in the save and as share codes;
- the hostile share codes in section 3;
- the v5 → v6 migration, including a hostile gallery and frame;
- the crew mowing a lopsided drawing, lettering and both tones true;
- a two-tone drawing driven by hand;
- the daily: the same field and prompt for a date, the prompt cycle and no clock;
- the shop: cosmetic only, in order, and enough to buy through season five.

## 8. Performance and console

Frame cost at 393×852 (DPR 1.5), against main:

| Scene | Main | This build |
|---|---|---|
| Day, 3 crew working | 1.48 ms (p95 2.80) | 1.45 ms (p95 2.50) |
| Game night, plays | 1.08 ms (p95 2.00) | 1.28 ms (p95 2.80) |
| Fireworks | 1.32 ms (p95 2.00) | 1.21 ms (p95 2.00) |
| Crew mowing a two-tone drawing, guide shown | n/a | 1.30 ms (p95 2.50) |

- **Frame rate:** 60 fps throughout.
- **Console:** no errors or warnings in any run (pad, stamps, saved, share, pinch, daily, shop, postcards, landscape).

## Changes nobody asked for

- **A mirror bug in the crew's drawing pass, fixed.** On main, the crew's second pass numbered its lanes from the
  wrong side, so a lopsided drawing came out mirrored. A drawing filling only the left of the outfield scored 50% true,
  and the 'C' stamp 86%. The night still counted it as mown. On this branch, every drawing measured comes out 100%.
- **The crew button reads "Send Gus"** (or "Crew busy") instead of "Gus does it all". The longer label overflowed at
  393 px once the button shared a row with Undo.
- **The postcard footer is measured before the field is drawn.** The field gives up height for a long code instead of
  the text running into the brand line.
- **A drawing needs 80 squares for the stars** (the old minimum scaled to the finer grid). The pad says so until you
  get there.

## Not done, and why

- **A code longer than about 700 characters isn't printed on the postcard.** A busy freehand drawing can get there.
  The card then says "Too long to print: copy it from the Share tab." rather than printing a code cut short that
  would load the wrong drawing. Every stamp and lettering fits.
- **Share codes aren't links.** A `?d=` link would be friendlier to send than a code, but it is a new thing for the
  page to trust on load, and nothing asked for it. The validator is ready if you want one.
- **The daily doesn't compare you with anyone.** "The same for every player" is true of the prompt and the field.
  There is no server, so there is no leaderboard; your streak and best are your own.

## Screenshots (393×852, before = main)

- `before-01-title` / `after-01-title`: the title with **Today's blimp** and its prompt.
- `before-02-pad` / `after-02-pad`: the clover on the old and the new grid; Undo and the action row at the bottom.
- `after-03-stamps`: the stamp tiles with every pack owned.
- `after-04-two-tone`: the sunburst, its cross-cut squares hatched.
- `after-05-saved`: lettering, the sketchbook, named drawings with thumbnails.
- `after-06-share`: the drawing's code, selected to copy; a friend's code box below.
- `after-07-daily-pad`, `after-08-daily-mowing`, `after-09-daily-done`: the daily from prompt to result.
- `after-10-shop`: the drawing table in the shed.
- `after-11-summary`: a two-tone ball mown for a game night.
- `after-12-daily-postcard`, `after-13-card-ticket`, `after-14-card-gold`, `after-15-card-night`,
  `after-16-card-pennant`: the postcards, with name, code and address.
- `after-land-01-pad`, `after-land-02-daily`: short landscape.
