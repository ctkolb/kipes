# Fidelity record (draft, awaiting owner review OG-1)

Purpose: list the keyboard controls, rules and game feel this project aims to reproduce from the 1982 DOS text-mode maze shooter, and the assumptions needed to test them. No game logic exists yet; none starts until the owner reviews this file (brief DoD 4, gate OG-1).

## How to read this file

- **Source tags**
  - `OWNER`: stated by the owner in the confirmed brief (requirements and exclusions). The owner has supplied no knowledge about the reference's own behavior yet, so no reference rule carries this tag.
  - `RECALLED (unverified)`: the builder's recollection of the reference. No research was done and no copy of the reference was consulted. It may be wrong.
  - `ASSUMED`: a choice made so the rule can be built and tested; no claim about the reference.
- **Status**: `OPEN` means the owner has not reviewed it. At OG-1 the owner sets each rule to `ACCEPT`, `CHANGE` (with the new text) or `REJECT`. A later S1 ticket records the outcome here and in `docs/decisions.md`.
- **Value** columns hold a proposal, not a decision. A value shown as `TBD` is left for the owner or for playtest tuning.
- **Test group** is the planned headless test group (brief DoD 6) or `owner playtest` where Node cannot show it.
- The enemy is called a **hunter** and the enemy spawner a **hive** in this repository (see OQ-1).
- Every tunable constant will later live in one `rules` object and appear in this file (planned test group `fidelity`).

## Controls

| ID | Rule | Source | Status | Test group |
|---|---|---|---|---|
| CTL-1 | Movement uses the numeric-keypad-style eight directions; arrow keys give the four orthogonal directions. | RECALLED (unverified) | OPEN | input |
| CTL-2 | Recommended mapping (letters for laptops): arrow keys = 4-way move; `Home`/`PgUp`/`End`/`PgDn` or `Q`/`E`/`Z`/`C` = diagonals. Holding two arrows also gives a diagonal. | ASSUMED | OPEN | input |
| CTL-3 | The reference fired with separate fire-direction keys, not with the movement keys. | RECALLED (unverified) | OPEN | input |
| CTL-4 | This project follows brief DoD 3 instead: one fire key (`Space`) fires in the player's facing direction, where facing = the last movement direction. See OQ-2. | ASSUMED | OPEN | shooting |
| CTL-5 | A key is "held" while down; input is sampled once per tick, not per OS key-repeat event. | ASSUMED | OPEN | input |
| CTL-6 | `Enter` starts a game from the title screen and restarts from the game-over screen. | ASSUMED | OPEN | flow |
| CTL-7 | No pause key and no escape-to-title key in scope unless the owner adds them. See OQ-5. | ASSUMED | OPEN | flow |
| CTL-8 | The page prevents arrow keys and `Space` from scrolling the browser window while playing. | ASSUMED | OPEN | owner playtest |

## Movement

| ID | Rule | Source | Status | Test group |
|---|---|---|---|---|
| MOV-1 | The player occupies one character cell and moves one cell per move step. | RECALLED (unverified) | OPEN | movement |
| MOV-2 | Walls block movement. A blocked move changes nothing (position, facing, score). | ASSUMED | OPEN | movement |
| MOV-3 | Diagonal moves are allowed (8-way). A diagonal step is blocked if the destination cell is a wall; whether it may cut a corner between two walls is open (recommend: not allowed). | ASSUMED | OPEN | movement |
| MOV-4 | The player moves at most once per tick. Movement rate relative to tick rate: `TBD` (recommend every tick for the player). | ASSUMED | OPEN | movement |
| MOV-5 | The player cannot leave the 80x25 grid; the maze border is solid. | ASSUMED | OPEN | movement |

## Shooting

| ID | Rule | Source | Status | Test group |
|---|---|---|---|---|
| SHT-1 | A shot is a single-cell projectile that travels in a straight line in one of the eight directions. | RECALLED (unverified) | OPEN | shooting |
| SHT-2 | A shot starts in the cell next to the player in the facing direction. If that cell is a wall, the shot is spent immediately. | ASSUMED | OPEN | shooting |
| SHT-3 | Shots keep moving every tick until they hit something. | ASSUMED | OPEN | shooting |
| SHT-4 | A shot that meets a wall bounces rather than disappearing. The reference is recalled as doing this; whether bounces are limited is unknown. | RECALLED (unverified) | OPEN | shooting |
| SHT-5 | Recommendation for SHT-4 if the owner does not confirm: shots are removed on the first wall. Bouncing is added only if the owner accepts the recollection. | ASSUMED | OPEN | shooting |
| SHT-6 | Maximum shots in flight at once: `TBD` (recommend a small cap, such as 2 to 4, to keep tests bounded). | ASSUMED | OPEN | shooting |
| SHT-7 | Player shots can hit hunters and hives. Whether shots can hit the player is open (recommend: no). | ASSUMED | OPEN | collision |
| SHT-8 | A hive takes more than one hit to destroy. Hits needed: `TBD`. | RECALLED (unverified) | OPEN | shooting |

