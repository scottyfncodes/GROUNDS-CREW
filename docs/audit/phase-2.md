# Phase 2: A clock and too few hands

Measured at 393×852 portrait (DPR 2 for the screenshots, DPR 3 for frame times) and 852×393 landscape, against Phase 1 (`phase-1.md`) and the Phase 0 baseline. This PR also folds in the three driving changes asked for before Phase 2: driving is never the slow option, the hand-off, and a different hands-on job each day.

## What it does now

- **A day clock, shown as light.** The day starts at 8:00 AM and runs at 3 game minutes per second, so 8 AM to 6 PM is 200 s at 1×. The status chip shows a small dial and the time of day (*DAY 4 · 9:26*); the hour until the gates is shaded brass on the dial, and the chip turns brick red in the last hour. There's no countdown: the light moves from morning to afternoon (9:30 to noon) and into golden hour (4 to 5:45 PM), and a groundskeeper says *An hour to the gates, boss.* The gates open by themselves at the card's time (6 PM, or 1 PM for a day game). If you're still driving, you park and the crew downs tools.
- **Too few hands.** Two groundskeepers can't finish a day before 6 PM. Left alone, they reach 94–97% with foul ground or the mound untouched. On a 1 PM day game they reach 86–87%. The player is the third pair of hands (numbers below).
- **Open early, earn a little.** Opening early on a ready field (90%+, nobody working) pays +5 per half hour, up to +20. Once the field is ready, the prompt says so: *Park's ready. Open now for a +10 early bonus.*
- **Tomorrow's card the night before.** The summary ends with a card for tomorrow: the opponent, the gate time, what they want, and what your hands-on job is (*Draw for the blimp… Yours today: trace the drawing. The crew can lay the ground.*). The morning card repeats it with the gate time.
- **Ten new cards, all with real conditions.** Day game (gates at 1 PM; cut outfield, infield and foul), Heat wave (water the outfield or it browns by tonight), On TV (a hand-cut outfield: 60% yours, 80% true), Visiting team wants a slow infield (leave the infield grass long), Doubleheader (1 PM, then 90 minutes to hold the field at 90% for game two), Team photo at 2 PM (outfield cut by then), Inspector (every area and the lines at 90%), Band night (foul ground and lines), Early gates at 4 PM (field at 90%), and The ace is pitching (rake the mound after 3 PM, not before). **Fireworks** now needs the field at 90%. **Rivalry** needs the infield grass, the dirt and the lines at 97%. Before, both paid regardless.
- **The deck never repeats.** Each season's free nights are dealt from a 16-card deck without replacement, so no card comes twice in a season, never on two nights running, and a new season can't open with any of the last season's final three cards. Every season gets a drawing day, a touch-up day and a full-cut day. Season one introduces them in turn: drawing on day 2, requested pattern on day 3, TV on day 4, day game on day 5.

### Driving fits the clock

1. **Driving is never the slow option.** The loss was in turns and braking, not top speed (unchanged at 50 ft/s, matching the rider). Steering yaw rate went from 2.4 to 2.8 rad/s. The corner slowdown is now a gentle ease to the speed a full-lock turn allows, instead of braking hard into the lane end. At the wall, swinging your thumb back past the mower commits a **U-turn onto the next lane**: a short pure-pursuit arc that lands on the adjacent lane's centre line going the other way (or on the lane under your thumb, if that's further). Mean U-turn: 2.70 s → **2.16 s**.
2. **The hand-off.** Lay as many stripes as you like and tap **Park it**. The next free groundskeeper takes the outfield in **your pattern and your direction**. The game reads which way your lanes lie and flips the crew's lanes to match, so light and dark keep alternating across the seam. If you're still on the mower, they wait at the shed (*Waiting for the mower*) and take it from you as you roll in. The summary credits *You and Frankie*. Your share and how true your lines ran scale the bonus as before. Three blimp stars need share × trueness ≥ 0.6; a few stripes and a hand-off earn a bonus of about 5 and two stars.
3. **What the crew is doing while you drive.** While you're on the mower, a strip above the drive bar shows each groundskeeper's card: their name, what they're doing (*Dragging the infield*, *Waiting for the mower*) and a brass progress line. A queued hand-off shows as *Your lanes · Next free hand*. Tap a card to give that person a job. In short landscape the strip moves to the empty middle of the status row.
4. **A different hands-on job each day.** The card picks the hero job and the morning prompt points at it:
   - **Trace** (drawing days): on the design sheet, *Gus lays the ground, you trace*. The crew mows every lane out to the wall with a hidden *Laid for a drawing* pattern, and you drive home over the drawing. A 9-column drawing takes **108–133 s**; smaller ones take less.
   - **Touch-up** (day games, doubleheaders): after a cool night the grass barely grew (growth × 0.06), but there are big worn patches in left, centre, right and the two gaps. The outfield starts at about 91%. A hand touch-up of the patches takes **58–73 s**; between doubleheader games it takes **39 s**. Light work pays less: a touch-up outfield pays 15, not 40.
   - **Full cut** (TV, pattern requests, heat, photo): the whole outfield, **116.8 s** from order to paid.

   So hand jobs run from about 40 s to about 2 minutes, as asked.

