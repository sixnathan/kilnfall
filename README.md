# Kilnfall

A sword-fighting sandbox in chunky pixels. You are an old knight in mossy, worn-out plate with a greatsword longer than you are. The pots have got up and walked.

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
| Pick up, toss | E (a round-pot button on a phone, RB on a gamepad) takes the nearest pot or cut piece. E again tosses it up in front of you, to be cut out of the air; slash throws it. What is too heavy to lift has to be cut smaller |
| Camera | mouse, or arrow keys |
| Sandbox | G adds a golem (nearly 6 m tall), B adds a giant (about 10 m), X clears them, P makes them stop or start fighting |

On a phone, the left half of the screen is a stick (push it all the way to run) and dragging the right half turns the camera. Gamepads work too. Leaves, golems and kilns open a round window when they would hide the knight.

Leave the knight alone and he shoulders the sword, and in the end goes down on one knee behind it. Golems have no health bars: their clay blackens as they are hurt, and they tremble when their posture is about to break.

## The basin

Paths lead from the round courtyard to a pond with stepping dishes and a blossom tree, a stepped rock to climb, a broken bridge with gaps to leap, and the ribs of a giant pot to run through. Anything flat can be stood on. Trees, pillars, banner poles, pots and reeds and the great ribs can be cut with any swing, and boulders and whole kilns with a heavy or the fifth slash. They part along the line the blade took, and every piece can be cut again, picked up and thrown. Large pieces are in the way and can be stood on. A falling tree or pillar hurts golems under it. Everything comes back once you have been away a while. Golems cannot climb.

Birds wheel overhead, sweep low past you and peck about on the sand. Jump and slash to cut one out of the air, or creep up on the ones on the ground: running scares them off. More fly in to replace any you cut.

## Rules of the fight

- **Weight:** the knight swings the sword in both hands. The blade is hauled back, gathers speed round a full arc and drags him after it, and each cut starts where the last one ended. Slashes land 0.34 s after the click (the fifth 0.48 s), air slashes 0.2 s, heavies 0.4 to 0.55 s. 
- **Taking golems apart:** as a golem is hurt it loses whatever the blade was nearest: a fist, the rest of the arm, a leg, its head, slabs of its belly. It fights on with what is left. On one leg it hops and leans on an arm, with none it hauls itself along, without a head it gropes about, and with no arms it throws its whole body. The timings to parry stay the same. The last blow cuts up what remains.
- **The sword:** its tip rests on the ground and drags when you walk, and lifts when you run or swing. This is only for show and never slows an attack.
- **String:** all five slashes share one reach and hit area, and the first four one timing. The fifth goes over the head, hits twice as hard and is slower.
- **Heavies** (R with a direction): left whirl (A), right whirl (D), pounce (W), rising cut (S), leaping overhead slam (none). In the air, R dives.
- **Parry:** a golem's eyes flash white just before a blow lands. Parry within 0.2 s and your next slash hits double. Hasty presses shrink the window to 0.13 s, 0.07 s, then nothing; half a second's calm or a clean parry restores it.
- **Posture** (yellow line under your health): blocking fills yours, and a full bar leaves you open for 1.2 s. A parry can never break you. It drains after 1 s without a blow, twice as fast while you hold block, and more slowly the more hurt you are. It does not drain while you attack, run or dodge.
- **Golem posture:** slashes, heavies and parries fill it. A broken golem is open for 2.4 s, and heavies do 2.5 times their damage. Miss the chance and it gets up still shaken.
- **Dodge:** 0.5 s long, and safe for the first 0.4 s.
- **Feint:** parry during your own wind-up.
- **Teal eyes:** a rush that cannot be blocked. Dodge or jump.

## Tuning

- `RULES`, `STRING` and `MOVES` in `src/hero.js`: defence timings, the five-slash string, the heavies.
- `Golem.update` in `src/golem.js`: attacks and wind-ups.
- `Hero.draw` and `Hero.rest` in `src/hero.js`: walk, run, cloak, and what the knight does when left alone. `HOLD`: how the sword is carried.
- `SIZE` in `src/golem.js`: how big golems are.
- `LOSSES` and `Golem.lose` in `src/golem.js`: when golems lose parts, and which.
- `Hero.hang` in `src/hero.js`: how the greatsword droops and drags. `scar` and `groove` in `src/fx.js`: the marks it leaves.
- `cut` in each blow in `src/hero.js`: the path of the blade. `Hero.follow` works the body out from it. `src/cleave.js`: slicing, slicing again, falling and tumbling. `G.grab`, `G.release` and `G.pelt` in `src/main.js`: picking up and throwing.
- `src/land.js`: the ground, what can be stood on, and collisions. `src/places.js`: the landmarks, pots and banners. `src/birds.js`: the birds.
- `C` in `src/util.js`: colours. The outline shader is in `src/main.js`.

`.mcp.json` registers the REA reverse-engineering server for Claude Code. The game does not use it.
