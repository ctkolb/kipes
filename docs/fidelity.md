# Fidelity record (owner review OG-1 passed; see docs/decisions.md D-3)

Purpose: list the keyboard controls, rules and game feel this project aims to reproduce from the 1982 DOS text-mode maze shooter, and the assumptions needed to test them. Written before any game logic existed; none started until the owner reviewed this file (brief DoD 4, gate OG-1, passed: see D-3). The last section, "Closure reconciliation (S8)", maps every rule to the implementation and to the definition of done.

## How to read this file

- **Source tags**
  - `OWNER`: stated by the owner in the confirmed brief (requirements and exclusions). The owner has supplied no knowledge about the reference's own behavior yet, so no reference rule carries this tag.
  - `RECALLED (unverified)`: the builder's recollection of the reference. No research was done and no copy of the reference was consulted. It may be wrong.
  - `ASSUMED`: a choice made so the rule can be built and tested; no claim about the reference.
- **Status**: `OPEN` means the owner has not reviewed it. At OG-1 the owner sets each rule to `ACCEPT`, `CHANGE` (with the new text) or `REJECT`. A later S1 ticket records the outcome here and in `docs/decisions.md`. OG-1 outcome: every rule below is `ACCEPT`; none is `CHANGE` or `REJECT` (decision D-3).
- **Value** columns hold a proposal, not a decision. A value shown as `TBD` is left for the owner or for playtest tuning.
- **Test group** is the planned headless test group (brief DoD 6) or `owner playtest` where Node cannot show it.
- The enemy is called a **hunter** and the enemy spawner a **hive** in this repository (see OQ-1).
- Every tunable constant will later live in one `rules` object and appear in this file (planned test group `fidelity`).

## Controls

| ID | Rule | Source | Status | Test group |
|---|---|---|---|---|
| CTL-1 | Movement uses the numeric-keypad-style eight directions; arrow keys give the four orthogonal directions. | RECALLED (unverified) | ACCEPT | input |
| CTL-2 | Recommended mapping (letters for laptops): arrow keys = 4-way move; `Home`/`PgUp`/`End`/`PgDn` or `Q`/`E`/`Z`/`C` = diagonals. Holding two arrows also gives a diagonal. | ASSUMED | ACCEPT | input |
| CTL-3 | The reference fired with separate fire-direction keys, not with the movement keys. | RECALLED (unverified) | ACCEPT | input |
| CTL-4 | This project follows brief DoD 3 instead: one fire key (`Space`) fires in the player's facing direction, where facing = the last movement direction. See OQ-2. | ASSUMED | ACCEPT | shooting |
| CTL-5 | A key is "held" while down; input is sampled once per tick, not per OS key-repeat event. | ASSUMED | ACCEPT | input |
| CTL-6 | `Enter` starts a game from the title screen and restarts from the game-over screen. | ASSUMED | ACCEPT | flow |
| CTL-7 | No pause key and no escape-to-title key in scope unless the owner adds them. See OQ-5. | ASSUMED | ACCEPT | flow |
| CTL-8 | The page prevents arrow keys and `Space` from scrolling the browser window while playing. | ASSUMED | ACCEPT | owner playtest |

## Movement

| ID | Rule | Source | Status | Test group |
|---|---|---|---|---|
| MOV-1 | The player occupies one character cell and moves one cell per move step. | RECALLED (unverified) | ACCEPT | movement |
| MOV-2 | Walls block movement. A blocked move changes nothing (position, facing, score). | ASSUMED | ACCEPT | movement |
| MOV-3 | Diagonal moves are allowed (8-way). A diagonal step is blocked if the destination cell is a wall; whether it may cut a corner between two walls is open (recommend: not allowed). | ASSUMED | ACCEPT | movement |
| MOV-4 | The player moves at most once per tick. Movement rate relative to tick rate: `TBD` (recommend every tick for the player). | ASSUMED | ACCEPT | movement |
| MOV-5 | The player cannot leave the 80x25 grid; the maze border is solid. | ASSUMED | ACCEPT | movement |

## Shooting

| ID | Rule | Source | Status | Test group |
|---|---|---|---|---|
| SHT-1 | A shot is a single-cell projectile that travels in a straight line in one of the eight directions. | RECALLED (unverified) | ACCEPT | shooting |
| SHT-2 | A shot starts in the cell next to the player in the facing direction. If that cell is a wall, the shot is spent immediately. | ASSUMED | ACCEPT | shooting |
| SHT-3 | Shots keep moving every tick until they hit something. | ASSUMED | ACCEPT | shooting |
| SHT-4 | A shot that meets a wall bounces rather than disappearing. The reference is recalled as doing this; whether bounces are limited is unknown. Annotation (D-3): accepted as a record of the recollection only; the project does not adopt bouncing. Shots vanish at a wall (SHT-5, OQ-6). | RECALLED (unverified) | ACCEPT | shooting |
| SHT-5 | Recommendation for SHT-4 if the owner does not confirm: shots are removed on the first wall. Bouncing is added only if the owner accepts the recollection. | ASSUMED | ACCEPT | shooting |
| SHT-6 | Maximum shots in flight at once: `TBD` (recommend a small cap, such as 2 to 4, to keep tests bounded). | ASSUMED | ACCEPT | shooting |
| SHT-7 | Player shots can hit hunters and hives. Whether shots can hit the player is open (recommend: no). | ASSUMED | ACCEPT | collision |
| SHT-8 | A hive takes more than one hit to destroy. Hits needed: `TBD`. | RECALLED (unverified) | ACCEPT | shooting |

