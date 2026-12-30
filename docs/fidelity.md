# Fidelity record (owner review OG-1 passed; see docs/decisions.md D-3)

Purpose: list the keyboard controls, rules and game feel this project aims to reproduce from the 1982 DOS text-mode maze shooter, and the assumptions needed to test them. Written before any game logic existed; none started until the owner reviewed this file (brief DoD 4, gate OG-1, passed: see D-3). The section "Closure reconciliation (S8)" maps every rule to the v0.1.0 implementation and to the definition of done.

Version 0.2.0 (decision D-9, 2026-11-27) adds a pause, sound, difficulty levels, a leaderboard, a scrolling maze of rooms, faces and a font size setting at the owner's request. Rules that D-9 replaces keep their accepted text and carry an annotation; the new rules are in "v0.2.0 rules (D-9)", and "v0.2.0 reconciliation" at the end says what was built, tested and observed.

Version 0.2.1 (decision D-11, 2026-11-28) makes the view glide between its positions instead of jumping a character cell; the game itself is unchanged. Its rules are SCL-1 to SCL-9 in the section "v0.2.1 rules (D-11)", and the section "v0.2.1 reconciliation (D-11)" at the end says what was and was not checked.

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
| CTL-2 | Recommended mapping (letters for laptops): arrow keys = 4-way move; `Home`/`PgUp`/`End`/`PgDn` or `Q`/`E`/`Z`/`C` = diagonals. Holding two arrows also gives a diagonal. Annotation (D-16): from v0.5.0 `W` `A` `S` `D` work as the arrow keys do. | ASSUMED | ACCEPT | input |
| CTL-3 | The reference fired with separate fire-direction keys, not with the movement keys. | RECALLED (unverified) | ACCEPT | input |
| CTL-4 | This project follows brief DoD 3 instead: one fire key (`Space`) fires in the player's facing direction, where facing = the last movement direction. See OQ-2. Annotation (D-15): from v0.5.0 the mouse also fires on the desktop layout, toward the pointer; see the v0.5.0 rules. | ASSUMED | ACCEPT | shooting |
| CTL-5 | A key is "held" while down; input is sampled once per tick, not per OS key-repeat event. | ASSUMED | ACCEPT | input |
| CTL-6 | `Enter` starts a game from the title screen and restarts from the game-over screen. Annotation (D-9): on the title `Enter` acts on the highlighted menu row, and START GAME is the first row; on game over it returns to the title as before. | ASSUMED | ACCEPT | flow |
| CTL-7 | No pause key and no escape-to-title key in scope unless the owner adds them. See OQ-5. Annotation (D-9): replaced from v0.2.0. The owner asked for a pause; see PAU-1 and PAU-2. | ASSUMED | ACCEPT | flow |
| CTL-8 | The page prevents arrow keys and `Space` from scrolling the browser window while playing. | ASSUMED | ACCEPT | owner playtest |

## Movement

| ID | Rule | Source | Status | Test group |
|---|---|---|---|---|
| MOV-1 | The player occupies one character cell and moves one cell per move step. | RECALLED (unverified) | ACCEPT | movement |
| MOV-2 | Walls block movement. A blocked move changes nothing (position, facing, score). | ASSUMED | ACCEPT | movement |
| MOV-3 | Diagonal moves are allowed (8-way). A diagonal step is blocked if the destination cell is a wall; whether it may cut a corner between two walls is open (recommend: not allowed). Annotation (D-16): from v0.5.0 a diagonal the player is refused slides along a free side, sideways first, instead of stopping; it still never cuts a corner. See the v0.5.0 rules. | ASSUMED | ACCEPT | movement |
| MOV-4 | The player moves at most once per tick. Movement rate relative to tick rate: `TBD` (recommend every tick for the player). | ASSUMED | ACCEPT | movement |
| MOV-5 | The player cannot leave the 80x25 grid; the maze border is solid. Annotation (D-9): the grid is now the level, 241 by 71 cells, larger than the screen; the border is still solid. | ASSUMED | ACCEPT | movement |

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
| PTH-1 | Hunters move toward the player to attack. Annotation (D-9): from v0.2.0 a hunter hunts only once it has noticed the player; see FCE-2. | RECALLED (unverified) | ACCEPT | pathing |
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
| SCR-5 | No high-score table and no persistence (brief exclusion). Annotation (D-9): replaced from v0.2.0. The owner asked for a leaderboard kept in a cookie; see SCO-2 and SCO-3. | OWNER (brief exclusion) | ACCEPT | n/a |

## Lives

| ID | Rule | Source | Status | Test group |
|---|---|---|---|---|
| LIV-1 | The player starts with a fixed number of lives: `TBD` (recommend 3) and the count is shown on screen. | RECALLED (unverified) | ACCEPT | lives |
| LIV-2 | Lives drop only through COL-3. | ASSUMED | ACCEPT | lives |
| LIV-3 | After losing a life the player respawns at the level's start cell. Whether nearby hunters are cleared: open (recommend: hunters in a small radius are removed so the player is not killed again at once). | ASSUMED | ACCEPT | lives |
| LIV-4 | At zero lives the game ends and the game-over screen shows the final score and the level reached. Annotation (D-9): the game-over screen also shows the leaderboard, and asks for initials first when the score enters it; see SCO-2. | ASSUMED | ACCEPT | lives, flow |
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
| TIM-5 | Look: 80x25 text grid, 16-color DOS palette, bitmap glyphs, integer scaling, no smoothing (brief DoD 2). Feel and look are not shown by Node tests. Annotation (D-9): from v0.2.0 the menus are 80x25 and the playing view is as many cells as fit the window at the chosen font size; see FNT-1 and FNT-2. | OWNER (brief DoD 2) | ACCEPT | owner playtest |
| TIM-6 | No sound (brief exclusion). Annotation (D-9): replaced from v0.2.0. The owner asked for sound effects; see SND-1 and SND-2. | OWNER (brief exclusion) | ACCEPT | n/a |

## Assumptions needed to test the rules

| ID | Assumption | Source | Status | Test group |
|---|---|---|---|---|
| ASM-1 | One `step(state, input)` call is exactly one tick. State is plain data that survives a JSON round trip. | ASSUMED | ACCEPT | architecture |
| ASM-2 | All randomness comes from an injected, seeded RNG. The same seed and inputs give the same result. | OWNER (brief DoD 5) | ACCEPT | architecture |
| ASM-3 | Game logic never touches browser globals, `Math.random`, or the clock. | OWNER (brief DoD 5) | ACCEPT | architecture |
| ASM-4 | The grid is 80 columns by 25 rows; the playfield size within it, and the HUD position, are `TBD` (recommend the top row for score, lives and level). Annotation (D-9): from v0.2.0 the 80 by 25 grid is the size of the menus; the level is 241 by 71 cells and scrolls under a HUD that stays on row 0; see WLD-2 and WLD-4. | ASSUMED | ACCEPT | maze |
| ASM-5 | Glyphs use a CP437-style code set; only the subset the game uses is drawn. | ASSUMED | ACCEPT | render |

## Numeric values

Every tunable number of the simulation (`RULES` in `src/game.js`). Test group `fidelity` checks that this table and `RULES` list the same keys with the same values. A row marked (D-5), (D-6), (D-7) or (D-8) holds a value the owner approved in that decision and that v0.2.0 did not change. A row marked (D-9) holds a value that v0.2.0 changed or added: these are the builder's first set under decision D-9, tried only in short builder checks, and are expected to change at playtest. A row marked (D-12) holds a first value for v0.3.0. The marker gives the v0.2.1 value when one has changed. None is a reference fact. Coordinates are level cells: x 0 to 240, y 0 to 70. The view shows part of the level, so a level cell has no fixed screen cell; the HUD is screen row 0 and the level is drawn from screen row `playfieldY` down. The rule tables above keep the `TBD` text accepted at OG-1.

