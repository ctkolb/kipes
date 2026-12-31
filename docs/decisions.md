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

## D-12 — 2026-12-11 — v0.3.0 maze arcade: confirmed brief, owner answers and first values

The owner confirmed this objective brief for version 0.3.0 in chat (settled 2026-11-29; plan questions answered 2026-12-11) for a release on branch `feat/v0.3.0-shooters-wave-gun` from `main` at tag v0.2.1. Unlike v0.2.1, this release changes the game. **Every number below is a first value: the owner tunes at playtest, and a changed value is a FIX ticket that also adds a dated line here.** No role writes "feels right", "balanced" or "smooth" without the owner's playtest record (item 21).

**Replaces in part.** D-6 (shot speed: a shot across now moves 2 cells a tick; down is as before); D-9 (the hunter and spawn values of items 5 and 6, and the skill rows); D-11 item 6 ("the game does not change": the game changes in v0.3.0, and the v0.2.0 digests are retired in S1, item 18).

**Owner answers to the plan questions (2026-12-11; the recommended option of each, as the plan sheet states them).**
- Q1 SETTINGS layout (a): one column, no blank rows; row 2 title; rows 3 to 7 DIFFICULTY, FONT SIZE, SOUND, VOLUME, SCROLL; row 8 the heading SOUND EFFECTS; rows 9 to 21 the effects; row 22 BACK; row 24 the key hint. Q2 (a): the two new rows at the end of the effects list, after MENU AND PAUSE.
- Q3 (a): shooter faces as the plan's glyph table at codes 0x84 to 0x88, drawn in the mood colours of an ordinary hunter reversed (black face on a green, red or blue cell). Q4: enemy projectile glyph 0x04, light red on black. Q5: power-up glyph 0x0f, light cyan on black, flashing white and dark grey, 3 ticks each, for its last 90 ticks. Q6: wave front glyphs disc 0x07 and ring 0x09, light cyan, centre and sides in opposite phase each tick; draw order as the plan lists it.
- Q7 (a): the saved format keeps the `xN` ending, so every value v0.2.1 could hold is written as its text, byte for byte. A value with a new switch off is not read by v0.2.1, which then starts on its defaults.
- Q8 (a): item 14's last clause is corrected: one wave can take 1 hit point from a hive and can destroy up to 3 hunters standing side by side (a hive is one cell and the three cells of a front fly on parallel lines). Q9 part 1 (b): a diagonal wave cell whose step cuts a hive's corner is dropped without damage; part 2 (d): an enemy projectile vanishes at a hive's corner too.
- Q10 (a): a shooter scores 25, scaled by the skill and rounded down for each shooter: 12 on EASY, 25 on NORMAL, 50 on HARD.
- Q11 (a): D-12 is written in S1; each changed or new value is marked "(D-12; was N)" or "(D-12)" from its own cut on; S3 writes the rules section, the reconciliation, the README and VERSION.
- Q12 (a): the gun's HUD field is the power-up glyph, a space and the seconds, 4 cells, light cyan, after HIVES.
- S3 HUD review (2026-12-12, first value): the owner chose to keep countdown priority while the gun runs. If the row lacks room for both fields, the hive count and compass disappear at 40 to 43 columns at every level and at 44 columns from level 10 on. At 44 columns from level 100 on, HI also disappears.
- Q13 part 1 (a): a scare lasts 8 of the hunter's own acts; part 2 (a): a shooter's act without a step is followed by its own step time down, twice an ordinary hunter's.
- Q14 part 1 (a): a projectile hit is recorded and nothing else changes in that tick (pickup and fire still happen), the life is lost at the end of the tick; part 2 (a): each projectile or hunter on the player's cell costs a life, never below zero; part 3: yes, a shot fired in the tick cancels a projectile on the next cell before it can move onto the player.
- Q15: (a) crossing diagonals do not cancel; (a) every shot and projectile on one cell is removed; (a) on a cell with a hunter and a projectile the cancel comes first. Q16 (a): a side cell is the shot a player one cell to that side would fire. Q17 part 1 (a): after every tick the wave cells of the maze picture are exactly the live cells, an across wave also hits the cell it passed inside the tick, and nothing is drawn behind a cell; part 2 (d): a wave cell off screen or covered still hits and is not shown. Q18 (a): the sound priorities as the plan's table: power-up appears 4, taken 4, runs out 3, hunter fires 3; the appears cue is played on the drop tick instead of the kill sound when POWER-UP is on.

**The brief (verbatim from the owner; times are in game ticks, 30 a second).**

Objective: Release v0.3.0 of the maze arcade. Unlike v0.2.1, this release changes the game. Five
changes, all settled with the owner on 2026-11-29: (A) walking and scrolling sideways no longer
feel slow next to up and down; (B) NORMAL goes back to about the spawn pressure the game had
before the difficulty setting; (C) hunters are slower on EASY and NORMAL; (D) a share of hunters
are slow "shooters" that fire a projectile; (E) a power-up gives the player a 3-cell-wide wave gun
for a limited time. Every number below is a first value: the owner tunes at playtest.
Brief: COMPLETE
Open-ended: NO
Deliverable: code changes
Definition of done:
Times are in game ticks (30 per second). "Across" means a step that changes x only; "down" means
a step that changes y, including every diagonal step.

A. Movement and scrolling
1. Player step time. A step across takes 2 ticks; a step down takes 3 ticks (as today). Today
   both take 3, so on screen (a cell is 8 pixels wide and 16 tall) sideways movement was half the
   speed of vertical movement; it becomes three quarters. The strict no-corner-cutting rule and
   every other movement rule stay. Evidence: Node tests of step timing in all eight directions.
2. Player shots. A shot travelling across moves 2 cells per tick; a shot travelling down moves 1
   cell per tick (as today). A shot still resolves hits one cell at a time and never skips a
   target or a wall. Evidence: Node tests, including a target one cell and two cells away.
3. Hunter step time. A hunter's step across takes two thirds of its step time down, rounded to
   the nearest tick: 9 gives 6, 8 gives 5, 7 gives 5, 6 gives 4, 5 gives 3, 4 gives 3. How this is
   built (the shared beat today cannot do it) is the builder's plan. Hunter order, the no-shared-
   cell rule and the mood rules stay. Evidence: Node tests of hunter timing per direction.
4. Glide. In SCROLL SMOOTH the view glide lasts exactly the time of the player step that caused
   it (2 ticks across, 3 ticks down), is linear, in whole device pixels, never reverses, and ends
   exactly on the v0.2.0 view position. With frames 1/60 second apart no frame moves the maze more
   than a quarter of a cell down or half a cell across. Every other v0.2.1 rule stays: what moves
   and what stays, the snap cases, the picture at rest equal to `rasterize` of `playingScreen`,
   SCROLL STEP, and the cost rule (a frame at rest with nothing changed paints nothing). Enemy
   projectiles, wave shots and power-ups (items 9 to 17) move with the maze like shots do.
   Evidence: the v0.2.1 glide and page tests, updated only where the step time changed, each
   change named in the builder report.