## Spawning (hives)

| ID | Rule | Source | Status | Test group |
|---|---|---|---|---|
| SPN-1 | Each level starts with a number of hives placed on free cells away from the player's start. Count per level: `TBD`. | RECALLED (unverified) | ACCEPT | spawning |
| SPN-2 | A live hive creates hunters over time, at intervals: `TBD` ticks, possibly with a random component from the seeded RNG. | RECALLED (unverified) | ACCEPT | spawning |
| SPN-3 | A new hunter appears in a free cell adjacent to its hive. If there is none, no hunter is made that time. | ASSUMED | ACCEPT | spawning |
| SPN-4 | A cap on live hunters per level: `TBD` (recommend a finite cap so the board cannot fill). | ASSUMED | ACCEPT | spawning |
| SPN-5 | Destroying a hive stops its spawning at once. Hunters it already made stay. Whether they stay is open (recommend: they stay). | ASSUMED | ACCEPT | spawning |

## Pathing (hunters)

| ID | Rule | Source | Status | Test group |
|---|---|---|---|---|
| PTH-1 | Hunters move toward the player to attack. | RECALLED (unverified) | ACCEPT | pathing |
| PTH-2 | Recommended AI: follow a shortest path (breadth-first search over free cells) toward the player, with a small chance per move to step randomly instead. The reference's exact method is unknown. | ASSUMED | ACCEPT | pathing |
| PTH-3 | Hunters move through free cells only. They cannot pass through walls. | ASSUMED | ACCEPT | pathing |
| PTH-4 | Hunters move more slowly than a player step, at a rate of `TBD` ticks per move that may rise with level. | RECALLED (unverified) | ACCEPT | pathing |
| PTH-5 | Whether hunters can share a cell, or hunters can fire at the player: open (recommend: no sharing, no firing). | ASSUMED | ACCEPT | pathing |
| PTH-6 | Later levels may add a second enemy type in the reference. Not in scope; recommend omitting. | RECALLED (unverified) | ACCEPT | n/a |

## Collisions

| ID | Rule | Source | Status | Test group |
|---|---|---|---|---|
| COL-1 | A shot that enters a hunter's cell destroys that hunter and is spent. | RECALLED (unverified) | ACCEPT | collision |
| COL-2 | A shot that enters a hive's cell damages the hive (SHT-8) and is spent. | RECALLED (unverified) | ACCEPT | collision |
| COL-3 | A hunter that enters the player's cell, or a player that enters a hunter's cell, costs the player one life (LIV-2). | RECALLED (unverified) | ACCEPT | collision |
| COL-4 | Whether the player can walk into a hive: open (recommend: a hive is solid, like a wall, and contact does no harm). | ASSUMED | ACCEPT | collision |
| COL-5 | Same-tick order, as proposed: (1) player moves, (2) player fires, (3) shots move, (4) shot hits resolve, (5) hunters move, (6) hunter/player contact resolves, (7) hives spawn. Order decides edge cases such as a hunter and a shot entering a cell together. | ASSUMED | ACCEPT | collision |
| COL-6 | A shot and a hunter that swap cells in the same tick count as a hit (no tunnelling). | ASSUMED | ACCEPT | collision |

## Scoring

| ID | Rule | Source | Status | Test group |
|---|---|---|---|---|
| SCR-1 | The score starts at 0 on a new game and is shown on screen. | ASSUMED | ACCEPT | scoring |
| SCR-2 | Destroying a hunter awards points. Value: `TBD`. | RECALLED (unverified) | ACCEPT | scoring |
| SCR-3 | Destroying a hive awards points. Value: `TBD` (higher than a hunter). | RECALLED (unverified) | ACCEPT | scoring |
| SCR-4 | The score changes only for documented events. Wall hits, misses and lost lives award nothing. | ASSUMED | ACCEPT | scoring |
| SCR-5 | No high-score table and no persistence (brief exclusion). | OWNER (brief exclusion) | ACCEPT | n/a |

## Lives

| ID | Rule | Source | Status | Test group |
|---|---|---|---|---|
| LIV-1 | The player starts with a fixed number of lives: `TBD` (recommend 3) and the count is shown on screen. | RECALLED (unverified) | ACCEPT | lives |
| LIV-2 | Lives drop only through COL-3. | ASSUMED | ACCEPT | lives |
| LIV-3 | After losing a life the player respawns at the level's start cell. Whether nearby hunters are cleared: open (recommend: hunters in a small radius are removed so the player is not killed again at once). | ASSUMED | ACCEPT | lives |
| LIV-4 | At zero lives the game ends and the game-over screen shows the final score and the level reached. | ASSUMED | ACCEPT | lives, flow |
| LIV-5 | No extra lives from score in this version (recommend omitting). | ASSUMED | ACCEPT | lives |