| Key | Value | Meaning | Rule | Tests |
|---|---|---|---|---|
| `playfieldW` | 241 | Level width in cells: `mazeCols` rooms of `roomW` cells, each behind a one-cell wall (D-9; was 79). | ASM-4, WLD-2 | maze |
| `playfieldH` | 71 | Level height in cells: `mazeRows` rooms of `roomH` cells, each behind a one-cell wall (D-9; was 23). | ASM-4, WLD-2 | maze |
| `playfieldX` | 0 | Screen column of the view's left edge (D-5). | ASM-4 | maze |
| `playfieldY` | 1 | Screen row of the view's top edge; row 0 is the HUD (D-5). | ASM-4 | maze, view |
| `tickHz` | 30 | Fixed simulation ticks per second (D-5). | TIM-1 | architecture |
| `playerMoveEvery` | 3 | Ticks between player steps that change y, including diagonals (D-12). The original interval was three ticks (D-5). | MOV-4 | movement |
| `playerMoveEveryAcross` | 2 | Ticks between east or west steps. A step that changes y, including a diagonal, uses `playerMoveEvery`. The view glides for the duration of the step that moved it (D-12). | MOV-4, SCL-1 | movement, scroll, scroll-page |
| `playerStartX` | 125 | Start cell column: inside the room at the middle of the level (D-9; was 39). | LVL-1 | maze, movement |
| `playerStartY` | 37 | Start cell row (D-9; was 11). | LVL-1 | maze, movement |
| `initialFacing` | 2 | Facing at game start: index into the eight directions, clockwise from north (0 N, 1 NE, 2 E, 3 SE, 4 S, 5 SW, 6 W, 7 NW); 2 is east (D-5). | CTL-4, MOV-3 | movement |
| `mazeCols` | 24 | Rooms across the level (D-9). | WLD-2 | maze |
| `mazeRows` | 14 | Rooms down the level (D-9). | WLD-2 | maze |
| `roomW` | 9 | Free cells across one room (D-9). | WLD-1, WLD-2 | maze |
| `roomH` | 4 | Free rows down one room (D-9). | WLD-1, WLD-2 | maze |
| `mazeBraidPercent` | 50 | Percent chance that a dead-end room gets one more open side (D-5; the lattice is now of rooms). | LVL-5 | maze |
| `mazeOpenPercent` | 10 | Percent chance that an inner wall side still standing after the maze is carved is removed (D-9). | WLD-2 | maze |
| `mazeRoomCount` | 8 | Halls made after the maze: blocks of rooms with every wall between them removed (D-9; was 6 rooms measured in cells). | LVL-5, WLD-2 | maze |
| `mazeRoomMinSize` | 2 | Smallest hall width and height, in rooms (D-9; was 3 cells). | LVL-5 | maze |
| `mazeRoomMaxSize` | 3 | Largest hall width and height, in rooms (D-9; was 5 cells). | LVL-5 | maze |
| `shotCap` | 3 | Most shots in flight at once; a fire at the cap is refused (D-6). | SHT-6 | shooting |
| `shotSpeed` | 1 | Cells per tick for shots in the six directions that change y (D-12). The original speed was one cell per tick (D-6). | SHT-1, SHT-3, TIM-4 | shooting |
| `shotSpeedAcross` | 2 | Cells per tick for east and west shots, with hits checked on each cell. `shotSpeed` applies to the other six directions (D-12). | SHT-1, SHT-3, TIM-4 | shooting, collision |
| `hiveCount` | 4 | Hives of level 1 on NORMAL (D-9; was 3). | SPN-1 | spawning, levels |
| `hiveHits` | 3 | Hit points of a new hive on NORMAL: three hits destroy it, and a full volley of `shotCap` shots does (D-7). | SHT-8 | spawning, collision |
| `hiveMinStartDist` | 45 | Least Chebyshev distance in cells from the level start to a hive (D-9; was 20). | SPN-1 | spawning |
| `hiveMinSpacing` | 24 | Least Chebyshev distance in cells between two hives (D-9; was 8). | SPN-1 | spawning |
| `spawnEvery` | 120 | Base ticks between spawn attempts of one hive on level 1, NORMAL: 4.0 s at 30 Hz, before jitter (D-12; was 90). | SPN-2 | spawning |
| `spawnJitter` | 60 | Extra ticks, drawn from the seeded RNG from 0 to this value, added to each interval (D-7). | SPN-2 | spawning |
| `hunterCap` | 16 | Most live hunters at once across all hives on level 1, NORMAL (D-9; was 12). | SPN-4 | spawning |
| `hunterMoveEvery` | 7 | Base hunter interval in ticks on level 1, NORMAL (D-12; was 6). | PTH-4, TIM-4 | pathing |
| `hunterWanderPercent` | 10 | Percent chance per step of a hunting hunter that it takes a random legal step instead of the chase step (D-7). | PTH-2 | pathing |
| `startLives` | 5 | Lives of a new game on NORMAL; one is lost per hunter contact and none is ever added (D-8). | LIV-1, LIV-2, LIV-5 | lives |
| `scoreHunter` | 10 | Points for each ordinary hunter a shot destroys, on NORMAL; a shooter scores `scoreShooter` instead (D-8). | SCR-2 | scoring |
| `scoreShooter` | 25 | Points for each shooter a shot destroys, on NORMAL, scaled by the skill and rounded down for each shooter: 12 on EASY, 25 on NORMAL, 50 on HARD (D-12). | SCR-2 | scoring |
| `shooterRange` | 20 | Most cells between a shooter and the player on one of the eight lines for it to fire; every step between them must pass the step rule with walls and hives solid (D-12). | SHT-1 | shooters |
| `shooterCooldown` | 90 | Ticks after a shooter fires before it can fire again: 3.0 s at 30 Hz. It counts down in the firing tick too, so the next shot is possible exactly 90 ticks later (D-12). | D-12 item 9 | shooters |
| `boltPer` | 12 | Ticks over which a projectile's speed is counted: `boltDown` and `boltAcross` of the skill are cells per this many ticks, carried tick to tick, one cell at a time (D-12). | SHT-1 | shooters |
| `powerUpTicks` | 600 | Ticks a dropped power-up can be taken after the kill tick, or 20 s at 30 Hz (D-12). | D-12 item 12 | powerup |
| `powerUpFlashTicks` | 90 | Final ticks of a drop. Its colour alternates between white and dark grey every three ticks (D-12). | D-12 item 12 | screen |
| `gunTicks` | 450 | Duration of the wave gun, including the pickup tick, or 15 s at 30 Hz (D-12). | D-12 item 13 | powerup, view |
| `scoreHive` | 100 | Points for each hive a shot destroys, on NORMAL; a hit that does not destroy it scores nothing (D-8). | SCR-3 | scoring |
| `scoreLevel` | 250 | Points for clearing a level, times the level number, on NORMAL (D-9). | SCO-4 | scoring, levels |
| `respawnClearRadius` | 12 | Chebyshev radius around the level start in which hunters are removed when the player respawns (D-9; was 6). | LIV-3 | lives |
| `hiveCountEvery` | 2 | Levels per extra hive in `difficulty(level)` (D-8). | LVL-3 | levels |
| `hiveCountMax` | 8 | Most hives a level is given on NORMAL (D-9; was 6). | LVL-3 | levels |
| `spawnEveryStep` | 8 | Ticks taken off `spawnEvery` for each level after the first (D-9; was 10). | LVL-3 | levels |
| `spawnEveryMin` | 45 | Shortest `spawnEvery` any level reaches on NORMAL: 1.5 s at 30 Hz (D-9; was 60). | LVL-3 | levels |
| `hunterCapStep` | 1 | Hunters added to the base cap for each level after the first. HARD adds one more per level (D-12; was 2). | LVL-3 | levels |
| `hunterCapMax` | 30 | Largest `hunterCap` any level reaches on NORMAL (D-9; was 18). | LVL-3 | levels |
| `hunterMoveEveryLevels` | 3 | Levels per tick taken off `hunterMoveEvery` (D-8). | LVL-3 | levels |
| `hunterMoveEveryMin` | 5 | Shortest base hunter interval in ticks on NORMAL (D-12; was 4). | LVL-3, TIM-4 | levels |
| `noticeDist` | 24 | A calm hunter starts to hunt when its path to the player is this many steps or shorter, on NORMAL (D-9). | FCE-2 | moods |
| `loseDist` | 40 | A hunting hunter turns calm when its path to the player is longer than this many steps, on NORMAL (D-9). | FCE-2 | moods |
| `calmRestPercent` | 10 | Percent chance per beat that a calm hunter stands still (D-9). | FCE-2 | moods |
| `calmTurnPercent` | 5 | Percent chance per beat that a calm hunter picks a new heading although its own is free (D-9). | FCE-2 | moods |
| `scareRadius` | 8 | Chebyshev radius around a destroyed hunter in which the other hunters are scared (D-9). | FCE-2 | moods |
| `scareBeats` | 8 | Fleeing acts of the scared hunter before it returns to hunting (D-12). The original count was eight (D-9). | FCE-2 | moods |
| `gloatTicks` | 45 | Ticks the hunters grin after the player loses a life: 1.5 s at 30 Hz (D-9). | FCE-2 | moods, view |
| `bannerTicks` | 60 | Ticks a new level shows its banner: 2.0 s at 30 Hz (D-9). | WLD-4 | view |
| `scoreSlots` | 10 | Entries the leaderboard holds (D-9). | SCO-3 | menus, store |
| `nameLength` | 3 | Initials of a leaderboard entry (D-9). | SCO-3 | menus, store |

Other first values for v0.3.0

| Value | Rule | Decision |
|---|---|---|
| Hunter step across | Two thirds of the step time down, rounded to the nearest tick. Down intervals 9, 8, 7, 6, 5 and 4 give across intervals 6, 5, 5, 4, 3 and 3. | (D-12) |
| Shooter step | Twice the ordinary hunter's interval for the same skill and direction. The same multiplier applies to the down interval after an act without a step. | (D-12) |
| Shooter share by level | Add one quarter of the initial share per level and round down. Cap the share at twice its initial value. | (D-12) |
| Wave width and cap | Up to three parallel lanes, one centre and two sides. A live wave uses one slot of the existing three-shot cap. It can destroy three side-by-side hunters and take one hit point from an individual hive. | (D-12) |
| Drop flash period | White for three ticks, then dark grey for three ticks, repeated for the last 90 ticks. | (D-12) |
| Gun HUD field | Four cells after HIVES, with the drop glyph, a space and seconds rounded up at 30 ticks per second. It ranks just before HIVES when space is limited. | (D-12) |
| HUNTER FIRES sound | Priority 3. Frequency and duration in Hz and ms are `[[220,20],[330,20],[494,20],[740,30]]`. | (D-12) |
| POWER-UP appears sound | Priority 4. Notes are `[[784,30],[1047,30],[1319,45]]`. | (D-12) |
| POWER-UP taken sound | Priority 4. Notes are `[[523,40],[659,40],[784,40],[1047,40],[1319,90]]`. | (D-12) |
| POWER-UP runs out sound | Priority 3. Notes are `[[659,50],[494,50],[330,90]]`. | (D-12) |
| Shooter and projectile glyphs | Shooter faces 0x84 to 0x88 have black foreground and the corresponding ordinary hunter mood as background. Projectile 0x04 is light red on black. | (D-12) |
| Drop and wave glyphs | Drop 0x0f is light cyan on black until the flash. Wave disc 0x07 and ring 0x09 are light cyan on black. The centre shows the disc on even ticks and the ring on odd ticks. The sides use the opposite glyph. | (D-12) |
| Saved switch endings | The eleven legacy switches keep bits 0–2047. Optional STEP part `.1` comes first. The last part is `.x1` for HUNTER FIRES off, `.x2` for POWER-UP off, or `.x3` for both off. Both on preserve the old bytes. | (D-12) |
| Settings rows | The 80 by 25 screen has the thirteen effects on rows 9 through 21. HUNTER FIRES is row 20, POWER-UP is row 21, and BACK is row 22. | (D-12) |

| Skill field | EASY | NORMAL | HARD | Meaning |
|---|---|---|---|---|
| `dropPercent` | 8% | 4% | 2% | Chance that a hunter destroyed by a player shot leaves a power-up on its cell (D-12). |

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

## v0.2.0 rules (D-9)

Added for version 0.2.0. `OWNER (D-9)` rules restate what the owner asked for in the v0.2.0 request and are `ACCEPT`. `ASSUMED` rules are the builder's choice of how to build it; the owner had not reviewed them, so they were `OPEN`. On 2026-12-13 the owner reviewed and accepted all of them, so they are `ACCEPT` (D-13). No rule here is a claim about the reference: it was not consulted beyond the one screenshot the owner linked, and nothing was copied from it.

