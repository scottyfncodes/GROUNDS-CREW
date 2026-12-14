# Phase 4: the long arc

The park now has three seasons of things worth saving for, a second mower that splits the big patterns, crew
specialties with a story each, tools that change rain and heat days, a park that grows in three tiers, seasons that
each change something, a postseason series and save codes. The save is version 5.

All numbers come from the headless harness (seed 1948) unless stated: perfect, person-like and clumsy drivers, plus
crew-only, playing whole days with the real clock.

## 1. The second mower

Buying the Better Mower keeps the old red rider in the yard (`equip.rider2`). The green one is yours, and a
groundskeeper can take the red one at the same time.

- **Split it.** On a Checkerboard or Diamonds outfield, the area sheet offers **Split it with Gus** (or whoever is free).
  If you are already driving the same pattern, it offers **Send Gus the other way**. You are shown only your own
  direction (classic for Checkerboard, diagonal for Diamonds), and the groundskeeper cuts the crossing direction over the
  whole outfield.
- **Measured split, from the start of the day:**

  | Pattern | Your direction | Both done | Your share | Trueness |
  |---|---|---|---|---|
  | Checkerboard | 115 s | 117 s | 45% | 90% |
  | Diamonds | 99 s | 101 s | 52% | 91% |

  Both fit a 200 s day with time to spare. Before the split, a big request kept a groundskeeper on the only rider for
  155 s.
- **The plan counts both riders.** With two mowers, foul grass goes to the crew pool, and on a big-request morning Gus
  suggests the split first.
- **The crew strip shows who is on which mower** with a GREEN or RED tag.

**A big request met by the split is the best night of its week.** Season two, day 23 (S2 game 8), with the
season-two shed:

| Night | Perfect | Person-like |
|---|---|---|
| Big request, split | **490** | **470** |
| Same request, ignored | 385 | 320 |
| Same request, cut by the crew alone | 235 (request missed) | 235 (request missed) |
| Best other night that week (the Derby) | 455 | 390 |

`bigBonus` went from 100 to 120 (150 in season two, 180 in season three). Phase 3 measured a big request as worth only
5 more than ignoring it. Now it is worth +105 for the perfect driver and +150 for person-like.

Tests: "the second mower…" runs both patterns, split and crew-alone, with everything else made ready identically. The
split finishes before the gates, inside 200 s. It pays more than the crew alone and earns no fewer stars.

## 2. The economy: three seasons of saving

The ladder posted before building, as built:

| # | Upgrade | Cost | Cumulative | Bought: perfect | Bought: person-like | Bought: crew-only |
|---|---|---|---|---|---|---|
| 1 | Bunting | 140 | 140 | day 2 (S1) | day 2 (S1) | day 3 (S1) |
| 2 | Flower beds | 160 | 300 | day 3 (S1) | day 3 (S1) | day 4 (S1) |
| 3 | Pattern Book | 180 | 480 | day 3 (S1) | day 3 (S1) | day 4 (S1) |
| 4 | Pro Drag Mat | 220 | 700 | day 4 (S1) | day 4 (S1) | day 7 (S1) |
| 5 | Outfield ivy | 260 | 960 | day 4 (S1) | day 5 (S1) | day 8 (S1) |
| 6 | Infield tarp | 300 | 1260 | day 5 (S1) | day 6 (S1) | day 10 (S1) |
| 7 | Better Mower | 650 | 1910 | day 7 (S1) | day 8 (S1) | day 13 (S1) |
| 8 | Hire Pearl | 1000 | 2910 | day 11 (S1) | day 12 (S1) | day 17 (S2) |
| 9 | Sprinkler system | 450 | 3360 | day 12 (S1) | day 14 (S1) | day 18 (S2) |
| 10 | Line machine | 600 | 3960 | day 13 (S1) | day 15 (S1) | day 20 (S2) |
| 11 | Training: Gus | 350 | 4310 | day 14 (S1) | day 16 (S2) | day 21 (S2) |
| 12 | Training: Frankie | 350 | 4660 | day 15 (S1) | day 17 (S2) | day 22 (S2) |
| 13 | Training: Pearl | 350 | 5010 | day 16 (S2) | day 18 (S2) | day 23 (S2) |
| 14 | Outfield bleachers | 1500 | 6510 | day 19 (S2) | day 23 (S2) | day 27 (S2) |
| 15 | Video scoreboard | 2000 | 8510 | day 24 (S2) | day 29 (S2) | day 31 (S3) |
| 16 | Mastery: Gus | 700 | 9210 | day 25 (S2) | day 30 (S3) | day 33 (S3) |
| 17 | Mastery: Frankie | 700 | 9910 | day 27 (S2) | day 32 (S3) | day 35 (S3) |
| 18 | Mastery: Pearl | 700 | 10610 | day 28 (S2) | day 33 (S3) | day 36 (S3) |
| 19 | Upper deck | 3500 | 14110 | day 35 (S3) | day 43 (S3) | not yet |