## Level progression

| ID | Rule | Source | Status | Test group |
|---|---|---|---|---|
| LVL-1 | The game has a maze level: a bordered grid of walls and free cells in which all free cells are connected, with the player on a free start cell. | ASSUMED | ACCEPT | maze |
| LVL-2 | A level ends the tick the last hive is destroyed. | OWNER (brief DoD 3) | ACCEPT | levels |
| LVL-3 | The next level is harder. Recommended meaning: a `difficulty(level)` function in which every parameter is non-decreasing and at least one strictly increases per level, up to a documented cap. Parameters: hive count, hive spawn interval, hunter speed, hunter cap. | ASSUMED | ACCEPT | levels |
| LVL-4 | Lives and score carry over between levels. | ASSUMED | ACCEPT | levels |
| LVL-5 | Levels are generated from the seeded RNG (recommended; matches DoD 5). Alternative: fixed hand-made layouts. See OQ-3. | ASSUMED | ACCEPT | maze |
| LVL-6 | The reference's level layouts and maze style are not reproduced; the layout is original. | OWNER (brief constraint) | ACCEPT | n/a |

## Timing and game feel

| ID | Rule | Source | Status | Test group |
|---|---|---|---|---|
| TIM-1 | The simulation uses a fixed tick. Rate `tickHz`: `TBD` (recommend a single constant, tuned at playtest). The simulation uses no wall clock. | ASSUMED | ACCEPT | architecture |
| TIM-2 | The original ran at a speed bound to the hardware of its time, so there is no authoritative reference tick rate. | RECALLED (unverified) | ACCEPT | n/a |
| TIM-3 | The display loop accumulates real time and runs whole ticks, with a cap on catch-up ticks per frame so a hidden tab cannot cause a burst. | ASSUMED | ACCEPT | loop |
| TIM-4 | Feel target: responsive, step-at-a-time grid movement; shots visibly faster than hunters; hunters slower than the player. Only the owner can judge this by playing. | ASSUMED | ACCEPT | owner playtest |
| TIM-5 | Look: 80x25 text grid, 16-color DOS palette, bitmap glyphs, integer scaling, no smoothing (brief DoD 2). Feel and look are not shown by Node tests. | OWNER (brief DoD 2) | ACCEPT | owner playtest |
| TIM-6 | No sound (brief exclusion). | OWNER (brief exclusion) | ACCEPT | n/a |

## Assumptions needed to test the rules

| ID | Assumption | Source | Status | Test group |
|---|---|---|---|---|
| ASM-1 | One `step(state, input)` call is exactly one tick. State is plain data that survives a JSON round trip. | ASSUMED | ACCEPT | architecture |
| ASM-2 | All randomness comes from an injected, seeded RNG. The same seed and inputs give the same result. | OWNER (brief DoD 5) | ACCEPT | architecture |
| ASM-3 | Game logic never touches browser globals, `Math.random`, or the clock. | OWNER (brief DoD 5) | ACCEPT | architecture |
| ASM-4 | The grid is 80 columns by 25 rows; the playfield size within it, and the HUD position, are `TBD` (recommend the top row for score, lives and level). | ASSUMED | ACCEPT | maze |
| ASM-5 | Glyphs use a CP437-style code set; only the subset the game uses is drawn. | ASSUMED | ACCEPT | render |

## Numeric values

Initial values for the S3 simulation (`RULES` in `src/game.js`), approved by the owner in decision D-5 (`docs/decisions.md`), plus the S4 shot values approved in decision D-6, the S5 hive and hunter values approved in decision D-7 and the S6 score, life and difficulty values approved in decision D-8. They are starting points to tune at playtest, not reference facts. Coordinates are playfield-local: x 0 to 78, y 0 to 22; the screen cell is (x + `playfieldX`, y + `playfieldY`). The rule tables above keep the `TBD` text accepted at OG-1; every such value was set by decisions D-5 to D-8 and is listed here (test group `fidelity` checks that this table and `RULES` list the same keys with the same values).