### Stripes

- **Crew lay strength back to 0.78** (Phase 1 had softened it to 0.66). Hand-cut stripes now read stronger on their own: a true, rolled stripe is pushed toward `PAL.sunlit` on the light side and `PAL.shadowGreen` on the dark side (`LAY.ROLL_POP` 1.45), and its streaks are crisper. See `phase-2/hand-vs-crew.jpg`: same seed, same light, same camera; you on the left, Gus on the right.

### Finger occlusion: steering from under the mower (default on touch)

**Chosen: an offset stick under the mower, the default for touch. Mouse stays direct. Settings → Steering switches between *Under the mower* and *On the mower*.**

Why: in Phase 1 you steered by putting your finger where you wanted to go. At ride-along zoom on a 393 px-wide phone, the rider is about 16 px wide and a thumb covers about 40 px around its contact point (more of the screen above it, where the thumb lies). On every lane heading toward home (down-screen, half of all Classic lanes, and most of a Diagonal), the target is below the mower, so the thumb sits on the mower and on the stripe it's laying. That hides the line you're trying to hold, exactly when trueness is being judged. On up-screen lanes the thumb covers the lane ahead.

How it works: a chalk ring sits a thumb's width (104 px) below the mower, kept above the drive bar. Your thumb's offset from the ring's centre is the direction and the throttle (full at 60 px; 9 px dead zone). The camera already holds the mower still on screen while a finger is down, so the ring doesn't move under your thumb, and the same thumb motion always means the same heading, wherever the mower is. The mower and the line stay fully visible above your thumb. A small knob shows where your thumb is, and a dotted thread links the ring to the mower. This was checked with emulated touch in Playwright at 393×852 and 852×393, not on a physical phone.

## Numbers

**Hand-cut vs crew, full outfield, Classic** (a competent player bot: thumb 60 ft up the lane, swung back over the next lane at the wall):

| | Phase 1 tuning | Phase 2 |
|---|---|---|
| Hand-cut, order → paid | ~129 s (1.10×) | **116.8 s (1.00×)** |
| Crew (Gus), order → paid | 116.7 s | 116.7 s |
| Lanes driven | 138.2 s | 125.5 s |
| Mean / slowest U-turn | 2.70 s / — | 2.16 s / 3.77 s |
| Cut / lines true / hand bonus | — | 99.6% / 94% / +30 |

Correction to the Phase 1 report: it said the crew cut the outfield in "~75 s" and the hand cut took "~2.5–3 min". The crew's outfield is actually 108.6 s of mowing (116.7 s from order to paid, 130 s including putting the mower away). The ~145 s hand figure came from a clumsier test autopilot.

**A full day, with and without driving** (2 crew, sim seconds = real seconds at 1×; the crew always takes the next most useful job; with driving, you take the day's hero job and the crew does everything else):

| Day (card) | Crew only: gates · field · earned | You drive: ready · field · earned | Your hand job |
|---|---|---|---|
| 1 (none) | 6:00 PM (200 s) · 94% · 210 | 5:42 PM (194 s) · 100% · 290 | full cut 125 s |
| 2–4, 6, 7 (drawing, pattern, TV, fireworks, inspector) | 6:00 PM (200 s) · 97% · 215–235 | 5:42 PM (194 s) · 100% · 290–330 | full cut 125 s |
| 5 (day game, 1 PM) | 1:00 PM (100 s) · 87% · 155 | 1:00 PM (100 s) · 99% · 225 | touch-up 73 s |
| 8 (doubleheader) | 1:00 PM · 87%, game two 82% · 140 | 1:00 PM · 99%, game two 89% · 235 | touch-ups 58 s + 39 s |
| 9 (early gates, 4 PM) | 4:00 PM (160 s) · 94% · 195 | 4:00 PM (160 s) · 99% · 290 | full cut 125 s |
| 15 (heat) | 6:00 PM (200 s) · 97% · 205 | 5:43 PM (194 s) · 100% · 335 | full cut 125 s |

The evening (gates to summary) adds 51–63 s, or about 145 s for a doubleheader's two games and the break. **A whole day is ~4.2 min crew-only and ~4.1 min driving.** Phase 0's day phase alone was 226–238 s with no clock, so days are now a little shorter, and the clock caps them.

The clock sets the day's length, so driving doesn't make the day much shorter. What it buys is the whole field done and +70 to +130 bucks a day. The early bonus needs everything ready by 5:30, which two crew and you can't quite manage (the crew's five other jobs end at 5:42). It starts paying with a third groundskeeper or upgrades. Between doubleheader games, a smart split (one rakes the mound, one drags) holds 91.6% with the crew alone, so that card is a priority puzzle, not a wall.