**How these were measured.** This is `p4/ladder.mjs`: one park played start to finish, every day, and on every
big-request day the player splits. Each driver buys the next rung the morning it can afford it. Day numbers are
calendar days and include postseason games. Postseason series ran after every season in this seed (the league odds are
in section 5).

**Measured income against the plan:**

| | Plan | Perfect | Person-like | Crew-only |
|---|---|---|---|---|
| Season 1 | ≈3,100 | 4,010 + 1,485 postseason | 3,280 + 1,200 postseason | 1,915 + 915 postseason |
| Season 2 | ≈3,700 | 5,240 + 1,220 | 4,015 + 970 | 4,385 + 1,040 |
| Season 3 | ≈4,700 | 5,895 + 1,440 | 4,490 + 1,150 | 5,035 + 1,180 |

The person-like regular seasons land on the plan. Postseason gates (×2) come on top when the Clovers make it.
- **Person-like:** there is always a rung within reach until the upper deck, which arrives in the season-three
  postseason.
- **Crew-only:** still saving for the upper deck at the end of season three.
- **Perfect:** finishes the ladder at season three, game 5. See "Not done" below.

## 3. The park grows in tiers

Each tier is visible, fills more seats and pays more at the gate. The summary's gate row says how many are in the
stands.

| Tier | Seats | Gate |
|---|---|---|
| The grandstand | 1,200 | 30 |
| + Outfield bleachers | 1,800 | 50 |
| + Video scoreboard | 2,100 | 80 |
| + Upper deck | 3,600 | 130 |

- **Outfield bleachers:** plank seats in left and right, behind the wall.
- **Video scoreboard:** a bigger board with a screen. The screen shows the clover and the blimp's stars, and the birds
  perch on it.
- **Upper deck:** a second tier over the grandstand, with the press box on top. It is drawn after the field, because
  this camera projects it over the foul ground behind the plate.

## 4. Tools and the crew

- **Tools:**
  - **Infield tarp:** a rain night no longer soaks the infield. The test checks the skin, which is more than 5 points
    better the next morning.
  - **Sprinklers:** a heat wave is watered by the system. Bought on a heat day, they water at once.
  - **Line machine:** chalks twice as fast.
- **Specialties:** Gus mows, Frankie drags, Pearl chalks. Each is 10% quicker at it from the start, then 15% more per
  level (Training, then Mastery).
- **The worker sheet** shows the specialty, level dots and "% faster". It also shows the story, newest line first:
  "GUS'S STORY · 2 OF 5". A story grows with the seasons and the levels.

## 5. Seasons and the postseason

- **Each season changes something:**
  - **A new club joins:** the Rams in season two (replacing the Otters) and the Comets in season three (replacing the
    Millers).
  - **The rival rotates:** Foxes, then Rams, then Comets. The rival plays the rivalry night and the finale.
  - **The league gets tougher.**
  - **New cards are dealt:** Home Run Derby and Old-Timers' Day from season two, the All-Star night in season three.
  - **Bonuses pay more:** +25% a season, up to +50%.
  - **News line:** game 1 of a season carries a line saying what changed.
- **Postseason.** A top-two finish earns a best-of-three home series against the other top-two club. Gates pay double
  and the card asks for the whole field at 95%.
  - **Winning the series** puts a navy banner with a gold star (★1, ★2…) on the right-field wall, opposite the
    pennants.
  - **Losing** ends the season kindly: "Season over, and a good one". There is still no game over.
- **The league was too soft, so I fixed it.** In the first 36-day run every driver, crew-only included, won all three
  titles. Other clubs won only 32–55% of their games. Now they win 38–58%, rising each season, and the Clovers play a
  postseason opponent at −6%. Odds over 2,000 seeds by the field at the gates:

  | Field | Season | Top two | Title |
  |---|---|---|---|
  | 92% | S1 | 87% | 63% |
  | 92% | S2 | 68% | 45% |
  | 92% | S3 | 53% | 32% |
  | 85% | S1 | 82% | 55% |
  | 85% | S2 | 61% | 38% |
  | 85% | S3 | 44% | 25% |