| Key | Value | Meaning | Rule | Tests |
|---|---|---|---|---|
| `playfieldW` | 79 | Playfield width in cells (odd, for the maze lattice). | ASM-4 | maze |
| `playfieldH` | 23 | Playfield height in cells (odd); row 0 stays free for the HUD. | ASM-4 | maze |
| `playfieldX` | 0 | Screen column of the playfield's left edge. | ASM-4 | maze |
| `playfieldY` | 1 | Screen row of the playfield's top edge. | ASM-4 | maze |
| `tickHz` | 30 | Fixed simulation ticks per second. | TIM-1 | architecture |
| `playerMoveEvery` | 3 | Ticks between player steps (10 cells per second at 30 Hz). | MOV-4 | movement |
| `playerStartX` | 39 | Start cell column (odd, so always on the maze lattice). | LVL-1 | maze, movement |
| `playerStartY` | 11 | Start cell row (odd). | LVL-1 | maze, movement |
| `initialFacing` | 2 | Facing at game start: index into the eight directions, clockwise from north (0 N, 1 NE, 2 E, 3 SE, 4 S, 5 SW, 6 W, 7 NW); 2 is east. | CTL-4, MOV-3 | movement |
| `mazeBraidPercent` | 50 | Percent chance that a dead-end lattice cell gets one extra opening. | LVL-5 | maze |
| `mazeRoomCount` | 6 | Open rooms carved after the maze. | LVL-5, MOV-3 | maze, movement |
| `mazeRoomMinSize` | 3 | Smallest room width and height (odd). | LVL-5 | maze |
| `mazeRoomMaxSize` | 5 | Largest room width and height (odd). | LVL-5 | maze |
| `shotCap` | 3 | Most shots in flight at once; a fire at the cap is refused (D-6). | SHT-6 | shooting |
| `shotSpeed` | 1 | Cells a shot advances per tick: 30 cells per second at 30 Hz, three times the player (D-6). | SHT-1, SHT-3, TIM-4 | shooting |
| `hiveCount` | 3 | Hives a level-1 game is given; `placeHives(state, count)` takes the count as an argument, so later levels can pass more (D-7). | SPN-1 | spawning, fidelity |
| `hiveHits` | 3 | Hit points of a new hive: three hits destroy it, and a full volley of `shotCap` shots does (D-7). | SHT-8 | spawning, collision |
| `hiveMinStartDist` | 20 | Least Chebyshev distance in cells from the level start to a hive (D-7). | SPN-1 | spawning |
| `hiveMinSpacing` | 8 | Least Chebyshev distance in cells between two hives (D-7). | SPN-1 | spawning |
| `spawnEvery` | 120 | Base ticks between spawn attempts of one hive: 4.0 s at 30 Hz (D-7). | SPN-2 | spawning |
| `spawnJitter` | 60 | Extra ticks, drawn from the seeded RNG from 0 to this value, added to each interval (D-7). | SPN-2 | spawning |
| `hunterCap` | 12 | Most live hunters at once across all hives (D-7). | SPN-4 | spawning |
| `hunterMoveEvery` | 6 | Ticks between hunter beats: 5 cells per second at 30 Hz, half the player's speed (D-7). | PTH-4, TIM-4 | pathing |
| `hunterWanderPercent` | 10 | Percent chance per hunter step that it takes a random legal step instead of the chase step (D-7). | PTH-2 | pathing |
| `startLives` | 5 | Lives of a new game; one is lost per hunter contact and none is ever added (D-8). | LIV-1, LIV-2, LIV-5 | lives |
| `scoreHunter` | 10 | Points for each hunter a shot destroys (D-8). | SCR-2 | scoring |
| `scoreHive` | 100 | Points for each hive a shot destroys; a hit that does not destroy it scores nothing (D-8). | SCR-3 | scoring |
| `respawnClearRadius` | 6 | Chebyshev radius around the level start in which hunters are removed when the player respawns (D-8). | LIV-3 | lives |
| `hiveCountEvery` | 2 | Levels per extra hive in `difficulty(level)` (D-8). | LVL-3 | levels |
| `hiveCountMax` | 6 | Most hives a level is given (D-8). | LVL-3 | levels |
| `spawnEveryStep` | 10 | Ticks taken off `spawnEvery` for each level after the first (D-8). | LVL-3 | levels |
| `spawnEveryMin` | 60 | Shortest `spawnEvery` any level reaches: 2.0 s at 30 Hz (D-8). | LVL-3 | levels |
| `hunterCapStep` | 1 | Hunters added to `hunterCap` for each level after the first (D-8). | LVL-3 | levels |
| `hunterCapMax` | 18 | Largest `hunterCap` any level reaches (D-8). | LVL-3 | levels |
| `hunterMoveEveryLevels` | 3 | Levels per tick taken off `hunterMoveEvery` (D-8). | LVL-3 | levels |
| `hunterMoveEveryMin` | 4 | Shortest `hunterMoveEvery` any level reaches: 7.5 cells per second at 30 Hz, still slower than the player's 10 (D-8). | LVL-3, TIM-4 | levels |

Reading notes for S3 (test notes, not changes to the accepted rules above):

- MOV-3 corner rule: strict. A diagonal step needs the destination and both orthogonal neighbours free (movement tests).
- MOV-4: the player steps at most once per tick and then waits `playerMoveEvery` ticks between steps; `playerMoveEvery` 3 departs from the "every tick" recommendation, which the rule leaves open (movement tests).

Reading notes for S4 (D-6; test notes, not changes to the accepted rules above):

- SHT-6: `shotCap` is 3. The cap counts shots as they stand at the start of the tick, before this tick's shots move or hit a wall; a fire at the cap is refused and changes nothing but the tick.
- CTL-4, CTL-5: one `fire: true` per tick makes at most one shot. There is no extra firing cooldown in the simulation; held or pressed fire is decided with the key mapping later.
- SHT-2, SHT-5, OQ-6: a shot starts next to the player and is not moved in its firing tick. It vanishes at the first wall; walls never change. A diagonal shot obeys the same strict corner rule as a diagonal step (MOV-3, D-5).
- COL-1, COL-2, COL-5, COL-6: when several shots enter one target in the same sub-step, every shot is spent; a hunter is destroyed once and a hive loses one hit point per shot. Shots pass over the player and over each other (SHT-7).
- SHT-8: a hit costs a hive one hit point and the hive is removed at zero. The hit-point value was left to S5 and is `hiveHits` (D-7).
- COL-4: a hive is solid to the player, like a wall; contact does no harm.
- MOV-2: a refused step changes nothing but the tick count, so the player cannot turn to face a wall and a refused step does not start the move timer (movement tests).
- The state, RNG and level are plain data that survive a JSON round trip, and the simulation reads no clock, page or `Math.random` (architecture tests).

