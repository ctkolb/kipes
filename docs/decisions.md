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

## D-9 — 2026-11-27 — v0.2.0 owner request and first values

The owner asked for version 0.2.0 in one message on 2026-11-27. The request, in the owner's words (the link to a reference screenshot that it contained is left out):

> I want you to work on v0.2.0 of this project. Here's what I want: pause button. sound effects that are appropriate for 1982, but able to be configured so that you can turn off certain ones you don't want. Configurable difficulty. Scoring system which shows on screen as you play, with a leaderboard when you finish a game which is stored in a cookie system. And finally - the big feature: Making it more like [the linked screenshot] with multi-line room for maneuvering, personality with the happy faces and screen-scrolling behavior. The size of the font should be adjustable in the settings so that you can play with how much of the screen should show at once.

**What the owner decided.** Seven features are now in scope: a pause; sound effects in the style of 1982 that can be switched off one by one; a difficulty setting; a score shown during play; a leaderboard shown when a game ends and kept in a cookie; a scrolling maze of rooms several cells wide and several rows tall, with faces that give the characters personality; and a font size setting that changes how much of the maze is on screen.

**What this replaces.** Earlier entries stay as written; where they disagree with this one, this one governs from v0.2.0 on.
- D-1 scope: "sound unless the owner asks" (the owner has asked) and the exclusion of high-score persistence. D-1 definition of done 2: the 80x25 grid now holds for the menus only; the playing view is as many cells as fit the window at the chosen font size.
- D-3: OQ-5 (no pause key and no escape key) and, with it, rule CTL-7; rules SCR-5 (no score table, no persistence) and TIM-6 (no sound).
- D-5: the playfield size, the start cell, the room count and sizes, and the rule "six rooms of odd size, 3x3 or 5x5". The strict no-corner-cutting rule stays.
- D-7 and D-8: the values listed under "First values" below; "no level-clear bonus"; and "the flow is title, playing, game over, title", which gains the settings, scores, paused and entry modes. Everything else in D-6, D-7 and D-8 stays: the shot rules, hive placement and spawning rules, one life per contact, respawn, and the level sequence.

**What stays in force.** Every D-1 constraint: plain JavaScript in one classic script that runs from `file://`, no dependency, build step or network request, no copied code, assets or text, and the reference game's trademarked title appears nowhere in the repository. D-4 (embedded glyphs are not image assets). The faces, wall pieces, sounds, screens and maze generator of v0.2.0 are this repository's own work.

**Builder readings (not yet reviewed by the owner).** The owner named the features; the builder chose how each works. `docs/fidelity.md`, section "v0.2.0 rules (D-9)", lists every such choice as a rule with status OPEN. In short: `P` or `Esc` pauses, with a RESUME, SETTINGS and END GAME menu, and losing window focus pauses; sound is one square-wave voice made by an oscillator, with eleven switches, a master switch and a volume; difficulty is EASY, NORMAL or HARD; the leaderboard holds ten entries of three initials, saved as a cookie and also in local storage because a browser may keep no cookie for a page opened from disk; the world is 24 by 14 rooms and the view follows the player; hunters are calm until they notice the player, hunt, give up at a distance, flee when a hunter near them is destroyed and grin when the player is hit; the font size is a whole pixel scale from 1 to 8, or automatic.

**First values.** These are the builder's first set, played by the builder only in short browser checks and with a scripted bot. They are not owner-approved one by one and are expected to change at playtest.

Changed from D-5, D-7 and D-8: playfieldW=241, playfieldH=71, playerStartX=125, playerStartY=37, mazeRoomCount=8, mazeRoomMinSize=2, mazeRoomMaxSize=3 (rooms are now counted in maze rooms, not cells), hiveCount=4, hiveMinStartDist=45, hiveMinSpacing=24, spawnEvery=90, hunterCap=16, respawnClearRadius=12, hiveCountMax=8, spawnEveryStep=8, spawnEveryMin=45, hunterCapStep=2, hunterCapMax=30.

