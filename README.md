# Maze arcade

A text-mode maze shooter for the browser: a scrolling maze of rooms drawn in character cells with a DOS 16-color palette, one HTML page, no server, no build step, no dependencies.

Version 0.2.1. The view now glides between its positions instead of jumping a whole character cell at each step (`docs/decisions.md`, entry D-11); the game itself is v0.2.0's. The owner played v0.2.0 before its release (entry D-10). The owner also watched the glide in Firefox and said: "All looked great." (entry D-11); other browsers are not observed. The rules new in v0.2.0, and the numbers behind them, are a first set that the owner has not reviewed one by one: see entry D-9.

## Play

Open `index.html` directly from disk (`file://`) in a current desktop browser. Nothing is downloaded or installed.

Destroy every hive to clear the level; each level has more hives and faster, more numerous hunters. A hunter that touches you costs a life.

| Key | Action |
|---|---|
| Arrow keys | Move in four directions; two arrows held give a diagonal. In menus: select and change. |
| `Home` `PgUp` `End` `PgDn` or `Q` `E` `Z` `C` | Move diagonally |
| `Space` | Fire in the direction you last moved |
| `P` or `Esc` | Pause and resume. The pause menu has RESUME, SETTINGS and END GAME. |
| `+` and `-` | Larger or smaller font while playing |
| `M` | Sound on or off |
| `Enter` | Choose the highlighted menu row |

The game also pauses when the window loses focus, and a click on `P=PAUSE` in the top row pauses too.

### What is on screen

- The top row shows the score, the best score, lives, the level, the hives left with arrows that point to the nearest hive, and the difficulty.
- You are the solid white face. Hives are the magenta blocks; they fade as you hit them and flash white just before a hunter comes out.
- Hunters are the outlined faces. A green one is calm and has not noticed you. A red one is hunting you. A blue one is scared and running away: that happens to hunters near one you destroy. They all grin when they catch you.
- The maze is larger than the screen, and the view follows you. The maze slides under you in small steps (see Scroll under Settings below); the top row, the new-level banner and your face stay where they are.

### Settings

SETTINGS on the title screen, or in the pause menu:

- **Difficulty**: EASY, NORMAL or HARD (also on the title screen). It changes your lives, how tough and how many the hives are, how fast and how many the hunters are, how far away they notice you, and what everything scores. HARD has no arrows to the nearest hive. A change made during a game applies from the next game.
- **Font size**: AUTO, or 1X to 8X. A smaller font shows more of the maze at once; a larger font shows less. AUTO is the largest size at which 80 by 25 characters fit the window.
- **Scroll**: SMOOTH (the default) or STEP. SMOOTH lets the maze glide, in whole-pixel steps of less than a cell, to the position the view takes at each of your steps, and reaches it before your next step. STEP jumps a whole character cell at each step, exactly as v0.2.0 did. Walls, hives, hunters and shots move with the maze; hunters, shots and you still step from cell to cell. A new level, a life lost, a font size change or a window resize shows the new view at once, and pausing or ending the game finishes a glide at once.
- **Sound** and **volume**, and a separate switch for each of the eleven sound effects.

### Scores and saved data

Destroying a hunter scores 10, a hive 100, and clearing a level 250 times the level number; EASY scores half and HARD double. The ten best games are kept on a leaderboard, shown when a game ends; a score that makes the list asks for three initials.

The leaderboard and the settings are saved in the browser as cookies (`mazearcade_scores`, `mazearcade_settings`) and, under the same names, in local storage. The second copy is there because some browsers, Chrome among them, keep no cookies for a page opened from disk. Nothing is sent anywhere. Clearing the site data of the page resets both.

Sound starts after your first key press or click, because browsers do not let a page make sound before that.

## Test

Needs Node.js with the built-in test runner (developed with Node 26). From the repository root:

```bash
node --test
```

Tests run headless: game logic uses a seeded random generator and a fixed tick, and never touches the page. Sound, storage and the canvas are tested against stand-ins, so the tests do not show how the game sounds or looks.

## Layout

- `index.html`: the page; loads one classic script.
- `src/game.js`: game logic, text-mode renderer (including the glide), input, sound, saved data, fixed-tick loop and page wiring in one classic script.
- `test/`: Node tests.
- `docs/fidelity.md`: controls, rules and values, with test references and a record of what was and was not checked.
- `docs/decisions.md`: dated owner decisions. `docs/accepted-limits.md`: accepted limits (none recorded).
