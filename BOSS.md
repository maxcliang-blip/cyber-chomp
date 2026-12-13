# Boss Fight Guide

## Trigger
- The boss room is locked until the Firewall minigame is completed.
- Completing Firewall sets `hasRedKey = true`, which unlocks entry to the arena.
- The player cannot enter any boss-arena room without the Red Key; the screen edge blocks them instead of showing a message.
- The boss spawns automatically when the player enters any boss-arena room with the Red Key.
- The boss arena is rows `7-9`, columns `7-9`.
- The arena entrance is `(8, 7)`.
- The boss only spawns once per run.

## Two-Phase Fight
The fight has two phases. `bossPhase` is `1` for the Ghost and `2` for the Drone. `bossMaxHP` always tracks the current phase's maximum, so the HUD and difficulty scaling use the right values.

### Phase 1 — Ghost Boss (12 HP)
- Uses the Ghost art (61×62 source image) returned by `makeBossImage()` and cached in `ghostBossImage`.
- Scaled to `0.3` with `ScaleAnchor.Middle`, roughly 18×18 px.
- HP bar reads `GHOST HP: x/12`.
- Follow speed: `60 + missing HP × 6`.
- Fires aimed shots (speed `95`) in a spread:
  - `1` shot at full HP,
  - `2` shots once 4 HP are missing,
  - `3` shots once 8 HP are missing.
- Shot interval: `max(500, 1200 − missing HP × 65)` ms.

### Phase 2 — Drone Boss (20 HP)
- Kicks in automatically when the Ghost reaches 0 HP. The Ghost sprite is removed, any shots and minions are cleared, and the Drone art (`makeDroneImage()`) is spawned at `(80, 55)`.
- Scaled to `0.45` with `ScaleAnchor.Middle`, roughly 27×27 px.
- HP bar switches to `DRONE HP: x/20`.
- A short `DRONE BOSS ONLINE` banner appears.
- Follow speed: `75 + missing HP × 4`.
- Fires a 3-shot spread every `max(450, 950 − missing HP × 45)` ms. Shots travel at speed `105`.
- Spawns mini-drone minions: 2 at the transition, then one more every 8 seconds while fewer than 3 are alive.
- Minions use `SpriteKind.Follower`, are tagged `data.isBossMinion`, chase the player, and are excluded from `saveEnemies()`.
- All minions are destroyed when the phase ends or the boss is defeated.

## Fight Rules
- Each player laser hit removes `1` HP from the current phase.
- `bossDamageGuardUntil` blocks damage briefly at fight start (`+900 ms`) and at the phase-2 transition (`+1400 ms`) so the boss cannot be instantly melted or cheaply hit during the swap.
- Boss shots use `SpriteKind.BossShot` and a teal/white 5×5 image (`makeBossShotImage()`), so they no longer look like the old red/orange enemy dots.
- Touching the boss, a minion, or a boss shot triggers normal player-hit logic:
  - `Ghost Step` / `Backup Shield` can absorb the hit.
  - Absorbing a boss hit does not destroy the boss.
  - Otherwise, it is game over.
- While the boss is active, the player cannot leave the boss arena.
- Defeating phase 2 shows `BOSS DEFEATED` and ends the game with a win.

## Pause Behavior
- Opening the skill tree, debug menu, or a minigame pauses the boss and clears boss shots.
- Boss minions are paused by `pauseAllEnemies()` along with all other followers.
- Closing those overlays resumes the boss.
- The boss and its HP label stay hidden while an overlay is open.