B. NORMAL spawn pressure
5. `spawnEvery` is 120 ticks (was 90), so a hive on NORMAL at level 1 spawns about every 5
   seconds on average, as in v0.1.0. The hunter cap rises by 1 per level on EASY and NORMAL (was
   2) and by 2 per level on HARD (as today). Unchanged: 4 hives on NORMAL, cap 16 at level 1,
   `spawnEveryStep`, `spawnEveryMin`, `hunterCapMax`, and the skill percentages and deltas of
   v0.2.0 (so level 1 is 180 ticks on EASY and 84 on HARD). Evidence: Node tests of `difficulty`
   for levels 1 to 12 on each skill.

C. Hunter speed by difficulty
6. Hunter step time down at level 1: EASY 9 ticks (was 8), NORMAL 7 (was 6), HARD 5 (unchanged).
   It still falls by 1 per 3 levels, to a floor of EASY 7 (was 6), NORMAL 5 (was 4), HARD 4
   (unchanged). Item 3 gives the step time across. Evidence: the same `difficulty` tests.

D. Shooter hunters
7. Share. When a hive spawns a hunter, one roll decides whether it is a shooter. The share at
   level 1 is EASY 5 percent, NORMAL 10, HARD 20. Each later level adds a quarter of the level-1
   share, rounded down to a whole percent, up to twice the level-1 share:
     EASY 5, 6, 7, 8, 10;  NORMAL 10, 12, 15, 17, 20;  HARD 20, 25, 30, 35, 40  (levels 1 to 5,
   then constant). A share of 0 makes no roll. Evidence: Node tests of the table and of spawning.
8. Movement and look. A shooter's steps take twice the time of an ordinary hunter's of the same
   level and skill, in each direction. It has the same moods (calm, hunting, scared, gloating) and
   the same contact rule. It is drawn with its own face and colour so it can be told apart from an
   ordinary hunter in every mood; the builder proposes the glyphs and colours on the plan sheet.
   Destroying a shooter scores 25 (an ordinary hunter 10), scaled by the skill. It scares nearby
   hunters like any destroyed hunter. Evidence: Node tests; screen tests of the drawn cells.
9. Firing. A shooter fires only while hunting, only when the player is on a straight line from it
   in one of the eight directions, 20 cells away or nearer, with every cell between them free of
   walls and hives (a diagonal line follows the strict corner rule), and only when it has no
   projectile in flight and at least 90 ticks (3 seconds) have passed since its last shot. It
   never fires while calm, scared or gloating. Evidence: Node tests, one per condition.
10. Projectile. It flies straight in the direction fired. Its speed by skill, in cells per 12
   ticks: down EASY 4, NORMAL 6, HARD 12; across EASY 6, NORMAL 9, HARD 18 (the player walks 4
   down and 6 across in 12 ticks, so EASY can be outrun). It moves one cell at a time and skips
   nothing. It vanishes at a wall or a hive and passes through hunters and power-ups. Reaching the
   player's cell costs one life, exactly as a hunter contact does (respawn, gloat, game over at
   zero), and every projectile in flight is removed when the player respawns or a level ends. It
   has its own glyph and colour, different from the player's shot. Evidence: Node tests.
11. Cancelling. When a player shot (or one cell of a wave shot) and an enemy projectile meet, both
   are removed: on the same cell, or when they pass each other between two ticks or two sub-steps.
   It scores nothing. Enemies never have the wave gun. Evidence: Node tests of the same-cell case
   and the passing case, head-on and at each speed.

E. Wave gun power-up
12. Drop. When a player shot destroys a hunter (ordinary or shooter), one roll decides whether a
   power-up is left on that cell: EASY 8 percent, NORMAL 4, HARD 2. A share of 0 makes no roll. It
   lies for 600 ticks (20 seconds), flashes for its last 90 ticks, then goes. Hunters, shots and
   projectiles pass over it; it is not solid. All power-ups are removed when a level ends. It has
   its own glyph and colour. Evidence: Node tests; a screen test of the flash.
13. Pickup. The player takes it by stepping onto its cell. The wave gun then lasts 450 ticks (15
   seconds). Taking another while it runs sets the time back to 450; it does not add up. The gun
   is lost when the player loses a life. It carries over into the next level with its time still
   running. The HUD row shows the whole seconds left while it runs. Evidence: Node and HUD tests.
14. Wave shot. While the gun runs, a fire makes one wave shot: a front 3 cells wide across the
   direction of travel (the centre cell where an ordinary shot would start, and one cell on each
   side; for a diagonal shot the two side cells lie on the other diagonal). It travels at the
   speed of item 2. Each of the 3 cells follows the shot rules on its own: a cell that cannot
   start or continue (wall, hive corner, level edge) is dropped and the others go on; a cell that
   hits a hunter, a hive or an enemy projectile is spent and the others go on, so one wave can
   take up to 3 hit points from a hive. A wave shot counts as one shot against the cap of 3 while
   any of its cells is alive. Evidence: Node tests in open space, along a wall, into a passage
   one cell wide, and diagonally.
15. Wave look. The front is drawn so that it reads as a moving wave (the side cells ripple against
   the centre from tick to tick). The builder proposes the exact pattern and glyphs on the plan
   sheet. The cells drawn are the cells that hit: nothing is drawn where nothing can hit, and
   nothing hits where nothing is drawn. Evidence: a test that compares drawn cells with hit cells
   on every tick of a flight.

F. Sound, settings, records
16. Sound. Two new switches in SETTINGS, each with its own sound in the one-voice 1982 style of
   the others: HUNTER FIRES, and POWER-UP (it covers: appears, taken, runs out). The settings
   screen must still fit 80 by 25 with both; the new layout is a plan-sheet question for me.
   Evidence: tests in test/sound.test.js and test/menus.test.js.
17. Saved data. Settings and scores saved by v0.2.0 and v0.2.1 still load: every saved field as
   saved, and both new switches ON. A value saved by v0.3.0 with every setting as v0.2.1 could
   have it should stay readable by v0.2.1 if that costs nothing; if it cannot, say so in the plan.
   Evidence: tests in test/store.test.js with literal v0.2.0 and v0.2.1 values.