Reading notes for S5 (D-7; test notes, not changes to the accepted rules above; the SPN-1, SPN-2, SPN-4, PTH-4 and SHT-8 rows keep their `TBD` text and the table above carries the values):

- SPN-1, LVL-1: `newGame` places no hives and no hunters. `placeHives(state, count)` places up to `count` hives and returns how many it placed; a request with too little room places fewer. A hive stands on a free cell, never on the player, a hunter or a shot, at least `hiveMinStartDist` cells (Chebyshev) from the level start and at least `hiveMinSpacing` from every other hive, and never where it would cut a free cell off from the start under the player's step rule with hives solid.
- SHT-8: a new hive has `hiveHits` hit points. A hive is `{ x, y, hp, wait }`; a hand-built hive without a numeric `wait` is inert and never spawns.
- SPN-2: `wait` counts down by one per tick; at 0 the hive makes a spawn attempt and the timer becomes `spawnEvery - 1` plus a seeded draw of 0 to `spawnJitter`, so attempts are `spawnEvery` to `spawnEvery + spawnJitter` ticks apart.
- SPN-3, SPN-4: a spawn attempt makes a hunter on a random cell next to the hive that the hive could step to (strict corner rule) and that holds no hive, hunter, shot or the player. When `hunterCap` is reached, or no such cell exists, the attempt is spent: no hunter, and the timer still resets. A hive destroyed by a shot spawns no more; its hunters stay (SPN-5).
- PTH-1 to PTH-5, PTH-4: hunters share one beat: they move only on ticks where `(tick + 1) % hunterMoveEvery` is 0, one cell at a time, in array order against live positions. They step eight ways with the strict corner rule along a shortest path to the player (hives block, ties go in direction order), never share a cell or enter a hive, and a blocked hunter or one without a path waits. With chance `hunterWanderPercent` a hunter takes a random legal step instead. A hunter on the player's cell holds still.
- COL-3, LIV-2: a hunter on the player's cell, whichever of the two moved onto the other, is removed and `state.contacts` rises by one for each. S5 records the contact only; the life cost, respawn and game over are S6.
- COL-5, COL-6: one tick runs the player move, fire, shots move, shot hits, hunters move (on a beat), shot hits again, contact, spawn, then the tick count. A hunter killed by a shot never makes contact; a hunter made this tick does not move or touch the player until a later tick.

Reading notes for S6 (D-8; test notes, not changes to the accepted rules above; the LIV, SCR, LVL, COL and CTL rows keep their text and the table above carries the values):

- SCR-1 to SCR-4: `state.score` starts at 0 and `step` adds `scoreHunter` for each hunter and `scoreHive` for each hive a shot destroys, once each. A hive that is hit but not destroyed, a wall hit, a miss, movement, contact, respawn clearing, spawning, a new level and game over add nothing. There is no level bonus and no extra life (LIV-5).
- LIV-1 to LIV-4, COL-3: `state.lives` starts at `startLives`. Each contact `resolveContact` counts costs one life, once, in the same tick; `lives` never goes below 0. `state.contacts` stays a lifetime tally and is never reset. With lives left the player respawns (below); at 0 `state.status` is `'over'`, nothing respawns and no hive spawns that tick. A state whose status is `'over'` only counts ticks, after its input is checked.
- LIV-3: a respawn puts the player on the level start cell, facing `initialFacing`, with the move timer clear, and removes every hunter within `respawnClearRadius` (Chebyshev) of that cell, array order kept. Shots, hives, hive timers, score and the RNG stay. Removed hunters are not kills.
- LVL-2: `state.status` is `'play'`, `'clear'` or `'over'`. `step` sets `'clear'` on the tick that destroys the last hive of a `'play'` game, and changes nothing else. A state that never destroyed a hive does not clear, and a `'clear'` state keeps simulating if stepped. If the last hive and the last life go on the same tick, game over wins and the points of that tick stay.
- LVL-1, LVL-3, LVL-4: `difficulty(level)` gives `hiveCount`, `spawnEvery`, `hunterCap` and `hunterMoveEvery` for a level from the `RULES` keys; level 1 is the D-7 values and every parameter is at its limit from level 7. `beginLevel(state)` places `difficulty(level).hiveCount` hives and returns how many it placed; a level that got none is marked `'clear'` so play cannot stall. `nextLevel(state)` needs status `'clear'` (a `RangeError` and no change otherwise), builds the next maze from the running RNG without reseeding, puts the player on its start, drops shots, hunters and old hives, and calls `beginLevel`. Score, lives, contacts, tick and seed carry over; lives are not refilled.
- SIM-11, CTL-6, CTL-7: `createFlow(seed)` and `flowStep(flow, input)` are the title, playing, game over, title machine as plain data. The game of each start is seeded from the flow RNG. Enter on the title starts a game (no tick runs); while playing one flow step is one tick and Enter does nothing (no pause, no restart); the step that ends the game moves to game over and the step that clears the last hive starts the next level at once. Enter on game over returns to the title; another Enter starts a new game. CTL-6 says Enter "restarts" from the game-over screen; this reading takes it as game over, then title, then start. `enter` is a level in the pure flow; finding the key edge is S7.
- `gameOverScreen({ score, level })` is a pure 80 by 25 screen that shows the score and level in decimal (digit glyphs 0 to 9 were added to the font) and the prompt `PRESS ENTER TO CONTINUE`. The score and level on the playing screen, the input mapping, the loop and every browser check are S7 and S8; S6 is headless.