New: mazeCols=24, mazeRows=14, roomW=9, roomH=4, mazeOpenPercent=10, scoreLevel=250, noticeDist=24, loseDist=40, calmRestPercent=10, calmTurnPercent=5, scareRadius=8, scareBeats=8, gloatTicks=45, bannerTicks=60, scoreSlots=10, nameLength=3.

Skill levels (each a shift of the values above): EASY has 2 more lives, hives with 1 hit point fewer, 1 hive fewer, spawn intervals at 150 percent, a hunter cap 4 lower, a hunter beat 2 ticks slower, hunter senses at 60 percent and scores at 50 percent. HARD has 2 fewer lives, hives with 1 hit point more, 1 hive more, spawn intervals at 70 percent, a hunter cap 4 higher, a hunter beat 1 tick faster, senses at 150 percent, scores at 200 percent and no hive compass. NORMAL changes nothing.

**Not checked.** No person has heard the sounds: the builder verified the sound code with a stand-in audio context only. Balance and feel on each difficulty are unmeasured. See `docs/fidelity.md`, section "v0.2.0 reconciliation", for what was and was not observed.

## D-10 — 2026-11-28 — v0.2.0 owner playtest statement and release

Asked how to finish the v0.2.0 release, and told that the builder's records showed nobody had played the build or heard its sounds, the owner answered: "I played it, release". v0.2.0 is released on that statement.

**What the statement does not say.** It names no difficulty level, does not say whether the sound was heard, and does not say whether the page was opened from disk or in which browser. Those points stay as `docs/fidelity.md` records them. The statement approves no D-9 value one by one, and the rules marked OPEN in `docs/fidelity.md` stay OPEN.

## D-11 — 2026-11-28 — v0.2.1 smooth scrolling: confirmed brief and first values

The owner confirmed this objective brief (revision 1) in chat on 2026-11-28 for version 0.2.1, a release on branch `feat/v0.2.1-smooth-scroll` from `main` at tag v0.2.0 (`69d008f2ebc00ae4f4cda43bc5d83435a829d093`).

**Objective.** The maze scrolls more smoothly on screen. In v0.2.0 the view follows the player by jumping one whole character cell at each player step (8 pixels across or 16 down, times the font size). In v0.2.1 the view glides between those positions in small whole-pixel steps. The game itself does not change.