| ID | Rule | Source | Status | Test group |
|---|---|---|---|---|
| PAU-1 | The game can be paused. | OWNER (D-9) | ACCEPT | menus |
| PAU-2 | `P` or `Esc` pauses a running game and resumes a paused one. A paused game runs no tick. The pause menu offers RESUME, SETTINGS and END GAME. The game also pauses when the window loses focus, and a click on the HUD's `P=PAUSE` works as the key. | ASSUMED | ACCEPT | menus, render, view |
| SND-1 | The game has sound effects in the style of 1982, and each can be switched off on its own. | OWNER (D-9) | ACCEPT | sound |
| SND-2 | Sound is one square-wave voice, as a PC speaker of 1982 had: each effect is a short list of notes played one after another by one oscillator. No sound file is loaded. A sound that matters more cuts off one that matters less, never the other way round. | ASSUMED | ACCEPT | sound |
| SND-3 | There are thirteen switches (D-12) for shot fired, hunter destroyed, hive hit, hive destroyed, hunter spawns, hunter alert, life lost, level clear, game over, high score, menu and pause, HUNTER FIRES and POWER-UP. There is a master switch and a volume from 1 to 5. `M` flips the master switch at any time except while initials are typed. Switching an effect on plays it once. | ASSUMED | ACCEPT | sound, menus |
| DIF-1 | The difficulty can be chosen. | OWNER (D-9) | ACCEPT | menus, moods |
| DIF-2 | There are three skill levels, EASY, NORMAL and HARD, chosen on the title screen or in the settings; the table below gives what each changes. A change made during a game applies from the next game. The skill is recorded with a leaderboard entry. | ASSUMED | ACCEPT | moods, levels |
| SCO-1 | The score is shown on screen during play. | OWNER (D-9) | ACCEPT | screen, view |
| SCO-2 | A leaderboard is shown when a game ends, and it is stored in a cookie. | OWNER (D-9) | ACCEPT | menus, store |
| SCO-3 | The leaderboard holds the ten best games: three initials, score, level reached and skill. A score of 0 never enters; an equal score goes below the ones already there. A game whose score enters asks for initials (letters and digits) before the game-over screen; `Esc` skips the entry. The HUD and the title screen show the best score. The table and the settings are saved for a year as cookies named `mazearcade_scores` and `mazearcade_settings`, and also in local storage under the same names, because a browser may keep no cookie for a page opened from disk; the cookie is read first. Saved text that does not parse is ignored. | ASSUMED | ACCEPT | menus, store |
| SCO-4 | Clearing a level adds `scoreLevel` times the level number. Every score is scaled by the skill: half on EASY, double on HARD. | ASSUMED | ACCEPT | scoring, moods |
| WLD-1 | The maze gives multi-line room to maneuver: its passages are rooms several cells wide and several rows tall, not one-cell corridors. | OWNER (D-9) | ACCEPT | maze |
| WLD-2 | A level is a lattice of `mazeCols` by `mazeRows` rooms, each `roomW` by `roomH` free cells behind one-cell walls. A passage is a whole wall side taken away. The generator carves a depth-first maze over the rooms, opens some dead ends and some further walls, merges blocks of rooms into halls and removes any wall post left standing alone. Walls are drawn as single lines that join their neighbours. | ASSUMED | ACCEPT | maze, view |
| WLD-3 | The screen scrolls. Annotation (D-11): from v0.2.1 the scroll glides in whole device pixels between the positions the view takes at each player step, and SCROLL = STEP restores the v0.2.0 jump; see SCL-1 to SCL-5. | OWNER (D-9) | ACCEPT | view |
| WLD-4 | The view follows the player, who stays in the middle; it stops at the level edges. The HUD stays on row 0. The HUD shows score, best score, lives, level, hives left with arrows that point to the nearest hive (not on HARD), the skill and a pause hint; a narrow view keeps the fields that matter most. A new level shows a banner with its number and hive count for `bannerTicks` ticks. Annotation (D-11): the camera positions this rule gives are unchanged; from v0.2.1 the picture moves between them (SCL-1), while the HUD row, the banner and the player's face stay put (SCL-2). Annotation (D-12) adds the wave gun's remaining seconds after HIVES. While the gun runs, its seconds take priority when space is limited. The hive count and compass disappear at 40 to 43 columns at every level and at 44 columns from level 10 on. HI also disappears at 44 columns from level 100 on. | ASSUMED | ACCEPT | view, screen |
| FCE-1 | The characters have personality: they are faces. | OWNER (D-9) | ACCEPT | view |
| FCE-2 | The player is a solid face; a hunter is an outlined face that shows its mood. A new hunter is calm (green): it strolls on its heading, rests and turns now and then, and blinks. When its path to the player is `noticeDist` steps or shorter it hunts (red, frowning), as hunters did in v0.1.0, until the path is longer than `loseDist`. When a shot destroys a hunter, the hunters within `scareRadius` cells of it are scared (blue) and flee for `scareBeats` beats. After the player loses a life every hunter grins for `gloatTicks` ticks. A hive wears down as it is hit and flashes white just before it spawns. The face drawings are this repository's own. | ASSUMED | ACCEPT | moods, view |
| FNT-1 | The font size can be changed in the settings, to choose how much of the maze is on screen at once. | OWNER (D-9) | ACCEPT | view |
| FNT-2 | The font size is a whole pixel scale from 1 to 8, or AUTO (the largest scale at which 80 by 25 cells fit the window). The playing view is as many whole cells as fit the window at that scale, never fewer than 40 by 12; a scale too large for that is lowered. `+` and `-` change the size during play. The menus always use 80 by 25 cells. | ASSUMED | ACCEPT | view |

Skill levels (`SKILLS` in `src/game.js`; test group `fidelity` checks this table against the code). Deltas are added to the NORMAL value; percentages scale it.

| Skill | Lives | Hive hit points | Hives | Spawn interval % | Hunter cap | Hunter beat (ticks) | Hunter senses % | Score % | Hive compass |
|---|---|---|---|---|---|---|---|---|---|
| EASY | +2 | -1 | -1 | 150 | -4 | +2 | 60 | 50 | yes |
| NORMAL | +0 | +0 | +0 | 100 | +0 | +0 | 100 | 100 | yes |
| HARD | -2 | +1 | +1 | 70 | +4 | -2 | 150 | 200 | no |

HARD's starting hunter down-step interval delta is -2 ticks (D-12; was -1).

| Skill field | EASY | NORMAL | HARD | Meaning |
|---|---|---|---|---|
| `capStepDelta` | 0 | 0 | 1 | Added to the cap's increase per level (D-12). |
| `beatMinDelta` | 2 | 0 | -1 | Added to the minimum hunter interval (D-12). |
| `shooterPercent` | 5 | 10 | 20 | Percent of new hunters that are shooters at level 1; each later level adds a quarter of it, rounded down, up to twice it: EASY 5, 6, 7, 8, 10; NORMAL 10, 12, 15, 17, 20; HARD 20, 25, 30, 35, 40 (D-12). |
| `boltDown` | 4 | 6 | 12 | Projectile speed in cells per `boltPer` ticks for every direction that changes y (D-12). |
| `boltAcross` | 6 | 9 | 18 | Projectile speed in cells per `boltPer` ticks for east and west (D-12). |
| `dropPercent` | 8 | 4 | 2 | Percent chance that a hunter destroyed by a player shot leaves a power-up on its cell (D-12). |

Reading notes for v0.2.0 (D-9; test notes for the rules above, and the list of earlier notes they replace):

- Replaced notes. S6 note "There is no level bonus": there is one now (SCO-4). S6 note on `difficulty(level)`: level 1 is the `RULES` base set, the function takes a skill, and all four numbers are at their limits from level 9 on NORMAL. S6 note on the flow: it has seven modes, `title`, `settings`, `scores`, `playing`, `paused`, `entry` and `gameover`; Enter still does nothing while playing. S6 note on `gameOverScreen`: it also draws the score table. S5 note on spawning: a new hunter is `{ x, y, mood, dir, scared }`. S5 note on pathing: it describes a hunter that hunts; a calm or scared hunter moves as FCE-2 says. The S8 section below describes v0.1.0.
- State: a game state gained `skill`, `events`, `gloat` and `since`; it is still plain data. `events` is replaced every tick by the names of what happened in it (`fire`, `kill`, `hiveHit`, `hiveDown`, `alert`, `lifeLost`, `spawn`, `levelClear`); the flow adds `start`, `pause`, `menu`, `gameOver` and `highScore`. `soundFor(events, settings)` picks the one sound of a step.
- FCE-2: `moveHunters(state, wanderPercent, senses)` takes the two sense distances; a hunter without a `mood` always hunts, as in v0.1.0. Distances are path steps under the player's step rule, so a hunter behind a wall does not notice a player it could not reach quickly. When every hunter has a mood the path search stops at the larger sense distance; a scared hunter beyond it stands still.
- DIF-2: `newGame(seed, skill)`, `difficulty(level, skill)` and `skillRules(skill)`; a missing skill is NORMAL and a bad one throws. The maze of a seed does not depend on the skill.
- SCO-3: `scoreRank`, `addScore`, `encodeScores`, `decodeScores`, `encodeSettings`, `decodeSettings` and `createStore`. The store swallows every failure: a page that cannot save still plays.
- SND-2: `SOUNDS` holds each effect as `[frequency in Hz, length in ms]` notes; `createSpeaker` makes the audio context on the first key press or click, because a page may not sound before the player acts.
- FNT-2, WLD-4: `playView(width, height, pixelRatio, zoom)` gives the view size, `cameraFor` the scroll position and `hudLayout` the HUD fields for a width. The page repaints only the cells that changed (`paintCells`).
- PAU-2: `flowStep` runs no tick on the step that pauses or resumes; `pauseFlow` is what the page calls on blur.
- Keys: `sampleInput` also reports `pause`, `escape`, `mute`, the menu arrows, the zoom keys and typed characters. Every key-down that is not a held direction or fire is a press; presses wait in one list and reach the flow one per tick in the order made, so a late frame loses none and reorders none. A held arrow repeats with the keyboard, without a backlog, and stops repeating when `Enter`, `P` or `Esc` goes down, so an arrow held for the game does not run through the pause menu. The page drops waiting presses when a game ends, so a key meant for the game does not act on the game-over screen.

## v0.2.1 rules (D-11)