## Open questions for OG-1

Each had a recommendation. All are now closed by D-3 (2026-11-24); the outcome follows each question.

- **OQ-1. Enemy naming.** The brief's enemy noun is the same word as the reference's title. This repository uses "hunter" so the title never appears. Confirm "hunter", or give another word. Recommendation: keep "hunter". **Closed: keep "hunter" as the neutral enemy label.**
- **OQ-2. Fire control (CTL-3, CTL-4).** Separate fire-direction keys (recalled) or one fire key plus facing (brief DoD 3 wording). Recommendation: follow the brief; one fire key, facing = last movement direction. **Closed: one fire key; firing direction follows the last movement direction.**
- **OQ-3. Levels (LVL-5).** Generated from the seed or fixed layouts. Recommendation: generated. **Closed: levels are generated from the seeded RNG.**
- **OQ-4. Directions (MOV-3, SHT-1).** 8-way or 4-way movement and fire. Recommendation: 8-way. **Closed: 8-way movement and fire.**
- **OQ-5. Pause and escape (CTL-7).** Recommendation: omit. **Closed: no pause key and no escape-to-title key.**
- **OQ-6. Wall behavior of shots (SHT-4, SHT-5).** Bounce or vanish. Recommendation: vanish, unless the owner confirms the bounce. **Closed: shots vanish when they hit a wall.**
- **OQ-7. Numbers.** Lives, scores, hive count and hit points, spawn interval, hunter speed, shot cap, `tickHz`. Recommendation: the owner gives values they remember (tagged OWNER); otherwise the builder proposes a first set at the start of the logic stages and tunes them at playtest. **Closed: the owner supplied no numeric values; all stay `TBD` until the builder proposes initial values at the logic stages, then they are tuned at playtest.**
- **OQ-8. Respawn rule (LIV-3).** Recommendation: clear nearby hunters. **Closed: respawn clears nearby hunters.**
- **OQ-9. Early start of the renderer stage.** The first code stage has no game logic and can run while this review happens. Recommendation: allow. **Closed: the renderer-only stage may proceed without waiting on OG-1; all game-logic stages stay blocked until the OG-1 gate record is committed.**

## Review record

OG-1 passed. Every rule above is marked `ACCEPT`; none is `CHANGE` or `REJECT`. OQ-1 to OQ-9 are closed as shown. The outcome is recorded in `docs/decisions.md`, entry D-3.

## Closure reconciliation (S8)

Added at stage S8 (2026-11-25, documentation only). It does not change any rule text, source tag or status above and reopens no owner decision. It records, for each of the 65 rules, whether the build at this point implements it and which tests exercise it. Nothing here claims how the game looks or feels in a browser beyond the owner observation described under DoD 7.

**Results.** `IMPLEMENTED`: built as the rule says and tested. `READING`: built under a reading or owner value recorded in the notes above. `NOT ADOPTED`: accepted at OG-1 as a record of a recollection only; the project does something else by owner decision. `OWNER-OBSERVED`: Node cannot show it, and the owner observation recorded in the DoD evidence section covers it; see the note. `PARTIAL`: part of the rule is built and tested; the note names the part that is supported by source inspection only, with no specific test. `NOT_CHECKED`: automated evidence exists as the Tests column and note say, but the outcome in a real browser was not observed or recorded. `N/A`: no behavior to build or test.

**Tests.** Each entry is `file: id, id` and names tests in `test/<file>.test.js` by the ID or phrase at the start of the test title. Run `node --test` from the repository root. `node --test` passed 347 of 347 at the S8 start, commit 7a2376b.

### Rule reconciliation

