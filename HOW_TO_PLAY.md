# LoTR-Man — How to Play

A Pac-Man-style retelling of the Fellowship's journey. You always play
**Frodo**. Each level recreates a famous Lord of the Rings moment with its
own win condition.

## Controls

| Key | Action |
|---|---|
| Arrow keys | Move Frodo (up / down / left / right) |
| `Esc` (or the Menu button) | Return to the level menu |

That's it — no jump, no attack button. Every level is solved through
positioning and timing, not combat.

## The Fellowship

These are the allies you'll meet across the levels:

| Sprite | Name | Role |
|---|---|---|
| 🧝 | **Frodo** | The Ringbearer. You always play him. |
| 🧑‍🌾 | **Sam** | Trail-follower. Walks Frodo's exact footprints on levels where he appears. On L4 and L6 his death ends the level. |
| 🧌 | **Sméagol** | Guide on L4 (Dead Marshes) and L5 (Black Gate). Friendly mode = Sméagol; Ring lust flips him to hostile Gollum. |
| 🧙 | **Gandalf** | L1 ally. Casts a protective aura that briefly stuns enemies in radius. |
| 🤺 | **Aragorn** | L1 escort. Chases Frodo through the chamber and shoves goblins off you. |
| 🛡️ | **Boromir** | L1 ally / L3 enemy. Helps in the chamber; on L3 he hunts you for the Ring until you grab it. |
| 🏹 | **Legolas** | L1 archer. Fires arrows down the corridors at incoming goblins. |
| 🪓 | **Gimli** | L1 melee. One-shots any goblin he bumps into. |

You don't control allies directly — they have their own AI per level. Plan
*around* them, not for them.

## Enemies

- **Goblins / Orcs** — L1, L2. Wander; turn aggressive if you're far away.
- **Boromir (hostile mode)** — L3. BFS-chases Frodo until you take the Ring.
- **Uruk-hai / Lurtz** — L3 Sam phase. Block the corridor between Frodo and the boats.
- **Marsh-wights** — L4. Drift over water and lit flames; lethal on contact unless you have the Ring.
- **Witch-king (Nazgûl)** — L4. Sweeps overhead after you grab the Ring; only the bushes hide you.
- **Haradrim ranks** — L5. March in formation along the road; cross their sight cone or trip a pebble and they detach an investigator.
- **Wild Haradrim** — L6. Panicked southerners running random patrols; chase Frodo if he's within 4 tiles and not in a bush.
- **Oliphaunts** — L6. 3×3 trampling beasts. Walk straight lines; squash everything in their path. Take 3 arrow hits to kill.

## Mechanics by level

- **The One Ring** — picks up on any level that has it. Brief invisibility / panic-button. Duration varies by level (3-8 seconds).
- **Lembas** — bread of the elves. Required quantity gates progress on some levels (e.g., the L3 boats).
- **Bushes / cover** — L4 marsh, L6 forest. Hide Frodo from sight-based enemies after a short dwell time. Sprite tints green when you're hidden.
- **Mithril vest** — L1 reward. Absorbs the next fatal hit.

## Levels

| # | Setting | Win condition |
|---|---|---|
| 1 | Balin's Tomb | **Survive for 60 seconds.** The fellowship holds the line against pouring goblins. |
| 2 | Bridge of Khazad-dûm | **Reach the other end of the bridge.** A wall of dark fire chases from the left; the chasm below is death. |
| 3 | Amon Hen | **Get to the boats** (after collecting enough lembas for the journey). Boromir hunts you until you take the Ring. |
| 4 | Dead Marshes | **Get to the other end of the swamp.** Don't get caught by the Witch-king sweep — hide in bushes. |
| 5 | The Black Gate | **Get to the lookout, then back to your start position.** The Haradrim march the road; you have rocks to hide behind. |
| 6 | Henneth Annûn | **Get to the safety of Faramir's Ridge.** Arrows fly from every bush, Oliphaunts trample the trees, panicked Haradrim run wild. Bushes hide you. |

## Failing forward

You have **infinite lives**. Dying restarts the level from the spawn point;
everything else (enemies, hazards, terrain that the Oliphaunts hadn't yet
trampled, the Ring pickup) resets too. There's no game-over — just keep
trying until you clear it.

After clearing a level the game enters a "Super Meat Boy"-style replay:
every attempt this run plays in parallel, your winning run at full opacity
and the failed ghosts faded behind. Hit *Next Level* to move on.
