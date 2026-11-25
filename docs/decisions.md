# Decisions

Dated, numbered record of owner decisions and confirmed briefs. Entries are append-only; a replaced entry stays and gains a supersession note.

## D-1 — 2026-11-24 — Confirmed objective brief, revision 2

Revision 2 supersedes the prior planning brief (revision 1) for repository work. Earlier planning records live outside the repository and are not part of it.

**Objective.** Build a browser implementation of the requested 1982 DOS text-mode maze shooter, with a close visual and gameplay feel, that runs entirely from one local HTML page. Deliverable: code changes.

**Definition of done.**
1. Opening `index.html` from disk (`file://`) starts the game with no server, build step, network request, or external dependency. Evidence: browser check from disk.
2. The screen is an 80x25 text-mode grid in a CP437-style bitmap or monospace font, with a DOS 16-color palette, drawn on canvas or in fixed-width character cells. No smoothing, CSS effects, sprites, or images. Evidence: visual inspection.
3. Gameplay has a maze level; the player shoots in the direction of movement; hives spawn hunting enemies (the "hunters" of this repository); destroying all hives ends the level; the next level is harder; the player has lives and a score. Evidence: headless tests and browser play check.
4. `docs/fidelity.md` documents keyboard controls and game feel, listing rules attributed to the reference and assumptions. Owner review is required before game logic starts.
5. Game logic is separate from rendering and input, runs on a fixed tick, and accepts a seeded RNG so unit tests can run headlessly in Node. Evidence: tests.
6. `node --test` passes and covers movement, shooting, hive spawning, hunter pathing, collision, scoring, lives, and level progression.
7. Browser rendering is shown working. The builder reports how it was checked; no claim of visual correctness without that evidence.

**Scope.** In: game logic, text-mode renderer, input, title screen, game-over screen. Excluded: sound unless the owner asks, network play, framework or bundler, npm dependencies, touch controls, high-score persistence.

**Constraints.** Plain JavaScript; for `file://`, a single classic script or inline module-free code. Do not copy original game code, assets, or text. The reference game's trademarked title must not appear in repository files, product UI, documentation, tests, comments, or commit messages. The builder may fix defects found in review. Ask before changing scope, adding dependencies, or deciding fidelity questions that the reference does not answer.

**Risk and process.** LOW risk. Ranked priorities: (1) local-file launch without dependencies; (2) gameplay and deterministic tests; (3) renderer and fidelity documentation; (4) title/game-over screens and browser evidence. Open-ended: no. Measurement: none. Plan-first: yes. Bundled review: no. Mechanical confirmation: yes. At most two fix rounds per LOW stage.

**Fidelity source choice (Q1=A).** The builder may draft fidelity rules from recollection but must label uncertain claims RECALLED (unverified) or ASSUMED and leave them for owner review at OG-1. Owner-provided knowledge is tagged OWNER.

**Recording note.** This entry is a faithful condensed record of the confirmed brief. The only wording change is the enemy noun, written "hunter" here so repository text cannot match the reference title; the owner is asked to confirm that naming at OG-1 (see `docs/fidelity.md`, open question OQ-1).

## D-2 — 2026-11-24 — Branch and base selection

Work happens on branch `feat/maze-arcade`, created from base commit `b2dea369730d48b640150821123b8eb5bdd435ee` (the initial, empty-tree commit). No commits are made on the default branch.

## D-3 — 2026-11-24 — OG-1 owner review of docs/fidelity.md

The owner replied "sounds good" to the OG-1 recommendations. This is recorded as approval of every recommendation below and acceptance of every draft rule in `docs/fidelity.md`. The review record there now says OG-1 passed.

**Rule acceptance.** Every rule is marked ACCEPT; none is CHANGE or REJECT. Rule text and source tags are unchanged. Two clarifications, confirmed in S1 round r7: (a) SHT-4 (shots bounce, RECALLED) is accepted as a record of the recollection only, with an annotation; the project does not adopt bouncing, because OQ-6 and SHT-5 decide that shots vanish at a wall. (b) Where a rule carries an embedded "open (recommend: X)" clause (MOV-3, SHT-7, SPN-5, COL-4, PTH-5, LIV-3), acceptance adopts the recommended choice X. CTL-3 (separate fire keys, RECALLED) is accepted as a recollection record; CTL-4 states what the project does.

