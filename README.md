# Kilnfall

A sword-fighting sandbox in chunky pixels. You are a black tomcat the size of a bear, in mossy, worn-out plate, with a greatsword longer than you are. The pots have got up and walked, and so has the armour of whoever came before you.

    npm run dev

Then open http://localhost:5173. There is no build step and nothing to install: it needs Python 3 for the local server, and three.js is in `vendor/`. There is no text in the game, so the controls are here.

## Controls

| | |
|---|---|
| Move, run | WASD, Shift |
| Slash | click or J: a set string of five. Hold to keep going |
| In the air | the same click is a downswing, or a forward thrust while you hold a direction (one thrust per jump) |
| Heavy | R, or R with W, A, S or D. Keys 1 to 5 pick one directly |
| Parry, block | right click or F. Tap to parry, hold to block |
| Kick | C (the boot on a phone, right stick on a gamepad). Little harm, but it opens a guard or a shield |
| Dodge | Q. While running it is a slide; it also works once in the air |
| Jump | Space, again in the air, or off a kiln |
| Climb | push into a tree, rock, pillar or kiln, or jump at it. W up, S down, A and D round it. Space leaps up; Space with W released kicks off |
| Climb a golem | E beside it, or jump at it. W is always up, and at the top he stands on it and rides: |
| ... steer it | WASD. It walks over husks, and strikes whatever is in front of it, other golems too |
| ... stab it | slash, deepest near the top |
| ... tear a piece off | R. It throws him clear |
| ... hold on | hold parry when its eyes go teal and it bucks. That wears it out instead of throwing him |
| ... leap off | Space. R on the way down plunges |
| Take another sword | E beside one that stands in the ground. His old one stays in its place |
| Pick up, toss | E (a round-pot button on a phone, RB on a gamepad) takes the nearest pot or cut piece. E again tosses it up in front of you, to be cut out of the air; slash throws it. What is too heavy to lift has to be cut smaller |
| Use | E beside a lever, a wheel or a bell-rope |
| Ride | W and R with a weapon that was made for getting about (see Rides). R again, Q or E gets off, or hold parry until he stops |
| Camera | mouse, or arrow keys |
| Wake the colossus | hit the hill in the west, or press T |
| Sandbox | When the last golem falls, more get up out of the sand a few seconds later, and every third time it is a giant. G adds a golem, B adds a giant, H adds a husk or two, X clears them and keeps it quiet until you add another, P makes them stop or start fighting |
| Sound | M turns it off and on |

On a phone, the left half of the screen is a stick (push it all the way to run) and dragging the right half turns the camera. Gamepads work too. Leaves, golems and kilns open a round window when they would hide the cat.

Leave him alone and he plants the sword and stands behind it, and in the end goes down on one knee. There are no bars at all. He flinches the way he was hit; when he is badly hurt the edges of the picture darken and pulse, and he shakes when his guard is about to go. He heals after five seconds without a blow. Golems and husks have no bars either: they blacken as they are hurt, and they tremble when their posture is about to break.

## The world

The kiln basin lies in the middle. Round it are eight lands, each with its own ground, buildings and things to do:

| where | |
|---|---|
| south | porcelain snow: a frozen wave to climb, sledge run, cable baskets, curling, hot springs |
| south-east | lotus marsh: a village on stilts, a frog choir, an island that is asleep |
| east | the great wood: houses in giant trees, lifts, a sapling catapult, a drum that makes everybody dance |
| north-east | striped canyon: a stone harp, a kite that carries him, nests in the cliff |
| north | ember fields: glass-blowers and smiths, a furnace that casts weapons, a plugged volcano |
| north-west | the dry sea: a ship broken in two, a lighthouse, a whale |
| west | harvest town: a clock tower and a fair, with a wheel, a strength bell, a cannon and a boxer |
| south-west | floating ruins: islands to climb, and a great orrery |

Fourteen kinds of creature live out there, from glass jellyfish to a scarecrow that only moves when he looks away. Ring the great bell in the basin ten times.

## Husks

Empty suits of armour, about his own height, that lie at twenty-three places and get up when you come close. Three in four of those places hold only one, most of the others two, and very seldom three; it is somebody else each time. No two are quite the same size, speed or temper. One attacks at a time, or two when there are four of them, and never at the same moment, so everything can be parried.

