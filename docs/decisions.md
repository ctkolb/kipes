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

## Pending

- OG-1 (owner review of `docs/fidelity.md`): outcome not yet recorded. A follow-up S1 builder ticket records each rule's ACCEPT / CHANGE / REJECT status here and in `docs/fidelity.md`. S1 stays open and no game-logic stage starts until then.
