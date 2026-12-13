// GROUNDS CREW — design tokens and feel numbers (art-direction: "Tabletop Morning").
// One place for every colour and every tuning value; nothing else hard-codes them.

export const PAL = {
  // grass
  deepEmerald: '#2f6b45', freshCut: '#86b85c', sunlit: '#9fcb6c', cutDark: '#629c49', mutedOlive: '#6a9445', shadowGreen: '#386a38', dryGrass: '#8f9a55',
  // infield
  terracotta: '#b8683f', richClay: '#a85a36', dustyCinnamon: '#a8623f', groomedEarth: '#cf8c5c', scuffDark: '#7c4a30',
  // architecture
  vintageCream: '#f1e6cf', fadedNavy: '#2b3a55', warmCharcoal: '#3a3532', weatheredWood: '#8a6a48', brickRed: '#a4493d', seatBlue: '#35506e',
  // details
  chalkWhite: '#f7f3e8', brassYellow: '#d9a441', sunFadedOrange: '#e08a4a', skyBlue: '#a9d0e6',
  // the tabletop and the slab the park stands on
  table: '#e7dcc3', tableDeep: '#d9cba9', lot: '#cbc8a4', lotEdge: '#9a9779', path: '#d8cfb0',
  tree: '#3f7a4a', treeHi: '#5f9a55', treeDeep: '#2f6b45',
  skin: '#e9b98c', skinDeep: '#c98f64',
};

// play.feel — world units are feet, time is simulation seconds.
export const FEEL = {
  SIM_DT: 1 / 30,              // fixed timestep
  WALK_SPEED: 34,              // ft/s on foot
  CARRY_SPEED: 30,             // on foot with hand equipment
  RIDER_SPEED: 46,             // riding mower, cutting or travelling
  RIDER_PRO_MULT: 1.5,         // Better Mower upgrade
  PUSH_SPEED: 13,              // walk-behind reel mower, ft/s of lane (hand tools are the slow, careful work)
  TURN_SLOW: 0.55,             // speed factor on the short link between two passes
  MAT_SPEED: 14,               // drag mat
  MAT_PRO_MULT: 1.6,           // Professional Drag Mat upgrade
  RAKE_SPEED: 4.5,
  CHALK_SPEED: 9,
  HOSE_SPEED: 7,               // setting a sprinkler: a slow little circle at each head
  RIDER_WIDTH: 24,             // stripe width, ft
  PUSH_WIDTH: 12,
  MAT_RADIUS: 5, MAT_PRO_RADIUS: 6.5, MAT_STEP: 6.5,
  ASSIGN_HOP: 0.4, COLLECT_TIME: 1.1, FINISH_TIME: 1.3, RETURN_TIME: 0.7,
  SPRITE_FT: 2,                // one sprite pixel is two feet of world
  PANEL_IN_MS: 160, CAMERA_EASE: 0.12, LIGHT_SECONDS: 5,
  ZOOM_MAX: 4.5,
  // driving the riding mower yourself
  DRIVE_MAX: 50,               // top speed, ft/s (the crew's mower runs at 46)
  DRIVE_ACCEL: 34, DRIVE_BRAKE: 70, DRIVE_COAST: 28,   // ft/s² speeding up, slowing for a turn or a stop, rolling to a stop
  DRIVE_TURN_R: 12,            // tightest turn, ft: half the deck, so a full-lock U-turn lands on the next lane
  DRIVE_YAW_MAX: 2.8,          // rad/s: at speed the turn is wider than the tightest; the tightest is taken at 2.8 × 12 = 34 ft/s
  DRIVE_UTURN: 1.75,           // rad: on a lane guide, a finger this far behind the heading means "turn round onto the next lane"
  DRIVE_EASE: 0.3,             // rad: steering further off than this eases the speed down toward what the tightest turn allows
  DRIVE_UTURN_BIAS: 0.25,     // a thumb swung past the next lane still means the next lane: two over needs it 1.75 lanes across
  DRIVE_YAW_ACC: 9,            // rad/s²: how quickly the wheel comes round (the weight in the steering)
  DRIVE_STEER: 3.2,            // yaw rate per radian of heading error
  DRIVE_STEADY: 0.045,         // rad: finger wobble smaller than this is ignored, so a held line stays a line
  DRIVE_ASSIST: 0.9,           // rad/s: a nudge onto a guide line when you are already within a few degrees of it
  DRIVE_LIFT: 0.7,             // rad/s: turning harder than this, the deck lifts over grass already cut today
  DRIVE_MAGNET: 8,             // ft: that close to a guide lane's middle, you are drawn onto it (a thumb a third of a lane out still finds it)
  DRIVE_SNAP: 0.16,            // rad: with the guide on, a finger this close to a guide line's direction means "along the line"
  DRIVE_THROTTLE_FT: 46,       // a finger this far ahead of the mower (in ground feet) is full throttle
  DRIVE_ZOOM: 1.7,             // ride-along camera, times the whole-park scale
  STICK_BELOW: 104,            // px: steering under the mower, the stick's centre sits this far below it on the screen
  STICK_PX: 60,                // px: a thumb this far from the centre is full throttle
  STICK_DEAD: 9,               // px: closer than this to the centre, the mower rolls to a stop
  STRIPE_MIN: 60,              // ft: a straight run at least this long counts as a stripe
  STRIPE_TURN: 0.6,            // rad: turning further than this from where the run started ends the stripe
  STRIPE_ROLL: 0.75,           // a stripe scoring this or better is rolled in: deeper, crisper colour
};