| | how it fights |
|---|---|
| Blade (red) | a quick cut, two crossing cuts, a stab, and an overhead cut it holds back to catch hasty parries |
| Twin (violet) | very quick: two snips, a flurry of four, a leap |
| Spear (yellow) | long reach: one or three thrusts, a wide sweep, a running lunge |
| Shield (white) | shuts out slashes. Break it with a heavy, the fifth slash or a riposte. Bashes, and a slow mace |
| Brute (green) | the broadest, with a maul. Slashes hardly move it; it barges |
| Captain | half as big again, slow and heavy, and takes three times as much |

**They think.** They hop out of the way of heavies, come at him when he has swung too far, chain one attack into the next, back off when their stance is nearly gone, and two of them come from two sides. They also notice what he does a lot of: against somebody who parries everything they hold blows back and feint (a feint never glints white), and against somebody who only slashes they guard more. It fades after a while.

**They parry.** A husk that sees a slash coming may bring its weapon up, eyes yellow: your sword is thrown back and its answer comes at once, and you can parry that. The more slashes in a row it has taken, the likelier it is. Heavies, the fifth slash, ripostes and the two heaviest swords go through any guard. They lose plates, then arms, legs or head, and fight on: without the weapon arm they ram you, without a leg they crawl. A heavy knocks one off its feet, and into the next.

## Weapons

More than eighty kinds and one more, and no two weapons are alike. Every slash takes the same time and so does every R move, whatever the weapon; what differs is how it moves. They stand round the courtyard, beside landmarks and all over the field of swords. Each has its own four slashes and its own five R moves (R with A, D, W, S, or nothing held). There are dregs of something old left in most of them, which only stir in an R move. They are never more than a small thing.

| | how it fights | what is left in it |
|---|---|---|
| Greatsword | his own: five slashes, whirls, a thrust, a riser, a leap | nothing, it is iron |
| Falchion | short and quick, always moving | he is gone in a puff of sand while he darts through |
| Long blade | wide level cuts | the air goes on where the blade stopped |
| Cleaver | chop, chop, chop, through any guard | nothing |
| Monolith | a standing stone with a handle, very slow, very strong | the ground puts up a few teeth |
| Reed | thin and quick, long dashes | each cut comes again by itself, a moment later |
| Scythe | low and round, draws them in | every third bite gives back a little life |
| Glaive | thrusts, and vaults off its pole | a spark jumps across to one more |
| Bell hammer | few blows, and they send things flying | a hum that shakes everybody's stance |
| Axe | is thrown, and comes back | nothing |
| Crescent | half a wheel: short, fast, thrown in curves | a breath of wind |
| Needle | one point, very many times | a spark |
| Flamberge | broad and burning | what it cuts smoulders |
| Saw | there and back and there again | nothing |
| Rime | even and calm, with a row of ice | what it cuts moves slowly |
| Bough | light whirls, a very high riser | roots take hold of their feet |
| Anchor | the heaviest swings; can be thrown | things drift towards it |
| Pike | the longest reach: thrust after thrust | nothing |
| Horsecutter | huge level cuts, a cut on the way back out | nothing |
| Club | up with it, and away with it | nothing |
| Sickle | tiny, very quick, thrown in curves | gives back a little life |
| Trident | thrusts and whirls | water spouts up and shoves them back |
| Fan | light and high, always hopping | wind |
| Oar | broad sweeps there and back | water |
| Spade | digs | teeth of stone |
| Jawbone | bites from both sides | gives back a little life |
| Lantern | a staff that is still lit | dazzles them for a moment |
| Pick | over and over like a wheel | teeth of stone |
| Comet | a fallen iron, the highest leap | small sparks fall after it |
| Twinblade | a blade at either end, always turning | a spark |
| Mace | short and blunt, through any guard | nothing |
| Banner | wide, waves the wind along | dazzles |
| Fang | a dagger: the quickest there is | sand |
| Gate | a door. Slow, shoves everything | turns blows aside |
| Cartwheel | thrown furthest, and comes back | embers |
| Mirror | an even blade | an R move turns aside a blow from in front |
| Spine | nine blades on a cord: it comes apart as it swings and reaches twice as far | draws them in |
| Flail | a spiked ball that really swings on its chain | nothing |
| Shears | open on the way back, snap shut on the cut; cartwheels | nothing |
| Fish | slaps, flops and drags him about | water |
| Umbrella | opens to turn blows aside, and he floats down under it | wind |
| Boxing glove | on a spring, shoots out and comes back | nothing |
| Snake | bends, bites, sticks its tongue out | gives back a little life |
| Eye | watches whoever is nearest, and blinks | dazzles |
| Clock hand | after the blow he is back where he began | slows them |
| Broom | he rides it | wind |
| Beehive | bees go round it, and stay with whoever it hit | stings |
| Drill | he flies behind it, turning like a screw | a spark |
| Mill sails | turn faster the harder he swings; carry him up | wind |
| Tuning fork | rings and shivers when it hits | a hum that shakes stances |
| Mimic | a chest that opens its mouth and pulls him after it | gives back a little life |

