# Kilnfall

A sword-fighting sandbox in chunky pixels. You are a black tomcat the size of a bear, in mossy, worn-out plate, with a greatsword longer than you are. The pots have got up and walked.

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
| Dodge | Q. While running it is a slide; it also works once in the air |
| Jump | Space, again in the air, or off a kiln |
| Climb | push into a tree, rock, pillar or kiln, or jump at it. W up, S down, A and D round it. Space leaps up; Space with W released kicks off |
| Climb a golem | jump at it while pushing towards it. Slash drives the sword in, deepest near the top. It cannot reach you there, but after a few seconds its eyes go teal and it shakes you off |
| Pick up, toss | E (a round-pot button on a phone, RB on a gamepad) takes the nearest pot or cut piece. E again tosses it up in front of you, to be cut out of the air; slash throws it. What is too heavy to lift has to be cut smaller |
| Camera | mouse, or arrow keys |
| Wake the colossus | hit the hill in the west, or press T |
| Sandbox | When the last golem falls, more get up out of the sand a few seconds later, and every third time it is a giant. G adds a golem, B adds a giant, X clears them and keeps it quiet until you add another, P makes them stop or start fighting |
| Sound | M turns it off and on |

On a phone, the left half of the screen is a stick (push it all the way to run) and dragging the right half turns the camera. Gamepads work too. Leaves, golems and kilns open a round window when they would hide the cat.

Leave him alone and he plants the sword and stands behind it, and in the end goes down on one knee. Golems have no health bars: their clay blackens as they are hurt, and they tremble when their posture is about to break.

## The basin

The basin is about 220 m across, and paths lead from the round courtyard in the middle to fourteen places: a pond with stepping dishes, a stepped rock, a broken bridge with gaps to leap, the ribs of a giant pot, a watchtower with a stair round the outside, a stone cat as tall as a tower, a great bell to hit, a field of giant swords, a potter's wheel that still turns and takes you with it, three flat-topped rocks with bridges between them, a potters' yard full of jars, a blossom grove, a windmill, and the hill in the west. Anything flat can be stood on. Trees, pillars, banner poles, pots and reeds and the great ribs can be cut with any swing, and boulders and whole kilns with a heavy or the fifth slash. They part along the line the blade took, and every piece can be cut again, picked up and thrown. Large pieces are in the way and can be stood on. A falling tree or pillar hurts golems under it. Everything comes back once you have been away a while. Golems cannot climb.

Golems sleep in the open country between, at least 40 m apart. One wakes only when you are almost on top of it (3 m if you walk, 5 m if you run), gives up when you are 24 m away, and goes home to sleep. One you have broken is back about two minutes later, once you are well away.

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
- **Posture** (yellow line under your health): blocking fills yours, and a full bar leaves you open for 1.2 s. A parry can never break you. It drains after 1 s without a blow, twice as fast while you hold block, and more slowly the more hurt you are. It does not drain while you attack, run or dodge.
- **Golem posture:** slashes, heavies and parries fill it. A broken golem is open for 2.4 s, and heavies do 2.5 times their damage. Miss the chance and it gets up still shaken.
- **Dodge:** 0.5 s long, and safe for the first 0.4 s.
- **Feint:** parry during your own wind-up.
- **Teal eyes:** it cannot be blocked. Dodge a rush, jump or dodge a low spin, and jump the ring that runs out from a quake.

## Before every commit

Run `./stamp.sh`. It gives all the game's files one version, so that a browser never mixes old files with new ones after an update.

## Tuning

- `RULES`, `STRING` and `MOVES` in `src/hero.js`: defence timings, the five-slash string, the heavies.
- `Golem.update` in `src/golem.js`: attacks and wind-ups.
- `Hero.draw` and `Hero.rest` in `src/hero.js`: walk, run, cloak, and what the cat does when left alone. `HOLD`: how the sword is carried.
- `SIZE` in `src/golem.js`: how big golems are.
- `KINDS` in `src/golem.js`: the four builds, their shapes and which attacks they use. `G.split` in `src/main.js`: how each comes apart.
- `src/colossus.js`: the colossus. `LANDS` and `TEAL` are when its blows land; `mark(...)` sets how much each weak place can take.
- `score` in `src/fx.js`: the music. `DAY` in `src/world.js`: the colours of the day. `tides` in `src/main.js`: when more golems come.
- `LOSSES` and `Golem.lose` in `src/golem.js`: when golems lose parts, and which.
- `Hero.hang` in `src/hero.js`: how the greatsword droops and drags. `scar` and `groove` in `src/fx.js`: the marks it leaves.
- `cut` in each blow in `src/hero.js`: the path of the blade. `Hero.follow` works the body out from it. `src/cleave.js`: slicing, slicing again, falling and tumbling. `G.grab`, `G.release` and `G.pelt` in `src/main.js`: picking up and throwing.
- `src/land.js`: the ground, what can be stood on, and collisions. `src/places.js`: the landmarks, pots and banners. `src/birds.js`: the birds.
- `C` in `src/util.js`: colours. The outline shader is in `src/main.js`.

`.mcp.json` registers the REA reverse-engineering server for Claude Code. The game does not use it.
