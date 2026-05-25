# LoTR-Man — Project Status
_Last updated: 2026-05-24_

---

## What's been built

The game is a single-file browser arcade game (`index.html` + `game.js` + `style.css`).
Each level is a hand-designed map with its own geometry, enemies, mechanics, and palette.
Frodo is always the player; level names reflect the location, not the playable character.

| # | Level | Status | Key mechanic |
|---|-------|--------|--------------|
| L1 | Balin's Tomb | ✅ Done | Goblins + cave troll, Mithril vest, Legolas arrows, fellowship cameos |
| L2 | Bridge of Khazad-dûm | ✅ Done | Balrog chase, bridge collapse, horizontal scroll |
| L3 | Boromir's Betrayal | ✅ Done | Boromir + Lurtz arrows, Sam trail mechanic, Amon Hen map |
| L4 | The Dead Marshes | ✅ Done | Gollum guide, Witch-king sweep + hide-bush mechanic, sinking tiles |
| L5 | The Black Gate | ✅ Done | Haradrim ranks, pebble alerts, hill cover, elven cloak stealth |
| L6 | Henneth Annûn | ✅ Done | Faramir's woods, arrow lanes, V-chokepoint, Faramir ending cinematic |
| L7 | Osgiliath | 🔧 In progress | Escort formation, Nazgûl sweeps, orcs from the river, crumbling buildings |
| L8 | Cirith Ungol | 📋 Designed | TBD |
| L9 | Shelob's Lair | 📋 Planned | Boss-style web maze |
| L10 | The Tower | 📋 Planned | Escape scenario |
| L11 | Mordor | 📋 Planned | Wasteland traversal |
| L12 | Mount Doom | 📋 Planned | Gollum + shadow-Frodo finale |

---

## Engine capabilities (as of L7)

- Tile-based movement, BFS pathfinding, entity system
- 2D camera with clamped scroll (L2, L7)
- Fixed maze loader (`parseFixedMaze`) + procedural generator
- Sprite system: 12×12 pixel-art, `makeSprite` + `makeTintedSprite` for color variants
- Nazgûl sweep state machine: `warning → sweep → null` (position-gated, not timer-gated)
- Formation walker: Faramir + rangers on waypoint path with wander AI
- Sméagol tether: BFS follow with configurable slack
- Arrow system: friendly (rangers/Legolas) and hostile (Lurtz)
- Screen shake, flash, bubble text, escort radius halo
- Replay system: banks failed attempts for post-level playback
- Fellowship cameo system (Gandalf aura, Aragorn sweep, Boromir cone, Legolas arrows)

---

## L7 — Osgiliath: current state

### Done
- [x] L7 design document (`L7.md`)
- [x] Rectangular 90×22 map with corridors, marble buildings, bridge, shallow water
- [x] Faramir + 6-ranger formation on zigzag waypoint path
- [x] Rangers wander around Faramir (front/rear split), fire arrows at orcs
- [x] Sméagol tethered to Faramir (slack = 1 tile), immune to all damage, kills orcs on contact
- [x] Rope line render: Faramir → Sméagol
- [x] Nazgûl sweeps (position-gated): alternating top-entry/bottom-entry
- [x] Even sweeps: ranger killed (sacrificed unit panics, others hide in bushes)
- [x] Odd sweeps: nearest building crumbles, rubble falls (flood-fill safety check)
- [x] Nazgûl size scales with proximity to Frodo (swoop effect)
- [x] Nazgûl easing: ease-out approach, ease-in exit (simulates swoop)
- [x] Orc targeting: BFS to nearest of {rangers, Sméagol, Frodo}
- [x] Three orc color variants: medium green / light green / dark green
- [x] Orcs spawn-wander for 3 s before targeting
- [x] Screen shake cleared on level restart (shake-loop bug fixed)
- [x] Formation never pauses on orc proximity (keeps moving)
- [x] Escort radius halo (gold overlay on tiles near any ranger)
- [x] Bridge red-tint overlay (no-cover hint)
- [x] Ranger last-words bubble on death
- [x] Faramir grim-bubble cadence per ranger lost
- [x] Sméagol mutter loop
- [x] Sam layered on Frodo (shared tile, no independent movement)

### Remaining L7 polish (do before L8)

- [ ] **Nazgûl visual** — the winged beast reads as a blob; needs a clearer silhouette: distinct head, neck, body, and wing shape. Consider a proper sprite rather than the current canvas-path drawing.
- [ ] **Rangers actually in front** — front-tagged rangers (odd index) target `dx >= 1` from Faramir, but in practice they collapse back when the path turns or narrows. Need a stronger "stay ahead" guarantee, possibly a lookahead tile offset that tracks Faramir's current movement direction.
- [ ] **River unit group** — a second group of 2–3 Gondor soldiers on the east bank who spot the formation and run to join up midway through the level. Merges into `osgFormation.units`; adds tactical depth and sells the "battle for Osgiliath" feel.
- [ ] **Enemy and soldier movement polish** — orcs sometimes clump and deadlock; rangers occasionally stand still waiting for a wander target in a narrow corridor. Goals:
  - Orcs: spread-out spawn so they don't all converge from the same tile
  - Rangers: fallback to "move toward Faramir" when BFS to wander target returns null
  - Formation: slight speed variation per unit so they look less mechanical
- [ ] Sméagol mutters (low-frequency flavor text on timer) — from L7.md proposed list
- [ ] "NAZGÛL!" extra shake on sweeps 3 & 4

---

## L8 — Cirith Ungol: planning notes

_No design doc yet. Write `L8.md` before writing any code (per project process rule)._

**Location:** The pass between Ithilien and Mordor. Rocky switchback paths cut into the mountain face, with an Orc watchtower visible on the eastern side.

**Vibe:** Tight, vertical, oppressive. Where L7 was wide and epic, L8 should feel claustrophobic — narrow ledges, choke-points, no open space.

**Mechanical seeds (propose before committing):**
- Orc patrols on narrow ledge paths — no room to dodge, must time movement
- Shelob presence hinted (web strands blocking certain routes, pushes the player toward the tower)
- Sam-and-Frodo are still "as one" tile (L7 layered style)
- Possible mechanic: torchlight radius — only the tiles within N of Frodo are visible; the rest is dark
- Win condition: reach the pass entrance on the far side without being seen by the tower-top watcher

**Open questions for L8 design session:**
1. Is the One Ring used here? (Could trigger Ring-vision / shadow world overlay, drawing the Nazgûl)
2. Does Gollum appear as an active hazard (leading them into Shelob's territory)?
3. Map shape: vertical switchback (tall, narrow), or winding horizontal pass?
4. Is this the level Frodo gets stung? (Could be a lose-variant where Sam rescues — but that's very complex)

---

## Process rules (carry forward)

- Write `Lx.md` design doc **before** writing any code for the level.
- Every mechanic must be telegraphed and dodgeable — skill over luck. No "you got unlucky" deaths.
- Ask before building on big creative choices (AskUserQuestion with trade-offs).
- Tunable knobs go in the `LEVELS[n]` entry as named fields.
- Lean on enemies-killing-each-other dynamics wherever possible.
