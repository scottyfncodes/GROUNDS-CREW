# Phase 1: Let the player drive the mower

Measured at 393×852 portrait (DPR 2 for the screenshots, DPR 1.5 for frame times) and 852×393 landscape, against the Phase 0 baseline in `phase-0.md`.

## What it does now

- **One finger drives.** Tap the outfield (or foul ground) and pick **Drive it**. Hold a finger ahead of the mower and it heads there: the further ahead the finger, the faster it goes (up to 50 ft/s). Lift and it rolls on a moment, then stops. It has weight (it speeds up and slows down gradually), a 12 ft minimum turn radius (exactly one stripe over, so a U-turn at the wall lands you on the next lane), and a steering wheel that takes a moment to come round. While a finger is down, the mower stays put on screen and the park slides under it, so a finger held still means a straight line. Two fingers still pinch and pan; while you drive they zoom and nudge the ride-along camera.
- **Your driving makes the stripes.** Every blade texel now stores which way it lies, and its shade comes from that direction against the morning light (out toward the wall reads light, back toward home reads dark, sideways is in between). Stripes come from how you drive, not from a preset. Crossing passes blend, so a real checkerboard still shows four tones.
- **Presets become guides.** Classic, Diagonal, Checkerboard, Diamonds and Fan Arcs show as faint dashed chalk lines on the outfield (toggle with **Guide**). They work as gentle rails: aim within about 9° of a guide line while you are within 6 ft of a lane's middle and you are drawn onto it. Further off, your finger has you exactly.
- **Each run is judged.** A long run (60 ft or more) ends at a turn, a stop or the wall. It is scored on how straight its settled part is and how well it lines up with the guide (or, with no guide, with your last stripe). True runs (score ≥ 0.75) are rolled flat, so they read stronger than a crew stripe. A word pops up over each one (*True!*, *Nice line*, *Bit wavy*, *Wobbly*), and the drive bar shows **CUT %** and **LINES %**.
- **Hand-cut done well pays and looks better.** A hand-cut outfield (at least half yours, 97% cut) pays the usual 40, plus **Cut by hand · lines N% true**: up to +30 (30 × trueness, rounded to 5). With the rest of the field ready, the blimp gives **★★★ (30)** for hand-cut stripes that are 85% true; crew stripes top out at ★★ (15). The pattern your stripes add up to is recognised (e.g. *Classic Stripes, cut by hand*), and so is your own freehand (*Hand-cut stripes*). In the test bench, an autopilot hand-cut day out-earns the same day crew-cut.
- **Crew delegation is untouched.** Every job, outfield included, can still go to the crew (**Send Gus**). You and the crew share the one riding mower honestly: while you're on it, the outfield sheet says *You are on the riding mower*, and the rest of the crew keeps working. **Park it** drives you home, and the mower is free again.
- **The design pass is a guided trace.** On the design sheet, **Drive it yourself** first has you lay the ground by mowing out toward the wall (the deck lifts on the way back, as a real reel mower's would). Once the outfield is cut, the painted squares appear as chalk outlines (*Now drive home over your drawing*) and the deck drops only over them heading home. If the drawing reads 80% faithful, it is mown in as yours: *Heart, by You*.
- **Feel.** Engine pitch follows road speed and leans in under throttle, bogging a little in long grass. A new synthesised blade loop is chopped air through a band-pass that opens up in long grass, so it sounds different on and off the cut. Clippings fly from the right-hand chute, more in long grass, and there's exhaust and a thud with a dust puff at the wall. On phones that support it, you get a short buzz per stripe, a stronger one for a true stripe, and a double for your first. The camera rides along ahead of you and eases back to show your work when you stop.
- **First minute.** A new game's only prompt is *Tap the outfield. You're driving.* That tap puts you straight on the mower with the Classic guide, skipping the sheet. The mower rolls out by itself (2.6 s), then: *Hold a finger ahead of the mower to drive. Lift it to stop.* In the Playwright run, **the first stripe was down 7 s after Start the day** (target: under 30 s). Then: *That's a stripe. Turn at the wall, come back beside it.*, then *Mow it all, or Park it and let the crew finish.*, then *Gus can finish the outfield. Tap it.* (or the infield drag), then *Open the gates…*.

## Numbers

| | Phase 0 | Phase 1 |
|---|---|---|
| First stripe after Start | 23 s (watching the crew) | **7 s (you, driving)** |
| Day 1–3, crew-only playtest (day phase) | 226 / 238 / 226 s | 224 / 236 / 225 s (unchanged) |
| Hand-cut outfield, autopilot | — | ~145 s of lanes + touch-ups |
| Outfield pay, crew / hand | 40 / — | 40 / 40 + up to 30 hand bonus |
| Blimp for stripes | ★★ max (15) | ★★★ (30) if hand-cut ≥ 85% true |

Frame time (rAF callback, DPR 1.5, mean / p95 over 5 s; 3 runs):

| Scene | Phase 0 | Phase 1 |
|---|---|---|
| Day 3, three crew working | 1.6–2.2 / 3.0–4.2 ms | 1.37–1.61 / 2.4–2.7 ms |
| Day, you driving through long grass + two crew | — | 0.77–0.92 / 1.3–1.5 ms |
| Game night | 1.2–1.4 / 2.0–2.6 ms | 1.07–1.15 / 1.9–2.0 ms |
| Fireworks | 1.4–1.5 / 2.2–2.6 ms | 1.31–1.43 / 1.9–2.2 ms |

No regression. Console: 0 errors, 0 warnings, in every run.

Tests: `npm test`, 21 pass (13 before). New: shared rider; turn radius, weight and wall; lay follows travel; stripe judging; full hand-cut outfield (pay, pattern, bonus, three stars, more contrast than the crew's, better total than crew-cut); design trace by hand; v2 save round trip; the real v1 browser save (`tests/fixtures/save-v1.json`) migrating with day, bucks, upgrades, record, banners and design intact; skip == watch with a hand-cut outfield.

Save: `SAVE_VERSION` 1 → 2. The field now stores lay angle and strength. A v1 field's light/dark bit and lane axis become the same look in the new model, and the v1 tutorial step is mapped onto the new onboarding.

## Screenshots (393×852)

Before (Phase 0): `phase-0/day.jpg`. After: `phase-1/first-morning.jpg`, `on-the-mower.jpg`, `driving.jpg`, `first-stripe.jpg`, `hand-cut-park.jpg` beside `crew-cut-park.jpg`, `outfield-sheet.jpg`, `design-sheet.jpg`, `design-trace-guide.jpg`, `landscape-driving.jpg`.

## Changed without being asked

- **Crew stripes are a touch softer** (lay strength 0.78 → 0.66), so a true, rolled hand stripe reads stronger than a crew stripe. Same greens, same light.
- **Onboarding rewritten around driving** (six steps instead of five). The first outfield tap skips the sheet and starts the drive.
- **Speed is held at 1× while you drive**, and the speed button, tabs and Open gates make way for the drive bar (Guide · CUT/LINES · Park it).
- **The mower slides along the wall** at a glancing angle. Nose-on, it stops and can pivot.
- **The deck lifts on its own** through a hard turn over grass already cut today, and when crossing stripes cut today at more than 50°, except under the Checkerboard and Diamonds guides, where crossing is the point. Without this, every U-turn and every trip back across the field smeared the stripes.
- **Short wandering touch-up passes** (under 100 ft and not lined up) don't count against LINES %.
- **Desktop:** arrow keys or WASD drive. While you drive, those keys don't open the shop.
- Service worker cache bumped to v6 (adds `src/drive.js`). `tools/playtest/perf.mjs` gained a driving scene.

## Chose not to do, and why

- **No reverse gear.** At the wall the mower pivots instead. One finger can't express reverse without a mode, and a mode would break "the mower goes where your finger is".
- **No guide lines in foul territory.** You can drive and cut it, but the guides are the outfield patterns.
- **Haptics on iPhone:** Safari has no vibration API, so there are none there. Sound carries the feedback.
- **The scripted season playtest is still crew-only.** It drives the UI by taps and can't steer a finger in real time. Hand-cut timing and pay come from the autopilot in `tests/sim.test.js`, which drives real lanes through the same physics.
- **Hand-cutting takes longer than the crew** (~2.5–3 min vs ~75 s for the outfield). With no clock yet, that's only a choice between looking and earning more versus going faster. Phase 2's clock is where driving needs to win back time. I'd rather tune that against the clock than guess now.
