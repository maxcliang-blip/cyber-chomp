# Boss Fight Guide

## Trigger
- The boss room is locked until the Firewall minigame is completed.
- Completing Firewall sets `hasRedKey = true`, which unlocks entry to the arena.
- The player cannot enter any boss-arena room without the Red Key; the screen edge blocks them instead of showing a message.
- The boss spawns automatically when the player enters any boss-arena room with the Red Key.
- The boss arena is rows `7-9`, columns `7-9`.
- The arena entrance is `(8, 7)`.
- The boss only spawns once per run.

## Ghost Boss
- The boss uses the Ghost art (61×62 source image) returned by `makeBossImage()` and cached in `ghostBossImage`.
- The sprite is scaled to `0.3` with `ScaleAnchor.Middle`, giving a roughly 18×18 px boss.
- It is its own sprite kind: `SpriteKind.Boss`.
- Boss shots use `SpriteKind.BossShot`.

## Fight Rules
- Boss HP: `12`.
- Each player laser hit removes `1` HP.
- Boss HP is shown in a `fancyText` label at the top of the screen.
- The boss follows the player and gets faster as it loses HP.
- The boss fires aimed shots. Its fire rate increases as it loses HP.
- Touching the boss or a boss shot triggers normal player-hit logic:
  - `Ghost Step` / `Backup Shield` can absorb the hit.
  - Absorbing a boss hit does not destroy the boss.
  - Otherwise, it is game over.
- While the boss is active, the player cannot leave the boss arena.
- Defeating the boss shows `BOSS DEFEATED` and ends the game with a win.

## Pause Behavior
- Opening the skill tree, debug menu, or a minigame pauses the boss and clears boss shots.
- Closing those overlays resumes the boss.
- The boss stays hidden while an overlay is open.