18. Recorded game states. test/characterization.test.js pins the game to v0.2.0 tick for tick;
   that cannot hold any more. Its v0.2.0 digests are retired in stage S1; this is the only test
   removal allowed, and the builder report names it. In their place: digests recorded at the end
   of S1 (at least three seeds, each skill, 2,000 ticks of scripted input). S2 must reproduce the
   S1 digests when the shooter share is 0, and S3 must reproduce the S2 digests when the drop
   share is 0; then S2 and S3 each record their own digests with the real shares. The reviewer
   derives each stage's digests again from its own export.
19. The rules that stay. One classic script, src/game.js, that runs from `file://`; no dependency,
   build step or network request; `putImageData` only, whole pixel scale, no smoothing, no
   `drawImage`, no text drawing, no CSS effect; game logic separate from drawing and input, on a
   fixed tick with the seeded generator. New glyphs are embedded bitmap data as in D-4 and are
   this repository's own work. test/static.test.js passes with its ban lists not shortened.
20. Tests and records. `node --test` passes (548 tests pass at the base). Apart from item 18 no
   test is deleted or weakened; each changed test is named in the builder report with the item
   that changed it. docs/fidelity.md gets a "v0.3.0 rules" section, every new or changed value in
   the Numeric values table, and a "v0.3.0 reconciliation" section with the exact test count and
   a list of what was not checked. docs/decisions.md records this brief as D-12 with every value
   marked as a first value, and says which earlier entries it replaces in part (D-6 shot speed,
   D-9 values, D-11 item 6 "the game does not change"). README.md describes the new rules, the
   two switches and what is on screen. `VERSION` is '0.3.0'.
21. Owner playtest. Only the owner judges feel. At the end of each stage the owner opens
   index.html from disk and plays, and says what they saw; the record names the browser and the
   difficulty levels played. After S1: walking and scrolling in all eight directions in SMOOTH
   and STEP, and the spawn and hunter pace on each difficulty. After S2: shooters and projectiles
   on each difficulty. After S3: the power-up and the wave gun. A value the owner changes at a
   playtest is a FIX ticket for that stage. No role writes "feels right", "balanced" or "smooth"
   without that record.
22. A final hand-off lists the commit to tag, the files changed and the owner's steps: push, pull
   request to main, merge, annotated tag v0.3.0 with the message "Kipes v0.3.0", GitHub release.
   No role pushes, merges or tags.
Stages: S1 is items 1 to 6 and the S1 part of 18. S2 is items 7 to 11, the HUNTER FIRES half of 16
and 17, and the S2 part of 18. S3 is items 12 to 15, the POWER-UP half of 16 and 17, the S3 part
of 18, and items 20 and 22. Items 19 and 21 hold in every stage. Each stage is built, reviewed and
playtested before the next starts.
Scope and exclusions: src/game.js, the tests, README.md and the three files in docs/. Excluded: any
change to the maze generator, the world size, hive placement, lives, the leaderboard, the font
size setting, the pause menu or the title screen; smooth movement of the player, hunters or shots
inside the maze (they still step from cell to cell); a camera that leads, lags or leaves the
player off centre; a fourth difficulty level; any other power-up or weapon; shooters that aim off
the eight directions or lead the player; touch controls; a review of v0.2.x as a whole. If an
item cannot be done without touching an excluded area, STOP and ask.

**S1 owner playtest (2026-12-11).** The owner opened `index.html` from disk and played the S1 build at commit bc1d318 in Firefox 162.0 (aarch64), on EASY, NORMAL and HARD, and said: "all seems good to me." No value was asked to change. The owner did not say which scroll modes or how many of the eight directions were played, nor whether the sound was heard; this record claims none of those. S1 (items 1 to 6 and the S1 part of 18) is closed on this statement and on the review and checks of the stage; the feel of the changes is the owner's judgment as quoted and no role adds to it.

**S2 owner playtest (2026-12-12).** The owner opened `index.html` from disk at commit `d47ab0684cbf200dde5bb9dc3a49f8bac40a798b` in Firefox 162.0 (aarch64) and played the shooters and projectiles on EASY, NORMAL and HARD. The owner said "It's good!", asked for "no changes" and agreed S2 could close.

**S3 owner playtest (2026-12-12).** The owner opened `index.html` from disk at commit `199abcf604cb2b1e666ba57893ce3ac6d2f4a1e5` in Firefox 162.0 (aarch64), played EASY, NORMAL and HARD, got the power-up and used the wave gun. The owner said "the wave gun was good" and "It was all great." No value was changed. The owner did not describe the scroll modes, the sound, the narrow-view top row or the per-case detail, so this record makes no claim about them.

## D-13 — 2026-12-13 — Owner review of the v0.2.0 and v0.2.1 builder rules; Chrome and Safari playtest

**Rules accepted.** The owner reviewed the eleven rules that were `ASSUMED` and `OPEN` in `docs/fidelity.md`: PAU-2, SND-2, SND-3, DIF-2, SCO-3, SCO-4, WLD-2, WLD-4, FCE-2 and FNT-2 (v0.2.0, D-9) and SCL-9 (v0.2.1, D-11). The owner said "All 11 tested." Each is now `ACCEPT`; rule text is unchanged. No rule in `docs/fidelity.md` is `OPEN` any more.

**Browser playtest.** The owner played the v0.3.0 build in Google Chrome 158.0.8127.109 (Official Build, arm64) and Safari 27.2 (22625.2.8.11.9) on macOS, with the version screens shown in chat, and said it "went well" and that there were no timing issues. The statement does not say which difficulty levels, scroll modes or font sizes were played, nor whether the page was opened from disk; this record claims none of those.

**Follow-up.** Testing the rules prompted a scoring change: a multiplier based on how much of the maze is shown. It is filed as a GitHub issue for a future version and changes no rule here.

## D-14 — 2026-12-17 — Kipes v0.4.0 confirmed brief, revision 1