## 6. Save codes and save v5

- **Settings → Save code.**
  - **Copy code** gives this morning's park as text, for example `GC5.z…` (deflate-raw, URL-safe base64; 284
    characters for a day-one park, checked in the browser round trip). It holds progress (purse at dawn, upgrades, record, titles, seed), not today's grass.
  - **Load a code** checks the code by loading it into a throwaway park before writing anything. A bad code gets a
    plain message and changes nothing.
- **Save v5** adds:
  - Gus's answer for the day (`gus: {day, text}`): reload and the same advice is there; the next day it is gone.
  - The postseason under way (`post`).
  - The days series have taken (`offDays`), so the schedule resumes after a series.
  - The titles.
  - The dawn snapshot used for codes.
- **Migration.** The v4→v5 migration starts all of these empty. A save with the Better Mower gets the red rider back,
  because the red rider follows from owning the mower.

## 7. Phase 3 follow-up, re-measured under Phase 4

These are season-one days with no upgrades. The only change from the follow-up's table is the crew's 10% specialty
speed.

| Driver | Stars, best order | Stars, list order | 3★ nights, best/list | Season pay, best/list |
|---|---|---|---|---|
| Perfect | 33 | 26 | 9 / 4 | 3,765 / 3,270 |
| Person-like | 31 | 23 | 7 / 1 | 3,395 / 2,895 |
| Clumsy | 25 | 22 | 1 / 0 | 2,770 / 2,385 |
| Crew-only (by card / list) | 19 | 17 | 0 / 0 | 2,060 / 1,850 |

- **Driving skill:** perfect earns 8 more stars than clumsy in the best order and 4 more in list order (target: at
  least 3).
- **Clumsy vs crew-only:** clumsy is never below crew-only on any day.
- **Crew-only by card** gets 2★ on 7 of the 11 non-doubleheader nights.
- **Doubleheader,** planned order: 2★ in both games for perfect, person-like and clumsy.

## 8. Performance and console

Frame cost at 393×852 (DPR 1.5), fully built park against main:

| Scene | Main | This build |
|---|---|---|
| Busiest day (driving, 3 crew, effects) | 1.53 ms (p95 2.70) | 1.76 ms (p95 3.10) |
| Game night, plays | 1.19 ms (p95 2.00) | 1.48 ms (p95 2.40) |
| Fireworks | 1.39 ms (p95 2.20) | 1.71 ms (p95 2.60) |

- **Frame rate:** 60 fps either way.
- **Cost:** about 0.3 ms more per frame, for the extra 2,400 seats and their fans.
- **Console:** no errors or warnings.

## Changes nobody asked for

- **Crew strip vs open sheet.** A sheet opened while you drive used to sit under the crew strip, which covered its
  buttons. In portrait the sheet now wins.
- **The Settings wordmark** read "GROUNDS CRE". The SVG text now has a fixed length.
- **Card header:**
  - the postseason header shows the series score only from game 2;
  - "GATES 6 PM" never splits across lines.
- **Keyboard shortcuts** ignore typing in a text box, so pasting a save code doesn't open the shop.
- **Morning lines** from the crew for the tarp, the sprinklers and the postseason.

## Not done, and why

- **The perfect driver runs out of ladder at season three, game 5.** That driver is the autopilot, an upper bound. The
  person-like and crew-only runs, which stand in for real play, are still saving at the end of season three. I kept
  the costs you saw rather than re-pricing after the fact. A fourth-season sink belongs to Phase 5's design work if you
  want one.
- **The harness can't steer Diamonds' diagonal through the human driver,** so the week-pay table uses Checkerboard.
  Diamonds is covered by the split test and the direct check in section 1, which follows its own lane pass.
- **Only one seed was played through three seasons.** The league odds in section 5 come from 2,000 seeds of the
  standings model, not 2,000 full playthroughs.

## Screenshots (393×852, before = main)

- `before-01-park-night` / `after-01-park-night`: the fully built park on a game night, with bleachers, video board,
  upper deck, press box on top, pennant and title banner. `after-land-01-park-night` is short landscape.
- `before-02-shop` / `after-02-shop`, `after-03-shop-end`: the shed grouped into Equipment, The crew, Charm and The
  park · N seats.
- `after-04-gus`: specialty, level, story.
- `before-05-settings` / `after-05-settings`: save code row, fixed wordmark.
- `after-06-split`, `after-07-split-sheet`: you on green, Gus on red, the RED tag; the sheet clear of the strip.
- `after-08-post-card`, `after-09-post-summary`: postseason game 1 and its night.