The last fifteen have parts that move by themselves, and some of their moves take all of him over: somersaults, cartwheels, back flips.

**Carrying them.** Every kind has its own walk, its own run and its own way of being carried: shouldered, dragged, twirled, held out in front, pushed along.

**Every kind does one thing that no other does**, with plain slashes as well as R moves, and has its own colour of wake. A few: Rime's third cut freezes and the next one shatters; the Needle leaves stitches and pulls them tight at the fifth; the Anchor drags whoever it hooked along behind him; the Bell hammer makes them ring, and that hurts whoever stands near; the Lantern is left on the ground and they go to look at it; the Gate stays standing where he shut it; the Umbrella leaves a small cloud raining on them; bubbles float them off; the Mimic eats what lies about and is sick; the Clock hand saves up its blows and lands them all at once; the Squire's friend comes to help.

### Rides

W and R with one of these, and he gets on it and stays on until he is hit or gets off. R again gets off, and so do Q and E; he keeps the speed he had. Holding parry (F or right click) brakes or comes down, and once he has stopped on the ground he steps off. Steer with WASD, Shift is faster, C is a burst that nothing can touch, a click is a trick, Space leaps or climbs. Whatever is in the way gets hit.

| | |
|---|---|
| Surfboard | skims sand and water, faster downhill, flies off the crests |
| Wheelbarrow | faster the longer it goes straight; a click tips out the stones |
| Rocket maul | he sits on it and flies; a click drops coals |
| Pogo | hold Space and every bounce goes higher; a click stamps |
| Grapple | rope after rope; Space lets go at the top |
| Propeller | hovers as long and as high as he likes |
| Stilts | tall, fast, steps over things; a click stamps |
| Broom | flies, quickest close to the ground; a click rolls it over |
| Cartwheel | one burning wheel, and it drives straight up walls |
| Mill sails | a whirlwind that draws them in; hold Space to lift |
| Drill | under the ground, where nothing touches him; Space bursts out |
| Kite | enormous slow leaps |
| Umbrella | drifts on the wind; every Space is another puff |
| Coffin | a sledge, and nothing is faster downhill |

**The Seam.** There is only one, and most visits there is none: about one in fifteen it stands somewhere far off, under a thin white line that goes straight up, and very seldom something drops it. It is a winged greatsword nearly twice as long as his own, with a crack of night down the middle of the blade. While he uses it the world stands still. Each click takes him straight through whatever is in front of him (or the way you are moving), a different way every time, and leaves a bright line where he went; five at most. Nothing happens. When you stop, he straightens up and snaps the blade still, and all of it happens at once: a line runs across everything you see, the two halves of the world slide apart, every line opens to the horizon and up the sky, and nothing near one lives. R ends it another way, or stands by itself: twice round with the light held out, and the lines run out from him in every direction. Some seconds later the cracks mend and are gone. To try it, open the address with `#seam` at the end: it is then close to where you start.

Every one that is found has been rolled: from two thirds to nearly twice the usual length, narrow or broad, in one of eleven metals (bone and glass are light, gilt and black iron heavy), sometimes with somebody else's magic in it, one or two R moves from another kind, a string that begins from the other side, and something tied to it. Size and metal make its weight, and the weight makes its tempo, its damage, how far it throws them and whether it goes through a guard. They cannot be cut. Captains and brutes always leave one behind, others now and then.

## The basin