// How mown grass looks: blades lie the way the mower went. The light comes from LIGHT_DIR (on the ground), so
// blades laid toward it read light and away from it read dark; lanes across the light read in between.
export const LAY = {
  LIGHT_DIR: [0.387, 0.922],   // normalised; a little right of straight out to centre field
  CONTRAST: 0.69,              // tone = 0.5 + dot(lay, light) * CONTRAST, where |lay| is the lay strength
  CREW: 0.78,                  // how hard a pass lays the blades
  ROLLED: 1.0,                 // a true hand-cut stripe, rolled in
  ROLL_POP: 1.45,              // a rolled stripe's light and dark reach this much further from the middle...
  ROLL_HI: 0.85, ROLL_LO: 0.42,// ...on into sunlit green on the light side and toward shadow green on the dark (the most of each)
  KEEP: 0.55,                  // how much of the previous pass shows through a crossing pass (a checkerboard)
  NIGHT_FADE: 0.85,            // overnight the lay relaxes a little
};

// The day runs on a clock, from the first coffee to the gates. Time shows in the light, not in a countdown.
export const DAY = {
  START: 8 * 60,               // 8:00 AM, in minutes after midnight
  GATE: 18 * 60,               // the gates open at 6:00 PM unless tonight's card says otherwise
  RATE: 3,                     // clock minutes per simulation second at 1×: a 6 PM day is 200 s
  WARN: 60,                    // this long before the gates, someone says so
  EARLY_STEP: 30, EARLY_PAY: 5, EARLY_MAX: 20,   // gates opened early on a ready field: 5 per half hour, up to 20
  BETWEEN: 90,                 // a doubleheader: clock minutes from the first final to the second game's gates
  TOUCHUP: 0.03,               // a cool night grows this share of the usual overnight growth: only the worn patches need a mower
};

// What each part of the field counts for in the field score: its job in a game, not its square feet. Grass, dirt and lines
// split the score 50/30/20; within them the infield grass and the mound count far more than their size.
export const FIELD = { GRASS: 0.5, DIRT: 0.3, LINES: 0.2, outfield: 0.6, infield: 0.25, foul: 0.15, skin: 0.7, mound: 0.3 };

// The night between games: what grows back, what gets scuffed, what fades. Out of 255 (0 is a finished surface).
export const WEAR = {
  GROW: 140, GROW_VAR: 46,                      // grass grows this much overnight, plus up to GROW_VAR more in places
  SCUFF: 120, SCUFF_MF: 0.3, SCUFF_VAR: 60,     // dirt is scuffed this much, more where it was already rough, plus up to SCUFF_VAR
  SCUFF_LANE: 90, SCUFF_RAIN: 80,               // extra on the base paths, and extra after rain
  CHALK_KEEP: 0.2, CHALK_KEEP_VAR: 0.25, CHALK_KEEP_PLATE: 0.12,   // share of the chalk left by morning (least around the plate)
};

// The morning estimate: does today's work fit before the gates?
export const PLAN = {
  ROLL: 3,                     // s: getting on the riding mower and rolling out
  REACT: 3,                    // s: noticing a groundskeeper is free and giving them the next job
  DETOUR: 1.25,                // walking round the field's edge is this much longer than straight across
  PATCH_BASE: 0.45, PATCH_K: 1.7,   // a hand touch-up takes this share of a full cut, plus PATCH_K × the share still long
  ROOM: DAY.EARLY_STEP,        // clock minutes to spare and it "fits" (and the early-gates bonus is in reach); less is "tight"
};

export const BLIMP = [0, 0, 15, 30];   // bucks for one, two and three stars
export const HAND_BONUS = 30;          // the most a hand-cut outfield adds at the gate, scaled by how true the lines are
export const PAY = { 'mow:outfield': 40, 'mow:infield': 15, 'mow:foul': 20, 'drag:skin': 25, 'rake:mound': 10, 'chalk:lines': 20, 'water:grass': 15, gate: 30, craft: 70 };
export const LIGHT_WORK = 0.4;          // a job with little to do (a touch-up) pays at least this share of the full rate