Added for version 0.2.1. The owner's confirmed brief (D-11) states SCL-1 to SCL-8, so they are `OWNER (D-11)` and `ACCEPT`; the values the builder chose inside them are first values (see D-11). SCL-9 records readings of the builder, so it is `ASSUMED`; it was `OPEN` until the owner accepted it on 2026-12-13 (D-13). No new `RULES` key was added: the glide length is `playerMoveEvery` times 1000 divided by `tickHz` (100 ms), so the Numeric values table is unchanged.

| ID | Rule | Source | Status | Test group |
|---|---|---|---|---|
| SCL-1 | Glide. While the player walks and the view follows, the maze moves in whole device pixels, in steps smaller than a cell. With frames 1/60 s apart no painted frame moves the maze by more than a quarter cell on either axis, and the movement never reverses during a step. The view reaches the v0.2.0 position for the player's new cell within `playerMoveEvery` ticks and rests exactly there, so a steady walk scrolls at a steady speed. A diagonal step glides on both axes together. First values (D-11): linear in time over exactly `playerMoveEvery` ticks (100 ms), the displacement rounded to the nearest whole device pixel. | OWNER (D-11) | ACCEPT | scroll, glide-frame, scroll-page |
| SCL-2 | What moves and what stays. Walls, hives, hunters and shots move with the maze. The HUD row, the new-level banner, the pause menu and every menu screen never move. While the view follows the player, the player's face stays where v0.2.0 draws it. | OWNER (D-11) | ACCEPT | glide-frame, scroll-page |
| SCL-3 | Snap cases. A view change of more than one cell on an axis between two ticks is shown at once, on both axes (owner decision 3a): a new level, a respawn after a lost life (by event, since the start cell may be one cell from where the player fell), a font size change, a window resize. Where the v0.2.0 view stops at a level edge the view does not move, and the player, hunters and shots step from cell to cell as in v0.2.0. When the game pauses or ends, a glide in progress is finished at once. | OWNER (D-11) | ACCEPT | scroll, scroll-page |
| SCL-4 | At rest the picture is v0.2.0's: whenever no glide is in progress the canvas is identical, pixel for pixel, to the v0.2.0 picture of the same game state, view and font size. `rasterize` of `playingScreen` stays in the code as the reference. | OWNER (D-11) | ACCEPT | glide-frame, scroll-page |
| SCL-5 | Setting. SETTINGS gains one row, SCROLL, after VOLUME, with the values SMOOTH (the default) and STEP. STEP is v0.2.0 scrolling exactly: every painted frame equals the v0.2.0 frame. The value is saved with the other settings: the `v1` text is unchanged for SMOOTH and gets one trailing part `1` for STEP (owner decision 1a), so v0.2.0 settings load with SMOOTH and every other field as saved. | OWNER (D-11) | ACCEPT | menus, store, view, scroll-page |
| SCL-6 | The game does not change. For the same seed, skill and inputs the game state after every tick equals v0.2.0's. In the simulation section the only changes are the new setting's default, its settings row and its menu handling. | OWNER (D-11) | ACCEPT | characterization |
| SCL-7 | The display rules stay: the picture is put on the canvas with `putImageData` only, at a whole pixel scale, with no smoothing; no `drawImage`, text drawing, CSS transform or other CSS effect, no dependency, no network, one classic script that runs from `file://`. | OWNER (D-11) | ACCEPT | static |
| SCL-8 | Cost. At rest with nothing changed a frame paints nothing; a tick at rest paints only the rectangle that changed, as in v0.2.0. The time to prepare a gliding frame is reported, not gated, except that a median of more than 8 ms at font size 2 stops the work. | OWNER (D-11) | ACCEPT | view, scroll-page |
| SCL-9 | Builder readings. The time since a step is counted from the game's tick count plus the time since the last tick began, so it needs no clock of its own. A tracker keyed by the level, the game, the view size in cells and the font scale never glides across a change of key. A camera change that arrives before the last glide ended finishes the old glide at once (the game cannot do this: a step comes every `playerMoveEvery` ticks, as long as a glide). The glide frame is the v0.2.0 screen with the maze layer drawn one cell larger on every side and shifted; the HUD row and every cell where the screen differs from the bare maze layer (the player, the banner) are painted unshifted from the v0.2.0 screen. | ASSUMED | ACCEPT | scroll, glide-frame, scroll-page |

Reading notes for v0.2.1 (D-11):

- SCL-1: `glideOffset(from, to, elapsedMs, scale)` is the pure rule: `from` and `to` are the cameras (`cameraFor`) before and after the step, the result `{ x, y }` is the displacement of the maze from its at-rest place in whole device pixels, and `glideMs()` is its length. The tracker is `createScroll`, `noteScroll` (after each game tick), `finishScroll`, `scrollOffset` and `scrollActive`. A frame later than 1/60 s after the one before moves the maze further: the glide follows the clock, it does not limit the step.
- SCL-2, SCL-4: `glideFrame(cache, game, view, scale, offset, prev)` builds one gliding frame in the cache's own pixel buffer and returns `{ frame, dirty, buffer }`; `worldLayer` is the maze layer. `playingScreen`, `pausedScreen` and `cameraFor` are not changed, and the page draws the v0.2.0 picture after a glide: whole, when the last gliding frame still had an offset; when that frame already had offset 0 on both axes it already is the v0.2.0 picture of this state, the page copies it into its reference frame, and the next tick paints only the changed rectangle, without assigning the canvas size again (owner decision b, D-11 review round).
- SCL-3: the page notes the camera after every tick (`noteScroll`) with the snap flag set when the tick's events include `lifeLost`; it finishes the glide whenever the mode is not `playing`. While the glide is off (not playing, or SCROLL = STEP) the tracker also forgets its key, so a return to SMOOTH starts from the view as it is and a camera one cell from the last SMOOTH view is not taken for a step. The blur handler finishes the glide itself, so a resume before the next tick does not run it again.
- SCL-8: after a glide that ended on a displaced picture the first rest frame is one whole paint of the v0.2.0 picture (the canvas size is assigned once); after one that ended on offset 0 there is no whole paint at all, and `frame.data` is copied from the glide frame (a memory copy of one frame, about 0.2 ms in Node at 1920 by 1080, and only in offset-0 gliding frames, not a canvas paint).
- SCL-5: `defaultSettings().scroll` is 0 (SMOOTH) or 1 (STEP). The setting row flips on left, right or Enter, like SOUND. The page reads `flow.settings.scroll !== 1` as SMOOTH.
- SCL-6: the digests of `test/characterization.test.js` were recorded from a `git archive` export of tag v0.2.0 by running the same file with `KIPES_RECORD=1`; three seeds, each skill, 2,000 flow steps, a digest checkpoint every 250 steps.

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

Added at stage S8 (2026-11-25, documentation only). It describes version 0.1.0 and is kept as written; the test names, values and results in it are those of commit 7a2376b, and "v0.2.0 reconciliation" below lists the rows that v0.2.0 changed. It does not change any rule text, source tag or status above and reopens no owner decision. It records, for each of the 65 rules, whether the build at this point implements it and which tests exercise it. Nothing here claims how the game looks or feels in a browser beyond the owner observation described under DoD 7.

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

## v0.2.0 reconciliation (D-9)

Added on 2026-11-27 with version 0.2.0. It uses the result words of the S8 section. Each entry in the Tests column is `file: phrase` and names tests in `test/<file>.test.js` whose titles contain the phrase.

**Test run.** `node --test` from the repository root: 474 tests, 474 pass, 0 fail (builder run, 2026-11-27, Node 26, on the tree committed as `cf6f754` on branch `feat/v0.2.0`; run again on that commit on 2026-11-28 with the same result). Of the 347 tests of v0.1.0, the ones that asserted a replaced rule or value were rewritten for the new rule; five new test files (`menus`, `moods`, `sound`, `store`, `view`) cover the new features.

**Owner statement (D-10), 2026-11-28.** After this record was written the owner stated that they had played v0.2.0, and asked for the release. The statement names no difficulty level, sound or way of opening the page, so the rows below stand as the builder recorded them on 2026-11-27: where a row says that no person played the build or that the owner has not seen it, read it as true on that date.

### v0.2.0 rules

| ID | Result | Tests | Note |
|---|---|---|---|
| PAU-1, PAU-2 | IMPLEMENTED | menus: D-9 pause; render: D-9: P and Escape, losing window focus; view: click on the HUD | |
| SND-1 | IMPLEMENTED | sound: switched-off effect; menus: every sound effect has its own switch | |
| SND-2 | NOT_CHECKED | sound: D-9 sound, D-9 speaker; static: no sound file calls | Tests show the note tables, the choice of sound and the calls made on a stand-in audio context. No person has heard the sounds: whether they are audible, pleasant or "1982" is unobserved. |
| SND-3 | IMPLEMENTED | menus: D-9 settings, M flips the sound switch | |
| DIF-1, DIF-2 | IMPLEMENTED | moods: D-9 skills; menus: D-9 title; fidelity: skill table | Balance of the three levels is NOT_CHECKED: see the evidence table. |
| SCO-1 | IMPLEMENTED | screen: S7-HUD1; view: D-9 HUD | |
| SCO-2, SCO-3 | IMPLEMENTED | menus: D-9 scores, D-9 entry; store: D-9 store; view: game-over screen, scores screen | Cookie and local storage are exercised with stand-ins in tests; see the evidence table for the browser check. |
| SCO-4 | IMPLEMENTED | scoring: SCR-5 (D-9); levels: S6-LV1; moods: every score is scaled | |
| WLD-1, WLD-2 | IMPLEMENTED | maze: LVL-5, ASM-4; view: D-9 walls | |
| WLD-3, WLD-4 | IMPLEMENTED | view: D-9 camera, D-9 HUD, D-9 banner; screen: S7-HUD1 | |
| FCE-1, FCE-2 | IMPLEMENTED | moods: D-9 moods; view: D-9 faces, D-9 hives | Whether the faces read as personality is the owner's judgement. |
| FNT-1, FNT-2 | IMPLEMENTED | view: D-9 font size, D-9 page; menus: + and - | |

### S8 rows that v0.2.0 changed

