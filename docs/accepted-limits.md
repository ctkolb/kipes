# Accepted limits

Record of known limits, deviations, or deferrals that the owner has explicitly accepted. Nothing is added here without an owner decision; the builder never accepts a limit on the owner's behalf.

Each entry: ID (`AL-n`), date, what is limited, why, evidence or source of the owner decision (decision ID in `docs/decisions.md`), and the stage it applies to.

## Entries

| ID | Date | What is limited | Why | Source | Stage |
|---|---|---|---|---|---|
| AL-1 | 2026-11-28 | The review of v0.2.1 is not independent of the build to the full degree: the reviewer is the same vendor as the builder. | The run used one vendor for both roles. The reviewer worked from read-only exports of the base and the tip, never saw the builder's report, sheet or scratch folder, and derived its own game state digests from its own export of tag v0.2.0. | Recorded at closure; `docs/decisions.md` D-11. | S1, v0.2.1 |
| AL-2 | 2026-11-28 | The fixes of fix round 1 (F3, F4, R1, R2, F5) were not reviewed in a second review session. | They were confirmed by re-running the reviewer's four reproductions on the fixed head (each exits 0), the reviewer's two entity mutants (both killed) and the whole suite (548 tests, 548 pass). | Recorded at closure; `docs/decisions.md` D-11. | S1, v0.2.1 |
| AL-3 | 2026-11-28 | No page or timing evidence comes from a real browser, except the owner's observation in Firefox recorded in D-11. | All other page tests use a stand-in canvas and an injected clock. Timings were taken in Node only and were not gated; they do not cover `putImageData`, the browser's own copy to the screen or its frame pacing. | Recorded at closure; `docs/decisions.md` D-11. | S1, v0.2.1 |