**Open questions.**
- OQ-1: keep "hunter" as the neutral enemy label.
- OQ-2: one fire key; firing direction follows the last movement direction.
- OQ-3: generate levels from the seeded RNG.
- OQ-4: 8-way movement and fire.
- OQ-5: omit pause and escape-to-title keys.
- OQ-6: shots vanish when they hit a wall.
- OQ-7: the owner supplied no numeric values; values stay TBD until the builder proposes initial values at the logic stages, then they are tuned at playtest.
- OQ-8: respawn clears nearby hunters.
- OQ-9: the renderer-only stage S2 may proceed without waiting on OG-1; all game-logic stages stay blocked until this record is committed.

## D-4 — 2026-11-24 — S2 accepted owner decisions

For S2, the browser loads one classic script, src/game.js; local script loading does not count as a network request. The used 8x16 bitmap glyph subset may be embedded as code/data and is not a sprite or image asset. CSS image-rendering: pixelated is allowed for integer scaling. A builder file:// check and screenshot may be used as supplemental evidence; the owner-run screenshot remains the DoD 7 evidence.

## D-5 — 2026-11-24 — S3 simulation initial numeric values

The owner approved the initial numeric values proposed in S3 plan r14, the strict corner rule and the room size rule. These are initial tuning values and may be revisited at playtest.

**Values.** playfieldW=79, playfieldH=23, playfieldX=0, playfieldY=1; tickHz=30; playerMoveEvery=3; playerStartX=39, playerStartY=11; initialFacing=2 (east); mazeBraidPercent=50; mazeRoomCount=6; mazeRoomMinSize=3; mazeRoomMaxSize=5.

**Rules.** Strict no-corner-cutting: a diagonal step needs the destination and both orthogonal cells free. Rooms: six rooms of odd size, 3x3 or 5x5.

**Not yet decided.** Values for later stages remain TBD and are not in the code's `RULES` object yet.

## D-6 — 2026-11-24 — S4 accepted owner decisions

For S4, shotCap is 3 and shotSpeed is 1 cell per tick. A diagonal shot follows the strict no-corner-cutting rule. When multiple shots enter one target in the same sub-step, every shot is spent; a hunter is destroyed once, while a hive takes one point of damage per shot. The simulation permits one shot for each fire=true tick while below the shot cap, with no additional firing cooldown. Hive hit points remain a S5 tuning value. Hives are solid to the player; shots disappear at walls, and walls do not change.

## D-7 — 2026-11-24 — S5 accepted owner decisions

For S5, hiveCount is 3, hiveHits is 3, hiveMinStartDist is 20 cells, hiveMinSpacing is 8 cells, spawnEvery is 120 ticks, spawnJitter is 60 ticks, hunterCap is 12, hunterMoveEvery is 6 ticks, and hunterWanderPercent is 10 percent. Hives are placed explicitly through placeHives; newGame starts with no hives or hunters. Hunter contact removes the touching hunter and increments state.contacts once; S5 records contact, while life loss, respawn, and game over remain for S6. Hunters use eight-way strict-corner movement with no shared cells, in array order on a shared beat. A blocked or capped spawn attempt resets the hive timer. Hive placement enforces the approved start distance and spacing and preserves level connectivity.

## D-8 — 2026-11-24 — S6 accepted owner decisions

For S6, startLives is 5, scoreHunter is 10 and scoreHive is 100, with no level-clear bonus and no extra lives. Each hunter contact costs one life; at zero lives the game ends, and if the last hive is destroyed on the same tick as the lethal contact, game over wins and the points scored that tick are kept. After a life loss the player respawns at the level start cell, facing east, with the move timer reset, and hunters within respawnClearRadius 6 cells (Chebyshev distance) of the start are removed; shots and hives stay. A cleared level starts the next one at once, with a new maze from the running seeded RNG, no life refill, score and contacts carried over, and old hunters and shots dropped. Difficulty by level n, with k = n - 1: hiveCount is 3 plus 1 per hiveCountEvery 2 levels up to hiveCountMax 6; spawnEvery is 120 minus spawnEveryStep 10 per level down to spawnEveryMin 60; hunterCap is 12 plus hunterCapStep 1 per level up to hunterCapMax 18; hunterMoveEvery is 6 minus 1 per hunterMoveEveryLevels 3 levels down to hunterMoveEveryMin 4; hiveHits, spawnJitter and hunterWanderPercent stay at the D-7 values; all four parameters are at their limits from level 7. The flow is title, playing, game over, title; Enter on game over returns to the title and another Enter starts a new game. Playing HUD wiring remains for S7.

## Pending

- None for OG-1; see D-3.