| ID | Result now | Tests now | Note |
|---|---|---|---|
| CTL-6 | READING | input: S7-IN4; flow: S6-FL2, S6-FL5; menus: D-9 title | Enter acts on the highlighted title row. |
| CTL-7 | NOT ADOPTED | menus: D-9 pause | Replaced by PAU-1 (D-9). |
| CTL-8 | NOT_CHECKED | input: S7-IN6; render: S7-IN6 | The new mapped keys (`Esc`, `P`, `M`, `+`, `-`) are prevented too. Scrolling in a real browser is still unobserved. |
| MOV-5 | IMPLEMENTED | movement: MOV-5; maze: LVL-1 | The level, not the screen, is the bordered grid. |
| SHT-8 | READING | hives: SHT-8; moods: D-9 skills | 3 hits on NORMAL, 2 on EASY, 4 on HARD. |
| SPN-1, SPN-2, SPN-4 | READING | hives: S5-P2, S5-S1, S5-S3; levels: S6-DF2 | Values of D-9, by level and skill. |
| PTH-1, PTH-2 | READING | pathing: S5-M2, S5-M4; moods: D-9 moods | A hunter hunts once it has noticed the player (FCE-2). |
| PTH-4 | READING | pathing: S5-M1; levels: S6-DF5; moods: hunter beat | One beat per 6 ticks on NORMAL, falling to 4; 8 on EASY and 5 on HARD at level 1. |
| SCR-1 | IMPLEMENTED | scoring: S6-SC1; screen: S7-HUD1; view: D-9 HUD | |
| SCR-4 | READING | scoring: S6-SC4, S6-SC7, SCR-5 (D-9) | The level bonus is now a documented event. |
| SCR-5 | NOT ADOPTED | store: D-9 store | Replaced by SCO-2 (D-9). Storage is touched only in `createStore` (static: sound file calls test). |
| LIV-1 | READING | lives: S6-LF1; moods: D-9 skills | 5 lives on NORMAL, 7 on EASY, 3 on HARD. |
| LIV-3 | IMPLEMENTED | lives: S6-LF4 | Radius 12 (D-9). |
| LIV-4 | IMPLEMENTED | lives: S6-LF8, S6-LF10; flow: S6-GO1; view: game-over screen | |
| LVL-3 | READING | levels: S6-DF2, S6-DF3; moods: D-9 skills | Limits reached at level 9 on NORMAL. |
| TIM-5 | NOT_CHECKED | palette, render, static as at S8; view: D-9 font size | The playing view is no longer 80x25 (D-9). The owner has not yet seen v0.2.0. |
| TIM-6 | NOT ADOPTED | sound: D-9 sound | Replaced by SND-1 (D-9). |
| ASM-1 | IMPLEMENTED | arch: ASM-1; moods: plain data | The state has four more keys. |
| ASM-4 | READING | maze: ASM-4; view: D-9 camera | A 241 by 71 level under a HUD on row 0. |

### Evidence for v0.2.0

| What | Status | Evidence | Remaining limit |
|---|---|---|---|
| Opens from disk with no server, build, network request or dependency. | MET by tests | `test/static.test.js`: one relative classic script, no network call, no module syntax, runs in a bare context. | The builder's browser check served the folder over a local web server, because the builder's browser pane shows a page opened from disk without running its script. A real `file://` launch of v0.2.0 is NOT_CHECKED. |
| Each of the seven requested features works in a browser. | Builder-observed in part | On 2026-11-27 the builder drove the page in a desktop Chromium browser pane. Mid-build, with scripted key events: a scrolling game with line walls and faces in mood colours, the HUD score and compass, a destroyed hive scoring 100, and font sizes 1 to 4. On the final build, with real key presses: the title menu, every kind of settings row (difficulty, font size, sound, volume, two effect switches), a game filling the window at 85 by 32 cells, movement, `P` freezing the tick count and resuming it, END GAME from the pause menu, initials entry, the game-over table, and the same table on the HIGH SCORES screen after a reload. The final check found one defect, fixed before this record: keys typed faster than the page ticked were applied out of order. | No person played it. The score in the final check was set by hand to reach the initials entry; no hive was destroyed in that run. No screenshot is stored in the repository. Other browsers NOT_CHECKED. |
| Sound. | NOT_CHECKED | Tests with a stand-in audio context; in the browser check the sound path ran without error. | Nobody has listened. |
| The leaderboard is stored in a cookie. | MET by tests; builder-observed over HTTP | `test/store.test.js`. In the browser check both the cookie and the local storage entry were written and the table survived a reload. | On a page opened from disk Chrome keeps no cookies, so there the table lives in local storage only: by design (SCO-3), and NOT_CHECKED in a real `file://` launch. |
| Difficulty and feel. | NOT_CHECKED | A scripted bot finished games on NORMAL in one to six minutes and met the hunter cap. | No human playtest of any difficulty. The D-9 values are a first set. |
| Speed. | Builder-observed in part | The whole test suite runs in under fifteen seconds. The page ran 30 ticks per second in the mid-build browser check at the default size. | The builder's browser pane stalls frames at times, so a steady frame rate on the final build is NOT_CHECKED, as are large views (font size 1 on a large display). |

## v0.2.1 reconciliation (D-11)

Added on 2026-11-28 with version 0.2.1. It uses the result words of the S8 section. Each entry in the Tests column is `file: phrase` and names tests in `test/<file>.test.js` whose titles contain the phrase.

**Test run.** `node --test` from the repository root: 548 tests, 548 pass, 0 fail (builder run, 2026-11-28, Node 26, on the tree committed as `6fbe9ae` on branch `feat/v0.2.1-smooth-scroll`, with the version, README and record changes of the commit that holds this text; a record cannot name its own commit). v0.2.0 had 474 tests. No v0.2.0 test was deleted or weakened. Five edits to v0.2.0 test files change six v0.2.0 tests, each by a rule of v0.2.1: in `menus` the constant `SFX_ROW` (4 to 5, because SCROLL is a fifth settings row), which the tests "D-9 settings: one row per setting, one per sound effect and BACK" and "D-9 settings: every sound effect has its own switch" use; in `view` the row count of "D-9 settings screen: the cursor shows on each row" (4 to 5 fixed rows); in `input` the row that Enter lands on in "D-9: menu presses reach the flow one per sample" (after VOLUME it is now SCROLL, no longer the first sound effect, and the first sound effect is asserted untouched); in `store` the keys of the default settings in "D-9 store: default settings are NORMAL" (SCROLL joins them); in `fidelity` the list of decision headings and the title of "FID-2: docs/decisions.md D-5 records the approved values and D-1 to D-11 are all kept" (D-11 is the next entry). New files: `characterization`, `scroll`, `glide-frame`, `scroll-page`, `release`.

**Fix round 1 (review `kipes-S1-R-CODE-r2`, verdict READY_WITH_CHANGES).** F4: the reviewer's test that hives, hunters and shots move with the maze, also on the strip a glide reveals, was added to `glide-frame` (it kills the two entity mutants that passed 540 of 540). R1: after SMOOTH, STEP, SMOOTH the tracker kept a stale camera and a resume glided with no step; R2: a blur pause left the glide to the next tick, so a quick resume ran it again; both fixed in `boot` (the tracker forgets its key while the glide is off; the blur handler finishes the glide) with tests in `scroll-page`. F3: `characterization` now counts game ticks and runs until 2,000 have run (the first digests covered 1,999 and, for one run, 1,994), and has one more run per skill that hits and destroys a hive and clears a level; digests re-recorded from a fresh `git archive` export of v0.2.0, which the same file passes unmodified (13 tests). F5 (owner decision b): when the last gliding frame already had offset 0 on both axes, the next tick paints only the changed rectangle and does not assign the canvas size; a displaced last frame keeps the whole at-rest paint; tested for both cases. The Node cost numbers below were taken again after F5: font size 2 median 0.43 to 0.44 ms.

**Owner observation (DoD item 9): made, in one browser.** On 2026-11-28 the owner opened `index.html` from disk in Firefox at commit `e6e711b3bcafe49aa1683df6de359a5dfb677176`, walked in all eight directions at font sizes AUTO and 1X, in SMOOTH and in STEP, and said: "All looked great." (`docs/decisions.md` D-11). The builder used no browser. Apart from that one observation no person has seen the scrolling in a browser; other browsers, displays and font sizes are NOT_CHECKED.

### v0.2.1 rules

| ID | Result | Tests | Note |
|---|---|---|---|
| SCL-1 | IMPLEMENTED | scroll: SCL-1 glide, SCL-1 tracker; scroll-page: SCL-1 page; glide-frame: SCL-1, SCL-2 glide frame | Shown by tests with a stand-in canvas and an injected 60 Hz clock; the frame-to-frame bound is checked at font sizes 1, 2, 3 and 8 and at every phase inside a frame. How it looks is the owner's observation in D-11 (Firefox only). |
| SCL-2 | IMPLEMENTED | glide-frame: SCL-2 glide frame; scroll-page: SCL-2 page | The HUD row, banner and face cells equal the v0.2.0 picture in every gliding frame tested. |
| SCL-3 | IMPLEMENTED | scroll: SCL-3 snap, SCL-3 tracker; scroll-page: SCL-3 page | One test each for: a jump of more than one cell, a new level, a respawn one cell away, a font size change, a window resize, a level edge, a pause (key and loss of focus) and the end of a game. |
| SCL-4 | IMPLEMENTED | glide-frame: SCL-4 at rest; scroll-page: SCL-4 page | Byte for byte against `rasterize(playingScreen(...))` at font sizes 1, 2, 3, 8 and AUTO, and after every glide, whichever way it ended (scroll-page: SCL-8 page (F5), SCL-4 page (F5)). |
| SCL-5 | IMPLEMENTED | menus: SCL-5 settings; view: SCL-5 settings screen; store: SCL-5 store; scroll-page: SCL-5 page | Saved text: SMOOTH is v0.2.0's text; STEP adds `.1`. A v0.2.0 build reading a STEP value ignores all settings (owner decision 1a). |
| SCL-6 | IMPLEMENTED | characterization: item 6 | Digests recorded from the v0.2.0 export, which the same file also passes unmodified. The reviewer derives them again from its own export. |
| SCL-7 | IMPLEMENTED | static: all | Ban lists not shortened. No `drawImage`, text drawing or CSS was added. |
| SCL-8 | IMPLEMENTED | scroll-page: SCL-8 page; view: while playing, a tick repaints only the rectangle | The v0.2.0 test stays and passes. A glide that ended on offset 0 leaves no whole paint and no canvas size assignment; one that ended displaced ends with one whole paint of the v0.2.0 picture (see the SCL-8 reading note). The timings below are Node only. |
| SCL-9 | IMPLEMENTED | scroll: SCL-1 tracker; glide-frame: SCL-1 glide frame | Builder readings, accepted by the owner (D-13). |
| WLD-3, WLD-4 | IMPLEMENTED | view: D-9 camera, D-9 HUD, D-9 banner; scroll: SCL | Annotated in the v0.2.0 rules table. |