Kipes started as a test project for [acoder](https://github.com/ctkolb/acoder/).

```text
# Kipes v0.4.0 objective brief, revision 1 (confirmed by owner 2026-12-17, 2026-12-17)
Objective: release v0.4.0: rename to Kipes, GitHub link on start screen, phone touch play. Rules unchanged. Deliverable: code changes. Open-ended: no. Tier LOW (max 2 fix rounds).
Settled at intake: title menu = start screen; ABOUT is last title-menu entry; About text (uppercase glyphs): "KIPES IS INSPIRED OUT OF NOSTALGIA FOR A 1982 GAME WITH A SIMILAR NAME. IT STARTED AS A TEST PROJECT FOR ACODER." ACODER is a tappable/clickable link to https://github.com/ctkolb/acoder/ (new tab, noopener). Start-screen link bottom-right: GITHUB.COM/CTKOLB -> https://github.com/ctkolb (new tab, noopener). README/docs link acoder at the same URL. Visible strings and <title> become Kipes; storage keys mazearcade_* and internal identifiers stay (docs say so). Mobile: Chrome Android and iOS reviewed; non-Chrome touch device (no Chrome/ or CriOS token) gets one-time notice "UNTESTED BROWSER - USE CHROME", play allowed. Touch: hold = 8-way move; tap = fire; second finger taps fire; pause by tapping HUD PAUSE area, resume by tapping RESUME; title and pause entries tappable; initials by touch (tap letter to cycle, tap OK); settings stay keyboard-only (#7). No emulation tooling/devDependency; builder unit-tests input layer; owner playtest on Chrome is the evidence.
Stages: S1 = A+B (rename, About, link); S2 = C (touch). D holds in every stage. Definition of done items 1-14 as in project-config.md, with the OPEN points above settled.
Exclusions: #5 #7 #8 #9, tablets, rules/values/maze generator/sound/scoring.
Glyphs, colours, layouts: approved by owner on each plan sheet.
```

**S1 implementation (approved option a).** On a click, `openLink` assembles the destination from the HTTPS scheme, the GitHub host and a fixed path. This keeps literal URLs out of the script as required by `test/static.test.js` without shortening its ban lists. The browser opens the selected page in a new tab with `noopener`. The game makes no network request. `test/links.test.js` checks both complete URLs and the arguments to `win.open`.

### D-14 addition — 2026-12-18 — brief revision 2

```text
BRIEF REVISION 2 (owner, 2026-12-18; an addition to item 8, nothing else changes): a player can SKIP initials entry. By touch only: a `SKIP` button on the initials screen, next to OK, same size and colours as OK (use columns 62-69, same two rows as OK, text SKIP in existing capitals; keep it inside the frame and report the final cells). Skipping does not save the score to the high-score table; play goes on to the game over screen and then the title, as after a non-qualifying score. The keyboard is unchanged (no skip key; desktop stays exactly as in v0.3.0, item 10). Scoring and the table's rules are unchanged.
```

**S1 owner playtest.** Desktop, Firefox, EASY, passed.

**S2 decisions approved 2026-12-18.** Use the first playfield contact as a fixed anchor. Movement begins at 12 CSS pixels and rounds to the nearest of eight directions, ties clockwise. A tap stays below 12 pixels for at most 250 ms and ends on its starting target. A second finger can tap to fire. Lifting stops steering without transferring it. Cancel drops the affected contact. Blur, resize and screen transitions clear pending touch input.

The entire HUD row pauses. Taps choose title and pause rows, with SETTINGS highlighted only. Keep desktop input including the existing Escape behavior. Both links open on touch release. Touch prompts replace keyboard prompts until keyboard input resumes. Initials cycle from blank through A–Z and 0–9 to blank. OK saves nonblank slots in order. SKIP uses the existing exit without saving. Both occupy rows 21–22, OK at columns 52–59 and SKIP at 62–69, in white on blue.

Show the notice once per page load on a touch-capable device without either Chrome token. Consume the dismissing tap, mouse click or key including repeats. See AL-5 and AL-6 for the accepted detection limits.

**2026-12-18.** Initials entry and game over each ignore touches that begin in the first half second (15 ticks), so repeated fire taps cannot dismiss either screen. The owner will assess small touch targets (F1) during the phone playtest. View sizing remains issue #8.

**2026-12-18.** Owner playtest on iPhone 17 Pro Max, Chrome for iOS over local HTTP, NORMAL. Touch did not respond in either orientation. Read changed touches by index so taps work without a TouchList iterator. Phone retest pending. View sizing (items 2–4) is deferred to issue #8 pending the owner's decision.

### D-14 addition — 2026-12-19 — brief revision 3

```text
# Kipes v0.4.0 objective brief, revision 3 (owner, 2026-12-19; an addition to revisions 1 and 2, nothing else changes)

Source: owner iPhone playtest of S2 (iPhone 17 Pro Max, Chrome for iOS, served over local http, difficulty NORMAL) and the owner's answers of 2026-12-19. After the r12 fix touch works and the view fills the screen. Two problems remain and the owner will not release v0.4.0 with them. Stage S3.

15. Phone legibility. On a touch-capable device all text outside the maze (title, menus, About, high scores, initials, pause, game over, HUD) is drawn at 2x glyph size (whole pixel scale, same embedded glyphs doubled). Desktop is unchanged (item 10). Every screen gets a layout that fits about 40 columns; the builder proposes the layouts on the plan sheet and the owner approves them. Tap targets grow with the text (this also settles finding F1). This lifts the issue #8 exclusion for text size only; the rest of #8 (sizing the phone view against desktop) stays excluded. Whole-pixel scale, no smoothing, no drawImage, no text drawing, no CSS effect still hold.
16. Touch aiming. Lining the player up with an enemy by touch must be easy. Owner-chosen approach A (the drag-distance ladder): the player moves one cell for each cell-width the finger drags from its anchor, in discrete steps, then stops; three rows over means dragging three steps, with no lift timing. The builder proposes the exact mapping on the plan sheet (step size in CSS pixels, how diagonals and direction changes work, what a held finger does, how it coexists with tap-to-fire and the second finger) for owner approval. It feeds the same input state as the keyboard; game rules, speeds, the fixed tick and the game state digests do not change; keyboard and mouse stay as in v0.3.0.
17. Control lag. The owner suspects a slight lag in the touch controls. Measure and report where touch input waits (sampling on game ticks, the tick rate, dispatch order) and reduce it where that is possible without changing the fixed tick, the seeded generator or the digests. If it cannot be reduced under those rules, say so with the figures.
Definition of done for S3: items 15, 16, 17 above with recorded evidence; item 12 records (D-14 revision 3 as a separate pinned addition, fidelity.md, README.md touch section); owner iPhone playtest of S3 before the final hand-off (item 13); v0.4.0 is held until it passes.
```

**S3 approval, 2026-12-19.** Revision 3 replaces the S2 hold-to-move gesture and the ordinary-size touch layouts, including the touch button positions in revision 2. Keep the SKIP behavior. On touch-capable devices use 40 by 12 menu cells and a doubled HUD covering two ordinary rows. OK occupies columns 22–29 and SKIP 31–38, both on rows 8–10 in white on blue. The three letter slots use columns 1–6, 8–13 and 15–20 on those rows. No new glyphs or colours. The notice still depends on browser tokens and the touch listener still binds independently of detection.

Use one displayed cell width per step, at least 12 CSS pixels in any direction. Keep the unused distance after each crossing. Reverse travel cancels pending opposite steps in the same drag. A lift preserves completed strides, including those first seen at release. A stationary finger adds no steps. Consume one attempt per eligible tick even against a wall. Keep the S2 tap rules, second finger and end-screen guards.

### D-14 addition — 2026-12-19 — brief revision 4

```text
# Kipes v0.4.0 objective brief, revision 4 (owner, 2026-12-19; supersedes item 16 of revision 3 and changes item 17; nothing else changes)

Source: owner iPhone playtest of S3 at fa78cd5 (iPhone 17 Pro Max, Chrome for iOS, landscape, local http), a screen recording in S3/playtest/ and the owner's words: the drag ladder "kept moving after I lifted my finger", "stop moving if I didn't keep dragging", moved "semi-randomly, even changing directions" from finger wobble as it was released, mostly diagonals, "far too sensitive", worse than the S2 build, which was "controllable... accurate" but awkward. The owner expects: drag a little, hold, and the player keeps moving that way until the finger is released.

16 (replaced). Touch aiming is hold-to-move again, as in S2 (the first playfield contact sets a fixed anchor; the direction is the drag from it; movement repeats each tick while the finger holds; lifting stops it at once; no queue of steps), with these changes:
  a. Flick. A quick drag released before the next movement tick moves exactly one cell in its direction and stops. It never queues more than that one step. This is how the player lines up a shot.
  b. Straighter directions. Cardinal sectors are 60 degrees wide and the four diagonal sectors 30 degrees wide, so a mostly straight drag does not go diagonal. The builder proposes the angles and the dead zone on the sheet for owner approval. A direction change needs a clear move out of the current sector (hysteresis).
  c. No lift jitter. The final touch sample at lift never changes the direction or adds a step. Release stops movement and discards the rest.
  d. The tap-to-fire rules, the second finger, cancel, blur, resize, mode, death and level resets stay as in S2 and as revision 3.
17 (changed). The retention of a completed drag between ticks stays only as the single flick step of 16a; nothing else survives lift.
15 stays (2x phone text), plus: F3 of review r14 is fixed (on touch devices a playing tick must not re-raster and re-put the whole frame when nothing changed; layout and pixels stay identical).
Owner decisions of 2026-12-19: menu drag-to-select is NOT in v0.4.0 (direct taps stay; to be filed as a later issue); review finding F2 (tap tolerance on the blank row beside the two links): keep as is, record it as deliberate; F6: record in AL-6 that any touch-capable device, including a touchscreen laptop or desktop, gets the large text, the two-row HUD and one maze row fewer.
Definition of done for S3 as before, with 16 and 17 as above; v0.4.0 is held until the owner's iPhone playtest of the new movement passes.
```

**S3 owner approval, 2026-12-19.** Revision 4 replaces item 16 and changes item 17 of revision 3. Keep the first playfield contact as the anchor. A move at least 12 CSS pixels away starts steering. Right, down, left and up each cover 30° either side of their axis, including ties. The diagonals fill the 30° gaps. Change direction only beyond the current sector by more than 5°. Returning inside the radius stops movement and clears direction memory. That contact can no longer fire.

A hold repeats like a held key. Lifting before the first eligible movement tick saves one flick in the last direction reported by a move event. An attempt against a wall spends it. After that first attempt, lifting stops the hold immediately. The latest flick replaces any pending flick. An active direction wins over a pending flick at sampling. Lift coordinates can rule out a tap but never steer. Keep the tap timing, second finger, cancellation and reset rules.

The owner deliberately allows taps in the same columns on row 10 above the title link and row 8 below ACODER in About. Mouse clicks use the drawn row only. Keep direct menu taps. Touch capability selects doubled text even on a laptop or desktop (AL-6). Reuse unchanged playing pixels. The owner’s iPhone retest remains open.

### D-14 addition — 2026-12-20 — brief revision 5

```text
# Kipes v0.4.0 objective brief, revision 5 (owner, 2026-12-20; a record of the S3 phone playtest result and one deferral; no other change)

Owner iPhone playtest of S3 at 162e111: iPhone 17 Pro Max, Chrome for iOS, landscape, local http server. Results in the owner's words: movement works well (hold-to-move, flick); the main menu and the text at the top of the screen are fine (item 15, 2x text, is confirmed on this device); the maze and the characters are small. The owner defers making the maze and characters bigger on the phone to a later release (it is view sizing and zoom: issue #8 and #9 territory, excluded from v0.4.0). Menu drag-to-select stays out of this release (revision 4). Item 16 (hold-to-move with flick) and item 17 pass the owner's playtest, pending the review fixes F1 and F2 of S3 review r16.
Definition of done for S3: items 15, 16, 17 as in revisions 3 and 4; the two LOW findings of review r16 fixed or dispositioned; records honest (README: text outside the maze is 2x on touch devices; the maze and characters keep their size, a later version may enlarge them).
```

## D-15 — 2026-12-29 — Kipes v0.5.0 confirmed brief, revision 1

The owner confirmed the brief below on 2026-12-29 and confirmed all the recommended intake answers. It covers both stages: S1, mouse aim (issue #13), and S2, line-of-sight lighting (issue #14).

```text
# Kipes v0.5.0 objective brief, revision 1 (confirmed by the owner 2026-12-29, "Confirm")

2026-12-29. Source: project-config.md (Objective and draft definition of done) and the owner's chat answers of the
same day (intake rounds 1 and 2: every recommendation accepted).

## Objective and deliverable
Release v0.5.0 of Kipes with two desktop additions, mouse aim (issue #13) and line-of-sight lighting (issue #14).
Play on touch devices does not change. Deliverable: code changes. Open-ended: no. Measurement: none.

## Definition of done

### A. Mouse aim (stage S1)
1. While playing with the desktop layout, the angle on screen from the player to the pointer picks one of the eight
   directions. A click fires that way. A held button fires as a held `Space` does. Movement stays on the arrow keys
   and `Q` `E` `Z` `C`. Aiming does not turn the player. Evidence: Node tests of all eight directions, held fire.
2. `Space` fires in the direction last moved. Keyboard-only play is as in v0.4.0. Evidence: the unchanged game state
   digests and tests.
3. With the pointer on the player's own cell, the last aimed direction is used, or the facing direction if there is
   none. Evidence: Node test.
4. Marker: a middle dot in dark grey on the cell next to the player in the chosen direction, drawn only on empty
   floor. It shows after the mouse moves; a movement key or `Space` hides it until the mouse moves again. Evidence:
   Node tests, owner inspection.
5. Any click on the game screen while playing fires, except on `P=PAUSE` or a link, which only do their own job.
   Menu clicks work as in v0.4.0. Evidence: Node tests.
6. Shots keep eight directions, speeds and shot slots. The wave gun aims the same way. Evidence: Node tests.

### B. Line-of-sight lighting (stage S2)
7. In sight: the room the player is in plus straight lines through open doorways, not a radius. Evidence: Node tests,
   reviewer attack.
8. Out of sight, hunters and their projectiles are not drawn. Walls, hives and drops already seen are drawn in dark
   grey. Parts of the maze not yet seen are blank until first seen. A hidden hunter's projectile appears when it
   reaches a visible cell and otherwise behaves as in v0.4.0. Evidence: Node tests, reviewer attack.
9. Sound is unchanged; it may give away a hidden hunter.
10. SETTINGS has a `LIGHTING ON/OFF` row just after `SCROLL`, later rows moved down one, on by default. The choice is
    saved with the other settings; saved settings from v0.2.0 to v0.4.0 still load. Evidence: Node tests.

### C. Balance, touch and records (every stage)
11. Hunter pace, spawn rates and every other v0.3.0 value stay as they are. A value changes only after an owner
    playtest, as a new brief revision.
12. Touch devices: neither feature is active; phone play is as in v0.4.0. A touchscreen laptop follows the layout the
    game picks today: with the desktop layout both features are on and only a mouse aims; a finger never aims.
    Evidence: existing touch tests, new test for finger versus mouse, owner phone check.
13. The v0.3.0 item 19 rules stay: one classic script `src/game.js` that runs from `file://`; no dependency, build
    step or network request; `putImageData` only, whole pixel scale, no smoothing, no `drawImage`, no text drawing,
    no CSS effect; logic separate from drawing and input, on a fixed tick with the seeded generator; new glyphs are
    embedded bitmap data made in this repository. `test/static.test.js` passes with its ban lists not shortened.
    Digests in `test/characterization.test.js` do not change for keyboard-only input.
14. `node --test` passes (819 tests at the base). No test is deleted or weakened; each changed test is named in the
    builder report with the item that changed it.
15. Records: `docs/fidelity.md` gets "v0.5.0 rules" and "v0.5.0 reconciliation"; `docs/decisions.md` records this
    brief as D-15 and clears the stale v0.4.0 line under Pending; `README.md` describes both features; `VERSION` is
    '0.5.0'.
16. Owner playtest: desktop with a mouse in one browser, at least two difficulty levels, lighting on and off, and one
    check on the owner's phone that touch play is unchanged. The record names device, browser and levels.
17. A final hand-off lists the commit to tag, files changed and owner steps: push, pull request to main, merge,
    annotated tag `v0.5.0` ("Kipes v0.5.0"), GitHub release, closing #13 and #14.

## Scope and exclusions
In: `src/game.js`, `index.html`, tests, `README.md`, the three files in `docs/`.
Excluded: #5 shared high scores, #7 touch access to settings and sound off, #8 phone view sizing, #9 zoom score
multiplier, #11 attract mode; any change to touch input, the maze generator, sound, scoring or game values. If an item
cannot be done without touching an excluded area, stop and ask.

## Constraints and autonomy
The reference game's trademarked title appears in no file, UI, test, comment or commit message (D-1). Never push,
publish, tag or install. Fix defects found in review without asking. Ask before changing scope or any number in the
PROJECT block, adding a dependency, or settling a player-visible rule this brief leaves open, including a glyph,
colour or layout not named here. If the SETTINGS screen has no free row for item 10, the builder stops.

## Risk, limits, process
Tier LOW for both stages. Priorities: (1) keyboard-only and touch play unchanged; (2) runs from a local file without
dependencies; (3) lighting hides and shows exactly what items 7 and 8 say; (4) aim direction and click handling;
(5) records.
Stages: S1 is A, then S2 is B; C holds in both. Each is built, reviewed and playtested by the owner before the next
starts. At most two fix rounds per stage. Plan-first yes, bundled review no, mechanical confirmation yes, low
findings fix.

## Branch
`feat/v0.5.0-desktop-aim-light`, from `ae97aa73f30389b06178c95449a1de4f0928b47f` (tag v0.4.0).

## Assumption
Whether sight is worked out on the game tick or when drawing is the builder's choice, within item 13.
```

## D-16 — 2026-12-29 — Kipes v0.5.0 brief revision 2

After playing `382e222`, the owner confirmed the revision below on 2026-12-29 ("yes to all"). It supersedes the parts of D-15 it names: item 4's marker glyph and colour, and items 2, 4, 12 and 13 as replaced or narrowed; it adds items 18 and 19. Through item 18 it also widens item 1's list of movement keys. Everything else in D-15 stays in force. Its last two points are the owner's decisions of 2026-12-29 after the S1 review: the version number and the README lighting text belong to S2, and the mouse choices stay as built.

```text
# Kipes v0.5.0 objective brief, revision 2 (confirmed by the owner 2026-12-29, "yes to all")

Revision 1 (brief-v0.5.0-r1.md) stays in force except as changed here. Source: the owner's S1 playtest of 382e222.
All changes belong to stage S1.

- Item 4, replaced glyph and colour: the marker is a character that points the aimed way: `|` for N and S, `-` for E
  and W, `/` for NE and SW, `\` for NW and SE, in light grey. Placement and show/hide rules are unchanged.
- New item 18, WASD: `W` `A` `S` `D` move and navigate menus, as the arrow keys do; two held give a diagonal (for
  example `W`+`A` is up and left). `Q` `E` `Z` `C` stay as diagonals and the arrow keys keep working. The README and
  the in-game help lead with WASD. Initials entry still types these letters.
- New item 19, wall sliding: a diagonal step that today's rule refuses continues along whichever part is free, up,
  down, left or right. If both sides are free and only the diagonal cell is blocked, the player goes sideways. If both
  sides are blocked, the player stops. `Space` then fires the way the player actually moved. Hunters and shots do not
  change. Sliding applies to touch movement too.
- Item 12, narrowed: touch play does not change except for item 19. Touch input itself is unchanged.
- Items 2 and 13, narrowed: keyboard-only play differs from v0.4.0 by items 18 and 19. A game state digest may change
  only where item 19 changes the path, and each changed digest is explained.
- The version number and the README lighting text belong to S2 (owner, 2026-12-29).
- The mouse choices stay as built (owner, 2026-12-29): Space with the button held fires the Space way; primary button
  only; the last aim lasts the whole game; a press that fired does not pause when dragged to P=PAUSE; a mouse move on
  a menu can prime the marker.
```

## D-17 — 2026-12-29 — Kipes v0.5.0 brief revisions 3 and 4

The owner confirmed revision 3 below on 2026-12-29 ("yes to all"), after the second S1 playtest, and accepted the answers that make up revision 4 the same day ("all others yes", then "a" for the close-range view). Revision 3 supersedes the part of D-15 item 5 that kept menu clicks as in v0.4.0, and adds items 20 and 21. Revision 4 supersedes D-15 item 7 and the placement of item 10's row. Everything else in D-15 and D-16 stays in force. Stage S2 builds all of them.

```text
# Kipes v0.5.0 objective brief, revision 3 (confirmed by the owner 2026-12-29, "yes to all")

Revisions 1 and 2 stay in force except as changed here. Both additions are built in stage S2. Desktop layout only;
touch menus are unchanged.

- New item 20, mouse in menus: pointing at a menu item highlights it and clicking activates it (title, pause,
  SETTINGS). A row with values (SETTINGS rows, the title difficulty row) steps to its next value on a click. On the
  scores, about and game-over screens a click goes on, as Enter does; clicks in the first half second of those screens
  are ignored. A click in a menu never fires a shot, also the click that starts or resumes a game. Links and P=PAUSE
  work as before. Keyboard operation is unchanged.
- Item 5, replaced part: "menu clicks work as in v0.4.0" no longer applies.
- New item 21, held keys and initials: a key held when a game ends, by the last life or by END GAME, types nothing
  into the initials until it is released and pressed again. This covers every letter and digit.
```

```text
# Kipes v0.5.0 objective brief, revision 4 (owner answers of 2026-12-29)

Revisions 1 to 3 stay in force except as changed here. Stage S2. The owner accepted the recommendations of the ten
questions of the plan sheet S2/sheet-kipes-S2-B-BUILD-r7.md, with question 2 extended.

- Item 7, replaced. A cell is in sight when either (a) the straight line from the middle of the player's cell to the
  middle of that cell crosses no wall (a line through the exact corner of a wall is blocked, as a diagonal step is;
  no distance limit; hunters and hives do not block), or (b) it is within 3 cells of the player in every direction
  (at most 3 columns and at most 3 rows away), walls or not. The owner chose (a) of the sheet and added (b).
- Walls (sheet question 3): a wall is in sight when any of the eight cells beside it is floor in sight, or when it is
  in the range of (b).
- What is seen by (b) is seen like anything else: it stays dim afterwards, and hunters there are drawn.
- SETTINGS (question 1, A): LIGHTING on row 8, under SCROLL. The SOUND EFFECTS heading moves beside the first effect
  (column 58, cyan). Rows 9-22 stay.
- The player's shots and waves are always drawn (4).
- Hives and drops seen before show their current state in dark grey: a destroyed hive or expired drop disappears, a
  hive keeps its damage shade without the spawn flash, a drop that appears out of sight is not drawn until seen (5).
- Only cells in sight by the rule count as seen, also while lighting is off (6).
- The touch SETTINGS screen has no LIGHTING row (7). The HUD hive arrows are unchanged (8).
- A mouse click on a value row at its last value wraps to the first; keys and Enter are unchanged (9).
- Menu pointing: the highlight follows only a pointer that moves, silently, and stays when the pointer leaves the
  rows; a click sounds as Enter does. Rows are hit as the sheet states: title columns 29-53, pause inside the box,
  SETTINGS columns 20-55 (10).
- A new level or game forgets what was seen; a lost life keeps it (sheet invariant L5).
```

The owner's S1 decisions not recorded in D-16:

- **F4** (2026-12-29, after review kipes-S1-R-CODE-r2): `VERSION` '0.5.0' and the README lighting text move to stage S2.
- **The help-row check** (2026-12-29, after review kipes-S1-R-CODE-r5, incomplete): the owner accepted the one unchecked item, the reviewer's own help-row assertion. The shipped help tests pass and the playtest shows the rows.
- **S1 playtest of `382e222`** (2026-12-29): desktop, Firefox, EASY and NORMAL. It led to brief revision 2 (D-16).
- **S1 playtest of `64de662`** (2026-12-29): WASD, sliding and the marker pass; the help lines were not seen and were explained. The owner found that menu items could not be clicked, which led to revision 3. The check of a release outside the window was not reported and is left for the S2 playtest.

## D-18 — 2026-12-29 — Kipes v0.6.0 confirmed brief, revision 1

The owner confirmed the brief below on 2026-12-29 ("Confirm brief"). It covers both stages: S1, the first-play instructions (issue #17), and S2, the phone screen (issue #16) with two leftovers of v0.5.0. Its "Items" and "Scope and exclusions" references point to the run's project configuration, which is kept outside the repository. In SETTINGS it replaces D-17's place for BACK (row 22), which moves to row 23.

```text
# Kipes v0.6.0 objective brief, revision 1 (2026-12-29; confirmed by the owner 2026-12-29 ("Confirm brief"))

## a. Objective and deliverable
Release v0.6.0: a first-play instructions screen (#17), a "desktop play recommended" screen on phones and tablets (#16),
and two leftovers of v0.5.0. Play does not change. Deliverable: code changes. Open-ended: no. Measurement: none.

## b. Definition of done
Items 1 to 12 of ../project-config.md ("Definition of done"), with their OPEN points and PROPOSED answers closed as follows.
- 1-3. First play is the first START GAME of a new player: instructions, then (not on touch devices) the reminder, then the game.
  A click, tap or new key press goes on; input in the first half second of each new screen is ignored.
  A HOW TO PLAY row in SETTINGS opens the instructions from the main and pause menus; leaving returns to SETTINGS with that
  row highlighted, with no reminder. Text and layout: below.
- 4. "Seen" is saved with the other settings (cookie and local storage) when the player goes past the instructions; later
  visits do not show them. Saved settings of v0.2.0 to v0.5.0 still load and those players see them once. If nothing can be
  saved: once per page load. Touch devices get the touch instructions and no reminder.
- 5-6. The phone screen shows on devices whose main pointer is a finger (phones and tablets, not touchscreen laptops), on
  every page load, nothing saved. It does not block. Outside Chrome it carries the v0.4.0 browser notice (one screen).
  A first visit on a phone: phone screen on load, touch instructions on the first START GAME.
- 7-12. As written in the configuration.

## c-d. Scope, exclusions, constraints
As "Scope and exclusions", "Constraint" and "Rules" of the configuration. No new dependency.
## e-f. Work list known. No quantitative goal.
## g. Autonomy
Fix review defects without asking (Low: fix). A screen wording, glyph, colour or layout not covered below is a STOP and a question.
## h. Risk
LOW, both stages. Priorities: (1) play and saved data unchanged (digests, older settings load); (2) no screen traps the player or
is skipped by held or repeated input; (3) the right device gets the right screen; (4) text and layout as below.
## i. Limits and stages
S1 = items 1-4. S2 = items 5-8. Two FIX rounds per stage. Plan-first yes, bundled review no, mechanical confirmation yes.
Owner playtest after each stage.

## Assumptions (mine; strike any)
A1. "Touch devices" for the instructions and reminder means those that get the v0.4.0 touch layout (touchscreen laptops included).
A2. A phone or tablet cannot reopen the instructions once seen, because SETTINGS is not reachable there (#7).

## Screen text and layout (approved by the owner, 2026-12-29, "approve as written")
All capitals, centred as a block, black background. Titles yellow; MOVE/AIM/FIRE/PAUSE (and STEP) labels light cyan; other text
light grey; the browser warning yellow; the continue line white on blue.

Instructions, computer (80x25):

                           HOW TO PLAY

  DESTROY EVERY HIVE. DO NOT LET A HUNTER OR ITS SHOTS TOUCH YOU.

  MOVE    W A S D  OR  THE ARROW KEYS
          TWO KEYS TOGETHER MOVE DIAGONALLY
  AIM     POINT WITH THE MOUSE
  FIRE    CLICK OR HOLD THE MOUSE BUTTON
          SPACE FIRES THE WAY YOU LAST MOVED
  PAUSE   P  OR  ESC

  YOU SEE ONLY WHAT IS IN SIGHT. HUNTERS OUT OF SIGHT ARE HIDDEN.
  WALLS AND HIVES YOU HAVE SEEN STAY ON SCREEN IN GREY.

                       CLICK OR PRESS A KEY

Instructions, touch (40x12):

              HOW TO PLAY
 DESTROY EVERY HIVE.
 AVOID HUNTERS AND THEIR SHOTS.

 MOVE   DRAG AND HOLD. LIFT TO STOP.
 STEP   FLICK TO MOVE ONE CELL.
 FIRE   TAP THE MAZE. WHILE MOVING,
        TAP WITH A SECOND FINGER.
 PAUSE  TAP THE STATUS BAR.

            TAP TO CONTINUE

Reminder (not on touch devices):

       HOW TO PLAY IS IN SETTINGS.
       OPEN IT THERE AT ANY TIME.

          CLICK OR PRESS A KEY

Phone screen (40x12; the browser line only outside Chrome):

       DESKTOP PLAY RECOMMENDED

   THIS GAME IS BEST WITH A KEYBOARD
              AND A MOUSE.

    UNTESTED BROWSER - USE CHROME

            TAP TO CONTINUE

SETTINGS: HOW TO PLAY on row 22, BACK moves to row 23. On the touch SETTINGS screen it sits just above BACK.
```

**Branch (owner, 2026-12-29).** `feat/v0.6.0-first-play-phone-notice`, from `bf3d169aab9241e32fcf76034589f8da6541f08f`, the merge of PR #15 (tag v0.5.0).

### D-18 amendment 1 — 2026-12-30 — SETTINGS layout and SOUND EFFECTS screen

The owner approved and accepted the amendment below on 2026-12-30 ("Approve all"), after the S1 playtest. It replaces the last paragraph of revision 1's "Screen text and layout" (HOW TO PLAY on row 22, BACK on row 23) and the SETTINGS row places of D-17. It was built in S2. Its last paragraph is an accepted limit, recorded as AL-9.

```text
## Amendment 1 (owner, 2026-12-30, "Approve all"): SETTINGS layout. Built in S2. Replaces the last paragraph of revision 1.
From the S1 playtest: BACK sits on the frame line; HOW TO PLAY is hard to find.
Computer SETTINGS screen (80x25), rows in this order, same columns and colours as now. Title row 2 (unchanged), then:
  row 4 HOW TO PLAY; row 6 DIFFICULTY; 7 FONT SIZE; 8 SOUND; 9 VOLUME; 10 SOUND EFFECTS (no value);
  11 SCROLL; 12 LIGHTING; row 14 BACK. The footer and the notes beside DIFFICULTY and FONT SIZE stay. The old
  "SOUND EFFECTS" side heading and the switches leave this screen. (Row numbers: orchestrator's reading of the approved
  drawing.)
- The cursor starts on HOW TO PLAY when SETTINGS is opened from the title or pause menu.
New SOUND EFFECTS screen, same frame: title "S O U N D   E F F E C T S" (row 2, as the SETTINGS title); the 13 switches in
  their present order and labels on rows 4 to 16, ON/OFF drawn and changed as now; row 18 BACK; the same footer.
- Opened by Enter or a click on the SOUND EFFECTS row (left and right do nothing there). Cursor starts on the first switch.
  BACK or Esc returns to SETTINGS with the SOUND EFFECTS row highlighted. A paused game stays paused.
- Touch SETTINGS screen: the same order (HOW TO PLAY first, SOUND EFFECTS after VOLUME, BACK last), no blank rows; the
  touch effects screen is headed "SOUND EFFECTS" and lists the switches and BACK as the touch list does now.
- Saved settings and their text format do not change.
Accepted limit (same answer): where two physical keys share one name (Enter and keypad Enter, and the like), a second key
pressed while one is held does not leave a first-play screen, and releasing one of two held twins stops the action until
pressed again. To be recorded as AL-9.
```

### D-18 clarification 1 — 2026-12-30 — the half second also covers the phone screen

Not a change to the brief: it records what the intake answer of 2026-12-29 covers.

```text
## Clarification 1 (2026-12-30; not a change)
The owner's intake answer of 2026-12-29 ("Accept all five", question 5: "What moves past the instructions, the reminder and the
phone screen?" answered "a click, tap or new key press. Input in the first half second is ignored") covers the phone screen too.
Revision 1 wrote it only under items 1-3.
```

**S2 playtest and limits (owner, 2026-12-30).** Desktop macOS Firefox and iPhone 17 Pro Max Firefox passed; difficulty not stated; Chrome on a phone not tried. The owner accepted AL-10 to AL-12 (`docs/accepted-limits.md`).

## D-19 — 2026-12-30 — Share icon for links to the game

Decided by the owner in chat on 2026-12-30, outside a staged run.

- A link to the game shared on Discord shows a picture: a 20 by 10 cell maze room with a few walls, a hive, a hunter and a shooter, and the player firing two waves diagonally at them. The owner approved the second draft ("Yes, add it").
- The waves are yellow at the owner's request; in the game they are light cyan.
- The picture is `share-icon.png` (960 by 960), drawn by `tools/share-icon.js` from the game's glyphs and palette. `index.html` names it and the page in `og:` share tags with full `https://kipes.ctkolb.dev/` addresses, which sharing sites need.
- This narrows D-1's rule for `index.html`: full addresses are allowed in the `og:` share tags only. The page still loads nothing but `src/game.js` and makes no network request (`test/static.test.js`, `test/share-icon.test.js`).

## Pending

- None for OG-1; see D-3.
- None for D-9 or D-11: the owner accepted the open rules and played in Chrome and Safari (D-13).