| ID | Result | Tests | Note |
|---|---|---|---|
| CTL-1 | READING | input: S7-IN1; movement: MOV-3 | Eight directions come from the CTL-2 keys; numeric-keypad digit keys are not mapped. |
| CTL-2 | IMPLEMENTED | input: S7-IN1; render: S7-IN1 | |
| CTL-3 | NOT ADOPTED | | Recollection record only (D-3). No separate fire-direction keys exist; CTL-4 governs. |
| CTL-4 | IMPLEMENTED | input: S7-IN2; shooting: S4-F2; render: S7-IN2 | |
| CTL-5 | IMPLEMENTED | input: S7-IN3; shooting: S4-F1 | |
| CTL-6 | READING | input: S7-IN4; flow: S6-FL2, S6-FL5; render: S7-INT1 | Enter on game over returns to the title and a second Enter starts a game (S6 notes, D-8); it does not restart in one press. |
| CTL-7 | IMPLEMENTED | flow: S6-FL3, S6-FL9; input: S7-IN5; render: S7-IN5 | |
| CTL-8 | NOT_CHECKED | input: S7-IN6; render: S7-IN6 | Automated tests with test doubles show every mapped key is handled and passed to `preventDefault`. That the window did not scroll in a real browser was not observed or recorded; the owner observation under DoD 7 does not mention scrolling. |
| MOV-1 | IMPLEMENTED | movement: MOV-1 | |
| MOV-2 | IMPLEMENTED | movement: MOV-2; collision: S4-C3 | |
| MOV-3 | READING | movement: MOV-3 | Strict no-corner-cutting (D-5). |
| MOV-4 | READING | movement: MOV-4 | `playerMoveEvery` is 3 (D-5), not every tick. |
| MOV-5 | IMPLEMENTED | movement: MOV-5 | |
| SHT-1 | IMPLEMENTED | shooting: SHT-1 | |
| SHT-2 | IMPLEMENTED | shooting: S4-F2, S4-F4 | |
| SHT-3 | IMPLEMENTED | shooting: S4-T1 | |
| SHT-4 | NOT ADOPTED | shooting: S4-T2 | Bouncing is not built (D-3, OQ-6). The test shows a shot never bounces. |
| SHT-5 | IMPLEMENTED | shooting: S4-T2 | |
| SHT-6 | READING | shooting: S4-F4, S4-C1 | Cap is 3 (D-6). |
| SHT-7 | IMPLEMENTED | collision: S4-H1, S4-H2, S4-H4 | Shots pass over the player and hurt nothing. |
| SHT-8 | READING | collision: S4-H2; hives: SHT-8 | A hive takes 3 hits (D-7). |
| SPN-1 | READING | hives: S5-P2, S5-P7; levels: S6-LV7, S6-LV8 | Count per level from the difficulty table (D-7, D-8). |
| SPN-2 | READING | hives: S5-S1, S5-S6 | 120 ticks plus 0 to 60 seeded jitter (D-7). |
| SPN-3 | IMPLEMENTED | hives: S5-S2, S5-S4 | |
| SPN-4 | READING | hives: S5-S3 | Cap 12, rising by level (D-7, D-8). |
| SPN-5 | IMPLEMENTED | hives: S5-S5 | |
| PTH-1 | IMPLEMENTED | pathing: S5-M2 | |
| PTH-2 | IMPLEMENTED | pathing: S5-M2, S5-M4 | Shortest path with a 10 percent random step (D-7). |
| PTH-3 | IMPLEMENTED | pathing: S5-M3, S5-M5 | |
| PTH-4 | READING | pathing: S5-M1; levels: S6-DF5 | One beat per 6 ticks, falling to 4 by level (D-7, D-8). |
| PTH-5 | PARTIAL | pathing: S5-M3, S5-M6 | Tested: no shared cells (D-3, no sharing). Not tested: no hunter fires (D-3, no firing). That clause is supported by source inspection only: no hunter attack code exists, and no test asserts its absence. |
| PTH-6 | N/A | | Second enemy type omitted, as recommended and accepted. |
| COL-1 | IMPLEMENTED | collision: S4-H1 | |
| COL-2 | IMPLEMENTED | collision: S4-H2 | |
| COL-3 | IMPLEMENTED | collision: S5-C1, S5-C3; lives: S6-LF2 | |
| COL-4 | IMPLEMENTED | collision: S4-C3, S5-C5 | |
| COL-5 | READING | collision: S4-H3, S5-C4; hives: S5-S7 | The built order adds a second shot-hit pass after hunters move (S5 notes). |
| COL-6 | IMPLEMENTED | collision: S4-C2; pathing: S5-M7 | |
| SCR-1 | IMPLEMENTED | scoring: S6-SC1; screen: S7-HUD1 | |
| SCR-2 | READING | scoring: S6-SC2 | 10 points (D-8). |
| SCR-3 | READING | scoring: S6-SC3 | 100 points (D-8). |
| SCR-4 | IMPLEMENTED | scoring: S6-SC4, S6-SC7 | |
| SCR-5 | IMPLEMENTED | static: storage | The static scan finds no storage call in the script. |
| LIV-1 | READING | lives: S6-LF1; screen: S7-HUD1 | 5 lives (D-8). |
| LIV-2 | IMPLEMENTED | lives: S6-LF2, S6-LF3 | |
| LIV-3 | IMPLEMENTED | lives: S6-LF4 | Radius 6 (D-8). |
| LIV-4 | IMPLEMENTED | lives: S6-LF8, S6-LF10; flow: S6-GO1 | |
| LIV-5 | IMPLEMENTED | lives: S6-LF3, S6-LF11 | |
| LVL-1 | IMPLEMENTED | maze: LVL-1 | |
| LVL-2 | IMPLEMENTED | levels: S6-LV1 | |
| LVL-3 | READING | levels: S6-DF2, S6-DF3 | Parameters and caps in the Numeric values table (D-8). |
| LVL-4 | IMPLEMENTED | levels: S6-LV4 | |
| LVL-5 | IMPLEMENTED | maze: LVL-5, ASM-2; levels: S6-LV5 | |
| LVL-6 | N/A | | Layouts come from this repository's own generator (LVL-5 tests). No test checks that nothing was copied. |
| TIM-1 | IMPLEMENTED | arch: TIM-1 | 30 ticks per second (D-5). |
| TIM-2 | N/A | | Historical statement; no behavior. |
| TIM-3 | IMPLEMENTED | loop: S7-LP2; render: S7-LP2 | |
| TIM-4 | OWNER-OBSERVED | shooting: TIM-4; pathing: S5-M1 | Tests pin the speed ratios (shots 3 times the player, hunters half). Feel is the owner's judgement: see DoD 3 and 7. |
| TIM-5 | OWNER-OBSERVED | palette: palette is the 16 standard; render: no smoothing; static: no CSS effects | Tests show the grid, palette and rasterizer. How it looks is the owner's judgement: see DoD 2 and 7. |
| TIM-6 | N/A | static: no network | No sound code exists. The static test covers media elements in the page only. |
| ASM-1 | IMPLEMENTED | arch: ASM-1 | |
| ASM-2 | IMPLEMENTED | rng: ASM-2; arch: ASM-2 | |
| ASM-3 | IMPLEMENTED | arch: ASM-3 | |
| ASM-4 | READING | maze: ASM-4; screen: S7-HUD1 | Playfield 79 by 23 under a HUD on row 0 (D-5, S7). |
| ASM-5 | IMPLEMENTED | palette: every glyph; screen: S7-HUD1 | Only the glyph subset the game draws exists, embedded in `src/game.js` (D-4). |

