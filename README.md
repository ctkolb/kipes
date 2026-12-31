# Kipes

Kipes started as a test project for [acoder](https://github.com/ctkolb/acoder/).

A text-mode maze shooter for the browser: a scrolling maze of rooms drawn in character cells with a DOS 16-color palette, one HTML page, no server, no build step, no dependencies.

Version 0.6.0 adds a how-to-play screen on first play, a "desktop play recommended" screen on phones and tablets, and a new SETTINGS layout with its own SOUND EFFECTS screen. Version 0.5.0 added mouse aim, line-of-sight lighting and the mouse in menus to Kipes on computers, with `W` `A` `S` `D` keys and sliding along walls. Version 0.4.0 added phone controls. The v0.3.0 game rules still apply. Walking and shooting across the maze are faster, hunter pace and spawning vary by difficulty, and some hunters fire projectiles. A power-up gives you a temporary wave gun. Entry D-12 in `docs/decisions.md` records the first values and the owner's playtests.

## Play

Open `index.html` directly from disk (`file://`) in a current desktop browser. Nothing is downloaded or installed.

Choose **ABOUT** at the end of the title menu to read what inspired Kipes. Click **ACODER** there to visit the project, or press Enter or Esc to return to the title menu. Click [GITHUB.COM/CTKOLB](https://github.com/ctkolb) in the bottom-right corner of the title screen to visit the author's profile. Each link opens in a new tab. The game itself makes no network requests.

A link to the game shared on Discord or a similar site shows a small picture of a maze room, `share-icon.png`. The page names it in its share tags and never loads it itself.

### On a phone or tablet

Where the main pointer is a finger (phones and tablets, not touchscreen laptops), every page load starts on a screen that says desktop play is recommended: the game is best with a keyboard and a mouse. Outside Chrome the same screen also says **UNTESTED BROWSER - USE CHROME**. It does not block: a tap, a click or a new key press goes on to the title, and phone play is as before. The screen ignores input for its first half second: a click or tap begun in that time does not count, and a key used on the screen does nothing more until it is released. Nothing about it is saved.

### How to play, on first play

The first time you choose **START GAME**, a **HOW TO PLAY** screen comes before the game: the goal, the controls and, on a computer, what you can see. After it a short reminder says where to find it again. A click, a tap or a new key press goes on. Each screen ignores input for its first half second, and a key held from before does not count. Touch-capable devices get the touch controls instead, and no reminder. Open it again at any time with **HOW TO PLAY** in SETTINGS. On a touch-only device SETTINGS needs a keyboard to choose a row, so without one the screen cannot be opened again there. That the screen was seen is saved with your settings; if nothing can be saved, it shows once each time the page is loaded.

Destroy every hive to clear the level. Later levels add hives and increase hunter pressure. A hunter that touches you or a projectile that reaches you costs a life.

- A diagonal move into a wall or hive does not stop you: you slide along whichever side is free, sideways if both are. You stop only when both sides are blocked. A slide takes the time of the direction you actually move, and `Space` then fires that way. Hunters do not slide.
- An east or west step takes two ticks. A north, south or diagonal step takes three. Your shots move two cells per tick across and one per tick in the other directions, checking every cell they pass.
- On NORMAL, a level-one hive spawns a hunter about every five seconds on average. EASY spawns less often and HARD more often. A level-one hunter's step that changes row takes nine ticks on EASY, seven on NORMAL and five on HARD. Its east and west steps take two thirds as long, rounded to the nearest tick.
- A shooter is a helmeted hunter with a dark face on its mood colour. It takes twice as long to step as an ordinary hunter. When hunting with a clear line to you in one of eight directions, it can fire a red diamond projectile. Your shots and waves cancel those projectiles when they meet.
- When a shot destroys a hunter, a light-cyan power-up can appear on that cell. The chances are 8% on EASY, 4% on NORMAL and 2% on HARD. The drop lasts 20 seconds and flashes for its last three seconds.
- Step onto a drop for 15 seconds of wave fire. Each wave is up to three cells wide. Each lane can hit separately or stop at a wall, a corner or a target. The wave takes one shot slot while any lane survives. A second pickup resets the timer. The gun carries into the next level and is lost with a life.

| Key | Action |
|---|---|
| `W` `A` `S` `D` or the arrow keys | Move in four directions; two held give a diagonal (`W`+`A` is up and left). In menus: select and change. |
| `Home` `PgUp` `End` `PgDn` or `Q` `E` `Z` `C` | Move diagonally |
| `Space` | Fire in the direction you last moved |
| Mouse | Click or hold to fire toward the pointer. In menus: point and click. |
| `P` or `Esc` | Pause and resume. The pause menu has RESUME, SETTINGS and END GAME. |
| `+` and `-` | Larger or smaller font while playing |
| `M` | Sound on or off |
| `Enter` | Choose the highlighted menu row |

The game also pauses when the window loses focus, and a click on `P=PAUSE` in the top row pauses too.

### Aim with the mouse

On a computer without a touch screen, the mouse aims while you move with the keys. The angle on screen from you to the pointer picks one of the eight directions. Click to fire that way; each click keeps the direction it was made in. Hold the button to keep firing, as with a held `Space`. Aiming does not turn you, and `Space` still fires in the direction you last moved. With the pointer on your own cell, a click uses the direction you last aimed, or the way you face if you have not aimed yet.

A light grey character on the empty floor beside you points the aimed way: `|` north or south, `-` east or west, `/` north-east or south-west, `\` north-west or south-east. It appears when you move the mouse and hides when you press a movement key or `Space`. A click on the game screen fires, except on `P=PAUSE`, which only pauses. Only the left (primary) button fires. The wave gun aims the same way.

A touch-capable device, including a touchscreen laptop or desktop, gets the touch layout described below and has no mouse aim.

### The mouse in menus

On a computer without a touch screen, pointing at a row of the title, pause, SETTINGS or SOUND EFFECTS menu moves the highlight there, and a click does what `Enter` does on it. A click on a setting steps to its next value and wraps from the last to the first; the keys stop at the last value of difficulty, font size and volume. On the high-score, about and game-over screens a click goes on; clicks in the first half second of those screens are ignored, so firing does not skip them. A click in a menu never fires, also the one that starts or resumes a game. The initials screen is for the keyboard.

### Lighting

On a computer without a touch screen you see only what is in sight. That is every cell a straight line from you reaches without crossing a wall, however far, and every cell within 3 columns and 3 rows of you, through walls. Hunters and their projectiles are drawn only in sight. Walls, hives and power-ups you have seen stay on screen in dark grey; a hive there shows its current damage, and a destroyed hive or an expired power-up disappears. The rest of the maze is blank until you see it. Your own shots and waves always show. A new level or game starts unseen; losing a life keeps what you have seen. Sound is unchanged, so you may hear a hunter you cannot see. Switch it off with **LIGHTING** under Settings. The touch layout has no lighting.

### Play by touch

On touch-capable devices, including touchscreen laptops and desktops, all text outside the maze appears at twice its usual width and height. The maze and characters keep their usual size. A later release may enlarge them on phones. The status bar takes two rows, leaving one fewer row of maze visible. On narrow screens, S means score, V means lives, L means level and H means hives.

Tap **START GAME** to play or **DIFFICULTY** to cycle through the levels. Tap **HIGH SCORES** or **ABOUT** to read that screen and tap again to return. Both GitHub links also open by tap. Tapping **SETTINGS** only highlights it. Use Enter to open it and the keyboard to change settings.

- Drag at least 12 CSS pixels from where you touched the maze. Hold to keep moving in that direction. Steer around the starting point to turn. Straight directions have wider angles than diagonals to help you stay on course. Lift to stop, or move back inside the starting radius.
- To line up a shot, flick in any of eight directions for one cell. Drag past the threshold and lift before the next available step. A wall blocks a straight attempt; a diagonal one slides along it, as with the keys. A flick never fires.
- Tap the maze to shoot in the direction you face. While steering, tap with a second finger to shoot. A tap lasts at most a quarter second and stays less than 12 CSS pixels from its start.
- Tap anywhere on the status bar to pause. Tap **RESUME** to continue or **END GAME** to finish.
- For a high score, tap each slot to cycle through A–Z, then 0–9, then blank again. **OK** saves a name with at least one character. **SKIP** leaves the table unchanged. Tap the game-over screen to return to the title. Both screens ignore touches that start in the first half second so that repeated fire taps do not dismiss them.

Chrome on Android and iOS is the target for phone review and playtesting. Other touch browsers show **UNTESTED BROWSER - USE CHROME** once per page load: on the phone and tablet screen above, or on the title of a touchscreen laptop or desktop. Tap or press a key to dismiss it and play. The check looks for `Chrome/` or `CriOS`, so some other Chromium browsers also bypass the notice. Tablet review is deferred.

### What is on screen

- On touch-capable devices the status bar omits the best score and difficulty. On other devices the top row shows the score, the best score, lives, the level, the hives left with arrows that point to the nearest hive, and the difficulty. While you have the wave gun, a cyan symbol and its remaining seconds appear after HIVES. If the top row has room for only one, the countdown hides the hive count and arrows. This happens at 40 to 43 columns at every level and at 44 columns from level 10 on.
- The wave front spans up to three light-cyan cells across its direction of travel. A disc and a ring swap places between the centre and the sides every tick, and only cells that can hit are drawn.
- You are the solid white face. Hives are the magenta blocks; they fade as you hit them and flash white just before a hunter comes out.
- Hunters are the outlined faces. A green one is calm and has not noticed you. A red one is hunting you. A blue one is scared and running away: that happens to hunters near one you destroy. They all grin when they catch you.
- With lighting on, dark grey walls, hives and power-ups are out of sight (see Lighting above).
- The maze is larger than the screen, and the view follows you. The maze slides under you in small steps (see Scroll under Settings below); the top row, the new-level banner and your face stay where they are.

### Settings

SETTINGS on the title screen, or in the pause menu. The rows, in order:

- **How to play**: the instructions screen. Going past it returns to SETTINGS. The cursor starts on this row.
- **Difficulty**: EASY, NORMAL or HARD (also on the title screen). It changes your lives, how tough and how many the hives are, how fast and how many the hunters are, how far away they notice you, and what everything scores. HARD has no arrows to the nearest hive. A change made during a game applies from the next game.
- **Font size**: AUTO, or 1X to 8X. A smaller font shows more of the maze at once; a larger font shows less. AUTO is the largest size at which 80 by 25 characters fit the window.
- **Sound** and **volume**.
- **Sound effects**: opens a screen with a separate switch for each of thirteen sound effects, then BACK. `Enter`, left, right or a click changes a switch. BACK or `Esc` returns to SETTINGS. **HUNTER FIRES** controls the shooter cue. **POWER-UP** controls the cues for a drop appearing, being taken and running out.
- **Scroll**: SMOOTH (the default) or STEP. SMOOTH glides the maze in whole pixels for the duration of the step. STEP moves the view by whole cells. Walls, hives, hunters, shots, projectiles, power-ups and waves move with the maze. A new level, life lost, font size change or window resize shows the new view at once. Pausing or ending the game finishes a glide at once.
- **Lighting**: ON (the default) or OFF. OFF draws the whole view. Not on the touch layout.
- **Back**: returns to the menu SETTINGS was opened from.

The touch layout has the same order without **Lighting**.

### Scores and saved data

On NORMAL, destroying an ordinary hunter scores 10, a shooter 25 and a hive 100. Clearing a level scores 250 times the level number. EASY scores half, rounded down for a shooter, and HARD double. The leaderboard keeps the ten best games and asks for three initials when your score makes the list.

The rename to Kipes, made in v0.4.0, keeps the internal identifiers (including `MazeArcade`) and both storage keys so saves from v0.2.0 through v0.5.0 still load.

The leaderboard and the settings are saved in the browser as cookies (`mazearcade_scores`, `mazearcade_settings`) and, under the same names, in local storage. The second copy is there because some browsers, Chrome among them, keep no cookies for a page opened from disk. Nothing is sent anywhere. Clearing the site data of the page resets both.

Settings and scores from v0.2.0 and v0.2.1 still load, with both new sound switches on. With both switches on, saved settings keep the v0.2.1 format. Switching either off adds an ending that v0.2.1 treats as an unrecognised settings value and loads defaults. Settings from v0.3.0 and v0.4.0 load with lighting on. Switching lighting off adds an ending that versions before 0.5.0 treat the same way. Settings from v0.2.0 through v0.5.0 load, and their players see the instructions once. Going past the instructions adds an ending that versions before 0.6.0 treat the same way.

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
- `share-icon.png`: the picture a shared link to the game shows, named by the share tags in `index.html`. `tools/share-icon.js` draws it from the game's own characters and colours; run `node tools/share-icon.js` to write it again.
- `test/`: Node tests.
- `docs/fidelity.md`: controls, rules and values, with test references and a record of what was and was not checked.
- `docs/decisions.md`: dated owner decisions. `docs/accepted-limits.md`: accepted limits AL-1 through AL-12.