## Spawning (hives)

| ID | Rule | Source | Status | Test group |
|---|---|---|---|---|
| SPN-1 | Each level starts with a number of hives placed on free cells away from the player's start. Count per level: `TBD`. | RECALLED (unverified) | OPEN | spawning |
| SPN-2 | A live hive creates hunters over time, at intervals: `TBD` ticks, possibly with a random component from the seeded RNG. | RECALLED (unverified) | OPEN | spawning |
| SPN-3 | A new hunter appears in a free cell adjacent to its hive. If there is none, no hunter is made that time. | ASSUMED | OPEN | spawning |
| SPN-4 | A cap on live hunters per level: `TBD` (recommend a finite cap so the board cannot fill). | ASSUMED | OPEN | spawning |
| SPN-5 | Destroying a hive stops its spawning at once. Hunters it already made stay. Whether they stay is open (recommend: they stay). | ASSUMED | OPEN | spawning |

## Pathing (hunters)

| ID | Rule | Source | Status | Test group |
|---|---|---|---|---|
| PTH-1 | Hunters move toward the player to attack. | RECALLED (unverified) | OPEN | pathing |
| PTH-2 | Recommended AI: follow a shortest path (breadth-first search over free cells) toward the player, with a small chance per move to step randomly instead. The reference's exact method is unknown. | ASSUMED | OPEN | pathing |
| PTH-3 | Hunters move through free cells only. They cannot pass through walls. | ASSUMED | OPEN | pathing |
| PTH-4 | Hunters move more slowly than a player step, at a rate of `TBD` ticks per move that may rise with level. | RECALLED (unverified) | OPEN | pathing |
| PTH-5 | Whether hunters can share a cell, or hunters can fire at the player: open (recommend: no sharing, no firing). | ASSUMED | OPEN | pathing |
| PTH-6 | Later levels may add a second enemy type in the reference. Not in scope; recommend omitting. | RECALLED (unverified) | OPEN | n/a |

## Collisions

| ID | Rule | Source | Status | Test group |
|---|---|---|---|---|
| COL-1 | A shot that enters a hunter's cell destroys that hunter and is spent. | RECALLED (unverified) | OPEN | collision |
| COL-2 | A shot that enters a hive's cell damages the hive (SHT-8) and is spent. | RECALLED (unverified) | OPEN | collision |
| COL-3 | A hunter that enters the player's cell, or a player that enters a hunter's cell, costs the player one life (LIV-2). | RECALLED (unverified) | OPEN | collision |
| COL-4 | Whether the player can walk into a hive: open (recommend: a hive is solid, like a wall, and contact does no harm). | ASSUMED | OPEN | collision |
| COL-5 | Same-tick order, as proposed: (1) player moves, (2) player fires, (3) shots move, (4) shot hits resolve, (5) hunters move, (6) hunter/player contact resolves, (7) hives spawn. Order decides edge cases such as a hunter and a shot entering a cell together. | ASSUMED | OPEN | collision |
| COL-6 | A shot and a hunter that swap cells in the same tick count as a hit (no tunnelling). | ASSUMED | OPEN | collision |

## Scoring

| ID | Rule | Source | Status | Test group |
|---|---|---|---|---|
| SCR-1 | The score starts at 0 on a new game and is shown on screen. | ASSUMED | OPEN | scoring |
| SCR-2 | Destroying a hunter awards points. Value: `TBD`. | RECALLED (unverified) | OPEN | scoring |
| SCR-3 | Destroying a hive awards points. Value: `TBD` (higher than a hunter). | RECALLED (unverified) | OPEN | scoring |
| SCR-4 | The score changes only for documented events. Wall hits, misses and lost lives award nothing. | ASSUMED | OPEN | scoring |
| SCR-5 | No high-score table and no persistence (brief exclusion). | OWNER (brief exclusion) | OPEN | n/a |

## Lives

| ID | Rule | Source | Status | Test group |
|---|---|---|---|---|
| LIV-1 | The player starts with a fixed number of lives: `TBD` (recommend 3) and the count is shown on screen. | RECALLED (unverified) | OPEN | lives |
| LIV-2 | Lives drop only through COL-3. | ASSUMED | OPEN | lives |
| LIV-3 | After losing a life the player respawns at the level's start cell. Whether nearby hunters are cleared: open (recommend: hunters in a small radius are removed so the player is not killed again at once). | ASSUMED | OPEN | lives |
| LIV-4 | At zero lives the game ends and the game-over screen shows the final score and the level reached. | ASSUMED | OPEN | lives, flow |
| LIV-5 | No extra lives from score in this version (recommend omitting). | ASSUMED | OPEN | lives |

## Level progression

