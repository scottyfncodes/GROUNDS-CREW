# Phase 0 — audit and baseline (v0.3, before any gameplay change)

Build audited: `main` at `7cb7d86` (live at grounds-crew.vercel.app). No gameplay code was changed in this phase.

## How it was played

A scripted player (`tools/playtest/season.mjs`) played a full 12-game season through the real interface at
393x852 portrait: it taps Start, opens Tasks, picks each area, picks the pattern or stamp the card asks for,
taps Send, shops each morning (Pearl first, then whatever it can afford), opens the gates when the field is
done, watches every game at 1x without skipping, and taps Next morning. Time was advanced with the game's own
fixed-step simulation in quarter-second slices, which is exactly what 1x real time does, so every number below
is the time a player would spend at 1x. It plays a little better than a person: it reacts instantly the moment a
crew member is free, so the waiting numbers are a floor.

## Time

| Day | Card | Day phase | Waiting, nothing to do | Longest single wait | Game night | Earned | Bucks after | Bought that morning |
|---|---|---|---|---|---|---|---|---|
| 1 | none | 226 s | 179 s (79%) | 71 s | 52 s | 245 | 245 | |
| 2 | Draw for the blimp | 238 s | 192 s (81%) | 69 s | 52 s | 300 | 325 | Pro Drag Mat |
| 3 | Special request | 226 s | 191 s (84%) | 72 s | 50 s | 285 | 310 | Better Mower |
| 4 | Rivalry | 225 s | 190 s (84%) | 71 s | 50 s | 285 | 415 | Pattern Book |
| 5 | Draw for the blimp | 212 s | 177 s (84%) | 54 s | 57 s | 325 | 340 | Ivy, Bunting |
| 6 | Fireworks | 212 s | 175 s (82%) | 53 s | 62 s | 315 | 495 | Flower beds |
| 7 | Draw for the blimp | 161 s | 131 s (81%) | 52 s | 55 s | 335 | 380 | Hire Pearl (shop now empty) |
| 8 | Rivalry | 161 s | 131 s (82%) | 52 s | 50 s | 335 | 715 | |
| 9 | Special request | 115 s | 92 s (80%) | 52 s | 55 s | 320 | 1,035 | |
| 10 | Draw for the blimp | 161 s | 130 s (81%) | 51 s | 51 s | 335 | 1,370 | |
| 11 | Rivalry | 161 s | 130 s (81%) | 52 s | 56 s | 335 | 1,705 | |
| 12 | Fireworks | 160 s | 130 s (81%) | 51 s | 56 s | 315 | 2,020 | |

- **Time per day:** 115–238 s of groundskeeping (mean 188 s) plus 50–62 s of game night (mean 54 s), plus
  about 21 taps and the summary. Call it **4 to 4.5 minutes a day at 1x**.
- **Total season:** 2,259 s of days + 647 s of games = **48.4 minutes** of game time, about **54 minutes** with
  a person's reading and tapping. At 4x the waiting shrinks but nothing else changes.
- **First stripe:** 23 s after tapping Start (the crew lays it; the player has never touched a mower).
- **Every job was done every day.** The field was at 100% at every gate, "Jobs done today" paid exactly 130
  every day and craftsmanship paid the full 70 every day. Nothing ever had to be given up.

## The day money stops mattering

**Day 7.** The seven upgrades cost 1,710 together. A greedy shopper owns everything by the morning of game 7;
a saver could have it all after game 6 (1,755 earned by then). From game 7 on, bucks pile up with nothing to
spend them on: the season ends with **2,020 unspendable bucks**, and season 2 is the same park with a banner.

## Every moment of waiting with nothing to do

1. **Watching the outfield get mown.** After the first two jobs go out, the longest stretch of the day is
   watching Gus ride the outfield: 51–72 s with nothing to decide, every single day. It is the best-looking part
   of the game and the player only watches it.
2. **Waiting for a free hand.** With both crew busy there is never anything to choose: 79–84% of every day
   (92–192 s) was spent waiting. Hiring Pearl shortens days but does not change the ratio (still 81%).
3. **Fetch and return trips.** Every job starts with 5–8 s of a groundskeeper walking to the shed, collecting
   gear and driving out before anything changes on the field, and ends with the trip back.
4. **Game night.** 50–62 s of pure watching: clearing, dusk 4.5 s, four towers 5.4 s, the blimp 6.2 s, teams
   5.2 s, three scripted plays, the final, and fireworks on two nights. The field the player made changes only
   one number (win odds), so nothing on screen refers to the day's work except the blimp rating.
5. **The summary.** Everything on it is already decided; the only choice is the postcard.
6. **The morning card.** It sits on screen for 9 s and the right answer is always "do every job".

## Bugs and rough edges

1. **The card schedule barely rotates.** For the default seed, season 1 never shows Rain, Kids' Day or the
   Scout: it alternates Draw for the blimp (4 times), Special request, Rivalry (3 times) and Fireworks. `art`
   appears twice in the pick list, and the no-repeat rule only blocks back-to-back cards. Over 400 seeds `art`
   is drawn twice as often as anything else. (`src/season.js`)
2. **A drawn design becomes free three stars forever.** The area sheet remembers the last pattern, so once a
   design has been drawn every later outfield job re-mows it by default and earns ★★★ from the blimp with no
   card asking for it (games 6, 8, 11 and 12 in this run). The blimp's top rating stops meaning anything.
3. **Fireworks Night and the Rivalry pay automatically** (`cardMet` returns true for both): +20 and +40 for
   nothing.
4. **The blimp drifts under the top chips** on the summary screen (it is drawn on the canvas behind the DAY
   chip). Cosmetic.
5. **Portrait framing leaves the park small.** At 393x852 the park fills the width and only the middle ~45% of
   the height; about 250 px of empty table sits above and below it during the day. Not a bug, worth knowing.
6. **The stamp row on the design pad overflows** with no hint that it scrolls ("Ba…" is cut at the edge).
7. **A reload mid-job drops the job** (field progress is kept, the worker goes home). Harmless, by design.

No console errors or warnings appeared in the whole season.

## Frame time (baseline)

`tools/playtest/perf.mjs` times every animation-frame callback (simulation steps, drawing and interface) on the
busiest scenes, at 393x852, headless Chromium with software GL, DPR 1.5 (fixed so the game's own adaptive
quality does not change resolution mid-measurement). Three runs each:

| Scene | Mean | p95 | Frames delivered |
|---|---|---|---|
| Day, three crew working (mow, drag, chalk) | 1.6–2.2 ms | 3.0–4.2 ms | 52–58 fps |
| Game night, plays, full crowd | 1.2–1.4 ms | 2.0–2.6 ms | 59–60 fps |
| Fireworks | 1.4–1.5 ms | 2.2–2.6 ms | 60 fps |

The day with three tools running is the busiest scene: the surface texture is re-uploaded every frame. At DPR 3
in headless software GL that scene drops to ~30 fps and the game's adaptive quality steps the canvas down to
DPR 2; that is the headless rasteriser, but it marks where to watch.

## Baseline screenshots (393x852 unless noted)

`docs/audit/phase-0/`: `title.jpg`, `day.jpg`, `design-pad.jpg`, `game-night.jpg`, `summary.jpg`,
`landscape-day.jpg` (852x393).