The basin is about 220 m across, and paths lead from the round courtyard in the middle to fourteen places: a pond with stepping dishes, a stepped rock, a broken bridge with gaps to leap, the ribs of a giant pot, a watchtower with a stair round the outside, a stone cat as tall as a tower, a great bell to hit, a field of giant swords, a potter's wheel that still turns and takes you with it, three flat-topped rocks with bridges between them, a potters' yard full of jars, a blossom grove, a windmill, and the hill in the west. Anything flat can be stood on. Trees, pillars, banner poles, pots and reeds and the great ribs can be cut with any swing, and boulders and whole kilns with a heavy or the fifth slash. They part along the line the blade took, and every piece can be cut again, picked up and thrown. Large pieces are in the way and can be stood on. Crumbs turn to sand after a few seconds and big pieces after about fifteen. A falling tree or pillar hurts golems under it. Everything comes back once you have been away a while. Golems cannot climb.

Golems sleep in the open country between, at least 40 m apart. One wakes only when you are almost on top of it (3 m if you walk, 5 m if you run), gives up when you are 24 m away, and goes home to sleep. One you have broken is back about two minutes later, once you are well away.

Beyond the dunes is the broken rim of a colossal bowl, and tower-high jars walk slowly round it. The grass can be mown and grows back.

A day lasts seven minutes and starts in the evening. At night the kilns are lit and there are fireflies. The music is made up as it plays, and drums come in when something is after you.

Birds wheel overhead, sweep low past you and peck about on the sand. Jump and slash to cut one out of the air, or creep up on the ones on the ground: running scares them off. More fly in to replace any you cut.

## The colossus

The hill in the west is asleep. Hit it or press T, and it gets up. While it is awake no more golems come.

1. **It walks.** Slash the yellow bands on its ankles, or climb a leg and drive the sword in. When both legs go, it falls.
2. **It is down.** Climb on to its hips and break the three yellow seals round its chest. The tiles fall off.
3. **The climb.** Go up the bare chest and the head, and break the crown.

Its hands and eyes flash white for a blow that can be parried, which makes it reel. Teal means jump or dodge. Its boulders can be parried back at it. Trees, kilns and golems under its feet are crushed. Some minutes after it falls the hill heaps itself up again.

## Rules of the fight

- **Weight:** the cat swings the sword in both hands. The blade is hauled back, gathers speed round a full arc and drags him after it, and each cut starts where the last one ended. Slashes land 0.34 s after the click (the fifth 0.48 s), air slashes 0.2 s, heavies 0.4 to 0.55 s. 
- **Taking golems apart:** as a golem is hurt it loses whatever the blade was nearest: a fist, the rest of the arm, a leg, its head, slabs of its belly. It fights on with what is left. On one leg it hops and leans on an arm, with none it hauls itself along, without a head it gropes about, and with no arms it throws its whole body. The timings to parry stay the same. The last blow cuts up what remains.
- **Four kinds of golem**, each with its own ways to fight and to fall apart:
  - *Pot:* slam, sweep, three-blow flurry, rush, thrown boulder. Falls in two.
  - *Tower:* one long overhead chop, a low spin, sweep, boulder. Its drums can be knocked out from under it, so it gets shorter, and it goes over like a felled tree.
  - *Brute:* leaps on you, shakes the ground, slams, sweeps, rushes. Loses its rock plates first, and bursts.
  - *Beast:* a kiln on four legs. Flurry, quake, sweep, rush, boulder. It can spare one leg; in the end the lid blows off.
