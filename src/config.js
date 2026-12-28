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
  RIDER_PRO_MULT: 1.5,         // Better Mower upgrade: the crew's cutting speed (yours is DRIVE_PRO)
  PUSH_SPEED: 10.7,            // walk-behind reel mower, ft/s of lane (hand tools are the slow, careful work: two of the crew
                               // can't finish all four of them on an ordinary day, so every card leaves something)
  TURN_SLOW: 0.55,             // speed factor on the short link between two passes
  MAT_SPEED: 11.5,             // drag mat
  MAT_PRO_MULT: 1.6,           // Professional Drag Mat upgrade
  RAKE_SPEED: 3.7,
  CHALK_SPEED: 7.4,
  HOSE_SPEED: 7,               // setting a sprinkler: a slow little circle at each head
  RIDER_WIDTH: 24,             // stripe width, ft
  PUSH_WIDTH: 12,
  MAT_RADIUS: 5, MAT_PRO_RADIUS: 6.5, MAT_STEP: 6.5,
  ASSIGN_HOP: 0.4, COLLECT_TIME: 1.1, FINISH_TIME: 1.3, RETURN_TIME: 0.7,
  LIGHT_SECONDS: 5,
  // you, on foot
  ME_WALK: 26, ME_JOG: 58,     // ft/s: a light push on the stick, and all the way over
  ME_GRIP: 10,                 // how quickly you get going and stop, per second
  REACH: 17,                   // ft: how near you need to be to use a thing or talk to somebody
  CARRY_JOG: 52,               // ft/s with a tool in your hands, on the way to the work and back
  STROLL: 0.4,                 // while you walk about on foot the clock runs at this rate: looking around never costs you the day
  DRIVE_HOME: 1.5,             // the ride back to the shed, times the top speed
  // driving the riding mower yourself
  DRIVE_MAX: 50,               // top speed, ft/s (the crew's mower runs at 46)
  DRIVE_PRO: 1.25,             // the Better Mower under you: top speed, pickup and brakes (less than the crew's gain: your lines stay true)
  DRIVE_ACCEL: 34, DRIVE_BRAKE: 70, DRIVE_COAST: 28,   // ft/s² speeding up, slowing for a turn or a stop, rolling to a stop
  DRIVE_TURN_R: 12,            // tightest turn, ft: half the deck, so a full-lock U-turn lands on the next lane
  DRIVE_YAW_MAX: 2.8,          // rad/s: at speed the turn is wider than the tightest; the tightest is taken at 2.8 × 12 = 34 ft/s
  DRIVE_UTURN: 1.75,           // rad: on a lane guide, a finger this far behind the heading means "turn round onto the next lane"
  DRIVE_EASE: 0.3,             // rad: steering further off than this eases the speed down toward what the tightest turn allows
  DRIVE_UNSTICK: 0.6,          // s: a U-turn pinned against the wall this long lets go of the steering
  DRIVE_UTURN_BIAS: 0.25,     // a thumb swung past the next lane still means the next lane: two over needs it 1.75 lanes across
  DRIVE_YAW_ACC: 9,            // rad/s²: how quickly the wheel comes round (the weight in the steering)
  DRIVE_STEER: 3.2,            // yaw rate per radian of heading error
  DRIVE_STEADY: 0.045,         // rad: finger wobble smaller than this is ignored, so a held line stays a line
  DRIVE_ASSIST: 0.9,           // rad/s: a nudge onto a guide line when you are already within a few degrees of it
  DRIVE_LIFT: 0.7,             // rad/s: turning harder than this, the deck lifts over grass already cut today
  DRIVE_MAGNET: 8,             // ft: that close to a guide lane's middle, you are drawn onto it (a thumb a third of a lane out still finds it)
  DRIVE_SNAP: 0.16,            // rad: with the guide on, a finger this close to a guide line's direction means "along the line"
  DRIVE_THROTTLE_FT: 46,       // a finger this far ahead of the mower (in ground feet) is full throttle
  STICK_PX: 58,                // px: a thumb this far from where it went down is the stick all the way over
  STICK_DEAD: 7,               // px: closer than this, you stop
  STICK_TRUE: 0.17,            // of the way over to the side: a thumb pushing up is never quite straight, so less than this is straight
  STICK_CURVE: 1.5,            // above 1, a small lean is a gentle correction and the last of it does most of the turning
  STICK_TURN: 1.45,            // rad/s: the mower's turn with the stick hard over (tighter turns are what pulling back is for)
  STICK_BACK: 2.3,             // rad from straight ahead: pulled back this far is "swing round"; a slack thumb out to the side is not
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
  FIRST_GAME: 120,             // a doubleheader: clock minutes the afternoon exhibition takes
  BETWEEN: 120,                // a doubleheader: clock minutes from the first final to the second game's gates (time for one touch-up)
  TOUCHUP: 0.03,               // a cool night grows this share of the usual overnight growth: only the worn patches need a mower
};