**Frame time** (rAF callback, DPR 3 → adaptive 2, mean / p95 over 5 s; same machine, main vs this branch):

| Scene | Phase 1 (main) | Phase 2 |
|---|---|---|
| Busiest: you driving + 3 crew working + sprinklers | 1.80 / 3.5 ms | 1.83 / 3.6 ms |
| Game night, plays | 1.18 / 1.9 ms | 1.19 / 2.0 ms |

No regression. Console: 0 errors, 0 warnings, in every run.

**Tests:** `npm test`, **33 pass** (21 before). New: the clock opens the gates at the card's time and the light follows it; the early bonus (and none for an unready field); the deck never repeats, every season has trace/touch-up/full, and day games open early; Fireworks, Rivalry and the new card conditions; hand-cut within 1.3× of the crew, with U-turns landing on the next lane; the hand-off (same pattern, Frankie waits for the mower, lanes alternate across the seam, share-scaled bonus and stars); a touch-up morning (patches only, short hand touch-up pays, light work pays less); heat (unwatered grass browns and costs craft, the sprinklers save it); the doubleheader (fresh wear, break, game two, both gates); a trace day (crew lays the ground, you trace it); a v3 save round trip with a v2 migration and bad input clamped; skip == watch when the clock opens the gates. The real v1 browser save (`tests/fixtures/save-v1.json`, untouched) still loads with nothing lost, now through v1 → v2 → v3.

**Save:** `SAVE_VERSION` 2 → 3. Adds the clock, gate, watered, sprinklers, the day's card facts, the morning's condition, early minutes and the doubleheader state. A v2 save resumes at 8:00 AM, or at noon if it was saved in the afternoon light.

## Screenshots (393×852)

`phase-2/`: `before-01-morning` → `after-01-morning` (clock chip), `before-02-tasks` → `after-02-tasks` (gate time, pay), `before-03-driving` → `after-03-driving` (steering ring, crew strip), `before-04-park-handoff` → `after-04-park-handoff` (*Your lanes · Next free hand*), `before-05-late` → `after-05-late` (golden hour, red clock), `before-06-summary` → `after-06-summary` (tomorrow's card). Also: `after-07-card-tv`, `after-08-heat-sprinklers`, `after-09-touchup-card`, `after-09b-touchup-patches`, `after-10-between-games`, `after-11-landscape-driving` (852×393), and `hand-vs-crew.jpg`.

## Changed without being asked

- **The status chips are stacked** (small label over the value), so the clock fits on a 360 px phone even with five-digit bucks. Before, the settings button was pushed off-screen once the clock reached 12:00.
- **The day pauses while the design, shop or settings sheet is open.** Otherwise the clock would eat the morning while you draw.
- **Existing saves get a new deal.** The deck changed, so a save's upcoming cards (and possibly today's) differ from what Phase 1 would have dealt.
- **Light work pays less.** Each job's pay scales with how much the area needed that morning, down to 40% (rounded to 5). Without this, a 60 s touch-up would pay the same as a 2-minute full cut.
- **One speech bubble at a time.** Two groundskeepers could talk over each other (bubbles overlapping). That was possible before, but the new lines made it common.
- **Honest credit.** *You and Frankie* when she finishes your lanes; *You and Gus* on a trace day, because he laid the ground.
- **Hose reel and sprinkler heads.** A new piece of equipment for the watering job (only offered on heat days): four heads in the outfield, which soak a darker disc and throw a rotating spray until the gates open.
- **Parched grass.** On a heat day with no watering, the outfield tints toward `PAL.dryGrass` at the gates, and craft is × 0.85 (*browned in the heat*).
- **Prompts.** The tutorial's *Open the gates whenever the park looks right* is now *The gates open at 6 PM on their own. Ready sooner? Open early.*; the early-gate toast reads as a result.
- **Checkerboard hand-off:** if you hand off a Checkerboard, the cross pass counts as the crew's.
- README updated for the clock and cards. Service worker cache bumped to v7.

## Chose not to do, and why

- **No faster blades-up transport speed for tracing.** It would bring a big drawing down from about 2 min to about 1.5 min, but it's exactly the twitchy top-speed change you warned against, and smaller drawings are already well inside the band.
- **No countdown or timer bar.** Time reads through the light, the dial and one spoken warning, as asked.
- **The early bonus isn't tuned to be reachable with two crew.** Making it easy would cut against "too few hands". It becomes the reward for a third groundskeeper and upgrades (Phase 4's re-curve is the place to tune that).
- **No sprinkler system to buy.** Sprinklers as a tool are Phase 4. Here, watering is a crew job on heat days only.
- **The scripted season playtest is still crew-only.** Hand timing comes from the player bot in `tests/sim.test.js`, which drives real lanes through the same physics as a thumb.
- **Not tested on a physical phone.** Occlusion was judged from sprite and thumb sizes and checked with emulated touch at 393×852 and 852×393.