export const UPGRADES = [
  { id: 'mower', kind: 'equipment', name: 'Better Mower', cost: 300, blurb: 'A green pro rider. Cuts half again as fast.' },
  { id: 'mat', kind: 'equipment', name: 'Pro Drag Mat', cost: 220, blurb: 'A wide steel mat. Faster, smoother infield.' },
  { id: 'patterns', kind: 'equipment', name: 'Pattern Book', cost: 180, blurb: 'Two new cuts: Diamonds, and Fan Arcs for the outfield.' },
  { id: 'crew3', kind: 'equipment', name: 'Hire Pearl', cost: 450, blurb: 'A third pair of hands, straw hat included.' },
  { id: 'bunting', kind: 'ballpark', name: 'Bunting', cost: 140, blurb: 'Red, cream and navy along the grandstand. +10 at the gate.' },
  { id: 'flowers', kind: 'ballpark', name: 'Flower beds', cost: 160, blurb: 'Beds by the gates, the shed and the scoreboard. +10 at the gate.' },
  { id: 'ivy', kind: 'ballpark', name: 'Outfield ivy', cost: 260, blurb: 'Ivy on the outfield wall, the old-fashioned way. +15 at the gate.' },
];
export const CHARM = { bunting: 10, flowers: 10, ivy: 15 };

export const SEASON_GAMES = 12;
export const OPPONENTS = [
  { id: 'otters', name: 'Riverside Otters', short: 'Otters', color: '#3f6e8c' },
  { id: 'millers', name: 'Millbrook Millers', short: 'Millers', color: '#8a6a48' },
  { id: 'gulls', name: 'Lakeport Gulls', short: 'Gulls', color: '#6aa6c4' },
  { id: 'owls', name: 'Pine Hollow Owls', short: 'Owls', color: '#5a4a7a' },
  { id: 'foxes', name: 'Ashford Foxes', short: 'Foxes', color: '#c4602a' },
];
/**
 * The day's card: something about tonight that makes a choice matter. Bonuses are paid at the gate. `gate` moves the
 * gates (minutes after midnight); `hero` is the job worth doing with your own hands today: the full cut, a quick touch-up
 * of the worn patches, or tracing a drawing.
 */
export const EVENTS = {
  art: { name: 'Draw for the blimp', bonus: 40, hero: 'trace' },
  pattern: { name: 'Special request', bonus: 40, hero: 'full' },
  scout: { name: 'Scout in the stands', bonus: 0 },
  rain: { name: 'Rain overnight', bonus: 30 },
  kids: { name: "Kids' Day", bonus: 30 },
  fireworks: { name: 'Fireworks Night', bonus: 20 },
  rivalry: { name: 'Rivalry game', bonus: 40 },
  daygame: { name: 'Day game', bonus: 25, gate: 13 * 60, hero: 'touchup', day: true },
  heat: { name: 'Heat wave', bonus: 30, hero: 'full' },
  tv: { name: 'On TV', bonus: 40, hero: 'full' },
  slow: { name: 'Slow infield', bonus: 30 },
  double: { name: 'Doubleheader', bonus: 30, gate: 13 * 60, hero: 'touchup', day: true },
  photo: { name: 'Team photo', bonus: 30, hero: 'full', at: 14 * 60 },
  inspector: { name: 'League inspector', bonus: 40 },
  band: { name: 'Marching band', bonus: 30 },
  early: { name: 'Early gates', bonus: 20, gate: 16 * 60 },
  ace: { name: 'Ace on the mound', bonus: 20, at: 15 * 60 },
};

export const PATTERNS = [
  { id: 'classic', name: 'Classic Stripes' },
  { id: 'diagonal', name: 'Diagonal Stripes' },
  { id: 'checker', name: 'Checkerboard' },
  { id: 'diamonds', name: 'Diamonds', needs: 'patterns' },
  { id: 'arcs', name: 'Fan Arcs', needs: 'patterns', only: 'outfield' },
  { id: 'design', name: 'Your design', needs: 'designs', only: 'outfield' },
  { id: 'freehand', name: 'Your own lines', hidden: true },   // what a hand-cut outfield is called when it follows no pattern
  { id: 'ground', name: 'Laid for a drawing', hidden: true },  // the crew's half of a traced design: every lane mown out, light
];
export const REQUESTABLE = ['classic', 'diagonal'];   // a special request only asks for a cut that fits in a day (a checkerboard is two full cuts)

export const SAVE_KEY = 'grounds-crew-save';
export const SAVE_VERSION = 3;