// What each part of the field counts for in the field score: its job in a game, not its square feet. Grass, dirt and lines
// split the score 50/30/20; within them the infield grass and the mound count far more than their size.
export const FIELD = { GRASS: 0.5, DIRT: 0.3, LINES: 0.2, outfield: 0.6, infield: 0.25, foul: 0.15, skin: 0.7, mound: 0.3,
  DOUBLE: 2, LOW: 0.1 };   // tonight's card can make a part count double, or barely (a tenth: leaving it is a real choice)

// The night between games: what grows back, what gets scuffed, what fades. Out of 255 (0 is a finished surface).
export const WEAR = {
  GROW: 140, GROW_VAR: 46,                      // grass grows this much overnight, plus up to GROW_VAR more in places
  SCUFF: 120, SCUFF_MF: 0.3, SCUFF_VAR: 60,     // dirt is scuffed this much, more where it was already rough, plus up to SCUFF_VAR
  SCUFF_LANE: 90, SCUFF_RAIN: 80,               // extra on the base paths, and extra after rain
  CHALK_KEEP: 0.2, CHALK_KEEP_VAR: 0.25, CHALK_KEEP_PLATE: 0.12,   // share of the chalk left by morning (least around the plate)
  // a doubleheader's first game: the dirt takes a little (the crew rakes it between innings), the plate's chalk is scuffed,
  // and the outfielders wear their spots and patches, which is what the touch-up between the games puts right
  GAME: { SCUFF: 12, SCUFF_MF: 0.05, SCUFF_VAR: 20, LANE: 40, PLATE_CHALK: 0.5, SPOTS: 0, PATCHES: 1.5 },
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
/**
 * The blimp's stars, read off the field score (card-weighted). Three wants a showpiece on a near-perfect field; two a good
 * field with nothing that counts double tonight plainly left (under NEGLECT). A hand-cut outfield is read through its
 * stripes: lines truer than WOBBLY lift the reading by STRIPE per point of trueness above it (times your share of the cut),
 * and lines under WOBBLY cap the night at two stars, however good the rest is.
 */
export const STARS = { THREE: 0.975, DRAWING: 0.95, TWO: 0.85, NEGLECT: 0.7, WOBBLY: 0.85, TRUE: 0.9, STRIPE: 0.25, HAND: 0.5, SPLIT: 0.75 };   // SPLIT: your direction of a two-way cut shared with the crew covers this much
export const HAND_BONUS = 40;          // the most your stripes add to craftsmanship (lines 95% true, all of the cut); a wobbly cut takes some away
export const PAY = { 'mow:outfield': 40, 'mow:infield': 15, 'mow:foul': 20, 'drag:skin': 25, 'rake:mound': 10, 'chalk:lines': 20, 'water:grass': 15, gate: 30, craft: 90, craftFrom: 0.7 };   // craftsmanship: nothing at a 70% field, the full 90 at 100%
export const LIGHT_WORK = 0.4;          // a job with little to do (a touch-up) pays at least this share of the full rate

/**
 * The shed and the park: the long arc. Prices climb so there is always something to save for across at least three seasons
 * (docs/audit/phase-4.md has the ladder and the measured curve). `needs` is bought first; `who` is the groundskeeper a
 * training is for. Park tiers (`kind: 'park'`) add seats: a bigger crowd and a bigger gate.
 */
export const UPGRADES = [
  { id: 'bunting', kind: 'ballpark', name: 'Bunting', cost: 140, blurb: 'Red, cream and navy along the grandstand. +10 at the gate.' },
  { id: 'flowers', kind: 'ballpark', name: 'Flower beds', cost: 160, blurb: 'Beds by the gates, the shed and the scoreboard. +10 at the gate.' },
  { id: 'patterns', kind: 'equipment', name: 'Pattern Book', cost: 180, blurb: 'Two new cuts: Diamonds, and Fan Arcs for the outfield.' },
  { id: 'mat', kind: 'equipment', name: 'Pro Drag Mat', cost: 220, blurb: 'A wide steel mat. Faster, smoother infield.' },
  { id: 'ivy', kind: 'ballpark', name: 'Outfield ivy', cost: 260, blurb: 'Ivy on the outfield wall, the old-fashioned way. +15 at the gate.' },
  { id: 'tarp', kind: 'equipment', name: 'Infield tarp', cost: 300, blurb: 'Pulled over the dirt when rain is coming. A wet night no longer soaks the infield.' },
  { id: 'mower', kind: 'equipment', name: 'Better Mower', cost: 650, blurb: 'A green pro rider, half again as fast. The old red one stays: two mowers, and a Checkerboard split between you and the crew.' },
  { id: 'crew3', kind: 'crew', name: 'Hire Pearl', cost: 1000, blurb: 'A third pair of hands, straw hat included. Lines are Pearl\'s specialty.' },
  { id: 'sprinklers', kind: 'equipment', name: 'Sprinkler system', cost: 450, blurb: 'Heads set in the grass. A heat wave waters itself, and nobody drags the hose.' },
  { id: 'liner', kind: 'equipment', name: 'Line machine', cost: 600, blurb: 'A wheeled line painter. Chalking takes half the time.' },
  { id: 'train-gus', kind: 'crew', who: 'gus', name: 'Training: Gus', cost: 350, blurb: 'A course in the old ways. Gus mows 15% faster.' },
  { id: 'train-frankie', kind: 'crew', who: 'frankie', name: 'Training: Frankie', cost: 350, blurb: 'Reading the dirt. Frankie drags the infield 15% faster.' },
  { id: 'train-pearl', kind: 'crew', who: 'pearl', needs: 'crew3', name: 'Training: Pearl', cost: 350, blurb: 'String, nails and patience. Pearl lines and rakes 15% faster.' },
  { id: 'bleachers', kind: 'park', name: 'Outfield bleachers', cost: 1500, blurb: 'Plank seats behind the outfield wall: 600 more fans. +20 at the gate.' },
  { id: 'scoreboard', kind: 'park', needs: 'bleachers', name: 'Video scoreboard', cost: 2000, blurb: 'A bigger board with a screen. The crowd stays louder. +30 at the gate.' },
  { id: 'master-gus', kind: 'crew', who: 'gus', needs: 'train-gus', name: 'Mastery: Gus', cost: 700, blurb: 'Gus mows another 15% faster, and teaches the others his stripes.' },
  { id: 'master-frankie', kind: 'crew', who: 'frankie', needs: 'train-frankie', name: 'Mastery: Frankie', cost: 700, blurb: 'Frankie drags another 15% faster: the whole skin without lifting the mat.' },
  { id: 'master-pearl', kind: 'crew', who: 'pearl', needs: 'train-pearl', name: 'Mastery: Pearl', cost: 700, blurb: 'Pearl lines and rakes another 15% faster. The umpires notice.' },
  { id: 'upperdeck', kind: 'park', needs: 'scoreboard', name: 'Upper deck', cost: 3500, blurb: 'A second deck over the grandstand: 1,500 more fans. +50 at the gate.' },
  // the drawing table: for looks alone, and what the bucks are for once the park is built (priced to last through season five)
  { id: 'tone2', kind: 'design', name: 'Cross-cut', cost: 1200, blurb: 'A second shade: squares mown across the lanes, halfway between light and dark.' },
  { id: 'stamps-ballpark', kind: 'design', name: 'Ballpark stamps', cost: 900, blurb: 'A glove, a ball cap, a trophy, a ticket and a hot dog.' },
  { id: 'stamps-critters', kind: 'design', name: 'Critter stamps', cost: 1400, blurb: 'A fox, a swallow, a fish, a paw print and a turtle.' },
  { id: 'letters', kind: 'design', name: 'Letter kit', cost: 2000, blurb: 'Spell it out: up to eight letters, set as big as the outfield allows.' },
  { id: 'stamps-show', kind: 'design', needs: 'tone2', name: 'Showpiece stamps', cost: 2600, blurb: 'Two-tone: a seamed ball, a sunburst, a bullseye, a crest and a clover crest.' },
  { id: 'gallery1', kind: 'design', slots: 4, name: 'Sketchbook', cost: 600, blurb: 'Room for four more saved drawings.' },
  { id: 'gallery2', kind: 'design', slots: 4, needs: 'gallery1', name: 'Bigger sketchbook', cost: 1200, blurb: 'Four more.' },
  { id: 'gallery3', kind: 'design', slots: 8, needs: 'gallery2', name: 'Design archive', cost: 2000, blurb: 'Eight more, in a proper cabinet in the shed.' },
  { id: 'frame-ticket', kind: 'design', frame: 'ticket', name: 'Postcard frame: Ticket stub', cost: 700, blurb: 'Your postcards printed as a ticket, perforations and all.' },
  { id: 'frame-night', kind: 'design', frame: 'night', name: 'Postcard frame: Night game', cost: 1000, blurb: 'Navy and floodlights round the field.' },
  { id: 'frame-pennant', kind: 'design', frame: 'pennant', name: 'Postcard frame: Pennant', cost: 1400, blurb: 'A string of pennants across the top.' },
  { id: 'frame-gold', kind: 'design', frame: 'gold', name: 'Postcard frame: Gold leaf', cost: 3000, blurb: 'A brass border fit for a champion\'s wall.' },
];
/**
 * The daily blimp: one prompt a calendar date, the same for every player. The list is walked with a stride that shares no
 * factor with its length, so every prompt comes round before any repeats.
 */
export const DAILY_PROMPTS = [
  'Something with wings', 'A lucky charm', 'Your initials', 'Something round', 'A ballpark snack', 'An animal you would want as a mascot',
  'Today\'s weather', 'A number that matters to you', 'Something from the sea', 'A flower', 'Something that shines', 'A face',
  'A heart for someone in the stands', 'Something fast', 'A shape with exactly four corners', 'What you had for breakfast', 'A word of three letters',
  'Something you would find in a garden shed', 'A night sky', 'The home team\'s new logo', 'Something with stripes of its own', 'A tree',
  'Something that makes a noise', 'A secret message for the blimp', 'Something small, drawn big', 'An arrow pointing somewhere', 'A boat',
  'Something sweet', 'A pattern that repeats', 'Something only a groundskeeper would draw', 'A bird\'s eye view of a bird',
];
export const DAILY_STRIDE = 7;
/** Drawing: the stars count a drawing of at least MIN_CELLS squares (a quarter the field's 8 ft squares); GALLERY saved drawings to start. */
export const DESIGN = { MIN_CELLS: 80, GALLERY: 3 };
export const CHARM = { bunting: 10, flowers: 10, ivy: 15 };
/** The park's tiers: fans in the stands (the gate row says so) and what each adds at the gate. */
export const TIERS = { base: 1200, bleachers: { fans: 600, gate: 20 }, scoreboard: { fans: 300, gate: 30 }, upperdeck: { fans: 1500, gate: 50 } };
/** Each groundskeeper's specialty: the gear they work faster with, BASE untrained, plus STEP for training and again for mastery. */
export const SKILL = { BASE: 0.1, STEP: 0.15, gear: { mow: ['rider', 'rider2', 'push'], drag: ['mat'], lines: ['chalker', 'rake'] } };
export const LINER_MULT = 2;           // the line machine: chalk at twice the pace
/** Later seasons pay more for a card met: a quarter more each season, up to half again. */
export const SEASON_BONUS = { STEP: 0.25, MAX: 1.5 };

export const SEASON_GAMES = 12;
export const OPPONENTS = [
  { id: 'otters', name: 'Riverside Otters', short: 'Otters', color: '#3f6e8c' },
  { id: 'millers', name: 'Millbrook Millers', short: 'Millers', color: '#8a6a48' },
  { id: 'gulls', name: 'Lakeport Gulls', short: 'Gulls', color: '#6aa6c4' },
  { id: 'owls', name: 'Pine Hollow Owls', short: 'Owls', color: '#5a4a7a' },
  { id: 'foxes', name: 'Ashford Foxes', short: 'Foxes', color: '#c4602a' },
];
/** New clubs: each joins the league in its season (taking a place from `replaces`) as that season's rival. */
export const NEWCOMERS = [
  { id: 'rams', name: 'Stonebridge Rams', short: 'Rams', color: PAL.brickRed, joins: 2, replaces: 'otters' },
  { id: 'comets', name: 'Capital City Comets', short: 'Comets', color: PAL.fadedNavy, joins: 3, replaces: 'millers' },
];
/** Each season's rival (then round again): the rivalry night and the finale are against them. */
export const RIVALS = ['foxes', 'rams', 'comets'];
/**
 * The league: a club wins BASE of its games, SPREAD more for each place up the table, and every club's chance rises by STEP a
 * season (up to MAX); the rival plays like the best club plus RIVAL. The Clovers' own chance at home falls by HOME a season for
 * two seasons, and by POST against a postseason opponent (a kept field still decides most of it). TOP: a top-two finish earns
 * a best-of-three home series (WINS to take it).
 */
export const LEAGUE = { BASE: 0.38, SPREAD: 0.05, STEP: 0.03, MAX: 0.09, RIVAL: 0.05, HOME: 0.04, POST: 0.06, TOP: 2, WINS: 2 };
/**
 * The day's card: something about tonight that makes a choice matter. Bonuses are paid at the gate. `gate` moves the
 * gates (minutes after midnight); `hero` is the job worth doing with your own hands today: the full cut, a quick touch-up
 * of the worn patches, or tracing a drawing.
 */
// `x2` are the parts of the field that count double tonight, `low` the one that barely counts (see FIELD).
export const EVENTS = {
  art: { name: 'Draw for the blimp', bonus: 40, hero: 'trace', x2: ['outfield'], low: 'lines' },
  // a two-way cut (checkerboard, diamonds) keeps the crew on the rider most of the day, so the manager pays for the showpiece
  pattern: { name: 'Special request', bonus: 40, bigBonus: 120, hero: 'full', bigHero: 'split', x2: ['outfield'], low: 'mound' },
  scout: { name: 'Scout in the stands', bonus: 0, x2: ['skin', 'infield'], low: 'foul' },
  rain: { name: 'Rain overnight', bonus: 30, x2: ['skin'], low: 'lines' },
  kids: { name: "Kids' Day", bonus: 30, x2: ['lines'], low: 'mound' },
  fireworks: { name: 'Fireworks Night', bonus: 20, x2: ['outfield'], low: 'infield' },
  rivalry: { name: 'Rivalry game', bonus: 40, x2: ['infield', 'skin'], low: 'mound' },
  daygame: { name: 'Day game', bonus: 25, gate: 13 * 60, hero: 'touchup', day: true, x2: ['infield', 'foul'], low: 'lines' },
  heat: { name: 'Heat wave', bonus: 30, hero: 'full', x2: ['outfield', 'infield'], low: 'lines' },
  tv: { name: 'On TV', bonus: 40, hero: 'full', x2: ['outfield'], low: 'skin' },
  slow: { name: 'Slow infield', bonus: 30, x2: ['skin'], low: 'infield' },
  double: { name: 'Doubleheader', bonus: 30, gate: 13 * 60, hero: 'touchup', day: true, x2: ['outfield'], low: 'lines' },
  photo: { name: 'Team photo', bonus: 30, hero: 'full', at: 14 * 60, x2: ['outfield'], low: 'skin' },
  inspector: { name: 'League inspector', bonus: 40, x2: ['mound', 'lines'], low: 'foul' },
  band: { name: 'Marching band', bonus: 30, x2: ['foul', 'lines'], low: 'mound' },
  early: { name: 'Early gates', bonus: 20, gate: 16 * 60, x2: ['foul', 'lines'], low: 'mound' },
  ace: { name: 'Ace on the mound', bonus: 20, at: 15 * 60, x2: ['mound'], low: 'lines' },
  // season two's new nights, then season three's
  derby: { name: 'Home Run Derby', bonus: 40, x2: ['outfield', 'lines'], low: 'mound', from: 2 },
  oldtimers: { name: "Old-timers' Day", bonus: 40, hero: 'full', x2: ['outfield', 'infield'], low: 'skin', from: 2 },
  allstar: { name: 'All-Star scouts', bonus: 60, x2: ['skin', 'mound'], low: 'foul', from: 3 },
  // the postseason: a best-of-three home series for a top-two finish, a full house every night
  playoff: { name: 'Postseason', bonus: 50, x2: ['outfield', 'skin'], low: null },
};

/**
 * What last night's game did to the field. Every runner tears at the skin and the base paths and scuffs the chalk; every
 * strikeout is a pitcher digging in at the mound and a batter at the plate; extra-base hits and a blowout send the
 * outfielders chasing. Each factor scales that part of the overnight wear (1 is an ordinary night), clamped to [lo, hi].
 */
export const NIGHT = {
  SKIN: { base: 0.22, per: 0.062, lo: 0.5, hi: 1.7 },     // × runners (hits + runs)
  MOUND: { base: 0.38, per: 0.09, lo: 0.6, hi: 1.7 },      // × strikeouts
  SPOTS: { base: 0.15, per: 0.09, lo: 0.5, hi: 1.8 },      // × (hits + extra-base hits): the fielders' worn patches
  CHALK: { base: 1.63, per: -0.05, lo: 0.55, hi: 1.5 },    // × runners: the share of chalk that survives
  BLOWOUT: 4,                                             // runs between the teams: the outfield wears into patches
  WEATHER: [0.85, 1.2],                                  // a cool night to a warm one: how much the grass grows
};

/** The night's plays (src/plays.js): a part of the field at GOOD or better makes its good play, one left under BAD its bad one. */
export const PLAYS_NIGHT = { GOOD: 0.95, BAD: 0.8, HELD: 0.9, COUNT: [4, 5], HOME: [1, 2], FIRST_GAME: 2, BAD_MAX: 3 };   // COUNT: the visitors' at-bats, HOME: the Clovers'; HELD: a part between BAD and this was skipped today, but held up

export const PATTERNS = [
  { id: 'classic', name: 'Classic Stripes' },
  { id: 'diagonal', name: 'Diagonal Stripes' },
  // `big`: two full cuts, crossing. On the outfield that fits in a day only once the Better Mower is in the shed
  { id: 'checker', name: 'Checkerboard', big: true },
  { id: 'diamonds', name: 'Diamonds', needs: 'patterns', big: true },
  { id: 'arcs', name: 'Fan Arcs', needs: 'patterns', only: 'outfield' },
  { id: 'design', name: 'Your design', needs: 'designs', only: 'outfield' },
  { id: 'freehand', name: 'Your own lines', hidden: true },   // what a hand-cut outfield is called when it follows no pattern
];
export const REQUESTABLE = ['classic', 'diagonal'];   // a special request only asks for a cut that fits in a day (a checkerboard is two full cuts)

export const SAVE_KEY = 'grounds-crew-save';
export const DAILY_KEY = 'grounds-crew-daily';   // the daily blimp's result for the day, and the run of days in a row
export const GAME_URL = 'grounds-crew.vercel.app';   // printed on the postcard, so whoever gets one can find the park
export const SAVE_VERSION = 6;