### Definition of done evidence

| # | Statement | Status | Evidence | Remaining limit |
|---|---|---|---|---|
| 1 | `index.html` opened from disk starts the game with no server, build, network request or dependency. | MET by tests; OWNER-OBSERVED | `test/static.test.js`: one relative classic script, no network, dependency or media elements, runs as a classic script in a bare context, boots when the document is ready. Owner opened `index.html` from disk on 2026-11-25 and confirmed gameplay worked. | No screenshot. Browser name and version not recorded: NOT_CHECKED. Absence of network requests in a real browser was not inspected: NOT_CHECKED beyond the static scan. |
| 2 | 80 by 25 text grid, CP437-style font, DOS 16 colors, no smoothing, CSS effects, sprites or images. | MET by tests; OWNER-OBSERVED | `test/palette.test.js` (palette, glyphs), `test/screen.test.js` (80 by 25 buffer, screens), `test/render.test.js` (pixel-exact rasterizer at integer scales, no smoothing), `test/static.test.js` (no CSS effects; `image-rendering: pixelated` for integer scaling, D-4). Owner saw the game and said it "seems great". | No screenshot. Closeness to the reference look is NOT_CHECKED: the reference was not consulted and its RECALLED rules are unverified. |
| 3 | Maze level; shoot in the move direction; hives spawn hunters; all hives destroyed ends the level; next level harder; lives and score. | MET by tests; OWNER-OBSERVED | `test/maze.test.js`, `movement`, `shooting`, `hives`, `pathing`, `collision`, `scoring`, `lives`, `levels`, `flow`, `input`, `render` tests (see the table above). Owner play check on 2026-11-25. | The owner play check is a verbal confirmation: no session log. Difficulty feel and balance not measured. |
| 4 | `docs/fidelity.md` lists controls, game feel, reference rules and assumptions; owner review before game logic. | MET | This file: 65 rules with source tags. OG-1 passed and recorded as D-3 (commit aae35da) before the first game-logic commit (S3, e9db6cf). `test/fidelity.test.js` checks the values table against code. | Source tags RECALLED (unverified) stay unverified. |
| 5 | Logic separate from rendering and input, fixed tick, seeded RNG, headless in Node. | MET | `test/arch.test.js` (marked simulation section uses no browser, clock or random API; runs with `Math.random`, `Date`, `performance` poisoned; same seed and inputs give the same result; plain-data state), `test/rng.test.js`, `test/loop.test.js`. | None recorded. |
| 6 | `node --test` passes and covers movement, shooting, hive spawning, hunter pathing, collision, scoring, lives, level progression. | MET | `node --test` from the repository root: 347 tests, 347 pass, 0 fail, at commit 7a2376b (builder run at S8 start; the orchestrator reruns after the S8 report). One test file per group: `movement`, `shooting`, `hives`, `pathing`, `collision`, `scoring`, `lives`, `levels`. | None recorded. |
| 7 | Browser rendering shown working, with the method reported. | OWNER-OBSERVED | On 2026-11-25 the owner opened `index.html` directly from disk, confirmed gameplay worked and said the game "seems great". | No screenshot, browser, version or operating system recorded; no builder browser run at S8. No claim of visual correctness is made beyond this owner statement. Owner gate: supply a screenshot or accept the observation as is. |