| ID | Rule | Source | Status | Test group |
|---|---|---|---|---|
| LVL-1 | The game has a maze level: a bordered grid of walls and free cells in which all free cells are connected, with the player on a free start cell. | ASSUMED | OPEN | maze |
| LVL-2 | A level ends the tick the last hive is destroyed. | OWNER (brief DoD 3) | OPEN | levels |
| LVL-3 | The next level is harder. Recommended meaning: a `difficulty(level)` function in which every parameter is non-decreasing and at least one strictly increases per level, up to a documented cap. Parameters: hive count, hive spawn interval, hunter speed, hunter cap. | ASSUMED | OPEN | levels |
| LVL-4 | Lives and score carry over between levels. | ASSUMED | OPEN | levels |
| LVL-5 | Levels are generated from the seeded RNG (recommended; matches DoD 5). Alternative: fixed hand-made layouts. See OQ-3. | ASSUMED | OPEN | maze |
| LVL-6 | The reference's level layouts and maze style are not reproduced; the layout is original. | OWNER (brief constraint) | OPEN | n/a |

## Timing and game feel

| ID | Rule | Source | Status | Test group |
|---|---|---|---|---|
| TIM-1 | The simulation uses a fixed tick. Rate `tickHz`: `TBD` (recommend a single constant, tuned at playtest). The simulation uses no wall clock. | ASSUMED | OPEN | architecture |
| TIM-2 | The original ran at a speed bound to the hardware of its time, so there is no authoritative reference tick rate. | RECALLED (unverified) | OPEN | n/a |
| TIM-3 | The display loop accumulates real time and runs whole ticks, with a cap on catch-up ticks per frame so a hidden tab cannot cause a burst. | ASSUMED | OPEN | loop |
| TIM-4 | Feel target: responsive, step-at-a-time grid movement; shots visibly faster than hunters; hunters slower than the player. Only the owner can judge this by playing. | ASSUMED | OPEN | owner playtest |
| TIM-5 | Look: 80x25 text grid, 16-color DOS palette, bitmap glyphs, integer scaling, no smoothing (brief DoD 2). Feel and look are not shown by Node tests. | OWNER (brief DoD 2) | OPEN | owner playtest |
| TIM-6 | No sound (brief exclusion). | OWNER (brief exclusion) | OPEN | n/a |

## Assumptions needed to test the rules

| ID | Assumption | Source | Status | Test group |
|---|---|---|---|---|
| ASM-1 | One `step(state, input)` call is exactly one tick. State is plain data that survives a JSON round trip. | ASSUMED | OPEN | architecture |
| ASM-2 | All randomness comes from an injected, seeded RNG. The same seed and inputs give the same result. | OWNER (brief DoD 5) | OPEN | architecture |
| ASM-3 | Game logic never touches browser globals, `Math.random`, or the clock. | OWNER (brief DoD 5) | OPEN | architecture |
| ASM-4 | The grid is 80 columns by 25 rows; the playfield size within it, and the HUD position, are `TBD` (recommend the top row for score, lives and level). | ASSUMED | OPEN | maze |
| ASM-5 | Glyphs use a CP437-style code set; only the subset the game uses is drawn. | ASSUMED | OPEN | render |

## Open questions for OG-1

Each has a recommendation; none is decided.

- **OQ-1. Enemy naming.** The brief's enemy noun is the same word as the reference's title. This repository uses "hunter" so the title never appears. Confirm "hunter", or give another word. Recommendation: keep "hunter".
- **OQ-2. Fire control (CTL-3, CTL-4).** Separate fire-direction keys (recalled) or one fire key plus facing (brief DoD 3 wording). Recommendation: follow the brief; one fire key, facing = last movement direction.
- **OQ-3. Levels (LVL-5).** Generated from the seed or fixed layouts. Recommendation: generated.
- **OQ-4. Directions (MOV-3, SHT-1).** 8-way or 4-way movement and fire. Recommendation: 8-way.
- **OQ-5. Pause and escape (CTL-7).** Recommendation: omit.
- **OQ-6. Wall behavior of shots (SHT-4, SHT-5).** Bounce or vanish. Recommendation: vanish, unless the owner confirms the bounce.
- **OQ-7. Numbers.** Lives, scores, hive count and hit points, spawn interval, hunter speed, shot cap, `tickHz`. Recommendation: the owner gives values they remember (tagged OWNER); otherwise the builder proposes a first set at the start of the logic stages and tunes them at playtest.
- **OQ-8. Respawn rule (LIV-3).** Recommendation: clear nearby hunters.
- **OQ-9. Early start of the renderer stage.** The first code stage has no game logic and can run while this review happens. Recommendation: allow.

## Review record

OG-1 outcome: not yet recorded. When it is, each rule above is marked `ACCEPT`, `CHANGE` or `REJECT`, and `docs/decisions.md` gets a numbered entry.