- **Boulders:** dodge, block, cut in two in the air, or parry to send them back.
- **Breaking a golem's posture** also knocks a piece off it.
- **The sword:** its tip rests on the ground and drags when you walk, and lifts when you run or swing. This is only for show and never slows an attack.
- **String:** all five slashes share one reach and hit area, and the first four one timing. The fifth goes over the head, hits twice as hard and is slower.
- **Heavies** (R with a direction): left whirl (A), right whirl (D), pounce (W), rising cut (S), leaping overhead slam (none). In the air, R dives.
- **Parry:** a golem's eyes flash white just before a blow lands. Parry within 0.2 s and your next slash hits double. Hasty presses shrink the window to 0.13 s, 0.07 s, then nothing; half a second's calm or a clean parry restores it.
- **Last-moment dodge:** a dodge begun within 0.24 s of the blow earns the same double hit as a parry, against teal attacks too.
- **Plunging:** a heavy in the air hits harder the further you have fallen.
- **Posture:** blocking fills yours, and a full bar leaves you open for 1.2 s. A parry can never break you. It drains after 1 s without a blow, twice as fast while you hold block, and more slowly the more hurt you are. It does not drain while you attack, run or dodge.
- **Golem posture:** slashes, heavies and parries fill it. A broken golem is open for 2.4 s, and heavies do 2.5 times their damage. Miss the chance and it gets up still shaken.
- **Dodge:** 0.5 s long, and safe for the first 0.4 s.
- **Aim:** nothing aims for you. A blow goes where you look; on a phone or a gamepad, where you are walking or facing. Only the guard turns towards the nearest enemy.
- **Feint:** parry (or kick) during your own wind-up.
- **Chamber:** begin a slash or a heavy within 0.17 s of the enemy's blow landing and it turns that blow aside and goes on, twice as hard. Only a fresh swing does it, not the next one of a string, and never against teal.
- **Heavies are not stopped:** once a heavy is properly under way a light blow costs you health but does not break it off.
- **Kick:** a guard or a shield is knocked open for a riposte. It does almost nothing to somebody who is not blocking.
- **Teal eyes:** it cannot be blocked. Dodge a rush, jump or dodge a low spin, and jump the ring that runs out from a quake.

## Before every commit

Run `./stamp.sh`. It gives all the game's files one version, so that a browser never mixes old files with new ones after an update.

## Tuning

- `RULES` (also `chamber`), `STRING` and `MOVES` in `src/hero.js`: defence timings, the five-slash string, the heavies.
- `Golem.update` in `src/golem.js`: attacks and wind-ups.
- `Hero.draw` and `Hero.rest` in `src/hero.js`: walk, run, cloak, and what the cat does when left alone. `HOLD`: how the sword is carried.
- `SIZE` in `src/golem.js`: how big golems are.
- `KINDS` in `src/golem.js`: the four builds, their shapes and which attacks they use. `G.split` in `src/main.js`: how each comes apart.
- `src/colossus.js`: the colossus. `LANDS` and `TEAL` are when its blows land; `mark(...)` sets how much each weak place can take.
- `src/lands/`: one file for each land. `src/regions.js` is what they are built with, `src/ways.js` updrafts, bouncing and ropes.
- `src/beasts/`: the creatures. `src/moves/`: every weapon's own moves, drawn key by key; `src/keys.js` turns them into motion.
- `src/rift.js`: the Seam, and the crack it leaves.
- `src/gaits.js`: how he walks, runs and carries each weapon. `src/rides.js`: the rides. `src/knacks.js`: the one thing each weapon does.
- `src/crumble.js`: whatever stands can come down. It lifts houses, rocks, posts and walls out of the melted scenery when the blade first meets them, and they grow back later.
- `score` in `src/fx.js`: the music. `DAY` in `src/world.js`: the colours of the day. `tides` in `src/main.js`: when more golems come.
- `LOSSES` and `Golem.lose` in `src/golem.js`: when golems lose parts, and which.
- `Hero.hang` in `src/hero.js`: how the greatsword droops and drags. `scar` and `groove` in `src/fx.js`: the marks it leaves.
- `cut` in each blow in `src/hero.js`: the path of the blade. `Hero.follow` works the body out from it. `src/cleave.js`: slicing, slicing again, falling and tumbling. `G.grab`, `G.release` and `G.pelt` in `src/main.js`: picking up and throwing.
- `BLOWS` and `HUSKS` in `src/husk.js`: every husk attack and its timing, and how tough and how sharp each kind is. `PACKS`, `LONE` and `PAIRS` in `src/main.js`: where they lie and who may be there. `src/arms.js`: every weapon, its string and its R moves. `src/weird.js`: the ones with moving parts. `src/rift.js`: what the Seam does. `src/dregs.js`: the little that is left in them. `src/blades.js`: where they stand.
- `src/land.js`: the ground, what can be stood on, and collisions. `src/places.js`: the landmarks, pots and banners. `src/birds.js`: the birds.
- `C` in `src/util.js`: colours. The outline shader is in `src/main.js`.

`.mcp.json` registers the REA reverse-engineering server for Claude Code. The game does not use it.
