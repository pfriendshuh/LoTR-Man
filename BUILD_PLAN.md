# LoTR-Man — Build Plan

A Lord of the Rings themed Pac-Man-style arcade game. The player controls **Frodo** with arrow keys, navigating a maze to collect items while avoiding **patrolling Orcs** and being chased by **Gollum**, who tracks the player directly.

## Concept

- **Player:** Frodo, moved with arrow keys (↑ ↓ ← →).
- **Goal:** Clear the maze of collectibles (e.g. lembas crumbs / rings) without being caught.
- **Enemies:**
  - **Orcs** — patrol fixed routes around the maze (Pac-Man ghost-like AI on scripted paths).
  - **Gollum** — follows Frodo directly via shortest-path / greedy chase. More dangerous, fewer in number.
- **Win condition:** All collectibles gathered → next level.
- **Lose condition:** Frodo caught by an Orc or Gollum → lose a life; game over at 0 lives.

## Tech Stack

- **Language:** JavaScript (vanilla) + HTML5 Canvas
- **No build tooling** for v1 — single `index.html`, single `game.js`, single `style.css`. Open in browser to play.
- **Assets:** simple sprite art (placeholder colored squares first, then themed art).

Rationale: smallest possible footprint, no install step, easy to iterate.

## File Layout

```
LoTR-Man/
├── BUILD_PLAN.md       (this file)
├── index.html          (canvas + controls bootstrap)
├── game.js             (main loop, entities, input)
├── style.css           (page + HUD styling)
└── assets/             (sprites, later)
```

## Milestones

### M1 — Playable skeleton
- [ ] `index.html` with a `<canvas>` and game container
- [ ] Render a static grid-based maze (2D array: walls / paths / pellets)
- [ ] Render Frodo as a sprite at a starting tile
- [ ] Arrow-key input → tile-based movement with wall collision
- [ ] Pellet collection + score HUD

### M2 — Enemies
- [ ] Orc entity with a fixed patrol path (waypoint list)
- [ ] Multiple Orcs on different patrol loops
- [ ] Collision with Orc → lose a life / reset positions
- [ ] Lives HUD

### M3 — Gollum (direct chaser)
- [ ] Gollum entity with greedy chase AI (BFS/A* on the maze grid toward Frodo's tile)
- [ ] Tune Gollum speed (slightly slower than Frodo so he's evadable)
- [ ] Distinct sprite + sound cue when Gollum is near

### M4 — Game flow
- [ ] Title screen + start prompt
- [ ] Level-clear → next level (faster enemies, more Gollums, etc.)
- [ ] Game-over screen with restart
- [ ] High score (localStorage)

### M5 — Theme polish
- [ ] Replace placeholders with LoTR-themed sprites (Frodo, Orc, Gollum, lembas/rings)
- [ ] Background music + SFX (footsteps, capture, level clear)
- [ ] Optional: power-up tile (the One Ring → temporary invisibility from Orcs)

## Open Questions

- Maze layout: original Pac-Man layout reskinned, or a Middle-earth-shaped map (e.g. Shire, Moria)?
- Power-up: should the One Ring make Frodo invisible, faster, or able to defeat Orcs?
- Visual style: pixel art vs. simple vector shapes?

## Next Step

Start M1 — scaffold `index.html` + `game.js` with a renderable maze and a movable Frodo.