### Evidence for v0.2.1

| What | Status | Evidence | Remaining limit |
|---|---|---|---|
| Cost of a gliding frame (item 8). | Measured in Node on the builder's Mac, not gated | A scratch script (not in the repository) times `glideFrame`, 300 frames at 60 Hz with a tick every second frame, after 50 warm-up frames, three runs on three scenes, at a 1920 by 1080 window with `devicePixelRatio` 1. Font size 1 (240 by 67 cells): median 0.66 to 0.74 ms, worst 2.3 to 2.5 ms; font size 2 (120 by 33 cells): median 0.36 to 0.37 ms, worst 1.2 to 1.4 ms. A tick that moved the camera, which rebuilds the maze layer, took a median of 1.9 to 2.2 ms at size 1 and 1.1 to 1.2 ms at size 2. The v0.2.0 stepped frame (screen plus `paintCells`) took a median of 0.17 to 0.20 ms (worst about 1.8 ms) at size 1 and 0.56 to 0.61 ms (worst 0.9 ms) at size 2. The 8 ms stop did not apply. | The numbers cover the pixels prepared in Node, not `putImageData`, the browser's own copy to the screen or its frame pacing. The scenes are the builder's, with synthetic walls and 40 hunters. NOT_CHECKED in a browser. |
| Frame pacing and look in a real browser. | Owner-observed in one browser | The owner's observation in Firefox, quoted in D-11. The builder used no browser. | One browser only; other browsers NOT_CHECKED. Frame pacing was not measured. |
| A real `file://` launch. | NOT_CHECKED | `test/static.test.js` as before. | Unchanged from v0.2.0. |
| Display with more than one device pixel to a CSS pixel. | MET by test in a stand-in window only | `scroll-page: ... two device pixels to a CSS pixel`. | Not seen on a real display. |
| Other browsers and the saved text of a STEP setting in a real cookie. | NOT_CHECKED | Stand-ins for cookie and local storage. | |
| Review. | Reviewed once; fix round 1 made | `kipes-S1-R-CODE-r2` reviewed `f08bdaf` (READY_WITH_CHANGES: 1 MEDIUM, 4 LOW); fixes are described above. | No second review of the fixes yet. The reviewer is the same vendor as the builder (to be recorded at closure). |

## v0.3.0 rules (D-12)

The v0.3.0 brief and first values are in `docs/decisions.md` D-12. Rows below use the brief's item numbers.

| Items | Rule | Tests |
|---|---|---|
| 1–4 | East and west steps take two ticks, and other steps take three. Across shots move two cells per tick and resolve each cell in turn. Hunters use their own step timers. The glide lasts the duration of the step, and carries projectiles, drops and wave cells with the maze. | movement, shooting, pathing, scroll, scroll-page, glide-frame |
| 5–6 | NORMAL has a level-one spawn interval of 120 ticks before jitter, four hives and a cap of 16. EASY and NORMAL add one hunter to the cap per level, and HARD adds two. Level-one hunter down intervals are 9, 7 and 5 ticks on EASY, NORMAL and HARD. The floors are 7, 5 and 4 ticks. | levels, hives |
| 7–9 | A hive rolls for a shooter only when it spawns a hunter and the shooter share is positive. Shooters have the ordinary moods, their own look, twice the step intervals and a base award of 25. A hunting shooter can fire along a clear line up to 20 cells away, after at least 90 ticks and with no projectile in flight. | hives, levels, moods, pathing, scoring, screen, shooters |
| 10–11 | Projectiles fly one cell at a time, stop at walls and hives, and pass through hunters and drops. They cost a life on contact. Shots and projectiles cancel on the same cell or when meeting head-on between sub-steps. Cancellation precedes target hits on that cell. | shooters, lives, wave |
| 12 | Each shot kill has one drop roll in hunter order after hunter acts and before spawning. A drop appears where the hunter was destroyed, lasts 600 ticks, flashes for the last 90 and is replaced if another drop lands on the same cell. Hunters removed by contact or respawn do not roll. Drops are removed when the level clears. | powerup, screen |
| 13 | A successful step onto a drop picks it up before fire and starts or resets a 450-tick gun timer. The pickup tick counts. Life loss clears the timer without the expiry cue. A new level carries the remaining time. | powerup, view, wave |
| 14 | Each lane follows the ordinary shot speed and may be clipped separately. Side origins must be free. Diagonal lanes need both hive support cells clear and damage a hive on an open destination. Fresh lanes resolve hits from their launch cells. Refused fire leaves existing flight and timers running. Level clear removes the live wave cells immediately. | wave, shooting, scoring, lives |
| 15 | The maze layer draws walls, drops, projectiles, ordinary shots, wave cells, hives and hunters in that order. The face and banner cover the maze in the final picture. A covered or off-screen lane still hits. The passed cell of an across lane is tested during the tick. | wave, glide-frame |
| 16–17 | HUNTER FIRES and POWER-UP have independent switches. The three power-up cues share one switch and one voice. A drop cue outranks its kill cue, and a still-playing life-loss cue can block the next power-up cue. Legacy settings and scores load with both new switches on. | sound, menus, view, store |
| 18 | S3 reproduces S1 with both shares at zero, and S2 with only the drop share at zero. S3 has its own real-share checkpoints. Each of the three original power-up runs reaches a drop, pickup and fresh wave with its pinned input. Seven further runs pin wave lanes spent on a hunter, a hive and a projectile, drop expiry, gun loss with a life, a second pickup and gun carryover into a new level. | characterization |
| 19–20 | The page uses one classic script, opens from disk and uses only whole-pixel bitmap painting through `putImageData`. The release record lists the first values, saved-setting rules and verification results. | static, arch, fidelity, release |

## v0.3.0 reconciliation (D-12)

**Test run.** From the repository root, `node --test` on Node v26.15.0 ran 751 tests, 751 pass, 0 fail. The base of the v0.3.0 run had 548 passing tests. The S3 builder report gives the commit, the per-cut evidence and the existing tests changed by each brief item.

**Recorded state.** S3 re-derived the archived S1 and S2 checkpoints and reproduced their marks with each required zero-share override. The two earlier literals and both earlier input pins are byte-identical. S3 records 25 real-share runs, each with 2,000 playing ticks and eight checkpoints. AL-4 in `docs/accepted-limits.md` records the limits of the legacy shooter reach counters.

**NOT_CHECKED.** Sound heard by a person, the scroll modes in S3, the narrow-view top row with the gun running, other browsers, and frame pacing. The S3 owner playtest from disk (item 21) is recorded in D-12 and covers one browser and three difficulty levels. Two independent reviews covered the S3 code, one by Claude Fable 5.2 and one by GPT-6.2 Sol. Their LOW and MEDIUM findings were closed or decided by the owner. The S2 playtest is recorded separately in D-12.

## v0.4.0 rules (D-14)

