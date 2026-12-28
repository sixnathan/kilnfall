/* HOW HE WALKS WITH IT. Every weapon has its own walk and its own run: how it is carried, and what carrying it does to him.

   CARRY   where the right hand is (from the right shoulder: x to his left, y up, z ahead), which way the weapon points, which way its edge looks; then
           two: both hands on it.  off: where the left hand is instead (seen from the chest).  drag: its point is on the ground behind him.
   LOOK    what the steps do. A pair is [walk, run]; one number does for both. The first six multiply, the rest add.
           st length of stride   lift how high the feet come   bob up and down   sway side to side   tw twist of the shoulders   arm swing of the free arm
           lean forward   sink knees bent   wide feet apart   skip he leaves the ground at every step   limp one leg is worse   nod chin   tip leans to one side
           hip turned to one side   bp, by, bh  how much the weapon nods, wags and heaves with the steps   roll it turns in his hand (turns a second)   whirl it goes round (turns a second) */
const C = {
  drag: [[-.2, -.62, .05], [-.3, -.42, -.86], [.2, -.9, .37], { drag: 1 }],
  drag2: [[.42, -.62, -.12], [-.1, -.42, -.9], [.2, -.9, .37], { drag: 1, two: 1 }],
  shoulder: [[.1, -.32, .5], [-.12, .66, -.74], [.1, .79, .6]],
  slope: [[.02, -.42, .48], [-.3, .9, -.42], [1, .2, 0]],
  sack: [[.2, -.12, .3], [-.2, .28, -.94], [.1, .9, .3]],
  port: [[.4, -.55, .5], [.78, .6, .12], [-.6, .78, 0], { two: 1 }],
  level: [[-.14, -.6, .12], [.05, .04, 1], [1, 0, 0]],
  couch: [[.02, -.42, .06], [.16, .03, 1], [1, 0, 0]],
  low: [[.44, -.72, .48], [-.12, -.16, .98], [1, 0, 0], { two: 1 }],
  fore: [[.4, -.5, .52], [.05, .42, .9], [1, 0, 0], { two: 1 }],
  tail: [[-.22, -.62, -.08], [-.16, .02, -.98], [.3, -.9, 0]],
  tail2: [[.3, -.5, -.02], [-.42, -.12, -.9], [.3, -.9, 0], { two: 1 }],
  up: [[.02, -.52, .46], [.02, 1, .05], [1, 0, 0]],
  salute: [[.42, -.42, .48], [.02, 1, .1], [1, 0, 0], { two: 1 }],
  staff: [[-.2, -.28, .5], [-.03, 1, .1], [1, 0, 0]],
  high: [[.2, .52, .12], [.1, .3, -.95], [1, 0, 0]],
  above: [[.3, .5, .1], [0, 1, -.05], [1, 0, 0]],
  yoke: [[-.3, .06, -.12], [.99, .05, -.02], [0, 0, 1], { off: [.86, .52, -.1] }],
  cradle: [[.3, -.52, .42], [.72, .5, .2], [0, .2, 1], { off: [.34, -.1, .42] }],
  hugged: [[.4, -.62, .42], [.06, 1, .02], [0, 0, 1], { off: [.12, .06, .5] }],
  under: [[-.02, -.5, -.02], [.1, -.1, .98], [0, 1, 0]],
  rear: [[-.12, -.62, .1], [-.12, -.3, -.94], [1, 0, 0]],
  hang: [[-.18, -.66, .1], [-.05, -.24, .97], [1, 0, 0]],
  wide: [[-.42, -.36, .16], [-.92, .3, .1], [0, 0, 1]],
  brow: [[.3, .16, .4], [.5, .35, .75], [0, 1, 0]],
  back: [[.38, .2, -.54], [.42, -.88, -.2], [.9, .43, 0]],
  push: [[.42, -.62, .5], [0, -.32, .95], [1, 0, 0], { two: 1 }],
};
const g = (walk, run, look = {}, more = {}) => ({ walk: hold(walk), run: hold(run), look, ...more });
function hold(n) { const [name, dx = 0, dy = 0, dz = 0] = Array.isArray(n) ? n : [n], [o, d, e, k] = C[name]; return { o: [o[0] + dx, o[1] + dy, o[2] + dz], d, e, name, ...k }; }
const WAYS = {
  // blades
  great: g('drag', 'shoulder', {}), // his own: this is simply how he walks
  falchion: g('hang', 'tail', { st: [.95, 1.12], lift: 1.2, arm: 1.3, lean: [0, .1], tw: 1.25, by: .16 }), // a light-footed desert lope
  long: g('sack', 'tail2', { st: [1.12, 1.15], bob: .7, sway: .6, arm: .7, lean: [-.05, .06], nod: .08, bp: .03 }), // long, even, upright: the blade never wavers
  cleaver: g('hang', 'high', { st: .85, sway: 1.7, bob: 1.2, wide: .07, arm: 1.4, tip: .05, by: .22, bh: .04 }), // rolls along like a man on his way to work
  monolith: g('drag2', 'sack', { st: [.72, .9], bob: 1.5, sway: 1.6, lean: [.3, .22], sink: [.1, .06], wide: .09, arm: .2, lift: .7, bh: .03 }), // he hauls it
  reed: g(['up', .1], 'level', { st: [.8, 1.1], lift: 1.5, bob: .5, sway: .5, arm: .4, skip: [0, .07], bp: .1 }), // on tiptoe, as if someone were asleep
  flamberge: g('slope', 'tail', { st: 1.05, tw: 1.4, sway: 1.2, hip: .12, arm: 1.2, bp: .06, by: .1 }), // a swagger
  saw: g('under', 'low', { st: .9, bob: 1.3, limp: .08, lean: .08, arm: 1.1, by: .12, bh: .07 }),
  rime: g('low', 'tail2', { st: .8, bob: .5, sink: .06, lean: .1, sway: .5, tw: .6, nod: -.1 }), // stiff with cold
  needle: g('hang', 'couch', { st: [.85, 1.15], lift: 1.5, bob: 1.1, hip: [.45, .2], sway: .4, arm: .5, skip: [0, .05], bp: .05 }), // side on, on his toes
  mirror: g('salute', 'port', { st: .95, bob: .6, sway: .6, tw: .5, lean: -.06, nod: .06 }),
  twinblade: g('staff', 'level', { st: 1.05, tw: 1.5, arm: 1.2, whirl: [0, 1.1] }), // it turns beside him as he runs
  fang: g('rear', 'rear', { st: [.9, 1.2], sink: [.16, .2], lean: [.22, .36], bob: .4, sway: .5, arm: [.8, .3], lift: [1.2, .9] }), // low, and quiet
  sickle: g(['hang', 0, .1], 'rear', { st: .9, sink: .08, lean: .12, sway: 1.3, arm: 1.3, by: .35 }), // it swings at the ears of the corn
  gate: g('hugged', 'shoulder', { st: .75, wide: .1, sway: 1.9, bob: 1.1, lean: -.14, lift: .8 }), // waddles behind his door
  // what breaks things
  hammer: g('hang', 'shoulder', { st: .85, bob: 1.5, sway: 1.4, lean: .06, tip: -.07, arm: 1.2, wide: .04, bp: .09, by: .2 }), // like a bell: it swings, and swings him
  axe: g('shoulder', 'port', { st: 1.05, bob: 1.2, sway: 1.2, lean: .03, arm: 1.2, lift: 1.2 }), // off to the woods
  club: g(['sack', -.05, -.04], 'hang', { st: 1, sway: 1.5, bob: 1.1, hip: .08, arm: 1.5, tw: 1.2, nod: .08 }), // strolls up to the plate
  mace: g(['up', -.1, -.05], 'high', { st: .92, bob: 1.4, tw: .6, sway: .7, lift: 1.4, arm: .9, bh: .05, nod: .05 }), // a verger in a procession
  pick: g('sack', 'low', { st: .8, sink: .14, lean: .26, bob: .9, sway: 1.3, lift: .8, arm: 1.1, nod: -.1 }), // bent under a low roof
  comet: g('hang', 'tail', { st: [1, 1.1], bob: [1.6, 1.3], skip: [.03, .12], arm: .9, lean: .04, bh: .1, bp: .1 }), // it does not weigh what it should
  flail: g('shoulder', 'high', { st: .95, sway: 1.5, tw: 1.3, bob: 1.2, arm: 1.2, by: .15 }),
  anchor: g('drag2', 'back', { st: .7, limp: .1, bob: 1.3, sway: 2, lean: [.34, .2], sink: .1, wide: .1, arm: .5 }),
  fist: g('hang', 'couch', { st: [.8, .9], skip: [.05, .06], sink: .08, bob: .8, hip: .2, arm: .3, tw: 1.6, lift: .8, bh: .08 }), // boxer's feet
  // long shafts
  scythe: g('yoke', 'tail2', { st: 1.08, bob: .7, sway: 1.1, lean: [.02, .12], tw: .5, nod: -.12 }), // slow, and sure of you
  glaive: g('staff', 'tail', { st: 1.1, lift: 1.2, bob: .7, sway: .7, tw: 1.2, arm: 1, bp: .05 }),
  crescent: g('wide', 'tail', { st: 1.05, sway: 1.5, tw: 1.7, bob: .7, arm: 1.5, whirl: [0, .6] }),
  pike: g(['slope', 0, -.1], 'couch', { st: [.9, 1], lift: [1.8, 1.2], bob: .6, sway: .3, tw: .4, arm: 1.5, lean: -.04 }), // left, right, left
  horse: g('sack', 'low', { st: 1.2, bob: 1.1, sway: 1.1, lean: [0, .16], lift: 1.1, tw: .8 }),
  trident: g('staff', 'high', { st: .92, sway: 1.6, bob: 1.1, wide: .08, arm: 1, by: .1 }), // sea legs
  oar: g('yoke', 'port', { st: .95, sway: 1.7, bob: .9, tw: 1.1, wide: .06, tip: .03 }),
  spade: g('slope', 'under', { st: .9, bob: 1.2, lean: .1, sway: 1.2, limp: .04, arm: 1.1, nod: -.06 }),
  lantern: g(['up', .1, .4, .12], ['up', .1, .5, .15], { st: .8, sink: .06, lean: .1, bob: .6, sway: .7, arm: .5, nod: .05, bp: .08, by: .1 }), // held up, to see by
  banner: g('salute', 'above', { st: [1, 1.05], lift: 1.6, bob: .8, sway: .4, tw: .5, lean: -.08, nod: .1, bp: .04 }), // on parade
  bough: g('yoke', 'sack', { st: .85, sway: 1.8, bob: 1.3, wide: .05, lean: .08, bh: .04 }),
  ladder: g(['yoke', .1, .12], ['yoke', .1, .12], { st: .85, sway: .8, tw: 1.8, bob: 1, wide: .04, by: .08, lift: 1.1 }), // and look out behind
  // strange ones
  jaw: g('low', 'high', { st: .85, sink: .16, lean: .2, bob: 1.4, wide: .08, sway: 1.5, lift: 1.3, bp: .14 }), // it snaps as he goes
  fan: g('brow', 'wide', { st: [.65, .9], lift: .6, bob: .3, sway: .5, tw: .5, hip: .14, arm: .4, skip: [0, .08], by: .12 }), // small steps, and she looks at you over the top
  whip: g('hang', 'high', { st: 1.05, tw: 1.4, sway: 1.4, hip: -.1, arm: 1.3, by: .25 }),
  scissors: g('fore', 'couch', { st: .9, lift: 1.4, bob: 1.2, tw: .7, bp: .12, sway: .9, nod: .06 }), // snip, snip
  fish: g('cradle', 'high', { st: .88, bob: 1.4, sway: 1.5, lean: -.08, roll: 0, bp: .12, by: .18 }), // it is slippery
  umbrella: g(['above', 0, -.65, .2], ['above', 0, -.4, .3], { st: .9, lift: 1.3, bob: .9, sway: .8, skip: [.04, .15], arm: 1.2, nod: .06, roll: .5 }), // a walk in the rain
  snake: g('yoke', 'port', { st: .95, sway: 2.2, tw: 1.8, bob: .4, sink: .07, lift: .7, by: .1 }), // his whole back goes from side to side
  eye: g(['up', 0, .2, .1], 'fore', { st: .75, sink: .12, lean: .16, bob: .4, sway: .8, by: .35, nod: .04, arm: .5 }), // it looks this way, and that
  hand: g('up', 'level', { st: .8, lift: 1.5, bob: 1.6, sway: 1.1, tw: .2, arm: .8 }), // tick, tock
  broom: g('port', 'tail2', { st: .9, bob: 1, sway: 1.2, skip: [0, .1], tw: 1.2, lean: [.04, .1], by: .14 }),
  hive: g(['fore', 0, .1, .05], ['fore', 0, .2, .1], { st: [.7, .85], lift: 1.2, bob: .5, lean: -.16, sway: .6, tw: .3, nod: .12, wide: .05 }), // at arm's length
  drill: g('low', 'couch', { st: .85, bob: 1.2, sink: .08, lean: .16, sway: 1.1, bh: .05, wide: .06 }),
  sails: g('shoulder', 'above', { st: 1, bob: 1.1, sway: 1.2, lean: [.04, -.06], skip: [0, .1], arm: 1.1 }),
  fork: g(['up', .06, .06], 'port', { st: .95, bob: 1, tw: .7, lift: 1.3, sway: .8, bp: .03, nod: .05 }),
  mimic: g(['low', -.1, .1], ['low', 0, .12, .08], { st: [1.05, 1.1], lean: [.24, .34], bob: 1.3, sway: 1.3, by: .24, bp: .16, tw: 1.2 }), // it is taking him for a walk
  wheel: g('sack', 'low', { st: .95, bob: 1.1, sway: 1.2, lean: .06, tip: .03, roll: 0, bp: .05 }),
  // what is shot or thrown
  bow: g('hang', 'up', { st: 1.08, sink: .05, lift: 1.1, bob: .6, sway: .6, arm: 1, lean: [.04, .14], hip: .08 }), // through the bracken
  ballista: g('port', 'low', { st: .78, bob: 1.3, sway: 1.5, lean: -.1, wide: .09, lift: .8 }),
  sling: g('tail', 'high', { st: 1, lift: 1.3, bob: 1.2, arm: 1.5, sway: 1.1, skip: [.02, .08], whirl: [0, 1.4] }),
  cannon: g('hugged', ['sack', .1], { st: .72, wide: .12, bob: 1.5, sway: 2, lean: [-.16, .06], lift: .7, nod: .05 }),
  harpoon: g('level', 'high', { st: 1, sway: 1.6, wide: .06, bob: 1, lean: .06, arm: 1.2 }),
  rockets: g(['under', .06], ['under', .1, .1], { st: [.72, 1.1], lift: 1.6, bob: .4, sway: .4, nod: .1, lean: [-.06, .2], tw: .4, arm: .4 }), // very carefully; and then not
  cards: g(['brow', -.1, -.4], 'tail', { st: .98, sway: 1.3, hip: .16, tw: 1.3, arm: 1.1, bob: .7, tip: -.04, nod: .05 }), // he knows what you have
  quills: g('back', 'back', { st: .8, sink: .14, lean: .24, bob: .7, sway: 1.7, lift: .7, wide: .05, arm: .8 }), // a hedgehog going somewhere
  yoyo: g(['hang', .05, .22], ['wide', .1], { st: .95, bob: 1.3, sway: 1, skip: [.05, .1], arm: 1.4, bh: .16, nod: .04 }), // up and down it goes
  bubbles: g(['fore', -.1, .1], 'above', { st: [.85, .95], lift: 1.4, bob: 1, skip: [.06, .16], sway: 1, arm: 1.2, by: .15 }),
  teapot: g(['fore', -.06, -.04], ['fore', 0, .06], { st: [.62, .72], lift: .6, bob: .2, sway: .2, tw: .2, lean: -.07, nod: .06 }), // do not spill
  discs: g('under', 'tail', { st: 1, tw: 1.8, sway: 1, arm: 1.3, hip: -.12, bob: .8, roll: 0 }),
  // one in each hand
  axes: g('hang', 'tail', { st: 1.05, wide: .06, sway: 1.5, tw: 1.6, lean: [.1, .26], bob: 1.3, arm: 1.3 }, { mate: [[.1, -.24, .97], [.16, .02, -.98]] }),
  claws: g('rear', 'low', { st: [.95, 1.25], sink: [.2, .24], lean: [.34, .5], bob: 1.1, sway: 1.2, lift: 1.2, arm: [1, .4], nod: .16 }, { mate: [[.1, -.3, -.9], [.2, -.2, .95]] }), // nearly on all fours
  cymbals: g(['wide', .2, -.05, .2], ['wide', .1, .3, .1], { st: .82, lift: 1.9, bob: 1.1, sway: .6, tw: .5, lean: -.1, nod: .08 }, { mate: [[.9, .3, .2], [.8, .7, .1]], off: [.72, .1, .4] }), // the band is coming
  buckler: g('hang', 'couch', { st: .9, sink: .12, hip: .34, bob: .6, sway: .7, lean: .1, arm: .2 }, { mate: [[-.4, .9, .1], [-.3, .95, .1]], off: [.24, .22, .62] }), // behind the little shield
  tonfas: g(['under', -.02, .02], 'rear', { st: 1, tw: 1.7, bob: .8, sink: .05, arm: 1.1, sway: .8, lean: [.04, .2] }, { mate: [[.05, -.1, .98], [.1, -.2, -.96]] }),
  anvils: g(['hang', 0, -.06], ['hang', -.05, .1], { st: .66, wide: .14, bob: 1.8, sway: 2.2, lean: .14, sink: .1, lift: .6, arm: .3, bh: .04 }, { mate: [[.05, -.4, .9], [.05, -.2, .95]] }), // like two full buckets
  stilts: g('staff', 'tail', { st: [1.15, 1.25], lift: 1.7, bob: .9, sway: .7, tw: .8, arm: .7, nod: .06 }, { mate: [[.03, 1, .1], [.1, .05, -.98]] }), // he lifts his knees like a heron
  // odd trades
  chain: g('hang', ['high', .1, .1], { st: 1, tw: 1.5, sway: 1.3, sink: .06, arm: 1.1, whirl: [.7, 1.6] }), // round, and round, and round
  lute: g('cradle', 'yoke', { st: .92, sway: 1.4, bob: 1, skip: [.05, .12], tw: .7, hip: .1, lean: -.06, nod: .08, tip: .03 }), // there is a tune in it
  book: g(['cradle', 0, .04, .06], 'under', { st: .78, bob: .5, sway: .5, tw: .3, lean: .06, nod: -.32, lift: .8 }), // reading
  coffin: g(['yoke', .1, .1], 'sack', { st: .62, bob: .8, sway: 1.4, lift: 1.3, lean: .16, sink: .04, nod: -.2, tw: .3 }), // the slow march
  kite: g(['above', 0, -.4, .3], ['above', -.1, -.1, .2], { st: [.95, 1.15], skip: [.09, .22], bob: .6, lift: 1.3, lean: [-.05, .05], sway: 1.1, arm: 1.3, by: .12, bp: .08 }), // it keeps picking him up
  squire: g('hugged', 'sack', { st: .84, bob: 1.2, limp: .06, sway: 1.5, lean: -.08, bp: .05, by: .08, wide: .04 }), // he will not hold still
  // ways of getting there
  pogo: g(['up', .2], 'low', { st: [.8, .95], skip: [.13, .2], bob: .8, lift: .8, sway: .7, arm: 1, bh: .1 }), // boing
  surf: g('under', 'yoke', { st: 1.08, sway: 1.7, bob: .6, hip: .22, tw: 1.2, arm: 1.2, tip: -.04, sink: .04 }), // no hurry at all
  rocketmaul: g('shoulder', 'tail2', { st: [.86, 1.2], bob: 1.3, sway: 1.3, lean: [.06, -.12], wide: .05, limp: .03, bh: .04 }), // it pushes; he leans back against it
  grapple: g('hang', 'port', { st: 1.05, sway: 1.5, tw: 1.3, arm: 1.4, bob: .9, wide: .05, by: .2 }),
  propeller: g('slope', ['above', 0, -.2, .1], { st: [.95, 1.1], skip: [.02, .18], lift: 1.2, bob: .8, arm: 1.2, lean: [0, .1] }),
  wheelbarrow: g('push', 'push', { st: [.85, 1], lean: [.2, .42], sink: [.04, .1], bob: .7, sway: 1, tw: .7, lift: .9 }, { gear: { level: 1 } }), // it goes in front, on its wheel
  seam: g('salute', 'tail', { st: [1.05, 1.2], bob: [.25, .3], sway: .3, tw: .5, lift: .6, lean: [-.08, .24], arm: .5, skip: [0, .05], nod: .1 }), // he hardly touches the ground
};
export const gait = kind => WAYS[kind] || WAYS.great, WALKS = WAYS;
/** One number of a look, q of the way from the walk to the run. */
export const of = (G, n, q, rest) => { const v = G.look[n]; return v === undefined ? rest : typeof v === 'number' ? v : v[0] + (v[1] - v[0]) * q; };