**Definition of done** (condensed; the full text is the owner's brief):
1. Glide: whole device pixels, steps smaller than a cell; with frames 1/60 second apart no frame moves the maze more than a quarter cell on either axis; no reversal during a step; the v0.2.0 view is reached within one player step time (`playerMoveEvery` ticks) and held; a diagonal step glides on both axes together.
2. Walls, hives, hunters and shots move with the maze; the HUD row, the new-level banner, the pause menu and every menu screen never move; the player's face stays where v0.2.0 draws it.
3. Snap cases, shown at once with no glide: a view change of more than one cell on an axis (a new level, a respawn, a font size change, a window resize); at a level edge the view does not move; pausing or ending the game finishes a glide at once.
4. At rest the canvas is identical, pixel for pixel, to the v0.2.0 picture; `rasterize` of `playingScreen` stays as the reference.
5. SETTINGS gains SCROLL with SMOOTH (default) and STEP; STEP is v0.2.0 scrolling exactly; the value is saved with the other settings; v0.2.0 settings and scores still load, a v0.2.0 settings value loading with SMOOTH.
6. The game does not change: for the same seed, skill and inputs the state after every tick equals v0.2.0's (characterization digests from an export of the tag); in the `// BEGIN SIMULATION` to `// END SIMULATION` section only the new setting and new keys in `RULES` may change.
7. The display rules stay: `putImageData` only, whole pixel scale, no smoothing, no `drawImage`, text drawing, CSS effect, dependency or network; one classic script that runs from `file://`.
8. Cost: a frame at rest with nothing changed paints nothing; a tick at rest paints only the changed rectangle; the builder reports the median and worst time of a gliding frame at 1920 by 1080 and font sizes 1 and 2 next to the v0.2.0 stepped frame; more than 8 ms median at font size 2 means stop and ask.
9. Owner observation: only the owner judges whether the scrolling is smooth in a real browser, by opening `index.html` from disk and walking in all eight directions at font sizes AUTO and 1X, in SMOOTH and in STEP; the record names the browser. No role writes "smooth" or "looks right" without that record.
10. Tests and records: `node --test` passes; no v0.2.0 test is deleted or weakened; `docs/fidelity.md` and `docs/decisions.md` (this entry) and `README.md` are updated; `VERSION` is '0.2.1'.
11. A final hand-off lists the commit to tag and the owner's steps; no role pushes, merges or tags.

**Excluded.** Smooth movement of the player, hunters or shots inside the maze; any change to game rules, speeds, difficulty values, the maze generator, sound, scoring or the leaderboard; a camera that leads, lags or leaves the player off centre; touch controls; any rework of v0.2.0 features; a review of v0.2.0 as a whole.

**Owner decisions on the builder's plan sheet, 2026-11-28** (answers 1a, 2a, 3a, 4a):
- Saved text: the `v1` settings text stays; STEP adds one optional trailing part `1`; SMOOTH is the v0.2.0 text byte for byte, so a v0.2.0 value loads with SMOOTH and a v0.2.0 build that reads a STEP value falls back to its defaults.
- Settings screen: SCROLL is the row after VOLUME; the SOUND EFFECTS heading and its rows move down one line (heading on line 10, effects on lines 11 to 21, BACK on line 22).
- Snaps: if either axis changes by more than one cell the whole view snaps, on both axes; a respawn after a lost life and a new level snap by event, not only by distance.
- Glide: linear, exactly `playerMoveEvery` ticks (100 ms at 30 Hz), rounded to whole pixels.

**First values.** These are the builder's first set and are not tuned: the glide is linear in time over exactly `playerMoveEvery` ticks (100 ms), the offset is rounded to the nearest whole device pixel (so at most `ceil(cell / 6)` pixels a frame at 60 Hz), the maze layer is drawn one cell larger on every side, and SMOOTH is the default. No new `RULES` key was added: the glide length is derived from `playerMoveEvery` and `tickHz`. The owner's own observation in a real browser (item 9) decides whether they feel right.

**What stays in force.** Every D-1 constraint, including the rule that the reference game's trademarked title appears nowhere in the repository, and D-4, D-9 and D-10.

**Owner observation (definition of done item 9), 2026-11-28.** On 2026-11-28 the owner opened `index.html` from disk in Firefox at commit `e6e711b3bcafe49aa1683df6de359a5dfb677176`, walked in all eight directions at font sizes AUTO and 1X, in SMOOTH and in STEP, and said: "All looked great." The owner did not report problems. This is the owner's observation in that one browser; no other browser, display or font size was observed, and the words are the owner's, not a finding of the builder or the reviewer.

**Limits recorded at closure.** Three limits of the evidence for v0.2.1 are recorded in `docs/accepted-limits.md` as AL-1 to AL-3, written at the closing step of the run: the reviewer is the same vendor as the builder; the fixes of fix round 1 were confirmed by re-running the reviewer's reproductions and the suite, not by a second review session; and no page or timing evidence comes from a real browser except the observation above.

## Pending

- None for OG-1; see D-3.
- v0.2.0 (D-9): owner review of the rules marked OPEN in `docs/fidelity.md`. The owner has played v0.2.0 (D-10); whether that covered all three difficulty levels and the sound effects is not recorded.
- v0.2.1 (D-11): the owner's observation (DoD item 9) is recorded in D-11 for Firefox only; other browsers are not observed.
