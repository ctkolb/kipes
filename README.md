# Maze arcade

A text-mode maze shooter for the browser: an 80 by 25 character grid, DOS 16-color palette, one HTML page, no server, no build step, no dependencies.

## Play

Open `index.html` directly from disk (`file://`) in a current desktop browser. Nothing is downloaded or installed.

| Key | Action |
|---|---|
| Arrow keys | Move in four directions; two arrows held give a diagonal |
| `Home` `PgUp` `End` `PgDn` or `Q` `E` `Z` `C` | Move diagonally |
| `Space` | Fire in the direction you last moved |
| `Enter` | Start from the title screen; on game over, return to the title (press again to start) |

Destroy every hive to clear the level; the next level is harder. Hunters that touch you cost a life. There is no pause key.

## Test

Needs Node.js with the built-in test runner (developed with Node 26). From the repository root:

```bash
node --test
```

Tests run headless: game logic uses a seeded random generator and a fixed tick, and never touches the page.

## Layout

- `index.html`: the page; loads one classic script.
- `src/game.js`: game logic, text-mode renderer, input, fixed-tick loop and page wiring in one classic script.
- `test/`: Node tests.
- `docs/fidelity.md`: controls, rules, values, and the closure reconciliation with test references and definition-of-done evidence.
- `docs/decisions.md`: dated owner decisions. `docs/accepted-limits.md`: accepted limits (none recorded).
