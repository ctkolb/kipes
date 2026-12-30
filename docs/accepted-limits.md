# Accepted limits

Kipes started as a test project for [acoder](https://github.com/ctkolb/acoder/). Each limit below refers to the stage and version in which the owner accepted it.

Record of known limits, deviations, or deferrals that the owner has explicitly accepted. Nothing is added here without an owner decision; the builder never accepts a limit on the owner's behalf.

Each entry: ID (`AL-n`), date, what is limited, why, evidence or source of the owner decision (decision ID in `docs/decisions.md`), and the stage it applies to.

## Entries

| ID | Date | What is limited | Why | Source | Stage |
|---|---|---|---|---|---|
| AL-1 | 2026-11-28 | The review of v0.2.1 is not independent of the build to the full degree: the reviewer is the same vendor as the builder. | The run used one vendor for both roles. The reviewer worked from read-only exports of the base and the tip, never saw the builder's report, sheet or scratch folder, and derived its own game state digests from its own export of tag v0.2.0. | Recorded at closure; `docs/decisions.md` D-11. | S1, v0.2.1 |
| AL-2 | 2026-11-28 | The fixes of fix round 1 (F3, F4, R1, R2, F5) were not reviewed in a second review session. | They were confirmed by re-running the reviewer's four reproductions on the fixed head (each exits 0), the reviewer's two entity mutants (both killed) and the whole suite (548 tests, 548 pass). | Recorded at closure; `docs/decisions.md` D-11. | S1, v0.2.1 |
| AL-3 | 2026-11-28 | No page or timing evidence comes from a real browser, except the owner's observation in Firefox recorded in D-11. | All other page tests use a stand-in canvas and an injected clock. Timings were taken in Node only and were not gated; they do not cover `putImageData`, the browser's own copy to the screen or its frame pacing. | Recorded at closure; `docs/decisions.md` D-11. | S1, v0.2.1 |

**AL-3 update (2026-12-13):** the owner has since played v0.3.0 in Chrome 158 and Safari 27.2 on macOS and saw no timing issues (D-13). Timings are still not measured in a real browser; the limit otherwise stands.

**AL-4 (S2, item 18 verification tooling):** the shooter reach counters in test/characterization.test.js are not exact in six neighbouring cases found by review r16 (a hit on the firing tick; a shot fired onto a shot on the player's cell; a cancel in a tick that also has a respawn; a cancel and a hit of two shooters in one tick; a kill of a shooter counted as a cancel). The counters only guard the claim that the recorded scenarios reach a projectile hit and a cancellation; the reviewer verified that claim independently for the pinned scenarios. No game rule, digest or INPUT_PIN is affected. Disposition: accepted, LOW.

Approved by the owner on 2026-12-11 (option 1 of the F2 choice).

(The same-vendor reviewer limit does not arise for S2: the final S2 code was reviewed by a model of another family, r14 and r16.)


**AL-5 (2026-12-18, D-14, S2).** Chrome-based mobile browsers that send `Chrome/` (Edge, Samsung Internet and others) get no notice. The owner accepted this limit of the user-agent check.

**AL-6 (2026-12-18, D-14, S2).** A touchscreen laptop on a browser without `Chrome/` or `CriOS` gets the notice. The owner accepted using touch capability without classifying devices. **S3, 2026-12-19.** Any touch-capable device, including a touchscreen laptop or desktop used with keyboard and mouse, gets doubled text outside the maze, a two-row HUD and one fewer visible maze row at the same view size. The browser check controls only the notice.

**AL-7 (2026-12-29, D-18, S1).** The first-play screens have fixed grids at whole-pixel scale; in a window too narrow for them (below about 640 CSS pixels at device pixel ratio 1) long lines run past the edges, as the existing menus do. Accepted by the owner ("Accept both"), finding F4 of review `kipes-S1-R-CODE-r2`.

**AL-8 (2026-12-29, D-18, S1).** After the instructions are passed, v0.5.0 and earlier reading the same browser storage see the new saved part as unrecognised and use default settings; scores are unaffected and v0.6.0 still loads the settings. If that earlier version then saves a setting, it overwrites the stored text (added 2026-12-30). Accepted by the owner ("Accept both"), finding F6 of review `kipes-S1-R-CODE-r2`.

**AL-9 (2026-12-30, D-18 amendment 1, S2).** Where two physical keys share one name (Enter and keypad Enter, and the like), a second key pressed while one is held does not leave a first-play screen, and releasing one of two held twins stops the action until it is pressed again. Accepted by the owner ("Approve all"). The checks are by mapped name: the held-key test in `guideKey` and the release in `releaseKey`, both in `src/game.js`.

**AL-10 (2026-12-30, D-18, S2).** On the computer layout, a mouse press begun on the SOUND EFFECTS screen and released on the SOUND row of SETTINGS, after Esc has returned there, acts on that row: with SOUND on, it turns SOUND off. LOW. Seen only with a script on a stand-in page; the owner could not reproduce it by hand in Firefox. Accepted by the owner ("Leave it"), first adjacent finding of report `kipes-S2-B-FIX-r9`.

**AL-11 (2026-12-30, D-18, S2).** Enter held from the title into SETTINGS, then repeating after the window has lost focus, opens HOW TO PLAY, the row the cursor starts on: the lost focus forgets held keys (`releaseAll` in `src/game.js`), so the repeat counts as a new press. LOW. Seen only with a script on a stand-in page. Accepted by the owner ("Leave all three"), second adjacent finding of report `kipes-S2-B-FIX-r9`.

**AL-12 (2026-12-30, D-18, S2).** Two notes of report `kipes-S2-B-BUILD-r6`, both LOW. First, in the second test of `test/touch-gaps.test.js` the last tap, on the initials screen, lands where nothing is (the key press before it turns the touch buttons off), so that step cannot show that the tap waits one tick; the test's first tap, on the title menu, does check it. Second, the error message of `screenFor` in `src/game.js` does not list the newer modes (intro, reminder, howto, effects). Accepted by the owner ("Leave all three", which covers these two notes and AL-11).
