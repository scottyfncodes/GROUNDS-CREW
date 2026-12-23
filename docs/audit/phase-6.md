# Phase 6: your hands on it

Before this phase you did one job yourself (the mower); the rest was menus and waiting, and game night was something to
watch. Now every minute has something for your hands, and every day turns something up.

| | Before (main) | Now |
|---|---|---|
| Jobs you can do yourself | the outfield | **outfield, infield grass, infield dirt, mound, chalk lines** (watering and the foul grass are still the crew's, or the mower's) |
| First minute | tap the grass, choose, wait | **Start puts you on the mower** |
| Feedback while working | the cut itself | **the groove**: steady work plays a tune, note by note; tips while it holds, up to 30 a day |
| Something to find | none | **24 lost things** in four sets, three spots a day under long grass and torn-up dirt |
| What a set gives | none | **Biscuit** (follows you, sniffs out what is hidden, can be petted), string lights, a gnome, a bronze |
| Game night | watch or skip | **the seventh-inning stretch**: tap the words on the plate, up to 20 in tips; missing or skipping costs nothing |
| What next | open Tasks | **a one-tap strip**: a job for you, one for each free groundskeeper |
| The last tuft | hunt for it | a chevron points at it once an area is nearly done |
| Summary | the takings | the takings, **the next thing you can buy and the set nearest done** |

There are no daily rewards, streak penalties, timers or paid anything: finds wait in the grass until you come.

![The first minute](phase-6/01-first-minute.jpg) ![What next](phase-6/02-what-next.jpg)
![Dragging by hand](phase-6/03-drag-by-hand.jpg) ![Lost and found](phase-6/04-lost-and-found.jpg)
![The stretch](phase-6/05-stretch.jpg)

## Checked

- `npm test`: 74 pass (7 new: each hand job start to finish against the crew, putting tools back and queueing, gear after a
  skipped evening, the groove and its cap, dealing and collecting, sets through a save and a tampered save, the stretch).
- The eight features in `tests/gitcraft.features.json` pass in Chromium.
- Screens looked at: 393×852, 360×640, 852×393 and 1280×800.
- `tools/playtest/perf.mjs` (headless Chromium): driving with two crew averages 1.6 ms a frame (main: 1.5), game night 1.7
  (main: 1.5). Saving on each find hitched the drive by 50 ms; a find picked up on the move now waits for the autosave.

## Not checked

- A real phone: touch feel, vibration, sound balance and the stretch's timing against real audio delay. The stretch
  forgives 0.2 s either way.
- A real person's pace and pleasure. The hand jobs were timed with a scripted worker that steers better than a thumb.