Kipes started as a test project for [acoder](https://github.com/ctkolb/acoder/). S1 changes the title and adds two links. The v0.3.0 game rules still apply.

| Item | S1 rule | Tests |
|---|---|---|
| 1 | The page and title screen say Kipes. Internal identifiers and the keys `mazearcade_scores` and `mazearcade_settings` stay unchanged so saves from v0.2.0 through v0.3.0 still load. | links, store, release |
| 2–3 | ABOUT comes last on the title menu. It explains the 1982 inspiration without naming the game and links ACODER to the project above. Enter or Escape returns to the title with ABOUT selected. | menus, view, links, release |
| 4 | [GITHUB.COM/CTKOLB](https://github.com/ctkolb) sits at the bottom right of the title screen. Only a click on a visible link opens its destination in a new tab with `noopener`. | links |
| 10–11 | Keep desktop controls, fixed ticks, seeded simulation and whole-pixel bitmap rendering. The single classic script runs from disk without dependencies, a build step or network requests. | about, characterization, arch, static |
| 12 | Keep the displayed version at 0.3.0 during S1. Record the brief in D-14. | release, fidelity |

### S2 phone controls

| Item | S2 rule | Tests |
|---|---|---|
| 5–6 | Drag from a fixed anchor by at least 12 CSS pixels for eight-way movement. A tap stays inside that radius for at most 250 ms and fires once. A second finger can fire while the first steers. | touch |
| 7–8 | Tap the HUD to pause, then RESUME to continue. Title and pause rows accept taps. SETTINGS only highlights. Tap to leave About, scores and game over. Both links open on a tap. | touch, touch-menus |
| 8 revision 2 | Tap initials to cycle through letters, digits and blank. OK saves a nonempty name. SKIP goes to game over without writing a score or changing saved initials. The next tap returns to the title. | touch-menus |
| 9 | Touch capability without `Chrome/` or `CriOS` triggers a one-time title notice. Dismiss by tap, click or key to play. AL-5 and AL-6 describe the limits. | touch-notice |
| 10–11 | Sample touch alongside keyboard input on the existing tick. Cancel default touch gestures on the canvas. Keep mouse behavior, game rules, glyphs, palette and rendering. | touch-baseline, touch, characterization, static |
| 12 | Display version 0.4.0 and record the addition to D-14 separately. | release, touch-records |

### S3 phone legibility and aiming

Revision 4 replaces revision 3 steering and keeps its layout. Any touch-capable device, including a touchscreen laptop or desktop, gets doubled text outside the maze, a two-row HUD and one fewer visible maze row (AL-6). The owner deliberately extended the tap targets in the same columns to row 10 above the title link and row 8 below ACODER on About. Mouse clicks stay on the drawn row.

| Item | S3 rule | Tests |
|---|---|---|
| 15 | Double the existing bitmap glyphs on touch-capable devices, including the first frame and keyboard mode. Fit menus to 40 by 12 cells. Reserve two ordinary rows for the HUD in both scrolling modes. | phone-layout, touch-device, touch-notice |
| 16 | Hold at least 12 CSS pixels from the fixed starting point to move like a held key. Cardinal directions cover 60° including ties and diagonals cover 30°. Stay in the current direction through 5° beyond its edge. Moving back inside the radius clears steering without restoring tap eligibility. | touch-ladder, touch |
| 17 | Lift before the first eligible movement tick to retain one attempt in the last move direction. A wall spends it. A newer flick replaces it and a held direction takes priority. Lift coordinates never steer. Cancel drops that contact. Blur, resize, mode changes, life loss and level changes clear stale input. | touch-release, touch-timing |
| 15, 17 | Reuse unchanged maze and overlay cells. Update the moving maze separately from the HUD during a glide. | phone-dirty, phone-layout |
| 10–12 | Keep desktop controls, fixed tick, seeded game, glyphs, palette and version. Pin the new brief separately. | touch-baseline, characterization, static, phone-records |

## v0.4.0 reconciliation (D-14)

At `d4a920b`, 757 tests passed under `node --test`. The desktop tests cover the original four menu actions and the pause hint. A stand-in browser checks both URLs, link boundaries and new-tab arguments. The game state digests and static ban lists are unchanged.

**S1 owner playtest.** Passed on desktop Firefox at EASY.

**S2.** At `b1c0bd7`, `node --test` passed all 775 tests. Fake touch events drive the same seeded games as key input. Tests compare game state at fixed ticks, rendered pixels for prompts and buttons, both link calls and saved data before and after SKIP. The version and records follow this run.

**2026-12-18.** Initials entry and game over each ignore touches that begin in the first half second (15 ticks), so repeated fire taps cannot dismiss either screen. The owner will assess small touch targets (F1) during the phone playtest. View sizing remains issue #8.

**2026-12-18.** On iPhone 17 Pro Max, Chrome for iOS over local HTTP, NORMAL, the owner saw no touch response in portrait or landscape. Two tests reproduced an exception with a non-iterable TouchList and passed after switching to indexed access. View sizing (items 2–4) is deferred to issue #8 pending the owner's decision.

**S3, 2026-12-19.** The owner confirmed that touch worked after the indexed-contact fix and that landscape filled the screen. Small text and imprecise aiming prompted revision 3. Fake events and bitmap comparisons cover the new targets and both orientations. In the owner’s landscape playtest of revision 3 on iPhone 17 Pro Max in Chrome for iOS, movement continued after lift and small changes in direction caused unwanted diagonals. Revision 4 restores held steering with a single flick for alignment.

At 30 Hz, input normally waits 0–33.33 ms for the next tick, plus frame scheduling. Each animation frame runs up to five due ticks before drawing. Each tick samples input, applies a waiting menu action when eligible and moves before firing. Shots and actions each drain at most one per tick. A tap also waits for release (up to 250 ms). Horizontal movement takes two ticks per step (66.67 ms), vertical and diagonal three (100 ms). Smooth camera travel lasts the corresponding interval. Fake frames at 66 and 67 ms bracket the first movement after starting at 34 ms. Retaining a short drag avoids repeating a missed gesture. No earlier simulation tick is available under the fixed clock. These figures exclude device and browser latency.

**Revision 4 drawing.** In Node 26 on macOS with a stand-in canvas (440 × 956 CSS pixels, DPR 3), median idle touch tick time fell from 5.477 ms at `fa78cd5` to 0.144 ms at `07d7238`. An unchanged tick rasterized zero cells and made zero canvas puts. A comparison with the earlier renderer matched all 955 scripted frames, including glides, overlays and resizes. The timings exclude browser upload costs and do not measure phone response.

**S3 owner playtest, 2026-12-20.** At `162e111` the owner played in landscape on an iPhone 17 Pro Max using Chrome for iOS over local HTTP. Holding and flicking worked well. The owner reported that the main menu and text at the top were fine. The owner found the maze and characters small and deferred enlarging them to a later release.

**S3 review fixes.** After the first movement attempt, even against a wall, moving inside the 12 CSS pixel radius clears steering without restoring a flick on lift (F1, `touch-flick-edge`). The camera already reserved both HUD rows. A new test checks the last upward glide and the stationary view on the following step (F2, `phone-camera`).

**NOT_CHECKED.** The owner playtest of the revised build on iPhone (item 13) remains open. Chrome on Android and iOS is the review target. Tablets are deferred.

## v0.5.0 rules (D-15)

Stage S1 adds mouse aim and, by brief revision 2 (D-16), W A S D keys, wall sliding and a new aim marker. Stage S2 adds line-of-sight lighting, the mouse in menus and a wider initials rule (D-17, brief revisions 3 and 4). The v0.4.0 game rules and values still apply except for sliding (item 19); lighting changes what is drawn, not what happens. Lines marked "builder reading" say how the builder read the brief; the owner checks them at the playtest.

| Item | Rule | Tests |
|---|---|---|
| 1 | While playing with the desktop layout, the angle on screen from the centre of the player's cell to the pointer picks one of the eight directions, 45 degrees each. A click fires that way, even one shorter than a tick. A held button fires every tick, as a held Space does. Clicks released before a tick fire one a tick, in order, each in the direction it was made; a pause, a lost life or a new level drops those still waiting. Aiming neither moves nor turns the player. Builder reading: the angle is measured in screen pixels, so a pointer anywhere on a line of fire picks that line. Builder reading: a click's direction is taken where the button went down. A resized window moves the canvas, not the pointer. | mouse-aim |
| 2 | Space fires in the direction last moved. Keyboard input carries no aim. Keyboard-only play differs from v0.4.0 by items 18 and 19 only (D-16). Builder reading: with Space and the button both held, the shot goes the Space way. | mouse-aim, characterization |
| 3 | With the pointer on the player's own cell, the last aimed direction is used, or the facing direction if there is none. Builder reading: the last aimed direction lasts for one game, across levels and lost lives. | mouse-aim |
| 4 | A light grey character marks the cell beside the player and points the chosen way (D-16, replacing the dark grey middle dot of D-15): `\|` for north and south, `-` for east and west, `/` for north-east and south-west, `\` for north-west and south-east. It is drawn on empty floor only. It shows after the pointer moves. Pressing a movement key (W A S D included) or Space hides it until the pointer moves again; the repeat of a held key does not. It does not show while paused. While the view glides, it is hidden as long as the moving maze has anything in its cell. | mouse-marker |
| 5 | A press of the primary button anywhere on the playing screen fires, except on P=PAUSE, which only pauses. A press that fired does not also pause where it is released. Links are as in v0.4.0; menu clicks follow item 20. | mouse-aim, links, touch-baseline |
| 6 | Aimed shots keep eight directions, speeds and the three shot slots. The wave gun aims the same way. | mouse-aim |
| 7 | In sight (D-17, replacing D-15 item 7): (a) a floor cell to whose middle the straight line from the middle of the player's cell crosses no wall, at any distance; a line through the exact corner of a wall is blocked, as a diagonal step is; hunters and hives do not block; or (b) any cell at most 3 columns and at most 3 rows from the player, walls or not. A wall is in sight when any of the eight cells beside it is floor in sight, or when it is in the range of (b). Builder reading: floor in sight by (b) counts for the walls beside it too. Builder reading: sight is worked out over the whole level, so a cell in sight beyond the edge of the view is seen. | lighting.test |
| 8 | With lighting on, hunters and their projectiles are drawn in sight only. Walls, hives and drops seen before are dark grey outside sight; what was never seen is blank. A hive shows its damage shade now, without the spawn flash, and goes when destroyed. A drop shows dark grey, without flashing, only if it was itself seen; one that appears out of sight is not drawn, and an expired one goes. The player's shots and waves are always drawn. The HUD, its hive arrows, the player, the marker and the banner are unchanged. A new level or game forgets what was seen; a lost life keeps it. Only cells in sight by the rule count as seen, also while lighting is off. The pause screen and gliding frames are lit the same. Builder reading: a seen wall keeps its usual line piece, also where the wall it joins was never seen. | lighting.test |
| 9 | Sound is unchanged; it may give away a hidden hunter. | sound, lighting.test |
| 10 | SETTINGS has `LIGHTING ON/OFF` on row 8, under SCROLL, ON by default; the `SOUND EFFECTS` heading sits beside the first effect (column 58, cyan) and rows 9 to 22 stay. OFF is saved as a last `.L0` part, so a saved text with lighting on is the earlier text exactly; settings of v0.2.0 to v0.4.0 load with it on. A version before 0.5.0 treats a text ending `.L0` as unrecognised and loads defaults. | lighting.test, menus, store |
| 12 | Touch input is unchanged, and touch play changes only by wall sliding (item 19, D-16). The touch layout has no mouse aim, no lighting and no mouse in menus, and its SETTINGS screen has no LIGHTING row. On the desktop layout only a mouse aims or fires: a finger or a pen never does. | mouse-aim, touch, slide.test, lighting.test, menu-mouse.test |
| 20 | Desktop layout only. A moved pointer over a menu row highlights it, silently, and the highlight stays when the pointer leaves the rows; a still pointer changes nothing. A click does what Enter does on that row, with its sound: title columns 29 to 53, pause inside the box, SETTINGS columns 20 to 55. On a SETTINGS row at its last value (DIFFICULTY, FONT SIZE, VOLUME) a click wraps to the first; keys and Enter stop there as before. On the scores, about and game-over screens a click anywhere goes on; clicks in the first half second of those screens are ignored. No menu click fires, also the one that starts or resumes a game. Links and P=PAUSE work as before. Builder reading: only a mouse works the menus, not a pen. Builder reading: a press that fired during play does not also act on a menu where it is released. Builder reading: the initials screen takes no click. | menu-mouse.test, mouse-aim, touch-baseline |
| 21 | A letter or digit key held when a game ends, by the last life or by END GAME, types nothing into the initials until it is released and pressed again. The key is told by its place on the keyboard, so Shift does not release it. | initials-held.test, wasd.test |
| 18 | `W` `A` `S` `D`, in either case, move and navigate menus as the arrow keys do, repeat included; two held give a diagonal, and a letter held with its arrow counts once, also against the opposite arrow (`W` with `Up` and `Down` cancels), so a step never covers more than one cell. `Q` `E` `Z` `C`, `Home` `PgUp` `End` `PgDn` and the arrow keys still work. Initials entry still types the letters. A held letter or digit at the end of a game types nothing (item 21, which widens the W A S D rule of D-16). The title screen, the desktop settings hint and the README lead with WASD; the touch screens keep their wording. | wasd.test, input |
| 19 | A diagonal step that the rule refuses (MOV-3, or a hive) continues along whichever part is free: up, down, left or right. With both sides free and only the diagonal cell blocked, the player goes sideways. With both sides blocked the player stops, and nothing changes. The facing, so the way Space fires, is the way the player moved, and the step takes the step time and view glide of that direction. A power-up on the cell is taken. Keys and Touch steering and flicks slide alike. Hunters and shots do not slide. | slide.test, movement, pathing, collision |

## v0.5.0 reconciliation (D-15)

**S1, 2026-12-29.** At `311a983`, the last code commit of the stage, 848 tests passed under `node --test`. Stand-in canvases drive pointer, key and click events through the page and compare game state and pixels. The game state digests and static ban lists are unchanged. The version stays 0.4.0 until stage S2.

**S1 review fixes.** Short clicks now keep their own direction, a held pointer aims from where it is after a resize, and the dot no longer covers a gliding wall (review findings F1 to F3). At `8d09390` plus one test change at `f9808ae`, 857 tests passed under `node --test`.

**S1, brief revision 2 (D-16).** Wall sliding, the W A S D keys and the character marker were added after the owner's playtest of `382e222`. At `8a1f05b` 874 tests passed under `node --test`, which runs headless. The game state digests of the plain and hive runs changed because of item 19 alone: with the sliding lines removed, the earlier digests are reproduced; in each changed run a refused diagonal slides before the first checkpoint; the shooter and power-up runs never slide and keep theirs. The static ban lists are unchanged.

**NOT_CHECKED.** No real browser or real mouse was used, so pointer capture, the reporting of held buttons, the feel of sliding and the look of the marker on a screen are unobserved, and this build has not been played. The owner playtest (item 16) remains open. Line-of-sight lighting (items 7 to 10) is stage S2.

**S2, 2026-12-29.** At `0552317`, the last code commit of the stage, 922 tests passed under `node --test`. The records and the version were added in `a5b1730`, before it; only the commit that names `0552317` here followed. Lighting is tested on hand-built mazes and through stand-in canvases, still and gliding; the menus and the initials through stand-in pointer, click and key events. The game state digests and static ban lists are unchanged. In Node, working out what is in sight took about 2 ms on average and 5 ms at worst over 300 positions of five level-one mazes; it runs when the player changes cell.

**S2 review fixes.** A key or a click now acts on the row highlighted or clicked when it was made, and a later pointer move then owns the highlight. The half second in which the scores, about and game-over screens ignore clicks now runs from the frame that first draws the screen to the time of the click, not by simulation ticks (findings F1 and F2 of review `kipes-S2-R-CODE-r9`). At `39f512f`, 927 tests passed under `node --test`. That a real browser gives click events and frames times on one clock was not observed.

**S2, NOT_CHECKED.** No real browser, mouse or phone was used. How the lighting looks and feels, its speed in a browser, the pointer and click behaviour of real browsers and the key codes of a real keyboard are unobserved, and this build has not been played. The owner playtest (item 16), with the phone check, remains open.

## v0.6.0 rules (D-18)

Stage S1 adds the first-play instructions, the reminder and the HOW TO PLAY row of SETTINGS. Stage S2 adds the phone screen, the SETTINGS layout and SOUND EFFECTS screen of amendment 1, and times the end screens' touch wait by the clock. Play, its values and the game state digests are those of v0.5.0. The screen text, layout and colours are those of D-18. Lines marked "builder reading" say how the builder read the brief; the owner checks them at the playtest.

| Item | Rule | Tests |
|---|---|---|
| 1 | The first START GAME of a player who has not seen the instructions shows them. A click, tap or new key press goes on to the reminder, and from the reminder into the game. The screens take nothing from the seeded generator: the game is the one a direct start makes. All capitals, centred as a block on black: titles yellow, the names MOVE, STEP, AIM, FIRE and PAUSE light cyan, other text light grey, the continue line white on blue. The comma is a new glyph of this repository. Builder reading: each line keeps its column of the brief within the block, and an odd spare row or column goes below or to the right. | first-play, first-play-page |
| 2 | Input in the first half second after each of these screens is first drawn is ignored: a key, a click and a tap. A click counts from when the button went down, a tap from when the finger went down. A repeat, or a key already held, is not a new press. A key used on these screens does nothing further until it is released, and presses still waiting when a screen appears are dropped. A key still held when the screens are left, from before START GAME or before SETTINGS, has no effect until it is released and pressed again. A mouse press begun on one of these screens does nothing when it is released on a later screen that is not one of them. Builder reading: any key goes on, M and the function keys included; a key with Ctrl, Meta or Alt is left to the browser. Builder reading: the screens make the menu sound as other menu screens do, and the game starts with its own. | first-play-page |
| 3 | SETTINGS has a `HOW TO PLAY` row (placed by amendment 1, below). It opens the instructions from the main menu and the pause menu. Leaving returns to SETTINGS with that row highlighted, with no reminder, and the game stays as it was. | first-play-settings, menus, menu-mouse, lighting.test, view |
| 4 | "Seen" is set when the player goes past the instructions and saved with the other settings, in the cookie and local storage, as a last `.H1` part; without it the saved text is the v0.5.0 text. Settings of v0.2.0 to v0.5.0 load and those players see the screens once. If a cookie can be read but no longer written, "seen" is also taken from a valid local-storage copy; the other settings still come from the cookie, and the scores are read as before. If nothing can be saved, once per page load. A device with the touch layout gets the touch instructions and no reminder. A version before 0.6.0 treats a text ending `.H1` as unrecognised and loads defaults. Builder reading: going past the instructions opened from SETTINGS counts too. | first-play, first-play-page, first-play-settings, store |
| 5 | Where the page has the touch layout and the main pointer is a finger (`(pointer: coarse)`), every load starts on the phone screen of D-18, on the 40 by 12 grid: title yellow, text light grey, the browser warning yellow, the continue line white on blue. Outside Chrome it carries the browser warning, and the title then does not repeat it. A touchscreen laptop or desktop with a fine main pointer keeps the v0.4.0 title notice. Nothing is saved. Builder reading: in Chrome the warning line is left out and the other lines keep their places. | phone-screen |
| 6 | The screen does not block: a tap (at most a quarter second, less than 12 CSS pixels), a click or a new key press goes on to the title, and the press that left it does nothing else. Input in the first half second after the screen is first drawn is ignored (clarification 1): a key, and a click or tap, which counts from when the button or finger went down. A key used on the screen, also one that did not leave it, does nothing further until it is released, also across a lost focus, and a mouse press begun on it does nothing when released after it. A first visit then shows the touch instructions on the first START GAME. Builder reading: a key repeat does not leave it, and a key with Ctrl, Meta or Alt is left to the browser. | phone-screen |
| 7 | The initials and game-over screens ignore a touch that starts less than half a second after the screen was first drawn, the click guard's rule. Before, the wait counted 15 ticks, and a late frame could run some before the screen showed: a test ended a game on the first tick of a five-tick frame and a tap 400 ms after the screen appeared was taken. | tap-guard, touch-end |
| 8 | README lists the accepted limits up to AL-9, and its sentence about the rename covers saves up to v0.5.0. | release |
| Amendment 1 | Desktop SETTINGS rows, on their lines: `HOW TO PLAY` 4, `DIFFICULTY` 6, `FONT SIZE` 7, `SOUND` 8, `VOLUME` 9, `SOUND EFFECTS` 10 (no value), `SCROLL` 11, `LIGHTING` 12, `BACK` 14. The cursor starts on `HOW TO PLAY`. The `SOUND EFFECTS` screen has the thirteen switches on rows 4 to 16 and `BACK` on row 18. Enter or a click opens it; left and right do nothing on its SETTINGS row. BACK or Esc returns to that row, and a paused game stays paused. The touch screens have the same order with no empty rows and no `LIGHTING`. Saved settings and their text are as before. Builder reading: the touch effects screen keeps the touch list's scrolling and hint line. Builder reading: the Enter that opens SOUND EFFECTS does nothing further until it is released, also across a lost focus, and a mouse press begun on another screen changes nothing on it. | settings-layout, menus, view, menu-mouse, phone-layout |

## v0.6.0 reconciliation (D-18)

**S1, 2026-12-29.** At `7b40391`, the last code commit of the stage, 956 tests passed under `node --test`. Stand-in canvases drive key, click, pointer and touch events through the page and compare modes, saved text and pixels. The game state digests and static ban lists are unchanged. The version stays 0.5.0 until stage S2.

**S1 review fixes.** "Seen" saved in local storage is no longer hidden by an older cookie, a key held when the first-play screens are left no longer fires, moves or mutes, and a mouse press begun on one of them no longer acts on the next screen (findings F1 to F3 of review `kipes-S1-R-CODE-r2`). The README says that a touch-only device needs a keyboard to reopen the instructions (F5). The narrow window (F4) and the downgrade (F6) are accepted limits AL-7 and AL-8. With the fixes, 962 tests passed under `node --test`. That a real browser reports held keys and mouse presses as the stand-ins do was not observed.

**S1 second review fix.** A key that left a first-play screen, or was held when one was left, stays without effect when another key of the same name goes down or up, such as `=` and the number pad `+` (finding F7 of review `kipes-S1-R-CONFIRM_FIX-r4`). Builder reading: keys are told apart by their place on the keyboard. With the fix, 965 tests passed under `node --test`.

**S1, NOT_CHECKED.** No real browser, mouse, keyboard or phone was used, so the look and wording of the screens, the half second as felt, the event times and key repeats of real browsers and the touch behaviour of a phone are unobserved, and this build has not been played. The owner playtest (item 11) remains open. The phone screen, the tap guard and the README's limits (items 5 to 8) are stage S2.

**S2, 2026-12-30.** At `859805c`, the last code commit of the stage, 982 tests passed under `node --test`. Stand-in canvases, a stand-in `matchMedia` and synthetic key, click and touch events with the test's own frame times were used. The phone screen, the new layout and the touch wait each had a failing test committed before the change. The game state digests and static ban lists are unchanged.

**S2 review fixes.** The phone screen now ignores input for its first half second, input used on it no longer reaches the title or a later screen, and the Enter or mouse press that opens SOUND EFFECTS changes no switch (findings F1 to F3 of review `kipes-S2-R-CODE-r8`). Four earlier phone screen tests now wait the half second before their input. At `bbe5b9f` 989 tests passed under `node --test`, on stand-ins only.

**S2, NOT_CHECKED.** No real browser, mouse, keyboard or phone was used, and no phone was emulated in a browser. The look and wording of the screens, what a real phone, tablet or touchscreen laptop reports for `(pointer: coarse)`, and the real event times and tap timing are unobserved, and this build has not been played. The owner playtest (item 11) remains open.
