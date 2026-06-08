// LoTR-Man - Pac-Man style game with Frodo, Orcs, and Gollum.

const TILE = 36;
// Grid dimensions are per-level (rebound by startLevel). Default to the
// 21×21 chamber size so the title screen has something coherent to render.
let COLS = 21;
let ROWS = 21;
let WIDTH = COLS * TILE;
let HEIGHT = ROWS * TILE;

const SPEED_FRODO = 2.0;

const RING_DURATION_MS = 8000;

// Hand-designed mazes. Tokens: '#' = wall, '.' = path, 'T' = tomb (impassable,
// rendered as stone sarcophagus), '~' = chasm (kills Frodo, blocked for orcs),
// 'B' = bridge (walkable, rendered as a stone bridge plank). Anything not in
// {'.', '~', 'B'} is treated as a wall by collision logic.

// Level 1 — Balin's Tomb. Single south door (col 10) for goblin entry, the
// stone sarcophagus dominates the centre, four square pillars frame the room.
const MAZE_BALINS_TOMB = [
  '#####################',
  '#...................#',
  '#...................#',
  '#...................#',
  '#..##...........##..#',
  '#..##...........##..#',
  '#...................#',
  '#...................#',
  '#...................#',
  '#........TTT........#',
  '#........TTT........#',
  '#........TTT........#',
  '#...................#',
  '#...................#',
  '#..##...........##..#',
  '#..##...........##..#',
  '#...................#',
  '#...................#',
  '#...................#',
  '#...................#',
  '##########.##########',
];

// Level 2 — Bridge of Khazad-dûm. 41 wide × 13 tall. Three pillars in the
// open play area; cols 34-39 are the chasm with a 2-tile-wide bridge at
// rows 6-7; col 40 is solid ground (the far side). Race the dark fire from
// left to right.
// Two rows of four 3-wide pillars frame the chamber (top pillars 4 tall,
// bottom pillars 3 tall to leave a clear bottom corridor). Rubble in every
// horizontal lane: top corridor (row 1), bridge approach rows (6 & 7), and
// bottom corridor (row 11). Row-6 has an extra single block at col 17 that
// forces a down-and-up detour through row 7 (mid-map).
// Procedural Khazad-dûm layout. Open corridor with horizontally-repeating
// pillar blocks, plus a chasm + 2-row bridge on the right edge and a strip
// of solid ground past it (the win column). Designed for `cols × rows` where
// cols is large enough to fit ~ten pillar columns and at least an 8-tile
// chasm zone on the right. Token alphabet: '#' wall, '.' floor, '~' chasm
// (lethal for Frodo, blocked for enemies), 'B' bridge plank, all matching
// parseFixedMaze.
function buildKhazadDumLayout(cols, rows) {
  const g = Array.from({ length: rows }, () => new Array(cols).fill('#'));
  // Carve out the entire interior as floor first.
  for (let y = 1; y < rows - 1; y++) {
    for (let x = 1; x < cols - 1; x++) g[y][x] = '.';
  }

  // Chasm + bridge: the rightmost band of the map is impassable except for
  // a 2-row bridge through the middle. The final col is solid ground.
  const chasmStartX = cols - 7;
  const bridgeMidY = Math.floor(rows / 2);
  const bridgeRows = new Set([bridgeMidY - 1, bridgeMidY]);
  for (let y = 1; y < rows - 1; y++) {
    for (let x = chasmStartX; x < cols - 1; x++) {
      g[y][x] = bridgeRows.has(y) ? 'B' : '~';
    }
  }
  for (let y = 1; y < rows - 1; y++) g[y][cols - 1] = '.';

  // Pillar blocks — 3-wide columns of stone repeating every 7 tiles across
  // the playable corridor. Block bands are distributed vertically with open
  // gaps between, including a wider open band straddling the bridge so the
  // race lane stays clear.
  const pillarBlocks = [
    { fromY: 2,            toY: 4 },
    { fromY: 6,            toY: 8 },
    // (bridge corridor — open band rows bridgeMidY-2..bridgeMidY+1)
    { fromY: bridgeMidY + 3, toY: bridgeMidY + 5 },
    { fromY: bridgeMidY + 7, toY: bridgeMidY + 9 },
  ];
  const pillarSpacing = 7;
  const pillarWidth = 3;
  for (const block of pillarBlocks) {
    const fromY = Math.max(1, block.fromY);
    const toY = Math.min(rows - 2, block.toY);
    for (let py = fromY; py <= toY; py++) {
      for (let px = 5; px + pillarWidth <= chasmStartX - 1; px += pillarSpacing) {
        for (let dx = 0; dx < pillarWidth; dx++) g[py][px + dx] = '#';
      }
    }
  }

  return g.map(row => row.join(''));
}

const MAZE_KHAZAD_DUM = buildKhazadDumLayout(123, 26);

// Level 3 — Amon Hen. 20 wide × 60 tall vertical forest. Hand-tuned obstacle
// placement creates a meandering navigable path from spawn (top) to the elven
// boats (bottom). Trees ('O'), bushes ('b'), and logs ('l') are all
// impassable; '~' is river water (walkable but lethal, like a chasm); 'W' is
// a boat tile (walkable + triggers level-clear). Side columns (1 and 18) are
// peppered with obstacles so the player can't just hug an edge and sprint
// straight down — the path must wind through the interior. Obstacle shapes
// are deliberately varied (1x1, 1x3 verticals, 2x2 clumps, 3x3 blocks,
// L-shapes, horizontal logs) so no repeating pattern is visible.
function buildAmonHenLayout() {
  const cols = 20, rows = 60;
  const g = Array.from({ length: rows }, () => Array(cols).fill('.'));

  // Top + side borders. Bottom is water (set below), so no bottom wall row.
  for (let x = 0; x < cols; x++) g[0][x] = '#';
  for (let y = 0; y < rows; y++) {
    g[y][0] = '#';
    g[y][cols - 1] = '#';
  }

  const set = (x, y, ch) => {
    if (y > 0 && y < rows - 2 && x > 0 && x < cols - 1 && g[y][x] === '.') g[y][x] = ch;
  };
  const rect = (x, y, w, h, ch) => {
    for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) set(x + dx, y + dy, ch);
  };
  const log3 = (x, y) => { for (let i = 0; i < 3; i++) set(x + i, y, 'l'); };
  // L-shape: w wide, h tall, corner tile is the bend. e.g. 'tl' = horizontal
  // run along the top + vertical run down the left, like the letter L mirrored.
  const Lshape = (x, y, w, h, ch, corner) => {
    if (corner === 'tl') { rect(x, y, w, 1, ch); rect(x, y, 1, h, ch); }
    else if (corner === 'tr') { rect(x, y, w, 1, ch); rect(x + w - 1, y, 1, h, ch); }
    else if (corner === 'bl') { rect(x, y + h - 1, w, 1, ch); rect(x, y, 1, h, ch); }
    else if (corner === 'br') { rect(x, y + h - 1, w, 1, ch); rect(x + w - 1, y, 1, h, ch); }
  };

  // Side blockers: cols 1 and 18 — single tiles every 3-4 rows so neither
  // edge column can be used as a 60-tile-long sprint lane. Types alternate
  // between bush ('b') and tree ('O') for visual variety.
  const sideL = [[1,4,'b'],[1,7,'O'],[1,11,'b'],[1,15,'O'],[1,19,'b'],[1,23,'O'],[1,27,'b'],[1,31,'O'],[1,35,'b'],[1,39,'O'],[1,43,'b'],[1,47,'O'],[1,51,'b'],[1,55,'O']];
  const sideR = [[18,5,'O'],[18,9,'b'],[18,13,'O'],[18,17,'b'],[18,21,'O'],[18,25,'b'],[18,29,'O'],[18,33,'b'],[18,37,'O'],[18,41,'b'],[18,45,'O'],[18,49,'b'],[18,53,'O'],[18,56,'b']];
  for (const [x, y, ch] of sideL) set(x, y, ch);
  for (const [x, y, ch] of sideR) set(x, y, ch);

  // Interior — each row-band uses a different obstacle vocabulary to break
  // up the pattern. Frodo and Boromir spawn in the top three open rows.

  // Rows 4-9: light forest — 2x2 clump, 1x3 vertical tree line, a stray log.
  rect(5, 4, 2, 2, 'O');
  set(13, 5, 'b');
  rect(11, 5, 1, 3, 'O');
  log3(8, 7);
  set(15, 8, 'b');
  rect(3, 9, 2, 1, 'O');                 // 2x1 horizontal pair

  // Rows 10-15: L-shapes and a log barrier.
  Lshape(13, 10, 4, 2, 'O', 'tr');
  set(7, 11, 'b');
  set(5, 12, 'b');
  rect(8, 13, 2, 2, 'O');
  set(3, 13, 'b');
  log3(15, 14);

  // Rows 16-20: zigzag — staggered clusters force diagonal weaving.
  Lshape(3, 16, 3, 2, 'O', 'bl');
  set(10, 16, 'b');
  rect(14, 17, 2, 3, 'O');               // 2x3 vertical cluster
  set(7, 18, 'b');
  set(11, 19, 'O'); set(12, 19, 'O');
  log3(2, 20);

  // Rows 21-26: 3x3 central forest block — must be skirted on the left or right.
  rect(8, 22, 3, 3, 'O');
  set(5, 22, 'b');
  set(15, 22, 'b');
  set(13, 24, 'O');
  set(3, 25, 'O'); set(4, 25, 'O'); set(3, 26, 'O');   // small L
  set(16, 25, 'b');
  log3(14, 26);

  // Rows 27-32: staircase + log section in the mid-forest gauntlet.
  set(6, 27, 'O'); set(7, 27, 'O');
  set(11, 27, 'b');
  set(13, 28, 'O'); set(14, 28, 'O');
  set(4, 29, 'b');
  set(16, 29, 'O');
  log3(6, 30);                           // log at (6-8, 30)
  set(13, 30, 'b');
  set(5, 31, 'O'); set(6, 31, 'O');
  set(15, 31, 'b');
  set(11, 32, 'O'); set(12, 32, 'O');
  set(3, 32, 'b');

  // Rows 33-38: mirrored L-shapes, a long horizontal tree pair.
  Lshape(4, 33, 3, 2, 'O', 'tl');
  set(11, 33, 'b');
  set(14, 34, 'O'); set(15, 34, 'O'); set(14, 35, 'O');
  set(7, 35, 'b'); set(8, 35, 'b');
  set(11, 36, 'O');
  log3(2, 37);
  set(13, 37, 'O');
  set(9, 38, 'O'); set(10, 38, 'O');

  // Rows 39-44: tall vertical tree lines + a 3-wide log.
  rect(5, 39, 1, 4, 'O');                // 1x4 vertical
  rect(14, 40, 1, 3, 'O');               // 1x3 vertical
  set(10, 40, 'b');
  set(8, 41, 'O'); set(9, 41, 'O');
  set(11, 42, 'b'); set(12, 42, 'b');
  set(16, 43, 'b');
  log3(8, 44);
  set(3, 44, 'b');

  // Rows 45-50: reverse-diagonal staircase pulling movement right-to-left.
  set(15, 45, 'O'); set(16, 45, 'O');
  set(12, 46, 'O'); set(13, 46, 'O');
  set(8, 47, 'O'); set(9, 47, 'O');
  set(4, 48, 'O'); set(5, 48, 'O');
  set(11, 48, 'b');
  set(15, 49, 'O');
  set(2, 50, 'b'); set(3, 50, 'b');
  set(13, 50, 'O'); set(14, 50, 'O');

  // Rows 51-56: final winding section before the river.
  set(7, 51, 'b');
  log3(10, 51);
  set(16, 52, 'b');
  set(4, 52, 'O'); set(5, 52, 'O');
  set(9, 53, 'b'); set(10, 53, 'b');
  set(13, 53, 'O'); set(14, 53, 'O');
  set(6, 54, 'O'); set(7, 54, 'O');
  set(16, 54, 'b');
  set(11, 55, 'b');
  set(3, 55, 'O');
  set(8, 56, 'b'); set(15, 56, 'b');

  // River bank: row 58 = water with 3 elven boats (each 2 tiles wide).
  // Row 59 = open water (dead end, decorative).
  for (let x = 1; x < cols - 1; x++) g[58][x] = '~';
  g[58][3] = 'W'; g[58][4] = 'W';
  g[58][9] = 'W'; g[58][10] = 'W';
  g[58][15] = 'W'; g[58][16] = 'W';
  for (let x = 1; x < cols - 1; x++) g[59][x] = '~';

  return g.map(row => row.join(''));
}
const MAZE_AMON_HEN = buildAmonHenLayout();

// Deterministic PRNG (Mulberry32) — used to scatter L4 hazards reproducibly
// so the marsh looks visually random but is the same layout every run.
function mulberry32(seed) {
  return function () {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Level 4 — The Dead Marshes. 60 wide × 22 tall. Hazards are scattered with a
// deterministic PRNG so the field looks naturally chaotic (no grid lines, no
// clean rectangles). Tile vocabulary (in addition to '#' walls and '.' peat):
//   '~' water/corpse pool   — instant death (chasm semantics)
//   '*' corpse-face hazard  — lingering within 1 tile for 2.5s = trance death.
//                             Ring-pulse moments make these lethal at radius 2.
//   '1' sinking-A platform  — walkable when group A is "up" (4s cycle), water
//                             death when "down".
//   '2' sinking-B platform  — same, group B offset by 2s.
//   '^' flame tile          — single-tile wisp; walkable when off, death when
//                             lit. Each flame is at least 3 tiles from any
//                             other flame so they read as discrete wisps,
//                             never lines or grids.
//   '>' escape goal         — win condition.
//   'F' Frodo spawn marker  — walkable peat.
//   's' Sam spawn marker    — walkable peat.
//   'm' Sméagol spawn       — walkable peat.
function buildDeadMarshLayout() {
  const cols = 60, rows = 22;
  // Water-first marsh: fill the entire interior with `~`, then carve a network
  // of hand-designed winding peat paths through it. Paths are deterministic —
  // no random wiggle — they zigzag because the waypoints zigzag.
  const g = Array.from({ length: rows }, () => Array(cols).fill('~'));

  // Border walls (outer ring).
  for (let x = 0; x < cols; x++) {
    g[0][x] = '#';
    g[rows - 1][x] = '#';
  }
  for (let y = 0; y < rows; y++) {
    g[y][0] = '#';
    g[y][cols - 1] = '#';
  }

  // carve(x, y) — convert a single tile to peat if it's inside the interior.
  const carve = (x, y) => {
    if (x <= 0 || x >= cols - 1 || y <= 0 || y >= rows - 1) return;
    if (g[y][x] === '#') return;
    g[y][x] = '.';
  };

  // 2×2 block at (cx, cy) — used as the "brush" along path waypoints so the
  // routes are 2 tiles wide (walkable but pinched).
  const carveBlock = (cx, cy, w = 2) => {
    for (let dy = 0; dy < w; dy++) for (let dx = 0; dx < w; dx++) carve(cx + dx, cy + dy);
  };

  // carvePath(pts) — for each waypoint pair, walk a deterministic stepped
  // Manhattan route (no randomness) and stamp a brush at each step. The brush
  // size oscillates between 2 and 1 every 3 steps so corridors pulse from a
  // 2-wide lane down to a single-tile pinch, then back — harder to navigate
  // without breaking connectivity (the spine tile is always carved, and the
  // solvability bridge below repairs any path that does end up isolated).
  // Step bias: always advance the larger remaining axis first, so a long run
  // doesn't zigzag pointlessly between consecutive waypoints.
  const carvePath = (pts) => {
    let stepCount = 0;
    const widthFor = () => (Math.floor(stepCount / 3) % 2 === 0) ? 2 : 1;
    for (let i = 0; i < pts.length - 1; i++) {
      let x = pts[i].x, y = pts[i].y;
      const tx = pts[i + 1].x, ty = pts[i + 1].y;
      carveBlock(x, y, widthFor());
      let guard = 0;
      while ((x !== tx || y !== ty) && guard++ < 400) {
        const remX = Math.abs(tx - x);
        const remY = Math.abs(ty - y);
        if (remX >= remY && remX > 0) x += Math.sign(tx - x);
        else y += Math.sign(ty - y);
        stepCount++;
        carveBlock(x, y, widthFor());
      }
    }
  };

  // Three winding paths from spawn (left) to goal (right). Each path zigzags
  // hard so it's never a straight line. Paths A and C swing into the top /
  // bottom halves of the bog; path B threads through the Sméagol guide-anchor
  // band (y ≈ 9–13) so his BFS waypoints stay reachable on peat.
  const pathA = [ // upper, dramatic zigzag through rows 3–8
    { x: 2, y: 10 }, { x: 5, y: 8 }, { x: 5, y: 5 }, { x: 10, y: 5 },
    { x: 10, y: 8 }, { x: 14, y: 8 }, { x: 14, y: 3 }, { x: 20, y: 3 },
    { x: 20, y: 8 }, { x: 26, y: 8 }, { x: 26, y: 4 }, { x: 32, y: 4 },
    { x: 32, y: 8 }, { x: 38, y: 8 }, { x: 38, y: 3 }, { x: 44, y: 3 },
    { x: 44, y: 8 }, { x: 50, y: 8 }, { x: 50, y: 4 }, { x: 54, y: 4 },
    { x: 54, y: 9 }, { x: 57, y: 9 }, { x: 57, y: 10 },
  ];
  const pathB = [ // middle — winds around y=10 through Sméagol's anchor band
    { x: 2, y: 10 }, { x: 5, y: 10 }, { x: 8, y: 12 }, { x: 12, y: 12 },
    { x: 12, y: 9 },  { x: 16, y: 9 }, { x: 16, y: 13 }, { x: 22, y: 13 },
    { x: 22, y: 9 }, { x: 28, y: 9 }, { x: 28, y: 13 }, { x: 34, y: 13 },
    { x: 34, y: 9 }, { x: 40, y: 9 }, { x: 40, y: 13 }, { x: 46, y: 13 },
    { x: 46, y: 9 }, { x: 52, y: 9 }, { x: 52, y: 12 }, { x: 56, y: 12 },
    { x: 56, y: 10 }, { x: 57, y: 10 },
  ];
  const pathC = [ // lower, dramatic zigzag through rows 13–18
    { x: 2, y: 10 }, { x: 5, y: 13 }, { x: 5, y: 17 }, { x: 10, y: 17 },
    { x: 10, y: 14 }, { x: 14, y: 14 }, { x: 14, y: 18 }, { x: 20, y: 18 },
    { x: 20, y: 14 }, { x: 26, y: 14 }, { x: 26, y: 18 }, { x: 32, y: 18 },
    { x: 32, y: 14 }, { x: 38, y: 14 }, { x: 38, y: 18 }, { x: 44, y: 18 },
    { x: 44, y: 14 }, { x: 50, y: 14 }, { x: 50, y: 18 }, { x: 54, y: 18 },
    { x: 54, y: 11 }, { x: 57, y: 11 }, { x: 57, y: 10 },
  ];
  carvePath(pathA);
  carvePath(pathB);
  carvePath(pathC);

  // Cross-connections — narrow N-S spurs that let the player jump between
  // paths mid-traverse instead of being locked into one lane.
  const crossings = [
    [10, 5, 10, 17],  // path A row 5 → path C row 17 (passes path B at y≈9–13)
    [22, 4, 22, 18],
    [34, 4, 34, 18],
    [46, 4, 46, 18],
  ];
  for (const [x1, y1, x2, y2] of crossings) {
    const yStart = Math.min(y1, y2), yEnd = Math.max(y1, y2);
    for (let y = yStart; y <= yEnd; y++) carve(x1, y);
  }

  // Spawn alcove + goal alcove — a small cluster of peat so Frodo, Sam, and
  // Sméagol have room to stand at the start, and the player has breathing
  // room to spot the exit at the end.
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = 0; dx <= 4; dx++) carve(1 + dx, 10 + dy);
  }
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -4; dx <= 0; dx++) carve(cols - 2 + dx, 10 + dy);
  }

  // Hide-bushes ('h') — low reedy shrubs scattered deterministically on land
  // ('.') tiles only. Walkable; the renderer draws them over entities so
  // anyone standing on one is concealed up to ~25%. Spawn/goal alcoves are
  // skipped so the player isn't crammed into a bush at start or finish.
  const inAlcove = (x, y) => {
    if (y < 9 || y > 11) return false;
    return (x >= 1 && x <= 5) || (x >= cols - 6 && x <= cols - 2);
  };
  for (let y = 2; y < rows - 2; y++) {
    for (let x = 1; x < cols - 1; x++) {
      if (g[y][x] !== '.') continue;
      if (inAlcove(x, y)) continue;
      if (((x * 7 + y * 11 + 3) % 6) !== 0) continue;
      g[y][x] = 'h';
    }
  }

  // Spawns + goal — placed last so they're definitely on peat.
  g[10][2] = 'F';
  g[11][2] = 's';
  g[10][5] = 'm';
  g[10][cols - 2] = '>';

  // Solvability bridge — water is always lethal, so the goal must be reachable
  // over non-water tiles. If the carved paths get disrupted (they shouldn't,
  // by construction, but the wiggle could miss a corner), this safety net
  // converts a water tile adjacent to the spawn-reachable region to peat
  // until the goal is reachable. Deterministic given the seed.
  const NEIGH = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const sx = 2, sy = 10, gx = cols - 2, gy = 10;
  const findReach = () => {
    const seen = new Set([`${sx},${sy}`]);
    const q = [[sx, sy]];
    while (q.length) {
      const [x, y] = q.shift();
      for (const [dx, dy] of NEIGH) {
        const nx = x + dx, ny = y + dy;
        const key = `${nx},${ny}`;
        if (seen.has(key)) continue;
        if (nx <= 0 || nx >= cols - 1 || ny <= 0 || ny >= rows - 1) continue;
        if (g[ny][nx] === '#' || g[ny][nx] === '~') continue;
        seen.add(key);
        q.push([nx, ny]);
      }
    }
    return seen;
  };
  let reach = findReach();
  let safety = 400;
  while (!reach.has(`${gx},${gy}`) && safety-- > 0) {
    let bridged = false;
    for (let y = 1; y < rows - 1 && !bridged; y++) {
      for (let x = 1; x < cols - 1 && !bridged; x++) {
        if (g[y][x] !== '~') continue;
        for (const [dx, dy] of NEIGH) {
          if (reach.has(`${x + dx},${y + dy}`)) {
            g[y][x] = '.';
            bridged = true;
            break;
          }
        }
      }
    }
    if (!bridged) break;
    reach = findReach();
  }

  return g.map(row => row.join(''));
}
const MAZE_DEAD_MARSHES = buildDeadMarshLayout();

// L5 Black Gate — 25 × 36 vertical-scroll map.
//
// The path is a winding 3-wide road that enters from the bottom-LEFT, snakes
// wall-to-wall four times, and exits up through the centred gate opening.
// Because each horizontal arm of the snake touches a side wall, the path
// fully partitions the hill region into 5 bands. Frodo (spawning bottom-RIGHT)
// must cross the path FOUR times to reach the top-left lookout, timing each
// crossing between Haradrim in the marching column.
//
// Hill terrain is tiered by colour:
//   'q' fast hill  (lightest) — 75% movement
//   'r' medium hill           — 50% movement (default fill)
//   'p' slow hill             — 25% movement
// Tiers are scattered deterministically by a position hash so the layout is
// stable across runs but visually broken up.
//
// Tile chars:
//   'G' gate iron        — wall, dark iron with corner rivets
//   'o' gate opening     — wall, dark threshold with red glow ("into Mordor")
//   '.' path             — walkable, smooth trodden ash (full speed)
//   'q'/'r'/'p' hill     — walkable tiers (see speeds above)
//   'L' lookout          — walkable; trigger for there-and-back
//
// The Haradrim follow the path by waypoint, so the centerline is defined
// here in one place and reused both by the carver and by the marching AI
// (see BLACK_GATE_NEXT_ON_PATH below).

const BLACK_GATE_PATH_WAYPOINTS = [
  { x:  2, y: 34 },   // bottom-LEFT spawn — Haradrim enter here
  { x:  2, y: 29 },   // up the left wall
  { x: 22, y: 29 },   // across to right wall (Frodo crossing #1)
  { x: 22, y: 23 },   // up the right wall
  { x:  2, y: 23 },   // back to left wall (Frodo crossing #2)
  { x:  2, y: 17 },   // up
  { x: 22, y: 17 },   // across to right (Frodo crossing #3)
  { x: 22, y: 11 },   // up
  { x: 12, y: 11 },   // turn in toward the gate column (Frodo crossing #4)
  { x: 12, y:  3 },   // up to the threshold (next step is 'o' gate iron)
];

// Expand a waypoint polyline into the full sequence of tile coords it passes
// through. Each consecutive pair of returned tiles differs by exactly one
// step in x OR y, so the marching AI can read "what's my next tile?" with no
// pathfinding. Used both at maze build time (3x3 carve at each tile) and at
// runtime (Haradrim navigation).
function expandPath(waypoints) {
  const tiles = [];
  const push = (x, y) => {
    const last = tiles[tiles.length - 1];
    if (!last || last.x !== x || last.y !== y) tiles.push({ x, y });
  };
  for (let i = 0; i < waypoints.length - 1; i++) {
    const a = waypoints[i], b = waypoints[i + 1];
    push(a.x, a.y);
    let x = a.x, y = a.y;
    while (x !== b.x || y !== b.y) {
      if (x !== b.x) x += Math.sign(b.x - x);
      else y += Math.sign(b.y - y);
      push(x, y);
    }
  }
  return tiles;
}
const BLACK_GATE_PATH_TILES = expandPath(BLACK_GATE_PATH_WAYPOINTS);
// "x,y" -> next {x,y} along the path. Haradrim AI looks up its current tile
// to find where to step next. Tiles at the very end map to undefined.
const BLACK_GATE_NEXT_ON_PATH = (() => {
  const m = new Map();
  for (let i = 0; i < BLACK_GATE_PATH_TILES.length - 1; i++) {
    const t = BLACK_GATE_PATH_TILES[i];
    m.set(`${t.x},${t.y}`, BLACK_GATE_PATH_TILES[i + 1]);
  }
  return m;
})();

function buildBlackGateLayout() {
  const cols = 25, rows = 36;
  const g = Array.from({ length: rows }, () => Array(cols).fill('r'));

  // Outer border walls.
  for (let x = 0; x < cols; x++) { g[0][x] = '#'; g[rows - 1][x] = '#'; }
  for (let y = 0; y < rows; y++) { g[y][0] = '#'; g[y][cols - 1] = '#'; }

  // Black Gate iron + opening — rows 0-2. The opening at cols 11-13 aligns
  // with where the path's final segment reaches the threshold, so the column
  // reads as marching straight into Mordor.
  const openStart = 11, openEnd = 13;
  for (let y = 0; y <= 2; y++) {
    for (let x = 1; x < cols - 1; x++) {
      g[y][x] = (x >= openStart && x <= openEnd) ? 'o' : 'G';
    }
  }

  // Tier scatter — uneven distribution across all hill tiles. Skewed toward
  // medium, with smaller pockets of fast and slow.
  for (let y = 3; y < rows - 1; y++) {
    for (let x = 1; x < cols - 1; x++) {
      if (g[y][x] !== 'r') continue;
      const h = (x * 73 + y * 31) % 20;
      if (h < 3) g[y][x] = 'q';        // 15% fast
      else if (h < 15) g[y][x] = 'r';  // 60% medium
      else g[y][x] = 'p';              // 25% slow
    }
  }

  // Impassable rocks scattered across the hills — tactical obstacles Frodo
  // has to route around. Dense enough (~15%) that hill traversal is a real
  // choice, but the path is always carved clear afterward. Spawn and
  // lookout 2-tile radii stay open so the run never starts boxed-in.
  for (let y = 3; y < rows - 1; y++) {
    for (let x = 1; x < cols - 1; x++) {
      if (g[y][x] !== 'q' && g[y][x] !== 'r' && g[y][x] !== 'p') continue;
      if (Math.abs(x - 22) + Math.abs(y - 33) <= 2) continue;
      if (Math.abs(x -  4) + Math.abs(y -  4) <= 2) continue;
      const h = (x * 113 + y * 47) % 100;
      if (h < 15) g[y][x] = 'X';
    }
  }

  // Carve the 3-wide path. 3x3 block at each centerline tile gives a clean
  // 3-tile-thick band on both vertical and horizontal segments, and smooth
  // rounded inside corners at turns. Border walls / gate iron / opening
  // tiles are preserved.
  const carveBlock = (cx, cy) => {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const x = cx + dx, y = cy + dy;
        if (x <= 0 || x >= cols - 1 || y <= 0 || y >= rows - 1) continue;
        if (g[y][x] === '#' || g[y][x] === 'G' || g[y][x] === 'o') continue;
        g[y][x] = '.';
      }
    }
  };
  for (const t of BLACK_GATE_PATH_TILES) carveBlock(t.x, t.y);

  // Lookout — top-LEFT island, the farthest point from Frodo's bottom-right
  // spawn. Reaching it requires all four path crossings.
  g[4][4] = 'L';

  // Spawn markers — Frodo, Sam, Sméagol on hill tiles in the bottom-right
  // corner. F/s/m are walkable + register the spawn coords; parseFixedMaze
  // also adds them to hillSpeed so they render as hill terrain.
  g[33][22] = 'F';
  g[33][21] = 's';
  g[33][23] = 'm';

  return g.map(row => row.join(''));
}
const MAZE_BLACK_GATE = buildBlackGateLayout();

// L6 Henneth Annûn — forest ambush. Frodo + Sam run north through Ithilien
// while Faramir's rangers shoot from the bushes, panicked Haradrim flee /
// chase, and two Oliphaunts trample lanes across the map. Map is 25×40,
// scrolling vertically. Spawn bottom-center, Faramir's overlook top-center,
// Ring pickup roughly halfway. Cover is two flavors:
//   'c'  walkable bush — slows Frodo, blocks arrows, breaks Haradrim LOS.
//   'O'  tree — impassable, blocks arrows, trampled into floor by Oliphaunts.
function buildHennethAnnunLayout() {
  const cols = 25, rows = 40;
  const g = Array.from({ length: rows }, () => Array(cols).fill('.'));

  // Border walls.
  for (let x = 0; x < cols; x++) { g[0][x] = '#'; g[rows - 1][x] = '#'; }
  for (let y = 0; y < rows; y++) { g[y][0] = '#'; g[y][cols - 1] = '#'; }

  // Procedural scatter of trees + bushes through the middle band. The dark
  // 'X' impassable-rock tiles were reading as pools of water against the
  // mossy floor, so all impassables are trees now. Densities: ~22% trees,
  // ~20% bushes (the old rock budget rolled into trees).
  for (let y = 4; y < rows - 5; y++) {
    for (let x = 1; x < cols - 1; x++) {
      const h = Math.random();
      if (h < 0.22) g[y][x] = 'O';
      else if (h < 0.42) g[y][x] = 'c';
    }
  }

  // Bottom 4 playable rows — bushy with open lanes so the player can pick
  // a route out of the spawn pocket. Trees stay sparse so neither side is
  // walled off. Bushes still dominate, giving cover wherever they choose
  // to step. Rocks were rolled into trees for the same readability reason.
  for (let y = rows - 5; y < rows - 1; y++) {
    for (let x = 1; x < cols - 1; x++) {
      const h = Math.random();
      if (h < 0.13) g[y][x] = 'O';      // ~13% trees (was 8% trees + 5% rocks)
      else if (h < 0.55) g[y][x] = 'c'; // ~42% bushes
      // else: open floor
    }
  }

  // Faramir's overlook — open rocky shelf at the top of the map. No trees
  // above the V; the elevation reads "high stone ridge" via a different
  // floor tint in the renderer.
  const goalX = 12, goalY = 2;
  g[goalY][goalX] = '>';

  // Final chokepoint — a very wide, flat inverted "V" of trees pointing at
  // the goal. The base of the V is a near-full-width tree line spanning
  // cols 2–22, leaving ONLY col 1 (farthest left) and col 23 (farthest
  // right) open. Above the base, shoulders + apex give the silhouette its
  // V shape so the player can read "go around the peak."
  // Row 4 — apex (3-tile peak): cols 11,12,13
  // Row 5 — shoulders splayed out: cols 8,9,10 and 14,15,16
  // Row 6 — flat base: cols 2–7 and 17–22 (only col 1 and col 23 passable)
  // Tiles are 'X' (impassable rock) rather than 'O' (tree) on purpose:
  // Oliphaunts trample treeTiles into floor as they charge, which would
  // collapse this chokepoint. impassableHillTiles are NOT in the trample
  // loop, so the V survives every Oliphaunt charge — the player can rely
  // on it as permanent terrain.
  for (const x of [11, 12, 13]) g[4][x] = 'X';
  for (const x of [8, 9, 10, 14, 15, 16]) g[5][x] = 'X';
  for (let x = 2; x <= 7; x++) g[6][x] = 'X';
  for (let x = 17; x <= 22; x++) g[6][x] = 'X';
  // Guarantee the edge corridors stay walkable — procedural scatter could
  // otherwise drop a tree at col 1 or col 23 and seal the level off.
  for (let y = 4; y <= 10; y++) {
    if (g[y][1]       !== '#') g[y][1]       = '.';
    if (g[y][cols - 2] !== '#') g[y][cols - 2] = '.';
  }
  // Wipe everything (trees, bushes, rocks) out of rows 1–3 above the V. The
  // rocky ridge is an open shelf — no forest growth survives this high up.
  // The renderer tints rows 0–5 with rocky-stone colours to sell the
  // elevation. The V itself (rows 4–6) is preserved by running this BEFORE
  // it would matter and only touching rows 1–3.
  for (let y = 1; y <= 3; y++) {
    for (let x = 1; x < cols - 1; x++) {
      if (g[y][x] === 'O' || g[y][x] === 'X' || g[y][x] === 'c') g[y][x] = '.';
    }
  }

  // Ring pickup — roughly halfway up, in a small clearing so it's spottable.
  const ringX = 12, ringY = 20;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const x = ringX + dx, y = ringY + dy;
      if (g[y][x] === 'O' || g[y][x] === 'c') g[y][x] = '.';
    }
  }
  g[ringY][ringX] = 'R';

  // Spawn area — clear a 5×5 footprint AND make it a bush patch so Frodo +
  // Sam start standing in cover. Trees / rocks rolled by the scatter get
  // overwritten with bushes; Frodo and Sam are placed in the middle.
  const spawnX = 12, spawnY = 37;
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      const x = spawnX + dx, y = spawnY + dy;
      if (y > 0 && y < rows - 1 && x > 0 && x < cols - 1) {
        g[y][x] = 'c';
      }
    }
  }
  // Frodo and Sam markers — parser flags them as walkable spawn tiles; we
  // augment them as bushes in startForestLevel so the hide check works.
  g[spawnY][spawnX] = 'F';
  g[spawnY][spawnX - 1] = 's';

  return g.map(row => row.join(''));
}
const MAZE_HENNETH_ANNUN = buildHennethAnnunLayout();

// Level 7 — Osgiliath. Rectangular 90×22 ruin: Frodo + Faramir's escort march
// left-to-right through dense Gondor ruins, cross a river bridge at the centre,
// and reach the sewer gate on the far east. Nazgûl streak overhead; on every
// other pass a building collapses sending rubble onto the street. Stay in
// Faramir's escort radius to survive. See L7.md for the full design.

// Zigzag corridor layout. The west bank forces the player north → center →
// south → center, the east bank mirrors south → center → north → sewer.
// Buildings ('M') fill every dead zone so the map feels like a city, not a
// cavern. Connectors (2-col vertical passages) are the only routes between
// the north/south lanes and the center band.
function buildOsgiliathLayout() {
  const cols = 90, rows = 22;

  // River band
  const riverL = 40, riverR = 52;
  const bridgeTop = 8, bridgeBot = 12; // bridge rows match center corridor

  const g = Array.from({ length: rows }, () => new Array(cols).fill('#'));
  const inb = (x, y) => x >= 0 && y >= 0 && x < cols && y < rows;

  // Carve a rectangle as open floor (or any token).
  const carve = (x0, y0, w, h, t = '.') => {
    for (let y = y0; y < y0 + h; y++)
      for (let x = x0; x < x0 + w; x++)
        if (inb(x, y)) g[y][x] = t;
  };
  // Stamp marble building walls onto '#' cells only.
  const bldg = (x0, y0, w, h) => {
    for (let y = y0; y < y0 + h; y++)
      for (let x = x0; x < x0 + w; x++)
        if (inb(x, y) && g[y][x] === '#') g[y][x] = 'M';
  };

  // ── River & bridge ──────────────────────────────────────────────────────
  for (let y = 1; y <= 20; y++)
    for (let x = riverL; x <= riverR; x++)
      g[y][x] = (y >= bridgeTop && y <= bridgeBot) ? 'B' : '~';
  for (let x = riverL; x <= riverR; x++) {
    if (inb(x, bridgeTop - 1)) g[bridgeTop - 1][x] = 'w'; // row 7
    if (inb(x, bridgeBot + 1)) g[bridgeBot + 1][x] = 'w'; // row 13
  }

  // ── West bank ───────────────────────────────────────────────────────────
  // Left vertical corridor — spawn zone and first connector (cols 1-6, rows 3-17)
  carve(1, 3, 6, 15);

  // Zone W1: north lane cols 7-15 rows 3-6; south lane rows 14-17
  carve(7,  3, 9, 4); // north lane W1
  carve(7, 14, 9, 4); // south lane W1
  // Zone W1 center (cols 7-14, rows 7-13) — four 3×3 buildings with cross alleys.
  carve(7, 10, 8, 1);   // horizontal alley at row 10 (north↔south shortcut)
  carve(10, 7, 2, 7);   // vertical alley at cols 10-11 (connects lanes)
  bldg(7, 7, 3, 3);     // W1-top-left
  bldg(12, 7, 3, 3);    // W1-top-right
  bldg(7, 11, 3, 3);    // W1-bot-left
  bldg(12, 11, 3, 3);   // W1-bot-right

  // Connector A: cols 15-16, rows 3-17
  carve(15, 3, 2, 15);

  // Zone W2: center corridor cols 17-25 rows 8-12
  carve(17, 8, 9, 5);
  // W2 north: two buildings with 1-tile alley at col 21
  carve(21, 3, 1, 5);
  bldg(17, 3, 4, 5);
  bldg(22, 3, 4, 5);
  // W2 south: two buildings with 1-tile alley at col 21
  carve(21, 13, 1, 5);
  bldg(17, 13, 4, 5);
  bldg(22, 13, 4, 5);

  // Connector B: cols 25-26, rows 3-17
  carve(25, 3, 2, 15);

  // Zone W3: north lane cols 27-34 rows 3-6; south lane rows 14-17
  carve(27,  3, 8, 4); // north lane W3
  carve(27, 14, 8, 4); // south lane W3
  // W3 center (cols 27-33, rows 7-13) — four 3×3 buildings with cross alleys
  carve(27, 10, 7, 1);  // horizontal alley at row 10
  carve(30, 7, 1, 7);   // vertical alley at col 30
  bldg(27, 7, 3, 3);    bldg(31, 7, 3, 3);   // W3 top pair
  bldg(27, 11, 3, 3);   bldg(31, 11, 3, 3);  // W3 bottom pair

  // Connector C: cols 34-35, rows 3-17
  carve(34, 3, 2, 15);

  // Bridge approach: cols 36-39, rows 8-12 (walkable center)
  carve(36, 8, 4, 5);
  // Bridge approach walls — split into upper/lower bands with a 1-tile alley
  carve(36, 5, 4, 1);   // horizontal alley at row 5 (north block)
  bldg(36, 3, 4, 2);    bldg(36, 6, 4, 2);   // north approach: 2 flat buildings
  carve(36, 15, 4, 1);  // horizontal alley at row 15 (south block)
  bldg(36, 13, 4, 2);   bldg(36, 16, 4, 2);  // south approach: 2 flat buildings

  // ── East bank ───────────────────────────────────────────────────────────
  // Bridge exit: cols 53-57, rows 8-12 (walkable center)
  carve(53, 8, 5, 5);
  // Bridge exit walls — split with horizontal alleys
  carve(53, 5, 5, 1);   // alley at row 5
  bldg(53, 3, 5, 2);    bldg(53, 6, 5, 2);   // north exit: 2 buildings
  carve(53, 15, 5, 1);  // alley at row 15
  bldg(53, 13, 5, 2);   bldg(53, 16, 5, 2);  // south exit: 2 buildings

  // Connector D: cols 57-58, rows 3-17
  carve(57, 3, 2, 15);

  // Zone E1: south lane first (mirror west). cols 59-66 rows 14-17; north lane rows 3-6
  carve(59,  3, 8, 4); // north lane E1
  carve(59, 14, 8, 4); // south lane E1
  // E1 center (cols 59-65, rows 7-13) — four 3×3 buildings with cross alleys
  carve(59, 10, 7, 1);  // horizontal alley at row 10
  carve(62, 7, 1, 7);   // vertical alley at col 62
  bldg(59, 7, 3, 3);    bldg(63, 7, 3, 3);   // E1 top pair
  bldg(59, 11, 3, 3);   bldg(63, 11, 3, 3);  // E1 bottom pair

  // Connector E: cols 66-67, rows 3-17
  carve(66, 3, 2, 15);

  // Zone E2: center corridor cols 68-75 rows 8-12
  carve(68, 8, 8, 5);
  // E2 north: two buildings with 1-tile alley at col 72
  carve(72, 3, 1, 5);
  bldg(68, 3, 4, 5);    bldg(73, 3, 3, 5);
  // E2 south: two buildings with 1-tile alley at col 72
  carve(72, 13, 1, 5);
  bldg(68, 13, 4, 5);   bldg(73, 13, 3, 5);

  // Connector F: cols 75-76, rows 3-17
  carve(75, 3, 2, 15);

  // Zone E3: north lane cols 77-84 rows 3-6; south lane rows 14-17
  carve(77,  3, 8, 4); // north lane E3
  carve(77, 14, 8, 4); // south lane E3
  // E3 center (cols 77-83, rows 7-13) — four 3×3 buildings with cross alleys
  carve(77, 10, 7, 1);  // horizontal alley at row 10
  carve(80, 7, 1, 7);   // vertical alley at col 80
  bldg(77, 7, 3, 3);    bldg(81, 7, 3, 3);   // E3 top pair
  bldg(77, 11, 3, 3);   bldg(81, 11, 3, 3);  // E3 bottom pair

  // Connector G: cols 84-85, rows 3-17
  carve(84, 3, 2, 15);

  // Sewer approach: cols 85-88, rows 8-12
  carve(85, 8, 4, 5);

  // Sewer gate: cols 87-88, rows 9-11
  for (let y = 9; y <= 11; y++) for (let x = 87; x <= 88; x++) if (inb(x, y)) g[y][x] = '>';

  // ── Rubble cover (hide bushes, 'h') in corridors ───────────────────────
  const bushPts = [
    // Left corridor
    [3, 5], [5, 7], [2, 13], [4, 15],
    // North lane W1
    [9, 4], [12, 4], [14, 4],
    // South lane W1
    [9, 15], [12, 15], [14, 16],
    // W1 cross-alleys (new shortcuts through city block)
    [10, 8], [11, 12], [8, 10], [13, 10],
    // Connector A
    [15, 7], [16, 13],
    // Center W2
    [19, 9], [22, 10], [24, 11],
    // W2 vertical alleys (col 21)
    [21, 4], [21, 15],
    // Connector B
    [25, 8], [26, 14],
    // North lane W3
    [28, 4], [31, 4], [33, 5],
    // South lane W3
    [28, 15], [31, 15], [33, 16],
    // W3 cross-alleys
    [29, 8], [32, 12], [28, 10], [32, 10],
    // Connector C
    [34, 8], [35, 14],
    // Bridge approach (including alley rows)
    [37, 5], [38, 5], [37, 15], [38, 15],
    [37, 9], [38, 11],
    // Bridge planks (sparse cover on the exposed crossing)
    [42, 9], [44, 10], [46, 9], [48, 11], [50, 10],
    // Bridge exit (including alley rows)
    [54, 5], [55, 5], [54, 15], [55, 15],
    [54, 9], [56, 11],
    // Connector D
    [57, 8], [58, 13],
    // North/South lanes E1
    [60, 4], [63, 4], [65, 5],
    [60, 15], [63, 16], [65, 15],
    // E1 cross-alleys
    [61, 8], [64, 12], [60, 10], [64, 10],
    // Connector E
    [66, 9], [67, 13],
    // Center E2
    [70, 9], [73, 10], [74, 11],
    // E2 vertical alleys (col 72)
    [72, 4], [72, 15],
    // Connector F
    [75, 8], [76, 14],
    // North/South lanes E3
    [78, 4], [81, 4], [83, 5],
    [78, 15], [81, 15], [83, 16],
    // E3 cross-alleys
    [79, 8], [82, 12], [78, 10], [82, 10],
    // Connector G
    [84, 9], [85, 13],
    // Sewer approach
    [86, 10],
  ];
  for (const [cx, cy] of bushPts)
    if (inb(cx, cy) && g[cy][cx] === '.') g[cy][cx] = 'h';

  // Bridge planks — place a few bush tiles on actual 'B' tiles too
  for (const [cx, cy] of [[43, 8], [47, 12], [49, 9]])
    if (inb(cx, cy) && g[cy][cx] === 'B') g[cy][cx] = 'h';

  // ── Wade water ('w') pools ──────────────────────────────────────────────
  // Flooded courtyards in center corridors
  for (const [wx, wy, ww, wh] of [
    [18, 9, 2, 2],   // center W2 puddle
    [22, 8, 2, 2],   // center W2 puddle
    [69, 9, 2, 2],   // center E2 puddle
    [72, 10, 2, 2],  // center E2 puddle
    [85, 9, 2, 3],   // sewer wade approach
  ]) {
    for (let y = wy; y < wy + wh; y++)
      for (let x = wx; x < wx + ww; x++)
        if (inb(x, y) && g[y][x] === '.') g[y][x] = 'w';
  }

  // ── Torches ('t') — on '#' wall tiles adjacent to corridors ────────────
  for (const [tx, ty] of [
    // Zone boundary walls — torches light the corridor entrances
    [7, 7], [7, 13],         // west face of W1 center block
    [15, 7], [16, 13],       // connector A mouth
    [17, 7], [17, 13],       // east face of W2 north/south
    [25, 7], [26, 13],       // connector B mouth
    [27, 7], [27, 13],       // west face of W3 center block
    [34, 7], [35, 13],       // connector C mouth
    [36, 7], [36, 13],       // bridge approach north/south
    [57, 7], [58, 13],       // connector D mouth
    [59, 7], [59, 13],       // west face of E1 center block
    [66, 7], [67, 13],       // connector E mouth
    [68, 7], [68, 13],       // E2 block faces
    [75, 7], [76, 13],       // connector F mouth
    [77, 7], [77, 13],       // west face of E3 center block
    [84, 7], [85, 13],       // connector G mouth
  ]) {
    if (inb(tx, ty) && g[ty][tx] === 'M') g[ty][tx] = 't';
  }

  // ── Spawn markers ────────────────────────────────────────────────────────
  g[10][2] = 'F'; // Frodo (Sam layered on same tile)
  g[12][4] = 'm'; // Sméagol — left corridor, slightly south

  return g.map(row => row.join(''));
}
const MAZE_OSGILIATH = buildOsgiliathLayout();

// L8 — Cirith Ungol (The Stairs). 18 cols × 90 rows. A pure precision-
// platforming ascent: zigzag stair, no railings, void on both sides (fatal),
// crumble tiles (C) that collapse 0.9 s after a unit steps on them, lembas
// pickups (@ standard / $ hard) on dead-end side spurs. Frodo spawns near
// the bottom; the tunnel mouth (>) at the top is the goal. Watchers (Y) flank
// the gate as decorative walls. No enemies. Climb is split into 4 sections
// with safe rest landings between them (see L8.md for full design):
//   rows 86-71  : Section 1 — SPEED  (long crumble strips, can't linger)
//   rows 70-68  : rest landing 1
//   rows 67-48  : Section 2 — PRECISION (1-wide bridges, edge-adjacent)
//   rows 47-45  : rest landing 2
//   rows 44-24  : Section 3 — LEMBAS TEMPTATION (side spurs across crumbles)
//   rows 23-21  : rest landing 3
//   rows 20-2   : Section 4 — WINDING (zigzag; Gollum vanishes at row 12)
const MAZE_CIRITH_UNGOL = [
  '~~~~~~~~~~~~~~~~~~', // 0 — Mordor sky / mountain horizon
  '~~~~~~~~~~~~~~~~~~', // 1 — sky
  '~~~~~~~~>~~~~~~~~~', // 2 — tunnel mouth (goal at x=8). Render paints arch.
  // 3-20 — SECTION 4 — WINDING ON CRUMBLING ROCKS (zigzag across the screen,
  // every step is a crumble — telegraphed by cracks but timed once you land)
  '~~~~~~~CC~~~~~~~~~', // 3
  '~~~~~~CC~~~~~~~~~~', // 4
  '~~~~~CC~~~~~~~~~~~', // 5
  '~~~~CC~~~~~~~~~~~~', // 6
  '~~~CC~~~~~~~~~~~~~', // 7
  '~~CC~~~~~~~~~~~~~~', // 8
  '~CC~~~~~~~~~~~~~~~', // 9
  '~CC~~~~~~~~~~~~~~~', // 10
  '~~CC~~~~~~~~~~~~~~', // 11
  '~~~CC~~~~~~~~~~~~~', // 12 — Gollum vanishes around here
  '~~~~CC~~~~~~~~~~~~', // 13
  '~~~~~CC~~~~~~~~~~~', // 14
  '~~~~~~CC~~~~~~~~~~', // 15
  '~~~~~~~CC~~~~~~~~~', // 16
  '~~~~~~~~CC~~~~~~~~', // 17
  '~~~~~~~~~CC$~~~~~~', // 18 — hard lembas $ at end of the rightmost reach
  '~~~~~~~~CC~~~~~~~~', // 19
  '~~~~~~~CCC~~~~~~~~', // 20 — last 3-tile pause before the rest landing
  // 21-48 — SECTION 3 — LEMBAS WEAVE. Main path 2 wide, snaking far LEFT
  // (cols 3-4) then far RIGHT (cols 10-11). Four grab areas:
  //   row 43  — 6-LINE: 6 lembas in a row, 1 crumble entry (LEFT-side spur)
  //   row 38-42 — LEFT JACKPOT: 9 lembas (3x3 chamber), 2 crumble rows
  //   row 29  — 6-LINE: 6 lembas in a row, 1 crumble entry (RIGHT-side spur)
  //   row 24-28 — RIGHT JACKPOT: 9 lembas (3x3 chamber), 2 crumble rows
  '~~~~~~~~..~~~~~~~~', // 21 — exit to winding, cols 8-9
  '~~~~~~~~~..~~~~~~~', // 22 — drift left back toward center
  '~~~~~~~~~~..~~~~~~', // 23 — above RIGHT jackpot
  '~~~~~~~~~~..CCC@@@', // 24 — RIGHT JACKPOT row 3: 3 crumbles (cols 12-14) + 3 lembas (cols 15-17)
  '~~~~~~~~~~..CCC@@@', // 25 — RIGHT JACKPOT row 2
  '~~~~~~~~~~..CCC@@@', // 26 — RIGHT JACKPOT row 1 (reach lembas by crossing 3 crumbles)
  '~~~~~~~~~~..C~~~~~', // 27 — RIGHT JACKPOT 2nd crumble row
  '~~~~~~~~~~..C~~~~~', // 28 — RIGHT JACKPOT 1st crumble row
  '~~~@@@@@@C..~~~~~~', // 29 — 6-LINE (right side): 6 lembas via 1 crumble
  '~~~C~~~~~~..~~~~~~', // 30 — far-right reach + LEFT SPUR crumble at col 3
  '~~~C~~~~~..~~~~~~~', // 31 — drift LEFT, col 3 crumble continues
  '~~~C~~~~..~~~~~~~~', // 32 — col 3 crumble
  '~~~CCCC..~~~~~~~~~', // 33 — LEFT SPUR base: cols 3-6 crumble joining main path at cols 7-8
  '~~~~~~..~~~~~~~~~~', // 34
  '~~~~~..~~~~~~~~~~~', // 35
  '~~~~..~~~~~~~~~~~~', // 36
  '~~~~..~~~~~~~~~~~~', // 37 — above LEFT jackpot
  '@@@C.~~~~~~~~~~~~~', // 38 — LEFT JACKPOT row 3: col 3 crumble (was safe), col 4 stays safe
  '@@@C.~~~~~~~~~~~~~', // 39 — LEFT JACKPOT row 2
  '@@@C.~~~~~~~~~~~~~', // 40 — LEFT JACKPOT row 1
  '~~CC.~~~~~~~~~~~~~', // 41 — LEFT JACKPOT 2nd crumble row (col 3 now crumble too)
  '~~CC.~~~~~~~~~~~~~', // 42 — LEFT JACKPOT 1st crumble row
  '~~~C.C@@@@@@~~~~~~', // 43 — 6-LINE (left side): main path col 3 now crumble
  '~~~C.~~~~~~~~~~~~~', // 44 — far-left reach (col 3 crumble; safe corridor narrows to col 4)
  '~~~~..~~~~~~~~~~~~', // 45 — drift LEFT from center
  '~~~~~..~~~~~~~~~~~', // 46
  '~~~~~~..~~~~~~~~~~', // 47
  // 48-67 — SECTION 2 — PRECISION (1-wide bridges that sweep FAR left and right;
  // mid-bridge crumbles you must commit to). The leg spans now reach across the
  // map rather than nudging by a single tile.
  '~~~~~~~...~~~~~~~~', // 48 — exit pad from rest 2 / entry from lembas weave
  '~~~~~~~.~~~~~~~~~~', // 49
  '~~~~~~~.~~~~~~~~~~', // 50
  '~~~~~~..~~~~~~~~~~', // 51 — start sweeping LEFT
  '~~~~~..~~~~~~~~~~~', // 52
  '~~~~..~~~~~~~~~~~~', // 53
  '~~~CC~~~~~~~~~~~~~', // 54 — far-left crumble bridge
  '~~~..~~~~~~~~~~~~~', // 55
  '~~~..~~~~~~~~~~~~~', // 56
  '~~~...~~~~~~~~~~~~', // 57 — left landing pad
  '~~~~..~~~~~~~~~~~~', // 58 — start sweeping RIGHT
  '~~~~~..~~~~~~~~~~~', // 59
  '~~~~~~..~~~~~~~~~~', // 60
  '~~~~~~~..~~~~~~~~~', // 61
  '~~~~~~~~..~~~~~~~~', // 62
  '~~~~~~~~~..~~~~~~~', // 63
  '~~~~~~~~~~CC~~~~~~', // 64 — far-right crumble bridge
  '~~~~~~~~~..~~~~~~~', // 65
  '~~~~~~~~..~~~~~~~~', // 66
  '~~~~~~~...~~~~~~~~', // 67 — wide pad back to center, entering rest 1
  // REST LANDING 1
  '~~~~~~~...~~~~~~~~', // 68
  '~~~~~~~...~~~~~~~~', // 69
  '~~~~~~~...~~~~~~~~', // 70
  // 71-86 — SECTION 1 — BACK AND FORTH (2-wide path snakes left-right with
  // 2-wide crumble bridges interspersed at the lateral jumps). Telegraphed
  // crumbles; the meander itself is the difficulty.
  '~~~~~~~..~~~~~~~~~', // 71 — exit to rest pad at row 70 (cols 7-8)
  '~~~~~~..~~~~~~~~~~', // 72 — drift LEFT
  '~~~~~CC~~~~~~~~~~~', // 73 — crumble bridge (cols 5-6)
  '~~~~..~~~~~~~~~~~~', // 74 — left lean (cols 4-5)
  '~~~..~~~~~~~~~~~~~', // 75 — far LEFT (cols 3-4)
  '~~~CC~~~~~~~~~~~~~', // 76 — crumble bridge (cols 3-4)
  '~~~~..~~~~~~~~~~~~', // 77 — drift back RIGHT (cols 4-5)
  '~~~~~..~~~~~~~~~~~', // 78 — (cols 5-6)
  '~~~~~~CC~~~~~~~~~~', // 79 — crumble bridge (cols 6-7)
  '~~~~~~~..~~~~~~~~~', // 80 — center pause (cols 7-8)
  '~~~~~~~~..~~~~~~~~', // 81 — drift RIGHT
  '~~~~~~~~~CC~~~~~~~', // 82 — crumble bridge (cols 9-10)
  '~~~~~~~~~~..~~~~~~', // 83 — far RIGHT (cols 10-11)
  '~~~~~~~~~~..~~~~~~', // 84
  '~~~~~~~~~CC~~~~~~~', // 85 — crumble bridge (cols 9-10) back toward center
  '~~~~~~~~..~~~~~~~~', // 86 — entry from straight verticality (cols 8-9)
  // 87-106 — STRAIGHT VERTICALITY (20 rows). 2-wide stable stone column at
  // cols 8-9. After the gate-and-watchers spawn, Frodo climbs straight up
  // this rock chimney before the back-and-forth meander begins at row 86.
  '~~~~~~~~..~~~~~~~~', // 87
  '~~~~~~~~..~~~~~~~~', // 88
  '~~~~~~~~..~~~~~~~~', // 89
  '~~~~~~~~..~~~~~~~~', // 90
  '~~~~~~~~..~~~~~~~~', // 91
  '~~~~~~~~..~~~~~~~~', // 92
  '~~~~~~~~..~~~~~~~~', // 93
  '~~~~~~~~..~~~~~~~~', // 94
  '~~~~~~~~..~~~~~~~~', // 95
  '~~~~~~~~..~~~~~~~~', // 96
  '~~~~~~~~..~~~~~~~~', // 97
  '~~~~~~~~..~~~~~~~~', // 98
  '~~~~~~~~..~~~~~~~~', // 99
  '~~~~~~~~..~~~~~~~~', // 100
  '~~~~~~~~..~~~~~~~~', // 101
  '~~~~~~~~..~~~~~~~~', // 102
  '~~~~~~~~..~~~~~~~~', // 103
  '~~~~~~~~..~~~~~~~~', // 104
  '~~~~~~~~..~~~~~~~~', // 105
  '~~~~~~~~..~~~~~~~~', // 106
  '~~~~~~~...~~~~~~~~', // 107 — safe pad above gate (3 wide, cols 7-9)
  '~~~~~~~Fsm~~~~~~~~', // 108 — Frodo / Sam / Gollum spawn row (cols 7/8/9)
  '~~~~~~Y...Y~~~~~~~', // 109 — Watchers of Cirith Ungol flank the gate floor
];

// L9 — Shelob's Lair (v2). 60×40 maze. See L9.md for full design. Frodo
// enters top-left (F=2,5), exits top-right via daylight slit (>=58,5).
// Vision radius 3 (fog-of-war added in a later pass). Key chars (shelobMode
// in parseFixedMaze):
//   . floor   # cave wall   w web (walkable, slow + lock + spider summon)
//   e egg sac (impassable, breakable for bonus + adjacent spider drops)
//   t torch pickup (walkable; +2 radius, 10 s)
//   P Phial of Galadriel (walkable; one-shot pickup; arms SPACE invoke)
//   h hide pocket (walkable; safe from Shelob sweep, subtly brightened)
//   S Shelob corridor tag (walkable floor; tagged for sweep logic)
//   F Frodo spawn   g Gollum zone A marker   G Gollum zone B marker
//   > exit goal (daylight)
const MAZE_SHELOBS_LAIR = [
  '############################################################', //  0
  '############################################################', //  1
  '############################################################', //  2
  '############################################################', //  3
  '######t######################################t##############', //  4  torches (6,4) (45,4) — N dead-ends
  '#.F...www..#######t##########################.##########..>#', //  5  Frodo (2,5); goal (58,5); torch (18,5); 3 entry-corridor webs (teach the slow)
  '#########.########.######...e################.ww..#........#', //  6  egg sac (28,6); east-side row-6 webs (46,6)(47,6)
  '########.....ww###.######.###################.#######.#.##.#', //  7  Gollum A chamber north edge; east-half webs (13,7)(14,7)
  '########..t..ww###....ww..###################.#######.#.##.#', //  8  torch (10,8); east-half webs (13,8)(14,8); row-8 tunnel webs (22,8)(23,8)
  '########....g......###.##...www...###########.#######e#.####', //  9  Gollum A spawn (12,9); main-tunnel webs (28-30,9); egg sac (53,9)
  '########.....ww###.###.##.####.##############.#########.####', // 10  east-half webs (13,10)(14,10)
  '########.....ww###..ww.##.####.##############.#########.####', // 11  east-half webs (13,11)(14,11); bridge webs (20,11)(21,11)
  '############.#####.######.####.##############.ww........####', // 12  row-12 east tunnel; chamber-north-edge webs (46,12)(47,12)
  '############.#####.######.####.###################..ww..####', // 13  Gollum B chamber webs (52,13)(53,13)
  '############.#####.######.####.###################..t...####', // 14  torch (52,14) inside chamber
  '############.#####.######.####.###################..G...####', // 15  Gollum B spawn (52,15)
  '############.#####.######.####.###################ww....####', // 16  Gollum B chamber webs (50,16)(51,16)
  '############.#####.######.####.#################........####', // 17  chamber west exit row 17 cols 48-50
  '############.#h###.###h##.#h##.####h########h#####.#########', // 18  NORTH HIDE POCKETS — cols 14, 22, 27, 35, 44
  '############w#w###w###w##w#w##w####w########w#####w#########', // 19  pocket/descent connectors — all webbed (tunnels to hide are silked)
  '############SSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSS#########', // 20  SHELOB CORRIDOR cols 12-50 — entire central pathway acts as webs
  '############w###w###w###w###w##w####w###w####w##w###########', // 21  pocket/descent connectors — all webbed (tunnels to hide are silked)
  '############.###h###.###h###h##.####h###.####h##.###########', // 22  SOUTH HIDE POCKETS — cols 16, 24, 28, 36, 45
  '############.#######.##########.########.#######.###########', // 23
  '############.#######.##########.########.#######.###########', // 24
  '####.w.t.www.#######.##########.########.#######.###########', // 25  Phial passage with webs (5,25)(9-11,25); torch (7,25)
  '####w###############.##########.########.#######.###########', // 26  Phial descent web (4,26)
  '####w###############.##########.########.#######.###########', // 27  Phial descent web (4,27)
  '####P###############.....www............ww.......###########', // 28  Phial (4,28); east-tunnel webs (25-27,28)(40-41,28)
  '######################.########.###.#########.##############', // 29
  '######################.wwwwwwww.###.#########.##############', // 30  WEB MAZE entry (22,30); 9-tile-wide web mat row 30
  '######################wwwwwwwww.###.#########.##############', // 31
  '######################wwwwwwwww.###e#########.##############', // 32  egg sac (35,32) — lembas inside (approach from above)
  '######################wwwwwwwww####.#########.##############', // 33
  '######################wwwwww.ww####.#########.##############', // 34  WEB MAZE exit (28,34)
  '############################.######.#########.##############', // 35
  '############################.......ww.......ww.....#########', // 36  deep-south tunnel; webs (35-36,36)(44-45,36)
  '############################################################', // 37
  '############################################################', // 38
  '############################################################', // 39
];

// L10 — The Tower (Cirith Ungol). 18 cols × 100 rows. Player is SAM (the role
// reversal). A Frogger-style dodge-and-hide ascent: stacked lane-floors joined
// by single-tile stair chokepoints that zig-zag side to side, so each floor is
// a crossing. Sam spawns at the under-gate (M, bottom), climbs to Frodo's cell
// (C, summit), then escorts Frodo back down to the gate (>). Built + BFS-verified
// by /tmp/build_l10.js (see L10.md). Tile chars (towerMode in parseFixedMaze):
//   # wall   . floor   S stair lane   p pillar/hide-pocket   ^ parapet edge
//   ~ void (fatal)   [ ] left/right faction spawn doors   * arrow-slit
//   B barrel chute   R ring power-up   @ lembas   M Sam spawn   C Frodo's cell
//   > under-gate (descent goal)   Y Watcher statue
// Floors (bottom→top): under-gate, crossfire intro, crossfire (busier),
// stair-fall (diagonal S + barrel chute B), pillar courtyard (Shagrat/Gorbag
// landing + Ring), parapet (^ walkway over the ~ drop), arrow gallery (* slits),
// spiral (central block, lone sentries + Ring), summit cell.
const MAZE_TOWER = [
  '##################', // 0
  '#.=............=.#', // 1
  '#.......C........#', // 2
  '#................#', // 3
  '#................#', // 4
  '#..=.............#', // 5
  '#................#', // 6
  '#######DD#########', // 7
  '#..............=.#', // 8
  '#.=..............#', // 9
  '#............p...#', // 10
  '#................#', // 11
  '#.....######.....#', // 12
  '#..R..######.....#', // 13
  '#.....######.....#', // 14
  '#.....######.....#', // 15
  '#...p............#', // 16
  '#.............@..#', // 17
  '#...=............#', // 18
  '##############DDD#', // 19
  '#................#', // 20
  '#..........=.....#', // 21
  '#....@..=........#', // 22
  '#................#', // 23
  '*............=...#', // 24
  '#..p.............#', // 25
  '#................*', // 26
  '#..........@.....#', // 27
  '*.....=..........#', // 28
  '#.......@........#', // 29
  '#................#', // 30
  '##DD##############', // 31
  '#~^^^~~~~~~~~~~~~#', // 32
  '#~~~^^^~~~~~~~~~~#', // 33
  '#~~~~~^^^~~~~~~~~#', // 34
  '#~~~~~~~^^^~~~~~~#', // 35
  '#~~~~~~~~~^^^~~~~#', // 36
  '#~~~~~~~~~~~^^^~~#', // 37
  '#~~~~~~~~~^^^~~~~#', // 38
  '#~~~~~~~^^^~~~~~~#', // 39
  '#~~~~~^^^~~~~~~~~#', // 40
  '#~~~^^^~~~~~~~~~~#', // 41
  '#~^^^~~~~~~~~~~~~#', // 42
  '##DD##############', // 43
  '#................#', // 44
  '#.@............@.#', // 45
  '#..=..........=..#', // 46
  '#...p.......p....#', // 47
  '#................#', // 48
  '#................#', // 49
  '#................#', // 50
  '#.....p.R.p......#', // 51
  '#................#', // 52
  '#.......@........#', // 53
  '#................#', // 54
  '#...p.......p....#', // 55
  '#.......p........#', // 56
  '#..=..........=..#', // 57
  '#................#', // 58
  '############SS####', // 59
  '#...........SSB..#', // 60
  '#..........SS....#', // 61
  '#...=.....SS.....#', // 62
  '#........SS....@.#', // 63
  '#.......SS.......#', // 64
  '#......SS........#', // 65
  '#.....SS.......=.#', // 66
  '#.@..SS..........#', // 67
  '#...SS...........#', // 68
  '#..SS..........=.#', // 69
  '#.SS.............#', // 70
  '##SS##############', // 71
  '#................#', // 72
  '#................#', // 73
  '#....@...@...@...#', // 74
  '#...=........=...#', // 75
  '#..........p.....#', // 76
  '#................#', // 77
  '#......p.........#', // 78
  '#.......=........#', // 79
  '#....@...@...@...#', // 80
  '#................#', // 81
  '#................#', // 82
  '##############DDD#', // 83
  '#................#', // 84
  '#................#', // 85
  '#...@...@...@....#', // 86
  '#................#', // 87
  '#.....=....=.....#', // 88
  '#................#', // 89
  '#.......=........#', // 90
  '#................#', // 91
  '#...@...@...@....#', // 92
  '#................#', // 93
  '#................#', // 94
  '########DD########', // 95
  '#.=............=.#', // 96
  '#.......M........#', // 97
  '#................#', // 98
  '######Y>>>>Y######', // 99
];

// Sméagol's scripted guide-path waypoints (passive mode). He BFSes from one
// waypoint to the next, advancing the index when reached. Anchors are kept
// hazard-free by buildDeadMarshLayout so the BFS always has clean targets.
const DEAD_MARSH_GUIDE_PATH = [
  { x:  8, y: 12 }, { x: 12, y: 12 }, { x: 12, y:  9 },
  { x: 16, y:  9 }, { x: 16, y: 13 }, { x: 22, y: 13 },
  { x: 22, y:  9 }, { x: 28, y:  9 }, { x: 28, y: 13 },
  { x: 34, y: 13 }, { x: 34, y:  9 }, { x: 40, y:  9 },
  { x: 40, y: 13 }, { x: 46, y: 13 }, { x: 46, y:  9 },
  { x: 52, y:  9 }, { x: 52, y: 12 }, { x: 56, y: 12 },
  { x: 57, y: 10 },
];

// 9 fixed levels, locked roster per user (see memory: lotr-man-levels-plan).
// Player is always Frodo. Levels not yet designed use the procedural fallback.
const LEVELS = [
  {
    name: "Balin's Tomb",
    subtitle: 'Level 1 — Strider',
    blurb: "The fellowship is trapped in the Chamber of Mazarbul. Survive sixty seconds. Goblins pour in from the south door — ten at the start and another every second. The fellowship hold the line.",
    winCondition: 'Survive for 60 seconds.',
    maze: MAZE_BALINS_TOMB,
    theme: 'tomb',
    mode: 'survival',
    surviveDurationMs: 60000,
    spawnTile: { x: 10, y: 2 },
    enemySpawnTile: { x: 10, y: 19 },
    initialEnemyCount: 10,
    enemySpawnIntervalMs: 1000,
    enemyType: 'goblin',
    enemySpeed: 1.4,
    lembasCount: 10,
    hasGollum: false,
    // Chaos-spike allies trapped in the chamber with Frodo. Each has a
    // role-specific behavior (see Fellow class + tickOnce abilities).
    fellowshipSpeed: SPEED_FRODO * 0.5,
    fellowshipSpawns: [
      { x: 10, y: 6,  who: 'gandalf', role: 'gandalf' },  // aura kills enemies within 1 tile
      { x: 2,  y: 10, who: 'aragorn', role: 'aragorn' },  // escorts Frodo (BFS if >5 tiles)
      { x: 18, y: 10, who: 'boromir', role: 'boromir' },  // kills goblins 3 tiles ahead of facing
      { x: 6,  y: 13, who: 'legolas', role: 'legolas' },  // fires piercing arrows
      { x: 8,  y: 10, who: 'gimli',   role: 'gimli' },    // marches the tomb perimeter
    ],
    legolasFireMs: 2200,    // arrow every 2.2s
    legolasArrowSpeed: 4,
    // Tomb (3x3 at cols 9-11, rows 9-11). Centre tile is (10,10).
    tombCenter: { x: 10, y: 10 },
    gimliTargets: [
      { x: 8,  y: 10 }, // west
      { x: 10, y: 8 },  // north
      { x: 12, y: 10 }, // east
      { x: 10, y: 12 }, // south
    ],
    // Cave troll — bursts in 15s into the level. Slow BFS-chase of Frodo.
    trollDelayMs: 15000,
    trollSpawnTile: { x: 10, y: 19 },
    trollSpeed: SPEED_FRODO * 0.55,  // slower than Frodo (2.0)
    trollHp: 10,
    // Endgame trolls — with 15s remaining on the survival clock, two more
    // trolls lumber in. Random walk only (no BFS), but lethal on contact.
    endTrollAtRemainingMs: 15000,
    endTrollSpeed: SPEED_FRODO * 0.45,
    endTrollHp: 10,
    endTrollSpawns: [
      { x: 5,  y: 19 },
      { x: 15, y: 19 },
    ],
    // Mithril vest — one free death-cancel per level. The iconic Moria moment.
    mithrilCharges: 1,
    mithrilInvulnMs: 1500,
    // Once the cave troll dies the chamber erupts — goblin spawn cadence
    // tightens to 3/second to keep the chaos rolling.
    postTrollSpawnIntervalMs: 333,
    // Drums in the deep — random rubble hazards. Telegraph then crush.
    drumIntervalMs: 4000,
    drumTelegraphMs: 1400,
    drumKillMs: 500,
    // Speech bubble cadence (random fellowship one-liner).
    bubbleIntervalMs: 4500,
    // Finale light — Gandalf's radiance grows out from his position when the
    // survival clock hits 0, sweeping enemies off the map as it passes. Speed
    // is pixels/second; light covers the chamber (~30 tile diagonal) in ~2s.
    finaleLightSpeed: 600,
    // Finale — when the survival timer hits 0 the fellowship and Frodo all
    // BFS-march to these tomb-perimeter tiles. Gandalf then says his line
    // and waits for a keypress before the post-level replay starts.
    // All six tiles are cardinally adjacent to the 3×3 tomb (cols 9-11,
    // rows 9-11) so every ally — and Frodo — finishes the level visibly
    // touching one of its sides.
    finaleTombApproach: {
      gandalf: { x: 10, y: 8 },   // due north of the tomb
      aragorn: { x: 8,  y: 10 },  // west center
      boromir: { x: 12, y: 10 },  // east center
      legolas: { x: 10, y: 12 },  // south center
      gimli:   { x: 8,  y: 11 },  // west lower
    },
    finaleFrodoTarget: { x: 12, y: 9 }, // east upper (cardinally adjacent)
    finaleGandalfLine: 'We must get out of here, follow me!',
  },
  {
    name: 'The Bridge of Khazad-dûm',
    subtitle: 'Level 2 — Gandalf',
    blurb: "A Balrog awakens in the deep. Race across the bridge before the dark fire catches you. Falling into the chasm is death.",
    winCondition: 'Reach the other end of the bridge.',
    maze: MAZE_KHAZAD_DUM,
    theme: 'bridge',
    mode: 'race',
    cols: 123,
    rows: 26,
    viewportCols: 41,      // scroll horizontally as Frodo races right
    viewportRows: 13,      // scroll vertically — full chamber is twice this tall
    spawnTile: { x: 1, y: 13 },     // bridge row on the left edge
    enemySpawns: [
      { x: 16, y: 5  },
      { x: 32, y: 18 },
      { x: 48, y: 5  },
      { x: 64, y: 13 },
      { x: 80, y: 18 },
      { x: 96, y: 13 },
      { x: 110, y: 5 },
    ],
    enemyType: 'goblin',
    enemySpeed: 1.5,
    lembasCount: 18,
    fireSpeed: 40,         // pixels per second (Balrog flame wall)
    fireStartX: -TILE * 2, // start two tiles off-screen left
    hasGollum: false,
    // Each pillar Frodo passes also spawns this many goblins from the left
    // (just ahead of the fire), so the swarm chases him from behind too.
    leftSpawnsPerPillar: 8,
    // Goblins farther than this many Manhattan tiles BFS straight to Frodo;
    // inside this range they revert to random walk.
    goblinLeashTiles: 10,
    // Fellowship escort — five members spawn near Frodo on the left side,
    // wander within `fellowshipEscortRadius` of him, and once any of them
    // crosses into the last 3 columns before the bridge (cols 113+; chasm
    // starts at col 116), they BFS to their own exit tile on the far side.
    // The chasm/boat blocker keeps them off the chasms.
    // Pillar-spawn config — each pillar group is 3 tiles wide starting at
    // these cols. When Frodo crosses one's right edge, every pillar in that
    // column queues a goblin: a brief red flash on the pillar tile, then a
    // real goblin emerges on the corridor side closest to Frodo.
    pillarCols: [5, 12, 19, 26, 33, 40, 47, 54, 61, 68, 75, 82, 89, 96, 103, 110],
    pillarBands: [
      { pillarY: 3,  spawnY: 5  }, // rows 2-4 band → emerge at row 5
      { pillarY: 7,  spawnY: 9  }, // rows 6-8 band → emerge at row 9
      { pillarY: 17, spawnY: 15 }, // rows 16-18 band → emerge at row 15
      { pillarY: 21, spawnY: 19 }, // rows 20-22 band → emerge at row 19
    ],
    pillarSpawnWarningMs: 600,
    // Whole fellowship hugs Frodo within 3 tiles, at his full speed so the
    // leash actually holds when he's at top pace.
    fellowshipSpeed: SPEED_FRODO,
    fellowshipEscortRadius: 2,
    fellowshipBridgeApproachX: 113,
    // Legolas fires once per second on the bridge run.
    legolasFireMs: 1000,
    legolasArrowSpeed: 4,
    fellowshipSpawns: [
      { x: 3, y: 12, who: 'gandalf', role: 'escort', exitTile: { x: 122, y: 11 } },
      { x: 3, y: 14, who: 'aragorn', role: 'escort', exitTile: { x: 122, y: 12 } },
      { x: 2, y: 13, who: 'boromir', role: 'escort', exitTile: { x: 122, y: 14 } },
      { x: 2, y: 14, who: 'legolas', role: 'escort', exitTile: { x: 122, y: 15 } },
      { x: 1, y: 13, who: 'gimli',   role: 'escort', exitTile: { x: 122, y: 13 } },
    ],
  },
  {
    name: "Boromir's Betrayal",
    subtitle: 'Level 3 — Amon Hen',
    blurb: "Boromir hunts you, mad for the Ring. Gather lembas for the long road ahead — without enough, Frodo will starve and the boats won't take him. Taking the Ring summons the uruk-hai; Boromir will pause in horror, but only for a moment.",
    winCondition: 'Get to the boats — after collecting enough lembas for the trip.',
    maze: MAZE_AMON_HEN,
    theme: 'forest',
    mode: 'chase',
    cols: 20,
    rows: 60,
    viewportRows: 22,
    spawnTile: { x: 1, y: 1 },
    boromirSpawnTile: { x: 18, y: 1 },
    boromirSpeed: SPEED_FRODO * 0.5, // half Frodo's top speed
    // Periodic sprint: every boromirSprintIntervalMs Boromir shouts and
    // lunges at boromirSprintSpeed for boromirSprintDurationMs. His cone is
    // briefly lethal across a wider piece of corridor.
    boromirSprintIntervalMs: 10000,
    boromirSprintDurationMs: 3000,
    boromirSprintSpeed: SPEED_FRODO * 1.3,
    ringTile: { x: 10, y: 56 },
    // Frodo can't board a boat until he's gathered this many lembas — the
    // gate that forces the player off the easy north-south spine, since the
    // Ring itself is free to grab whenever.
    boatUnlockLembasCount: 8,
    urukCount: 8,            // 7 uruks + 1 Lurtz spawned when ring is taken
    // When Frodo grabs the ring, a wave of uruk-hai drops from the top of
    // the screen. urukRingDropCount overrides urukCount for this wave;
    // urukDropRows controls how many top rows they spread across.
    urukRingDropCount: 30,
    urukDropRows: 3,
    urukSpeed: 1.5,
    lurtzSpeed: 1.6,
    reinforcementIntervalMs: 6000,
    samSpawnTile: { x: 10, y: 1 },
    // 6 distributed uruk-hai positions for the Sam phase. First slot is
    // Lurtz; the rest are regular uruks. Spread vertically across the map.
    // Sam-phase uruks — all six are regular uruks. Lurtz is no longer one of
    // them; he is locked in combat with Boromir wherever Boromir stopped.
    // Sam-phase uruks. The original 6 hand-placed positions form the seed
    // layout (anchored across the map at all six bands); samPhaseUrukCount
    // controls the total spawned — extras get scattered at random open tiles
    // (avoiding Sam's spawn row and the combat row).
    samPhaseUruks: [
      { x: 15, y: 10 },
      { x: 4, y: 18 },
      { x: 15, y: 26 },
      { x: 5, y: 35 },
      { x: 13, y: 43 },
      { x: 7, y: 51 },
    ],
    samPhaseUrukCount: 30,
    // Sam phase: Boromir and Lurtz are relocated onto a dedicated clear row
    // (carved out at level start) so Lurtz's arrows have a straight shot to
    // Boromir and Sam has to time his crossing to dodge them.
    boromirCombatRow: 30,
    boromirCombatLeftX: 1,
    boromirCombatRightX: 18,
    lurtzFireMs: 500,    // 2 arrows per second across the combat row
    lurtzArrowSpeed: 3,
    // Three allies (Aragorn, Gimli, Legolas) random-walk the map cleaning up
    // uruk-hai while Sam runs to Frodo's boat.
    samPhaseAllies: [
      { x: 5,  y: 6,  who: 'aragorn', role: 'random' },
      { x: 14, y: 14, who: 'gimli',   role: 'random' },
      { x: 6,  y: 22, who: 'legolas', role: 'random' },
    ],
    samPhaseAllySpeed: SPEED_FRODO * 0.9,
    legolasFireMs: 1000,
    legolasArrowSpeed: 4,
    enemyType: 'uruk',
    lembasCount: 28,
    hasGollum: false,
  },
  {
    name: 'The Dead Marshes',
    subtitle: 'Level 4 — Gollum guides',
    blurb: "Sméagol leads you through the marshes. Sam follows close behind — don't leave him in the bog. Dead faces watch from the corpse-pools, will-o'-the-wisps flare on the wind, and the peat sinks under your feet. Reach the far edge. Trust the guide — but not always.",
    winCondition: "Get to the other end of the swamp.\nDon't get caught by the Witch-king!",
    maze: MAZE_DEAD_MARSHES,
    theme: 'marsh',
    mode: 'marsh',
    cols: 60,
    rows: 22,
    viewportCols: 24,  // horizontal scrolling viewport
    viewportRows: 22,  // entire height visible
    spawnTile: { x: 2, y: 10 },        // Frodo
    samSpawnTile: { x: 2, y: 11 },     // Sam (one row below Frodo)
    smeagolSpawnTile: { x: 5, y: 10 }, // Sméagol (ahead of the train)
    samSpeed: SPEED_FRODO,             // matches Frodo so he stays in lock-step on the trail
    smeagolPassiveSpeed: SPEED_FRODO * 0.7225, // 15% slower than the old 0.85
    smeagolHostileSpeed: SPEED_FRODO * 0.765,  // 15% slower than the old 0.9
    smeagolPassiveMs: 8000,
    smeagolHostileMs: 0,  // 0 = Sméagol never turns hostile on this level
    smeagolNeverHostile: true,
    gollumGuidePath: DEAD_MARSH_GUIDE_PATH,
    goalTile: { x: 58, y: 10 },
    ringTile: { x: 30, y: 4 },         // on path A, the upper zigzag — risky detour
    corpseLingerSec: 2.5,              // linger window before trance death
    ringPulseCycleMs: 25000,
    ringPulseDurationMs: 1500,
    ringPulseRadius: 2,                // tile radius around corpse faces
    mistCycleMs: 30000,
    mistThickMs: 5000,
    visionTilesNormal: 6,
    visionTilesMist: 4,
    sinkingCycleMs: 8000,              // 4s up / 4s down for group A
    sinkingBOffsetMs: 2000,            // group B offset by 2s
    flameCycleMs: 5000,                // 2s on / 3s off
    flameOnMs: 2000,
    samLeashTilesTrigger: 7,           // > this = countdown starts
    samLeashTilesReset: 3,             // <= this = countdown clears
    samLeashCountdownSec: 5,
    // Marsh-wights — patrolling ghosts that drift over hazards and kill on
    // touch. Distribution weighted toward the far end of the bog: 1 in the
    // left third, 3 in the middle, 5 in the right third (per user spec).
    ghostSpeed: SPEED_FRODO * 0.85,
    ghostSpawns: [
      { x: 12, y: 6 },
      { x: 24, y: 4 },
      { x: 28, y: 14 },
      { x: 34, y: 8 },
      { x: 42, y: 5 },
      { x: 46, y: 16 },
      { x: 50, y: 7 },
      { x: 53, y: 13 },
      { x: 56, y: 9 },
    ],
    lembasCount: 80,                   // scattered across every safe peat tile
    hasGollum: false,                  // smeagol/gollum handled by marsh mode itself
  },
  {
    name: 'The Black Gate',
    subtitle: 'Level 5 — Morannon',
    blurb: "Sméagol leads through the rocky hills below the Black Gate, Sam at Frodo's heels. The elven cloaks Galadriel gave the fellowship blend with the pale stone — stand still on the light rocks to vanish. The Haradrim march in ranks of three; if your footsteps loose a pebble onto the road as they pass, one will break off to hunt you.",
    winCondition: 'Get to the lookout — and back to your start position.\nHide on the rocks 🪨 when the Haradrim suspect movement.',
    lembasCount: 8,
    maze: MAZE_BLACK_GATE,
    theme: 'gate',
    mode: 'gate',
    cols: 25,
    rows: 36,
    viewportRows: 22,
    spawnTile: { x: 22, y: 33 },
    samSpawnTile: { x: 21, y: 33 },
    smeagolSpawnTile: { x: 23, y: 33 },
    // Lookout — top-left rocky perch, away from the spawn so Frodo has to
    // cross every barrier (via the path) to reach it.
    lookoutTile: { x: 4, y: 4 },
    // Marching column pacing. One tile per marchStepMs; a fresh rank-of-3
    // spawns every marchStepMs * marchSpacingTiles (gives Frodo a window
    // between ranks to dash across the path).
    marchStepMs: 700,
    marchSpacingTiles: 3,
    marchReturnSpacingTiles: 2,
    // Pebble mechanic. Each new hill tile Frodo enters rolls pebbleDropChance
    // to drop a pebble onto the nearest path tile. The pebble skitters for
    // pebbleMoveMs; if any Haradrim rank crosses while it's still moving, a
    // flank detaches as an investigator. Otherwise it just decays.
    pebbleDropChance: 0.30,
    pebbleMoveMs: 1500,
    pebbleLifetimeMs: 6000,
    // Footprint penalty for using the road. Every new path tile Frodo steps
    // onto rolls pathFootprintChance to drop a pebble AT that tile — so
    // walking the road risks a pebble under the next passing rank.
    pathFootprintChance: 0.60,
    // Forward sight cone — each rank looks coneDepth tiles ahead. If Frodo
    // is on a path tile inside any rank's cone, that rank detaches an
    // investigator instantly. Hill cover (off the path) is safe.
    haradrimConeDepth: 3,
    // Investigator behaviour — BFSes toward Frodo, then searches for him.
    investigatorSpeedMul: 1.1,   // slightly faster than the rank he came from
    investigatorSearchMs: 3000,
    investigatorSightTiles: 2,
    // Hide / elven cloak — stand still on a 'q' (fast/lightest) tile for at
    // least hideDelayMs and Frodo's sprite tints to match the rock.
    hideDelayMs: 333,
    enemyType: 'haradrim',
    hasGollum: false,
  },
  {
    name: 'Henneth Annûn',
    subtitle: 'Level 6 — Faramir',
    blurb: "The Haradrim are ambushed in the woods of Ithilien. Gondor's arrows fly from the bushes, Oliphaunts trample lanes through the trees, and panicked southerners run wild. Reach Faramir's overlook with Sam alive — every threat is telegraphed, but the chaos overlaps. Pick your lanes.",
    winCondition: "Get to the safety of Faramir's Ridge!\nHide in bushes to break Haradrim line of sight.\nWatch out for Gondorian Arrows!",
    mode: 'forest',
    maze: MAZE_HENNETH_ANNUN,
    cols: 25,
    rows: 40,
    viewportCols: 25,
    viewportRows: 22,
    theme: 'forest',
    spawnTile:    { x: 12, y: 37 },
    samSpawnTile: { x: 11, y: 37 },
    goalTile:     { x: 12, y:  2 },
    ringTile:     { x: 12, y: 20 },
    // Movement tunables.
    samSpeed: SPEED_FRODO,            // Sam keeps pace on the trail
    bushSpeedMul: 0.7,                // Frodo slows on bush tiles
    forestHideDelayMs: 333,           // dwell time on a bush before camo kicks in
    // Arrow lane tunables. Every bush is an equal arrow source. One arrow
    // spawns every arrowIntervalMs from a random bush, so the total
    // arrow rate is 1000 / arrowIntervalMs per second.
    arrowIntervalMs: 400,             // ~2.5 arrows/sec from across all bushes
    arrowTelegraphMs: 600,            // dodge window
    arrowFlightMs: 200,               // flight duration end-to-end
    arrowMinLen: 6,
    arrowMaxLen: 10,
    // Wild Haradrim tunables — quadrupled density, proximity-only chase, and
    // half the previous foot speed so Frodo can outpace them on open floor.
    // Chase triggers on pure Chebyshev distance (no LOS gating); Frodo
    // standing inside a bush stays invisible even at 1 tile away.
    wildHaradrimMin: 16,
    wildHaradrimMax: 24,
    wildHaradrimSpeed: SPEED_FRODO * 0.425,
    wildHaradrimChaseMs: 2000,
    wildHaradrimSightTiles: 4,
    wildHaradrimFlipMsMin: 500,
    wildHaradrimFlipMsMax: 1500,
    // Oliphaunt tunables.
    oliphauntCount: 2,
    oliphauntSpeedMul: 0.25,
    oliphauntArrowHits: 3,
    oliphauntDustTiles: 2,
    // Charging Oliphaunt — spawned the first time Frodo crosses into the
    // upper 2/3 of the map. Same plodding speed as ambient ones (no longer
    // a sprint); still tougher (4 HP) and drops a flush of Haradrim on death.
    chargeOliphauntSpeedMul: 0.35,
    chargeOliphauntArrowHits: 4,
    chargeOliphauntDeathHaradrim: 5,
    // Impassable rock density (procedural scatter in buildHennethAnnunLayout).
    forestRockChance: 6,              // % per eligible tile
    // Ring panic-button tunables.
    ringDurationMs: 3000,
    enemyType: 'haradrim',
    hasGollum: false,
  },
  {
    name: 'Osgiliath',
    subtitle: 'Level 7 — Faramir & Sméagol',
    blurb: "Frodo shadows Faramir's escort through ruined Osgiliath. Orcs erupt from buildings. Nazgûl pass overhead — every other strike collapses a building, raining rubble onto the street. Cross the bridge. Reach the sewer gate.",
    winCondition: "Reach the sewer gate at the far east.\nStay inside Faramir's escort radius — it's your only cover during Nazgûl passes.\nWhen a building collapses, rubble falls in 0.5 s. Move or die.",
    maze: MAZE_OSGILIATH,
    theme: 'osgiliath',
    mode: 'osgiliath',
    cols: 90,
    rows: 22,
    viewportCols: 30,
    viewportRows: 22,
    spawnTile:    { x: 2,  y: 10 },
    samSpawnTile: { x: 2,  y: 10 },
    goalTile:     { x: 86, y: 10 },
    formationSpeed: SPEED_FRODO * 0.22,
    formationSpawns: [
      { x: 5, y: 10, who: 'faramir', role: 'osg-escort' },
      { x: 4, y: 9,  who: 'ranger',  role: 'osg-escort' },
      { x: 4, y: 11, who: 'ranger',  role: 'osg-escort' },
      { x: 6, y: 9,  who: 'ranger',  role: 'osg-escort' },
      { x: 6, y: 11, who: 'ranger',  role: 'osg-escort' },
      { x: 7, y: 9,  who: 'ranger',  role: 'osg-escort' },
      { x: 7, y: 11, who: 'ranger',  role: 'osg-escort' },
    ],
    // Faramir leads; rangers hold diamond formation around him.
    // Each waypoint is the leader's target tile; rangers offset from leader.
    // Zigzag path: start-center → north → center → south → center →
    // bridge → south → center → north → sewer. Matches the corridor design.
    formationWaypoints: [
      { x:  6, y:  5 }, // up into north lane W1
      { x: 14, y:  5 }, // east through north lane W1
      { x: 15, y: 10 }, // connector A: down to center
      { x: 24, y: 10 }, // east through center W2
      { x: 25, y: 15 }, // connector B: down to south lane
      { x: 33, y: 15 }, // east through south lane W3
      { x: 34, y: 10 }, // connector C: up to bridge approach
      { x: 38, y: 10 }, // bridge approach
      { x: 46, y: 10 }, // mid-bridge
      { x: 53, y: 10 }, // bridge exit
      { x: 57, y: 15 }, // connector D: down to south lane
      { x: 65, y: 15 }, // east through south lane E1
      { x: 66, y: 10 }, // connector E: up to center
      { x: 74, y: 10 }, // east through center E2
      { x: 75, y:  5 }, // connector F: up to north lane
      { x: 83, y:  5 }, // east through north lane E3
      { x: 84, y: 10 }, // connector G: down to sewer approach
      { x: 86, y: 10 }, // sewer
    ],
    escortRadius: 6,                     // Manhattan tiles — safe zone around any ranger
    formationPauseFightRadius: 5,        // orc within this → formation halts
    formationResumeRadius: 8,
    smeagolSpawnTile: { x: 4, y: 12 },  // fallback if 'm' marker missing
    smeagolTetherSlack: 1,
    smeagolSpeed: SPEED_FRODO * 0.55,
    orcSpawnIntervalMs: 900,
    orcSpawnIntervalMinMs: 350,
    orcSpawnAccelMs: 20000,
    orcSpeed: SPEED_FRODO * 0.85,
    orcMaxOnMap: 30,
    // Orcs from east (the river side) and west (behind the formation).
    // East spawns at connectors so they immediately have a path inward.
    orcFronts: [
      { type: 'edge', edge: 'west', yMin: 3,  yMax: 17, weight: 0.8 },
      { type: 'edge', edge: 'east', yMin: 8,  yMax: 12, weight: 1.2 },
    ],
    // Position-gated Nazgûl sweeps. Odd-indexed (0,2,4) = hide-or-die only.
    // Even-indexed (1,3) = hide-or-die + random building collapses.
    nazgulSweeps: [
      { trigger: 'frodoX>=', value: 20, label: 'first sweep' },
      { trigger: 'frodoX>=', value: 32, label: 'second sweep — building hit' },
      { trigger: 'frodoX>=', value: 46, label: 'third sweep — bridge' },
      { trigger: 'frodoX>=', value: 63, label: 'fourth sweep — building hit' },
      { trigger: 'frodoX>=', value: 79, label: 'fifth sweep — final approach' },
    ],
    nazgulWarningMs: 2000,
    nazgulSweepMs: 1120,
    nazgulRubbleWarningMs: 350,           // very fast rubble — react or die
    coverIncludesFormation: true,        // being near a ranger counts as cover
    orcTargets: ['rangers', 'smeagol', 'frodo'],
    enemyType: 'orc',
    hasGollum: false,
    wadeSpeedMul: 0.7,
  },
  {
    name: 'Cirith Ungol',
    subtitle: 'Level 8 — The Stairs',
    blurb: "Up the endless stairs behind Gollum. No walls, no railings, no orcs — the danger is the stairs themselves. Cracked stones collapse after a step. Side spurs hide lembas. Reach the tunnel mouth with Sam alive.",
    winCondition: "Climb to the tunnel mouth at the top.\nCracked stones collapse 0.9 s after you step on them — keep moving.\nStep off the stair into the void and you fall.\nSide spurs hide lembas (extra points) — worth the risk?",
    maze: MAZE_CIRITH_UNGOL,
    theme: 'cirith',
    mode: 'cirith',
    cols: 18,
    rows: 110,
    viewportCols: 18,
    viewportRows: 22,
    spawnTile:       { x: 7,  y: 108 },
    samSpawnTile:    { x: 8,  y: 108 },
    gollumSpawnTile: { x: 9,  y: 108 },
    goalTile:        { x: 8,  y: 2  },
    // Crumble mechanic — timing and visual telegraph.
    crumbleTimerMs: 900,            // step → collapse delay
    crumbleShakeStartMs: 300,       // shake/redden kicks in after this much of the timer
    // Sam follower — strict refuse-to-step-on-void BFS (see L8.md).
    samTetherSlack: 2,
    samRescueWindowMs: 1000,        // "SAM!" rescue beat if a crumble drops him
    // Gollum scripted walker — disappears into the tunnel near the top so the
    // final winding rows offer no telegraph.
    gollumLeadTiles: 6,
    gollumVanishRow: 12,
    enemyType: null,                // no enemies in L8
    hasGollum: true,
  },
  {
    name: "Shelob's Lair",
    subtitle: 'Level 9 — Frodo',
    blurb: "Alone in a pitch-dark labyrinth. You see only 3 tiles around you. Webs slow you and trap you if you stop — and trapped hobbits summon spiders. Gollum lurks in two ambush zones. Mid-lair, the great corridor rumbles: hide in an alcove before Shelob's body sweeps through. Find the Phial of Galadriel and invoke it with SPACE for a brilliant flash of light. Make your way through the maze to the daylight slit at the top-right.",
    winCondition: "Reach the daylight slit at the top-right of the lair.\nVision radius is 3 tiles — torches give +2 for 10 s, the Phial gives permanent +3.\nWebs slow you to 25% speed; standing still on one for 1 s traps you and summons 2 spiders.\nSmall spiders telegraph from the ceiling for 1 s — get your light on the tile or move.\nGollum ambushes you in two zones. Wrestle-mash any key to break free (but spiders drop while you struggle).\nIn the great corridor, listen for the rumble and duck into a hide-pocket (h). Touching Shelob = death.\nFind the Phial of Galadriel (P) and press SPACE to invoke it: spiders flee, Shelob recoils, and you carry its light from then on.",
    maze: MAZE_SHELOBS_LAIR,
    theme: 'shelob',
    mode: 'shelob',
    cols: 60,
    rows: 40,
    viewportCols: 24,
    viewportRows: 22,
    spawnTile:        { x:  2, y:  5 },
    gollumSpawnTile:  { x: 12, y:  9 },   // Gollum zone A (the in-chamber spawn)
    gollumZoneBTile:  { x: 52, y: 15 },   // Gollum zone B (east-side chamber spawn)
    goalTile:         { x: 58, y:  5 },
    shelobCorridorRow: 20,                  // row Shelob's body sweeps along
    shelobCorridorColRange: [12, 50],       // inclusive col range of corridor cells
    visibilityRadius: 3,                    // default fog-of-war radius (Phial / torches expand)
    enemyType: null,                        // no orcs in L9
    hasGollum: true,
  },
  {
    name: 'The Tower',
    subtitle: 'Level 10 — Cirith Ungol',
    blurb: "You are SAM. The garrison of Cirith Ungol is tearing itself apart over Frodo's mithril shirt — orcs and Uruk-hai butcher each other on every landing. Sam can't fight. Climb the tower by reading the bloodbath: slip past the pairs locked in combat, never get caught alone in the open, and grab the Ring to vanish when there's no other way through. Reach Frodo's cell at the summit.",
    winCondition: "Climb to Frodo's cell (C) at the summit.\nYou have no attacks — survive by dodging and hiding.\nA lone enemy that catches you in the open kills you; so does brushing a dueling pair, a parapet fall, or a hazard.\nDuels between orcs and Uruks ignore you — use them as cover, but never walk through them.\nGrab a Ring power-up (R) for a few seconds of invisibility. Collect lembas (@) for bonus points.",
    maze: MAZE_TOWER,
    theme: 'tower',
    mode: 'tower',
    cols: 18,
    rows: 100,
    viewportCols: 18,
    viewportRows: 22,
    samSpawnTile: { x: 8, y: 97 },     // Sam spawns at the under-gate (bottom)
    goalTile:     { x: 8, y: 2  },     // Frodo's cell at the summit (ascent goal)
    gateTile:     { x: 8, y: 99 },     // under-gate descent goal (used after the rescue)
    ringInvisibilityMs: 5000,          // ~5 s invisibility per Ring power-up
    enemyType: null,                   // marchers/duels arrive in the spawn-schedule pass
    hasGollum: false,
  },
  { name: 'Mordor',            subtitle: 'Level 11', blurb: '(coming soon)', enemyType: 'orc', enemyCount: 7, enemySpeed: 1.9, lembasCount: 10, gollumSpeed: 1.9, hasGollum: true },
  { name: 'Mount Doom',        subtitle: 'Level 12', blurb: '(coming soon)', enemyType: 'orc', enemyCount: 7, enemySpeed: 2.0, lembasCount: 11, gollumSpeed: 2.0, hasGollum: true },
];

// L7 — spoken on each ranger death (cycled by fall order).
const RANGER_LAST_WORDS = [
  'For Gondor!',
  'Tell my brother… I held.',
  'The west remembers…',
  'Hold… the line…',
];

const DIRS = {
  up:    { x:  0, y: -1 },
  down:  { x:  0, y:  1 },
  left:  { x: -1, y:  0 },
  right: { x:  1, y:  0 },
};
const DIR_LIST = [DIRS.up, DIRS.down, DIRS.left, DIRS.right];

// ---------- Pixel sprites (12x12) ----------
// Palette keys -> canvas fill colors. '.' = transparent.
const PALETTE = {
  '.': null,
  'k': '#1a1a1a',  // black outline / pupil
  'w': '#ffffff',  // white (eye, teeth)
  'h': '#3a2410',  // dark brown (frodo hood/hair)
  'H': '#5a3818',  // brown highlight
  'f': '#f0c89c',  // skin (Frodo face)
  'F': '#d8a878',  // skin shadow
  'c': '#2a4a2a',  // cloak green
  'C': '#3a6a3a',  // cloak highlight
  'B': '#704020',  // boots
  'g': '#1f3a1f',  // orc dark green
  'G': '#3a6a2a',  // orc green
  'n': '#3a4838',  // goblin grey-green (sicklier than orc)
  'N': '#6a7848',  // goblin olive highlight
  'r': '#c81818',  // orc eye red
  'p': '#d8d4c0',  // gollum pale skin
  'P': '#a8a490',  // gollum shadow
  'y': '#ffd700',  // gold (ring)
  'Y': '#c89818',  // dark gold
  'l': '#c8d870',  // lembas leaf-yellow
  'L': '#7a9838',  // lembas darker
  'u': '#162008',  // uruk-hai very dark
  'U': '#2a3a14',  // uruk-hai dark green (meaner than orc)
  'm': '#8a1a14',  // boromir red cloak
  'M': '#b82a20',  // boromir red highlight
  'I': '#cfd0d8',  // silver (boromir sword, boat trim)
  'q': '#5a3a1a',  // sam earthy brown vest dark
  'Q': '#8a5a28',  // sam earthy brown vest light
  'j': '#c8d4b8',  // bone pale (corpse face)
  'J': '#7a8470',  // bone shadow
  'o': '#f08020',  // flame orange
  'O': '#ffd060',  // flame yellow
  'R': '#a01010',  // flame red core
  'v': '#5a78a0',  // ghost spectral blue (shadow)
  'V': '#c4d6ec',  // ghost spectral blue (highlight)
  'e': '#1a2030',  // ghost hollow eye
};

const SPR_FRODO = [
  '....hhhh....',
  '...hHHHHh...',
  '..hHffffHh..',
  '..hfkffkfh..',
  '..hffffffh..',
  '..hfFFFFfh..',
  '..hfkkkkfh..',
  '..hHffffHh..',
  '.cCccccccCc.',
  '.cccCCCCccc.',
  '.cc.CCCC.cc.',
  '..BB....BB..',
];

const SPR_ORC = [
  '..gggggggg..',
  '.gGGGGGGGGg.',
  'gGgGGGGGGgGg',
  'gGGGGGGGGGGg',
  'gGwrwGGwrwGg',
  'gGGGGggGGGGg',
  'gGGGgggggGGg',
  'gGGwwwwwwGGg',
  '.gGwkwkwkwGg',
  '.ggGGGGGGgg.',
  '..gg.gg.gg..',
  '..BB.BB.BB..',
];

// Smaller, more crouched than the orc — Moria goblins are wretched things.
const SPR_GOBLIN = [
  '............',
  '............',
  '....nnnn....',
  '...nNNNNn...',
  '..nNrNNrNn..',
  '..nNNNNNNn..',
  '..nNNwwNNn..',
  '...nnNNnn...',
  '....nnnn....',
  '...nn..nn...',
  '...BB..BB...',
  '............',
];

const SPR_GOLLUM = [
  '....pppp....',
  '...pPPPPp...',
  '..pPpppppPp.',
  '.pPwwkkwwPp.',
  '.pPwwkkwwPp.',
  '..pPPpppPp..',
  '..pPkkkkPp..',
  '...pppppp...',
  '..pPpppppPp.',
  '..pp.pp.pp..',
  '.pp...pp..p.',
  '.pp...pp..p.',
];

// Sméagol — peaceful pose, slightly upright, eyes softer (no harsh black
// pupils), hands tucked under chin. Distinct from hostile Gollum so the player
// can read the mode at a glance.
// Sméagol — large round paired eyes (his most iconic feature), bald wide cranium,
// gaunt sunken cheeks, grimace mouth, thin hunched body.
const SPR_SMEAGOL = [
  '....pppp....',   // bald dome
  '..ppPPPPpp..',   // wide cranium (bigger than normal)
  '.pPppppppPp.',   // upper face
  '.pPwwwPwwwp.',   // BIG eyes: left=www (cols 3-5), right=www (cols 7-9)
  '.pPwwkPkwwp.',   // pupils at inner edge of each eye — intense stare
  '..pPPppPPp..',   // gaunt cheeks
  '..ppPkkPpp..',   // thin grimace mouth
  '...pppppp...',   // chin / neck
  '..pp.pp.pp..',   // thin arms out (holding rope)
  '..pp.pp.pp..',   // body/waist
  '...pp..pp...',   // legs
  '...pp..pp...',   // bare feet
];

const SPR_RING = [
  '............',
  '...yyyyyy...',
  '..yYYYYYYy..',
  '.yYY....YYy.',
  '.yY......Yy.',
  '.yY......Yy.',
  '.yY......Yy.',
  '.yY......Yy.',
  '.yYY....YYy.',
  '..yYYYYYYy..',
  '...yyyyyy...',
  '............',
];

const SPR_LEMBAS = [
  '............',
  '............',
  '....lLLl....',
  '...lLllLl...',
  '..lLllllLl..',
  '..lLllllLl..',
  '..lLllllLl..',
  '...lLllLl...',
  '....lLLl....',
  '............',
  '............',
  '............',
];

// Sam — sandy hair, rounder face, brown gardener's vest. Distinct from
// Frodo (green cloak) and Boromir (red cloak / bigger build).
const SPR_SAM = [
  '....HHHH....',
  '...HHhhhHH..',
  '..HhfffhHH..',
  '..hfkffkfh..',
  '..hffffffh..',
  '..hfFFFFfh..',
  '..hffwwffh..',
  '..hHffffHh..',
  '.qQqqqqqqQq.',
  '.qqqQQQQqqq.',
  '.qq.QQQQ.qq.',
  '..BB....BB..',
];

// Boromir — blonde-brown hair, red cloak (distinct from Frodo's green),
// hint of silver sword on his right side. Bigger/older feel than Frodo.
const SPR_BOROMIR = [
  '....HHHH....',
  '...HhHhHhH..',
  '..HhffffhH..',
  '..hfkffkfh..',
  '..hfFwwFfh..',
  '..hffffffh..',
  '..hHffffHh..',
  '.mMmmmmmmMm.',
  '.mmmMMMMmmm.',
  '.mm.MMMM.II.',
  '..mm....II..',
  '..BB....BB..',
];

// Uruk-hai — larger, darker, fiercer than orcs. Bared white teeth.
const SPR_URUK = [
  '............',
  '..uuuuuuuu..',
  '.uUUUUUUUUu.',
  'uUUUUUUUUUUu',
  'uUrwUUUUwrUu',
  'uUUUUuuUUUUu',
  'uUUuukkuuUUu',
  'uUUwwwwwwUUu',
  '.uUwkwkwkwUu',
  '.uUUUUUUUUu.',
  '..uu.uu.uu..',
  '..BB.BB.BB..',
];

// Lurtz — same frame as uruk but with the iconic white face paint streaks
// running down from forehead to mouth on either side of the face.
const SPR_LURTZ = [
  '............',
  '..uuuuuuuu..',
  '.uwUUUUUUwu.',
  'uUwUUUUUUwUu',
  'uUwwUUUUwwUu',
  'uUwwUuuUwwUu',
  'uUwwukkuwwUu',
  'uwwwwwwwwwwu',
  '.uUwkwkwkwUu',
  '.uUUUUUUUUu.',
  '..uu.uu.uu..',
  '..BB.BB.BB..',
];

// Haradrim — Southerners of Harad. Red robe + crimson turban, dark mustache.
// Reuses Boromir's red palette ('m'/'M') but on the head as well as the body,
// which reads visually distinct from Boromir's brown-haired silhouette.
const SPR_HARADRIM = [
  '............',
  '..mmmmmmmm..',
  '.mMMMMMMMMm.',
  '.mMhMMMMhMm.',
  '.MffffffffM.',
  '.MfkfffffkM.',
  '.MffffffffM.',
  '.MfffhhfffM.',
  '.mMMMMMMMMm.',
  '.mMMmmmmMMm.',
  '..mm....mm..',
  '..BB....BB..',
];

// Tree — leafy canopy with brown trunk. One sprite per 'O' tile.
const SPR_TREE = [
  '....EEEE....',
  '...EeeeeE...',
  '..eEeeeeEe..',
  '.eEeeeeeeEe.',
  '.EeeeEeEeeE.',
  '.eEeeeeeeEe.',
  '..EEeeeeEE..',
  '...eEEEEe...',
  '.....hh.....',
  '....HhhH....',
  '....HHHH....',
  '............',
];

// Palette extension only used for tree canopy.
PALETTE['e'] = '#1a3a1a';
PALETTE['E'] = '#2c5a2a';

// Fellowship cameos (L1 Balin's Tomb "chaos spike" — five hero allies who
// wander randomly and one-shot any goblin they bump into).
PALETTE['a'] = '#dcdce4';  // gandalf white-gray beard / robe highlight
PALETTE['A'] = '#5a5868';  // gandalf dark gray robe / hat
PALETTE['t'] = '#e8d088';  // legolas blonde hair
PALETTE['T'] = '#3a5a28';  // legolas elven tunic green
PALETTE['d'] = '#8a1c14';  // gimli red beard dark
PALETTE['D'] = '#c83020';  // gimli red beard highlight
PALETTE['x'] = '#3a3848';  // gimli helmet dark steel
PALETTE['X'] = '#8a8094';  // gimli helmet steel highlight
PALETTE['s'] = '#1c1c28';  // aragorn cloak dark
PALETTE['S'] = '#3a3a4a';  // aragorn cloak mid
// Cave troll — dull greenish-gray hide, dark eyes.
PALETTE['z'] = '#4a5448';  // troll hide dark
PALETTE['Z'] = '#7a8470';  // troll hide light
// Oliphaunt (L6) — heavy gray pachyderm with ivory tusks.
PALETTE['i'] = '#5a5448';  // oliphaunt hide dark
PALETTE['W'] = '#8a8478';  // oliphaunt hide highlight

// Oliphaunt — drawn at 3× tile scale so the 12×12 source occupies the entity's
// 3×3 tile footprint. Wooden howdah strapped to its back with two Haradrim
// riders visible (heads + red sashes). Heavy body, long tusks below, four
// columnar legs, trunk curled down so the silhouette reads even at speed.
//   H = brown wood (howdah frame)        q = darker wood (posts / base)
//   m = red Haradrim sash / cloth        f = Haradrim face skin
//   i = elephant hide dark               W = elephant hide highlight
//   w = ivory tusk                       k = eye
const SPR_OLIPHAUNT = [
  '...HHHHHHHH.',
  '..qffqqqqffq',
  '..qmmqqqqmmq',
  '..HqqqqqqqqH',
  '..iWWWWWWWWi',
  '.iWWkWWWWkWi',
  '.iWWWWWWWWWi',
  '.iiWWWWWWWii',
  '.iiiwiiiwiii',
  '.ii.i..i.ii.',
  '.ii.i..i.ii.',
  '.ii.i..i.ii.',
];

// Cave troll — bigger render than other sprites (drawn at 1.6x). Hulking
// silhouette with a heavy chained collar.
const SPR_CAVE_TROLL = [
  '...zZZZZZ...',
  '..zZZZZZZZ..',
  '..zZkZZkZZ..',
  '..ZZZZZZZZ..',
  '..ZzzzzzzZ..',
  '.zzZZZZZZzz.',
  'zZZZZZZZZZZz',
  'zZZkZZZZkZZz',
  'zZZZZZZZZZZz',
  '.zZZZZZZZZz.',
  '..zz....zz..',
  '..BB....BB..',
];

// Gandalf — pointy gray hat, white beard, gray robe.
const SPR_GANDALF = [
  '.....kA.....',
  '....kAAA....',
  '...kAAAAA...',
  '..kAAAAAAk..',
  '.kAAAAAAAAk.',
  '..pppppp....',
  '.pkppkppw...',
  '.pwwwwwww...',
  '.awwwwwwwa..',
  '.aAaaaaAaa..',
  '.aaaaaaaaaa.',
  '..BB....BB..',
];

// Legolas — long blonde hair, green elven tunic.
const SPR_LEGOLAS = [
  '....tttt....',
  '...ttttt....',
  '..tttfftt...',
  '..tfkffkft..',
  '..tffffft...',
  '..tffwwfft..',
  '..tHffffHt..',
  '.tTTTTTTTTt.',
  '.TTTcccccTT.',
  '.TTcccccTTT.',
  '.TT.cccc.TT.',
  '..BB....BB..',
];

// Gimli — steel helmet, broad red beard, brown leather armour.
const SPR_GIMLI = [
  '..xxXXXXxx..',
  '.xXXXXXXXXx.',
  '..XXXXXXXX..',
  '..ffffffff..',
  '..fkfddfkf..',
  '..fddddddf..',
  '..ddddDDdd..',
  '..ddDDDDdd..',
  '..qqqqqqqq..',
  '.QQQQQQQQQQ.',
  '..QQQ..QQQ..',
  '..BB....BB..',
];

// Aragorn — dark hair, stubble, slate-blue ranger cloak, sword glint.
const SPR_ARAGORN = [
  '....hhhh....',
  '...hHHHHh...',
  '..hHffffHh..',
  '..hfkffkfh..',
  '..hffffffh..',
  '..hffwwffh..',
  '..hHfFFfHh..',
  '.SsssssssS..',
  '.SsSSSSssSI.',
  '.Ss.SSSS.SI.',
  '..ss....ssI.',
  '..BB....BB..',
];

// Gandalf's hat — pointed crown with a wide brim, gold band at the base.
// Drawn centred on the vertex where the four middle bridge tiles meet.
// Marsh-wight — pale spectral figure that drifts above the bog. Drawn with
// a wispy lower hem (uneven bottom) and hollow eyes; rendered at lowered alpha
// in draw() to read as a ghost regardless of background.
const SPR_GHOST = [
  '...VVVVVV...',
  '..VvvvvvvV..',
  '.VvvVVVVvvV.',
  '.VvVeeVeeVv.',
  'VvvVeeVeeVvV',
  'VvvvVVVVvvvV',
  'VvvvvvvvvvvV',
  'VvvvvvvvvvvV',
  'VvvVvvVvvVvV',
  'VvVvVvVvVvVv',
  'Vv.Vv.Vv.Vv.',
  '.V..V..V..V.',
];

const SPR_WIZARD_HAT = [
  '............',
  '.....k......',
  '....kkk.....',
  '....kkk.....',
  '...kkkkk....',
  '...kkkkk....',
  '...kkkkk....',
  '...kkkkk....',
  '...yyyyy....',
  '..kkkkkkk...',
  '.kkkkkkkkk..',
  'kkkkkkkkkkkk',
];

function makeSprite(rows, scale = TILE / 12) {
  const c = document.createElement('canvas');
  // Canvas must match the scaled-up sprite, not TILE — otherwise oversize
  // sprites (e.g. cave troll at 2.4× tile) get clipped at the TILE boundary.
  c.width = c.height = Math.ceil(12 * scale);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  for (let y = 0; y < rows.length; y++) {
    for (let x = 0; x < rows[y].length; x++) {
      const color = PALETTE[rows[y][x]];
      if (color) {
        g.fillStyle = color;
        g.fillRect(Math.floor(x * scale), Math.floor(y * scale), Math.ceil(scale), Math.ceil(scale));
      }
    }
  }
  return c;
}

// Flood-fill an existing sprite's silhouette with a single colour. Used for
// L5 elven-cloak camouflage — Frodo's hidden sprite reads as the rock he's
// pressed against, not just a faded version of himself. `tintAlpha < 1`
// blends the tint with the original (partial camo).
function makeTintedSprite(src, color, tintAlpha = 1) {
  const c = document.createElement('canvas');
  c.width = src.width; c.height = src.height;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.drawImage(src, 0, 0);
  g.globalCompositeOperation = 'source-atop';
  g.globalAlpha = tintAlpha;
  g.fillStyle = color;
  g.fillRect(0, 0, c.width, c.height);
  g.globalAlpha = 1;
  return c;
}

const SPRITES = {};
function buildSprites() {
  SPRITES.frodo = makeSprite(SPR_FRODO);
  // L5 — elven-cloak hide sprite, flat-filled with the lightest hill tier's
  // mid colour so Frodo blends into the 'q' tile he's standing on.
  SPRITES.frodoHidden = makeTintedSprite(SPRITES.frodo, '#564838');
  // L6 — bush-hide tint for Frodo and Sam. Standing on a forest bush for
  // forestHideDelayMs gives a 50% green blend (Green); ON a bush but still
  // in transit (less than hide delay) shows a fainter 25% blend (Light) so
  // the player can see "you're slipping into cover" the moment they step
  // onto a bush, without the sprite ever becoming a flat green silhouette.
  SPRITES.frodoGreen = makeTintedSprite(SPRITES.frodo, '#3a6a32', 0.5);
  SPRITES.frodoLightGreen = makeTintedSprite(SPRITES.frodo, '#3a6a32', 0.25);
  SPRITES.sam = makeSprite(SPR_SAM);
  SPRITES.samGreen = makeTintedSprite(SPRITES.sam, '#3a6a32', 0.5);
  SPRITES.samLightGreen = makeTintedSprite(SPRITES.sam, '#3a6a32', 0.25);
  SPRITES.orc = makeSprite(SPR_ORC);
  SPRITES.goblin = makeSprite(SPR_GOBLIN);
  SPRITES.gollum = makeSprite(SPR_GOLLUM);
  SPRITES.smeagol = makeSprite(SPR_SMEAGOL);
  SPRITES.boromir = makeSprite(SPR_BOROMIR);
  SPRITES.uruk = makeSprite(SPR_URUK);
  SPRITES.lurtz = makeSprite(SPR_LURTZ);
  SPRITES.haradrim = makeSprite(SPR_HARADRIM);
  // Oliphaunt — rendered at 3× tile scale so the 12×12 source fills a
  // 3×3 tile footprint. Drawn centered on the entity's pixel position.
  SPRITES.oliphaunt = makeSprite(SPR_OLIPHAUNT, TILE / 4);
  SPRITES.tree = makeSprite(SPR_TREE);
  SPRITES.ring = makeSprite(SPR_RING);
  SPRITES.lembas = makeSprite(SPR_LEMBAS);
  SPRITES.wizardHat = makeSprite(SPR_WIZARD_HAT);
  SPRITES.ghost = makeSprite(SPR_GHOST);
  // Fellowship cameos for L1.
  SPRITES.gandalf = makeSprite(SPR_GANDALF);
  SPRITES.legolas = makeSprite(SPR_LEGOLAS);
  SPRITES.gimli = makeSprite(SPR_GIMLI);
  SPRITES.aragorn = makeSprite(SPR_ARAGORN);
  // Faramir — Ranger of Ithilien. Reuses Aragorn's silhouette with a
  // mossy Ithilien-green cloak overlay so he reads as Gondor's southern
  // ranger captain rather than the king-in-exile.
  SPRITES.faramir = makeTintedSprite(SPRITES.aragorn, '#2a4a28', 0.55);
  // L7 — anonymous Ithilien rangers. Brown-hood tint, distinct from Faramir
  // so the player can spot the captain at a glance.
  SPRITES.ranger = makeTintedSprite(SPRITES.aragorn, '#3a2a18', 0.5);
  SPRITES.caveTroll = makeSprite(SPR_CAVE_TROLL, TILE * 2.4 / 12);
  // L7 orc color variants: light green / dark green (base orc is medium green).
  SPRITES.orcLight = makeTintedSprite(SPRITES.orc, '#7acc4a', 0.55);
  SPRITES.orcDark  = makeTintedSprite(SPRITES.orc, '#0c1f08', 0.65);
}

// ---------- Maze generation ----------
// Cells: 0 = path, 1 = wall.
// Recursive backtracker on odd grid, then knock out extra walls for loops.
function generateMaze(cols, rows) {
  if (cols % 2 === 0) cols--;
  if (rows % 2 === 0) rows--;
  const m = Array.from({ length: rows }, () => Array(cols).fill(1));

  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function carve(x, y) {
    m[y][x] = 0;
    const dirs = shuffle([[0, -2], [0, 2], [-2, 0], [2, 0]]);
    for (const [dx, dy] of dirs) {
      const nx = x + dx, ny = y + dy;
      if (nx > 0 && nx < cols - 1 && ny > 0 && ny < rows - 1 && m[ny][nx] === 1) {
        m[y + dy / 2][x + dx / 2] = 0;
        carve(nx, ny);
      }
    }
  }
  carve(1, 1);

  // Knock out extra walls to create loops (Pac-Man style).
  for (let y = 1; y < rows - 1; y++) {
    for (let x = 1; x < cols - 1; x++) {
      if (m[y][x] === 1 && Math.random() < 0.18) {
        // Don't knock out walls that would create a 2x2 open block.
        let creates2x2 = false;
        for (const [dx, dy] of [[-1,-1],[0,-1],[-1,0],[0,0]]) {
          const ax = x + dx, ay = y + dy;
          if (ax < 0 || ay < 0 || ax > cols - 2 || ay > rows - 2) continue;
          let openCount = 0;
          for (const [ex, ey] of [[0,0],[1,0],[0,1],[1,1]]) {
            const cx = ax + ex, cy = ay + ey;
            if (cx === x && cy === y) { openCount++; continue; }
            if (m[cy][cx] === 0) openCount++;
          }
          if (openCount === 4) { creates2x2 = true; break; }
        }
        if (!creates2x2) m[y][x] = 0;
      }
    }
  }

  // Pad to requested size with walls if needed.
  while (m.length < ROWS) m.push(Array(cols).fill(1));
  for (const row of m) while (row.length < COLS) row.push(1);

  // Carve Frodo's spawn room at the center: 3x3 open, walled perimeter, one door.
  const cx = Math.floor(cols / 2);
  const cy = Math.floor(rows / 2);
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) m[cy + dy][cx + dx] = 0;
  }
  // Wall off cardinal perimeter (room edges + door slot).
  const perim = [];
  for (let dx = -1; dx <= 1; dx++) {
    perim.push([cx + dx, cy - 2]);
    perim.push([cx + dx, cy + 2]);
  }
  for (let dy = -1; dy <= 1; dy++) {
    perim.push([cx - 2, cy + dy]);
    perim.push([cx + 2, cy + dy]);
  }
  for (const [x, y] of perim) {
    if (x >= 0 && y >= 0 && x < cols && y < rows) m[y][x] = 1;
  }
  // Door at south side, then carve a corridor southward to existing path.
  const doorX = cx, doorY = cy + 2;
  m[doorY][doorX] = 0;
  for (let y = doorY + 1; y < rows - 1; y++) {
    if (m[y][doorX] === 0) break;
    m[y][doorX] = 0;
  }

  // Connectivity sweep from inside the room: anything not reachable becomes a wall.
  const reach = Array.from({ length: rows }, () => Array(cols).fill(false));
  const q = [[cx, cy]];
  reach[cy][cx] = true;
  while (q.length) {
    const [x, y] = q.shift();
    for (const [dx, dy] of [[-1,0],[1,0],[0,-1],[0,1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (m[ny][nx] === 0 && !reach[ny][nx]) {
        reach[ny][nx] = true;
        q.push([nx, ny]);
      }
    }
  }
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (m[y][x] === 0 && !reach[y][x]) m[y][x] = 1;
    }
  }
  return { maze: m, roomCenter: { x: cx, y: cy }, doorTile: { x: doorX, y: doorY } };
}

// ---------- Game state ----------
const game = {
  maze: null,
  layout: null,         // raw string layout for theming/decoration rendering
  theme: 'default',     // visual palette key
  mode: 'classic',      // 'classic' (collect lembas) | 'survival' (last N seconds)
  pellets: null,
  pelletsRemaining: 0,
  // L3: how many lembas Frodo has picked up this attempt. Used to gate the
  // Ring (it's inert until ringUnlockLembasCount is reached).
  lembasCollected: 0,
  ringTile: null,
  ringActiveUntil: 0,
  player: null,
  orcs: [],
  haradrim: [],         // L5 Black Gate — marching column of southerners following the path centerline
  nextHaradrimSpawnMs: 0, // ms timestamp for next column drip
  gatePhase: 'outbound', // L5 — 'outbound' (head for lookout) or 'return' (run home to win)
  gatePendingBubble: null, // L5 — queued second-bubble (text, notBefore ms)
  // L5 Sméagol return-leg sub-state machine. null during outbound.
  // On lookout-flip → 'wait-frodo' (Sméagol stands still on the lookout).
  // First time Frodo moves → 'wait-timer' (begins 2-second grace).
  // Timer expires → 'follow' (Sam-style trail-walk hugged to Frodo).
  smeagolReturnSubPhase: null,
  smeagolReturnDelayUntil: 0,
  smeagolTrailIdx: 0,
  // L5 pebble + investigator system. pebbles is a live list of
  // {tx, ty, droppedAt, moveUntil, expireAt}. haradrimInvestigators is a
  // separate entity list (one Haradrim that detached from a rank to hunt).
  pebbles: [],
  haradrimInvestigators: [],
  // ms timestamp Frodo last entered a new tile. now - this >= hideDelayMs
  // AND on a 'q' (fast) tile → elven-cloak camouflage.
  frodoLastMoveMs: 0,
  // L5 death animation — when a Haradrim kills Frodo, freeze the level for
  // a beat (500ms) before resetPositions kicks in. game.state goes to
  // 'dying' for the duration; everything pauses, Frodo + Sam render dimmed.
  deathFreezeUntilMs: 0,
  fellowship: [],       // L1 chaos-spike allies (per-role AI in Fellow class)
  arrows: [],           // L1 legolas projectiles
  troll: null,          // L1 boss cave troll (BFS-chase Frodo)
  trollSpawned: false,  // true once the boss troll has burst in this attempt
  endTrolls: [],        // L1 endgame wandering trolls (spawn at last 15s)
  endTrollsSpawned: false, // one-shot flag for the endgame troll pair
  enemySpawnIntervalOverrideMs: 0, // >0 = use this instead of level.enemySpawnIntervalMs (e.g. post-troll surge)
  gimliTargets: null,   // [{x,y}] perimeter tiles Gimli marches between
  drums: [],            // {tx, ty, telegraphUntilMs, killUntilMs} active rubble hazards
  rubbleTiles: new Set(), // "x,y" of tiles that have settled into permanent rubble
  nextDrumAtMs: 0,      // when the next drum hazard fires
  shake: 0,             // screen-shake frames remaining
  bubble: null,         // {text, sourceFellow, untilMs} active speech bubble
  nextBubbleAtMs: 0,    // when the next bubble fires
  mithrilCharges: 0,    // free-death-cancels left this level
  mithrilFlashUntilMs: 0, // performance.now() while silver flash + i-frames are active
  frodoFinaleTarget: null,    // {x,y} tile Frodo BFS-marches to during the finale
  finaleSpoken: false,        // true once Gandalf's "follow me" line has fired
  finaleAcceptInputAt: 0,     // performance.now() — keypress dismiss is allowed at/after this
  // Multi-phase finale state machine:
  //   'expanding' — Gandalf's light grows outward from him, deleting any
  //                 enemy / rubble / arrow / drum the leading edge sweeps over.
  //   'marching'  — Light done, fellowship + Frodo BFS-march to tomb tiles.
  //   'speaking'  — Gandalf speaks his line, "press any key" prompt active.
  finalePhase: 'expanding',
  finaleLightCenter: null,    // {x,y} pixel-space anchor (set to Gandalf's position)
  finaleLightRadius: 0,       // current radius in pixels
  finaleLightSpeed: 0,        // pixels per second
  gollum: null,
  score: 0,
  lives: 3,
  level: 1,
  state: 'menu',        // 'menu' | 'playing' | 'paused' | 'died' | 'won' | 'gameover' | 'completed' | 'sam-coming' | 'replay' | 'finale'
  // Super-Meat-Boy-style attempt replay. Every frame in 'playing' state we
  // push Frodo's pixel position into `currentSamples`. On death the samples
  // are moved into `attempts` as a {samples, sprite} record. On win the
  // final attempt is tagged via `winnerIdx`. We then switch state to
  // 'replay' and play all recorded attempts in parallel — winner at full
  // opacity, ghosts faded — camera follows the winner. Reset on startLevel.
  // The per-attempt `sprite` is captured so L3's Sam-phase ghosts render as
  // Sam rather than Frodo (the player entity swaps at enterSamPhase).
  attempts: [],         // array of { samples: [{x,y}], sprite }
  currentSamples: [],
  winnerIdx: -1,
  replayFrame: 0,
  flash: 0,
  roomCenter: null,
  doorTile: null,
  doorClosed: false,
  // Survival-mode state
  surviveElapsedMs: 0,
  surviveDurationMs: 0,
  nextEnemySpawnAtMs: 0,
  enemySpawnTile: null, // { x, y } where new enemies appear (the south door)
  enemyType: 'orc',
  enemySpeed: 1,
  // Race-mode state
  chasmTiles: null,     // Set<"x,y"> — Frodo dies on these, enemies avoid them
  bridgeTiles: null,    // Set<"x,y"> — rendered as stone bridge planks
  fireX: 0,             // pixel x of the dark-fire wave (sweeps left → right)
  fireSpeed: 0,         // pixels per second
  pillarsCrossed: null, // Set<int> — which pillar checkpoints Frodo has passed
  pendingGoblinSpawns: [], // L2 — pillar-warning queue: {pillarTileX, pillarTileY, spawnTileX, spawnTileY, warningUntilMs}
  // Decoration-only tile sets (forest theme).
  treeTiles: null,
  bushTiles: null,
  logTiles: null,
  boatTiles: null,      // win on entry (chase mode)
  // Chase-mode state (L3 Amon Hen).
  boromir: null,        // BFS chaser
  boromirStopped: false,// after ring pickup he stops in his tracks (rendered, inert)
  ringTakenAt: 0,       // performance.now() timestamp; 0 = not yet taken
  nextReinforcementAt: 0,
  chasePhase: 1,        // 1 = Frodo runs; 2 = Sam runs to Frodo's boat
  frodoStatue: null,    // the Frodo entity, frozen on the boat he reached
  samWinTiles: null,    // Set<"x,y"> — Sam must step on Frodo's boat pair
  fightingLurtz: null,  // Sam phase: a big Lurtz locked in combat with Boromir
  // Scrolling camera (used when world exceeds viewport).
  viewportH: 0,         // pixel height of visible viewport
  viewportW: 0,         // pixel width of visible viewport
  cameraY: 0,           // pixel offset into the world (0 = top)
  cameraX: 0,           // pixel offset into the world (0 = leftmost)
  // L4 Dead Marshes mode state.
  smeagol: null,        // Smeagol entity (passive/hostile mode cycling)
  sam: null,            // Sam entity (BFS follower, hazard-immune)
  gollumMode: 'smeagol',// 'smeagol' (passive guide) | 'gollum' (hostile chase)
  gollumGuidePath: null,// array of {x,y} waypoints for passive mode
  gollumWaypointIndex: 0,
  marshElapsedMs: 0,    // simulated play time (drives all hazard cycles)
  flamePhases: null,    // Map<"x,y", phaseSec> — per-tile flame phase offset
  corpseFaceTiles: null,
  sinkingATiles: null,
  sinkingBTiles: null,
  flameTiles: null,
  goalTiles: null,
  corpseLingerSec: 0,   // accumulated time near any corpse face
  samLeashStartedAt: 0, // sim ms when Sam fell behind (0 = leash inactive)
  ghosts: [],           // marsh-wights — patrolling ghosts that ignore hazards
  // Frodo's footstep trail on the marsh: every tile he has entered, in order.
  // Sam walks this trail tile-by-tile so he literally steps where Frodo just
  // stepped — keeping him on safe peat regardless of what route Frodo picks.
  frodoTrail: [],
  samTrailIdx: 0,
};

function isInRoom(x, y) {
  if (!game.roomCenter) return false;
  return Math.abs(x - game.roomCenter.x) <= 1 && Math.abs(y - game.roomCenter.y) <= 1;
}

// Tiles that enemies cannot enter while Frodo's room is still open, or that
// orcs must avoid in race mode (the chasm).
function tileBlockedForEnemy(x, y) {
  if (game.chasmTiles && game.chasmTiles.has(`${x},${y}`)) return true;
  // Boats are walkable tiles, but only Frodo gets to board them — keeping
  // uruks off ensures they can't camp the win condition.
  if (game.boatTiles && game.boatTiles.has(`${x},${y}`)) return true;
  if (!game.roomCenter || game.doorClosed) return false;
  if (game.doorTile && x === game.doorTile.x && y === game.doorTile.y) return true;
  return isInRoom(x, y);
}

// ---------- Entities ----------
class Entity {
  constructor(tx, ty, speed, sprite) {
    this.x = tx * TILE + TILE / 2;
    this.y = ty * TILE + TILE / 2;
    this.dir = { x: 0, y: 0 };
    this.nextDir = { x: 0, y: 0 };
    this.speed = speed;
    this.sprite = sprite;
    // Tile where we last ran the snap-and-decide logic. Used to ensure we only
    // snap once per tile visit — otherwise atCenter's `|d| < speed` tolerance
    // (intentional, to catch the center within one substep) re-triggers on the
    // very next substep after a snap due to float precision, snapping the
    // entity back behind itself in an infinite loop. -1,-1 ensures the first
    // tick on the spawn tile counts as a fresh visit.
    this.lastDecisionTile = { x: -1, y: -1 };
  }

  get tx() { return Math.floor(this.x / TILE); }
  get ty() { return Math.floor(this.y / TILE); }

  centerOffset() {
    return { dx: (this.tx * TILE + TILE / 2) - this.x, dy: (this.ty * TILE + TILE / 2) - this.y };
  }

  atCenter() {
    const { dx, dy } = this.centerOffset();
    return Math.abs(dx) < this.speed && Math.abs(dy) < this.speed;
  }

  canMove(dir, maze) {
    if (dir.x === 0 && dir.y === 0) return false;
    const nx = this.tx + dir.x, ny = this.ty + dir.y;
    if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) return false;
    return maze[ny][nx] === 0;
  }

  step(maze) {
    if (this.atCenter()) {
      // Only snap to the exact tile center ONCE per visit. The float bug it
      // prevents: after snap + move-by-speed, |offset| equals speed in theory
      // but `< speed` (the atCenter threshold) due to float precision, so we
      // re-enter this branch and snap backwards, freezing the entity.
      const onNewTile = this.tx !== this.lastDecisionTile.x || this.ty !== this.lastDecisionTile.y;
      if (onNewTile) {
        this.x = this.tx * TILE + TILE / 2;
        this.y = this.ty * TILE + TILE / 2;
        this.lastDecisionTile = { x: this.tx, y: this.ty };
      }
      // The dir update IS safe to run every center-tick — it's how the player's
      // buffered keypress turns into actual movement when starting from rest.
      // nextDir of {0,0} is treated as an explicit "stop here" signal so the
      // player halts at the next tile center when no arrow key is held.
      if (this.nextDir.x === 0 && this.nextDir.y === 0) {
        this.dir = { x: 0, y: 0 };
      } else if (this.canMove(this.nextDir, maze)) {
        this.dir = this.nextDir;
      }
      if (!this.canMove(this.dir, maze)) this.dir = { x: 0, y: 0 };
    }
    this.x += this.dir.x * this.speed;
    this.y += this.dir.y * this.speed;
  }

  draw(ctx, ghosted = false) {
    const drawX = Math.round(this.x - TILE / 2);
    const drawY = Math.round(this.y - TILE / 2);
    if (ghosted) ctx.globalAlpha = 0.35;
    ctx.drawImage(this.sprite, drawX, drawY);
    if (ghosted) ctx.globalAlpha = 1;
  }
}

// Patrolling enemy (orc, goblin, etc — the sprite is what changes per level).
class Orc extends Entity {
  constructor(tx, ty, speed, sprite) {
    super(tx, ty, speed, sprite);
    this.osgTarget = null; // L7: set each tick to the nearest target entity
    this.spawnMs = performance.now(); // L7: random-walk for 3 s after spawn
  }

  ai(maze) {
    if (!this.atCenter()) return;
    if (this.tx === this.lastDecisionTile.x && this.ty === this.lastDecisionTile.y) return;

    // L7 Osgiliath — BFS to assigned nearest target (ranger/smeagol/frodo).
    if (game.mode === 'osgiliath' && this.osgTarget) {
      const next = bfsNextStep(maze, this.tx, this.ty,
        this.osgTarget.tx, this.osgTarget.ty, tileBlockedForEnemy);
      if (next) {
        this.nextDir = { x: next.x - this.tx, y: next.y - this.ty };
        return;
      }
    }

    // Leash: when configured (L2), orcs more than `goblinLeashTiles` columns
    // away from Frodo (horizontal only — vertical is unrestricted) BFS toward
    // him. Inside the column leash they revert to random walk, free to roam
    // vertically. Keeps the swarm pressed against Frodo's x-band without
    // pinning him.
    if (game.goblinLeashTiles && game.player) {
      const dx = Math.abs(this.tx - game.player.tx);
      if (dx > game.goblinLeashTiles) {
        const next = bfsNextStep(maze, this.tx, this.ty, game.player.tx, game.player.ty, tileBlockedForEnemy);
        if (next) {
          this.nextDir = { x: next.x - this.tx, y: next.y - this.ty };
          return;
        }
      }
    }

    const walkable = DIR_LIST.filter(d => this.canMove(d, maze));
    const allowed = walkable.filter(d => !tileBlockedForEnemy(this.tx + d.x, this.ty + d.y));
    const candidates = allowed.length > 0 ? allowed : walkable;
    if (candidates.length === 0) return; // truly walled in (shouldn't happen)

    // Single exit (dead-end / one-way cell): just take it.
    if (candidates.length === 1) {
      this.nextDir = candidates[0];
      return;
    }

    const moving = this.dir.x !== 0 || this.dir.y !== 0;
    if (!moving) {
      this.nextDir = candidates[Math.floor(Math.random() * candidates.length)];
      return;
    }

    const isReverse  = (d) => d.x === -this.dir.x && d.y === -this.dir.y;
    const isStraight = (d) => d.x ===  this.dir.x && d.y ===  this.dir.y;

    // Two exits (straight corridor or right-angle corner): always take the
    // non-reverse option deterministically. This is what prevents the
    // two-cell ping-pong that makes orcs look stuck near tight pockets.
    if (candidates.length === 2) {
      const nonReverse = candidates.find(d => !isReverse(d));
      if (nonReverse) { this.nextDir = nonReverse; return; }
    }

    // Intersection (3+ exits): weighted random — strongly prefer straight,
    // mild preference for turns over reverse. Reverse is allowed but rare,
    // which keeps orcs moving through the maze instead of stalling.
    const weights = candidates.map(d =>
      isStraight(d) ? 5 : (isReverse(d) ? 1 : 3)
    );
    const total = weights.reduce((a, b) => a + b, 0);
    let r = Math.random() * total;
    for (let i = 0; i < candidates.length; i++) {
      r -= weights[i];
      if (r <= 0) { this.nextDir = candidates[i]; return; }
    }
    this.nextDir = candidates[candidates.length - 1];
  }
}

// L5 Black Gate marcher — represents a RANK of three Haradrim marching
// abreast. The Entity's own (x, y) is the rank's centre/lead position; the
// two flanks are drawn perpendicular to the current facing, and collision
// is checked against all three tiles. Following the path is the same simple
// next-tile lookup as before — flanks just inherit the lead's motion.
class Haradrim extends Entity {
  constructor(tx, ty, speed) {
    super(tx, ty, speed, SPRITES.haradrim);
    // Last non-zero march direction. Drives the perpendicular axis used to
    // place the flanks. Defaults to up so a freshly spawned rank still draws
    // its flanks left/right before its first AI tick.
    this.facing = { x: 0, y: -1 };
    // 'right' or 'left' if a flank has detached as an investigator; null
    // otherwise. Sides are relative to march direction (right of march =
    // +perpendicular).
    this.detachedSide = null;
  }
  ai() {
    if (!this.atCenter()) return;
    const next = BLACK_GATE_NEXT_ON_PATH.get(`${this.tx},${this.ty}`);
    if (!next) {
      this.nextDir = { x: 0, y: 0 };
      return;
    }
    const dx = next.x - this.tx, dy = next.y - this.ty;
    this.nextDir = { x: dx, y: dy };
    if (dx !== 0 || dy !== 0) this.facing = { x: dx, y: dy };
  }
  // Perpendicular to current facing — defines the flank axis. (-fy, fx) is
  // "right of march"; the flanks live at ±perp from the lead tile/pixel.
  perpendicular() {
    return { x: -this.facing.y, y: this.facing.x };
  }
  // The two flank tiles, in order [right-of-march, left-of-march]. Used by
  // collision and the pebble-cross check. A detached side's tile is still
  // included here — Frodo's collision shouldn't change just because the
  // sprite has stepped away.
  flankTiles() {
    const p = this.perpendicular();
    return [
      { x: this.tx + p.x, y: this.ty + p.y },  // right of march
      { x: this.tx - p.x, y: this.ty - p.y },  // left of march
    ];
  }
  draw(ctx, ghosted = false) {
    const drawX = Math.round(this.x - TILE / 2);
    const drawY = Math.round(this.y - TILE / 2);
    const p = this.perpendicular();
    if (ghosted) ctx.globalAlpha = 0.35;
    ctx.drawImage(this.sprite, drawX, drawY);
    if (this.detachedSide !== 'right') {
      ctx.drawImage(this.sprite, drawX + p.x * TILE, drawY + p.y * TILE);
    }
    if (this.detachedSide !== 'left') {
      ctx.drawImage(this.sprite, drawX - p.x * TILE, drawY - p.y * TILE);
    }
    if (ghosted) ctx.globalAlpha = 1;
  }
}

// L6 — panicked Haradrim in Henneth Annûn. Default: random walk, re-rolling
// direction every 500-1500 ms. If he spots Frodo on open floor (clear LOS,
// within sight tiles), enters chase for ~2 s (BFS toward Frodo). Touch = death
// for Frodo / Sam. Dies to arrows + Oliphaunt trample.
class WildHaradrim extends Entity {
  constructor(tx, ty, speed) {
    super(tx, ty, speed, SPRITES.haradrim);
    this.chaseUntil = 0;
    this.nextFlipMs = 0;
    this.alive = true;
  }
  ai(maze, frodoTx, frodoTy, hasLOS, lvl, now) {
    // Re-evaluate at every tile center — NO once-per-tile guard. Wild
    // Haradrim should never stand still, even if cornered. They panic.
    if (!this.atCenter()) return;

    // A bush tile where Frodo or Sam is currently hiding is a no-go. They
    // can't see what's in there, and the player should be able to count
    // on cover. Computed each frame in the forest tick.
    const isNoGo = (x, y) =>
      game.hiddenBushTiles && game.hiddenBushTiles.has(`${x},${y}`);

    if (hasLOS) {
      this.chaseUntil = now + (lvl.wildHaradrimChaseMs || 2000);
    }

    // If Frodo's tile is itself a hidden-bush no-go, abort the chase —
    // bfsNextStep has a goal-exception that would let them step onto the
    // blocked goal tile. Suppressing chase here drops them into random
    // walk (with the same isNoGo filter), which routes them around the
    // bush instead of into it. Mid-chase Haradrim immediately give up
    // the moment Frodo finishes the hide dwell.
    const frodoNoGo = isNoGo(frodoTx, frodoTy);
    if (!frodoNoGo && now < this.chaseUntil) {
      const next = bfsNextStep(
        maze, this.tx, this.ty, frodoTx, frodoTy,
        (x, y) => isNoGo(x, y),
      );
      if (next) {
        this.nextDir = { x: next.x - this.tx, y: next.y - this.ty };
        return;
      }
      // BFS failed (Frodo unreachable) — fall through to random walk so
      // they don't freeze waiting for a path that never opens.
    }

    // Random walk — pick a fresh direction on flip-timer expiry OR whenever
    // the current dir is blocked (e.g. they just walked into a tree, or the
    // tile ahead just became a hidden-bush no-go).
    const dirBlocked = !this.canMove(this.dir, maze) ||
      isNoGo(this.tx + this.dir.x, this.ty + this.dir.y);
    if (now >= this.nextFlipMs || dirBlocked) {
      const choices = DIR_LIST.filter(d =>
        this.canMove(d, maze) && !isNoGo(this.tx + d.x, this.ty + d.y));
      if (choices.length > 0) {
        this.nextDir = choices[Math.floor(Math.random() * choices.length)];
      } else {
        // Fully boxed in — pick any maze-walkable direction (ignoring the
        // hidden-bush exclusion) so step() retries next frame as the maze
        // changes (Oliphaunt trample, hide ends, etc.).
        const wallChoices = DIR_LIST.filter(d => this.canMove(d, maze));
        this.nextDir = wallChoices.length > 0
          ? wallChoices[Math.floor(Math.random() * wallChoices.length)]
          : DIR_LIST[Math.floor(Math.random() * DIR_LIST.length)];
      }
      const min = lvl.wildHaradrimFlipMsMin || 500;
      const max = lvl.wildHaradrimFlipMsMax || 1500;
      this.nextFlipMs = now + min + Math.random() * (max - min);
    }
  }
}

// L6 — Oliphaunt. 3×3 collision footprint, slow speed, walks in a straight
// line until it leaves the map. Tramples trees into floor. Squashes Haradrim
// and kills Frodo/Sam on contact with any of the 9 footprint tiles. Takes 3
// arrow hits to kill. Sprite is 108×108 (TILE*3) so it visually fills the
// footprint.
class Oliphaunt {
  constructor(tx, ty, dir, speed, opts = {}) {
    this.x = tx * TILE + TILE / 2;
    this.y = ty * TILE + TILE / 2;
    this.dir = { x: dir.x, y: dir.y };
    this.speed = speed;
    this.hp = opts.hp || 3;
    this.charging = !!opts.charging;  // Marks the "bear-down" variant; on death
    this.alive = true;                // spawns a flush of Haradrim.
    this.lastTrampleTile = { x: -1, y: -1 };
  }
  get tx() { return Math.floor(this.x / TILE); }
  get ty() { return Math.floor(this.y / TILE); }
  // 9 tiles in the 3×3 footprint centered on (tx, ty).
  footprint() {
    const out = [];
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        out.push({ x: this.tx + dx, y: this.ty + dy });
      }
    }
    return out;
  }
  // The 3-wide leading edge two tiles ahead of center — dust telegraph tiles.
  dustRow() {
    const fx = this.dir.x, fy = this.dir.y;
    const out = [];
    for (let w = -1; w <= 1; w++) {
      out.push({
        x: this.tx + fx * 2 + w * (-fy),
        y: this.ty + fy * 2 + w * fx,
      });
    }
    return out;
  }
  step(maze) {
    if (!this.alive) return;
    this.x += this.dir.x * this.speed;
    this.y += this.dir.y * this.speed;
    // Despawn once the 3-tile sprite is fully off the map (~2 tiles past the
    // last walkable column/row).
    const buffer = TILE * 2;
    if (this.x < -buffer || this.y < -buffer ||
        this.x > COLS * TILE + buffer || this.y > ROWS * TILE + buffer) {
      this.alive = false;
      return;
    }
    // Trample trees as the center advances onto new tiles. The 3×3 footprint
    // means we want to flatten anything in the front row two tiles ahead.
    const front = this.dustRow();
    for (const t of front) {
      if (t.x < 1 || t.y < 1 || t.x >= COLS - 1 || t.y >= ROWS - 1) continue;
      if (game.treeTiles && game.treeTiles.has(`${t.x},${t.y}`)) {
        // Convert tree wall into floor — Oliphaunt smashed through it.
        game.treeTiles.delete(`${t.x},${t.y}`);
        maze[t.y][t.x] = 0;
      }
    }
  }
  draw(ctx) {
    const s = SPRITES.oliphaunt;
    const drawX = Math.round(this.x - s.width / 2);
    const drawY = Math.round(this.y - s.height / 2);
    ctx.drawImage(s, drawX, drawY);
  }
}

// Generic BFS-pathfinding chaser. Named Gollum for historical reasons — also
// used for Boromir on L3. The sprite is what changes; the chase behaviour is
// identical (always pathfind toward the target).
class Gollum extends Entity {
  constructor(tx, ty, speed, sprite) {
    super(tx, ty, speed, sprite || SPRITES.gollum);
  }

  ai(maze, target) {
    if (!this.atCenter()) return;
    if (this.tx === this.lastDecisionTile.x && this.ty === this.lastDecisionTile.y) return;

    const next = bfsNextStep(maze, this.tx, this.ty, target.tx, target.ty, tileBlockedForEnemy);
    if (next) {
      this.nextDir = { x: next.x - this.tx, y: next.y - this.ty };
    }
  }
}

// L9 Shelob's Lair — small spider. Rappels from the ceiling: 1 s telegraph
// during which a light source on the tile causes a retract; after telegraph
// it lands and BFS-chases Frodo for 5 s before retreating up its silk thread.
// Symmetric contact kill. Rendered manually (no sprite asset) — black body
// + eight legs scaled small enough to read as a creepie-crawly.
class Spider extends Entity {
  constructor(tx, ty) {
    // SPEED_FRODO * 0.4 — "moves very slowly" per L9 design / user note.
    super(tx, ty, SPEED_FRODO * 0.4, null);
    this.state = 'telegraph';
    this.spawnMs = performance.now();
    this.telegraphEndMs = this.spawnMs + 1000;
    this.despawnMs = 0;
    this.retreating = false;   // visible skitter-up-the-thread once chase ends
    // Once a spider crosses into Frodo's lit ring it only pursues ~4 more tiles
    // before giving up — so a spider must be RUN from, not an instant kill.
    this.engaged = false;        // has it entered Frodo's light yet?
    this.lightTilesLeft = 0;     // tiles of pursuit remaining once engaged
    this.lastCountedTile = null; // tile key used to count one decrement per move
  }

  ai(maze) {
    if (this.state !== 'chasing') return;
    if (!this.atCenter()) return;
    if (this.tx === this.lastDecisionTile.x && this.ty === this.lastDecisionTile.y) return;
    const next = bfsNextStep(maze, this.tx, this.ty, game.player.tx, game.player.ty);
    if (next) this.nextDir = { x: next.x - this.tx, y: next.y - this.ty };
  }
}

// L4 marsh — Sméagol/Gollum hybrid NPC. In passive 'smeagol' mode he walks
// the scripted guide path (BFS to the next waypoint). In hostile 'gollum' mode
// he BFS-chases Frodo. Both modes avoid currently-deadly hazards via the
// marshHazardBlocker predicate.
class Smeagol extends Entity {
  constructor(tx, ty, speed) {
    super(tx, ty, speed, SPRITES.smeagol);
  }
  ai(maze) {
    if (!this.atCenter()) return;
    // When already stopped, keep re-evaluating each center-tick so Sméagol
    // can resume moving once conditions change (mode flip, hazard clears).
    const stopped = this.dir.x === 0 && this.dir.y === 0;
    if (!stopped && this.tx === this.lastDecisionTile.x && this.ty === this.lastDecisionTile.y) return;

    // L7 Osgiliath — always track Faramir closely; BFS whenever more than
    // smeagolTetherSlack tiles away, stop only when right beside him.
    if (game.mode === 'osgiliath' && game.osgFormation && game.osgFormation.units.length > 0) {
      const leader = game.osgFormation.units[0];
      const d = Math.abs(this.tx - leader.tx) + Math.abs(this.ty - leader.ty);
      const slack = LEVELS[game.level - 1]?.smeagolTetherSlack ?? 1;
      if (d > slack) {
        const next = bfsNextStep(maze, this.tx, this.ty, leader.tx, leader.ty, tileBlockedForEnemy);
        if (next) this.nextDir = { x: next.x - this.tx, y: next.y - this.ty };
        else this.nextDir = { x: 0, y: 0 };
      } else {
        this.nextDir = { x: 0, y: 0 };
      }
      return;
    }

    // Leash — Sméagol is never allowed to drift more than 5 Manhattan tiles
    // from Frodo. If the leash is taut, override whatever the active mode
    // would target and BFS back toward him. Same predicate as
    // smeagolReturnToFrodo so the existing path is reused.
    const leashTaut =
      Math.abs(this.tx - game.player.tx) + Math.abs(this.ty - game.player.ty) > 5;

    let target;
    if (game.smeagolReturnToFrodo || leashTaut) {
      // Ring grab on L4 — Sméagol abandons the guide-path and rushes back to
      // Frodo. Stays in friendly Sméagol sprite (he's coming to warn, not
      // attack); the 2x speed bump is set on the entity in onRingTakenMarsh.
      target = { x: game.player.tx, y: game.player.ty };
      this.sprite = SPRITES.smeagol;
    } else if (game.gollumMode === 'smeagol') {
      const path = game.gollumGuidePath || [];
      if (game.gollumWaypointIndex >= path.length) {
        this.nextDir = { x: 0, y: 0 };
        return;
      }
      const wp = path[game.gollumWaypointIndex];
      if (this.tx === wp.x && this.ty === wp.y) {
        game.gollumWaypointIndex++;
        return;
      }
      target = wp;
      this.sprite = SPRITES.smeagol;
    } else {
      target = { x: game.player.tx, y: game.player.ty };
      this.sprite = SPRITES.gollum;
    }
    const next = bfsNextStep(maze, this.tx, this.ty, target.x, target.y, marshHazardBlocker);
    if (next) {
      this.nextDir = { x: next.x - this.tx, y: next.y - this.ty };
    } else {
      this.nextDir = { x: 0, y: 0 };
    }
  }
}

// L4 marsh — Sam follower. He walks Frodo's exact footstep trail, one tile at
// a time. game.frodoTrail records every tile Frodo enters in order; Sam
// targets game.frodoTrail[game.samTrailIdx] and advances the index when he
// arrives. Because Frodo only ever moves between adjacent tiles, Sam's next
// move is always a one-step move toward an adjacent tile — no BFS needed.
// As long as Frodo doesn't step on water (which is lethal for him), Sam
// follows him perfectly safely.
class Sam extends Entity {
  constructor(tx, ty, speed) {
    super(tx, ty, speed, SPRITES.sam);
  }
  ai(maze, frodo) {
    if (!this.atCenter()) return;
    const trail = game.frodoTrail;
    // Burn through any trail entries Sam already occupies (e.g. after a
    // reset, or if the trail seeded with Sam's current tile).
    while (game.samTrailIdx < trail.length) {
      const t = trail[game.samTrailIdx];
      if (this.tx === t.x && this.ty === t.y) {
        game.samTrailIdx++;
        continue;
      }
      const dx = t.x - this.tx;
      const dy = t.y - this.ty;
      if (Math.abs(dx) + Math.abs(dy) === 1) {
        this.nextDir = { x: Math.sign(dx), y: Math.sign(dy) };
      } else {
        // Trail tile isn't adjacent — should only happen at the very first
        // step (Sam spawn is one tile off from Frodo spawn). BFS catches up.
        const next = bfsNextStep(maze, this.tx, this.ty, t.x, t.y);
        if (next) this.nextDir = { x: next.x - this.tx, y: next.y - this.ty };
      }
      return;
    }
    // Trail exhausted — Sam stands on Frodo's last footprint.
    this.nextDir = { x: 0, y: 0 };
  }
}

// L4 marsh — Marsh-wight ghost. Spirits drift over water, sinking peat, and
// lit flames (they don't respect hazards), but they cannot pass walls. AI is
// pure random wander with strong straight-bias and weak reverse, matching the
// classic patrol feel.
class Ghost extends Entity {
  constructor(tx, ty, speed) {
    super(tx, ty, speed, SPRITES.ghost);
  }
  ai(maze) {
    if (!this.atCenter()) return;
    if (this.tx === this.lastDecisionTile.x && this.ty === this.lastDecisionTile.y) return;
    const candidates = DIR_LIST.filter(d => this.canMove(d, maze));
    if (candidates.length === 0) return;
    if (candidates.length === 1) { this.nextDir = candidates[0]; return; }
    const moving = this.dir.x !== 0 || this.dir.y !== 0;
    if (!moving) {
      this.nextDir = candidates[Math.floor(Math.random() * candidates.length)];
      return;
    }
    const isReverse  = (d) => d.x === -this.dir.x && d.y === -this.dir.y;
    const isStraight = (d) => d.x ===  this.dir.x && d.y ===  this.dir.y;
    if (candidates.length === 2) {
      const nonReverse = candidates.find(d => !isReverse(d));
      if (nonReverse) { this.nextDir = nonReverse; return; }
    }
    const weights = candidates.map(d => isStraight(d) ? 5 : (isReverse(d) ? 1 : 3));
    const total = weights.reduce((a, b) => a + b, 0);
    let r = Math.random() * total;
    for (let i = 0; i < candidates.length; i++) {
      r -= weights[i];
      if (r <= 0) { this.nextDir = candidates[i]; return; }
    }
    this.nextDir = candidates[candidates.length - 1];
  }
  draw(ctx) {
    const alpha = ghostRingAlpha();
    if (alpha <= 0.01) return; // fully veiled by the Ring — skip render entirely.
    const drawX = Math.round(this.x - TILE / 2);
    const drawY = Math.round(this.y - TILE / 2);
    const bob = Math.sin((performance.now() + this.x * 7) / 300) * 2;
    ctx.globalAlpha = alpha;
    ctx.drawImage(this.sprite, drawX, drawY + Math.round(bob));
    ctx.globalAlpha = 1;
  }
}

// L1 fellowship cameo. One entity class, role-dispatched AI: 'gandalf' /
// 'legolas' / 'gimli' / 'aragorn' / 'boromir'. Each role uses Orc-style
// random walk unless their custom AI overrides it (Aragorn escorts Frodo,
// Gimli marches the tomb perimeter). Boromir's facing + Legolas's fire
// timer are stored here so the kill-cone / arrow spawn logic can reach them.
class Fellow extends Entity {
  constructor(tx, ty, speed, sprite, role, who) {
    super(tx, ty, speed, sprite);
    this.role = role;
    // `who` is the fellow's identity (gandalf/legolas/gimli/boromir/aragorn).
    // Kept separate from `role` (AI behavior) so a fellow can use a positional
    // role like 'escort' while still firing their identity-based ability.
    this.who = who || role;
    this.facing = { x: 1, y: 0 };
    this.fireTimer = 0;        // legolas — ms since last arrow
    this.targetIdx = 0;        // gimli — index into game.gimliTargets
    this.exitTile = null;      // L2 escort — far-side bridge tile per fellow
  }

  ai(maze) {
    if (!this.atCenter()) return;
    if (this.tx === this.lastDecisionTile.x && this.ty === this.lastDecisionTile.y) return;
    if (this.dir.x !== 0 || this.dir.y !== 0) {
      this.facing = { x: this.dir.x, y: this.dir.y };
    }
    if (this.role === 'aragorn')    return this.aiAragorn(maze);
    if (this.role === 'gimli')      return this.aiGimli(maze);
    if (this.role === 'escort')     return this.aiEscort(maze);
    if (this.role === 'osg-escort') return; // L7: formation march controlled externally
    return this.aiRandom(maze);
  }

  aiRandom(maze) {
    // Drop any tiles blocked for enemies (chasm / boat / spawn-room) so
    // escort fellowship doesn't randomly step into a chasm on L2.
    const walkable = DIR_LIST.filter(d => this.canMove(d, maze));
    const allowed = walkable.filter(d => !tileBlockedForEnemy(this.tx + d.x, this.ty + d.y));
    const cands = allowed.length > 0 ? allowed : walkable;
    if (cands.length === 0) return;
    if (cands.length === 1) { this.nextDir = cands[0]; return; }
    const moving = this.dir.x !== 0 || this.dir.y !== 0;
    if (!moving) {
      this.nextDir = cands[Math.floor(Math.random() * cands.length)];
      return;
    }
    const isReverse  = (d) => d.x === -this.dir.x && d.y === -this.dir.y;
    const isStraight = (d) => d.x ===  this.dir.x && d.y ===  this.dir.y;
    if (cands.length === 2) {
      const nr = cands.find(d => !isReverse(d));
      if (nr) { this.nextDir = nr; return; }
    }
    const weights = cands.map(d => isStraight(d) ? 5 : (isReverse(d) ? 1 : 3));
    const total = weights.reduce((a, b) => a + b, 0);
    let r = Math.random() * total;
    for (let i = 0; i < cands.length; i++) {
      r -= weights[i];
      if (r <= 0) { this.nextDir = cands[i]; return; }
    }
    this.nextDir = cands[cands.length - 1];
  }

  aiAragorn(maze) {
    // Escort: BFS toward Frodo when >5 Manhattan tiles away; random walk
    // when in range so he doesn't crowd Frodo.
    if (!game.player) return this.aiRandom(maze);
    const dist = Math.abs(this.tx - game.player.tx) + Math.abs(this.ty - game.player.ty);
    if (dist > 5) {
      const next = bfsNextStep(maze, this.tx, this.ty, game.player.tx, game.player.ty);
      if (next) {
        this.nextDir = { x: next.x - this.tx, y: next.y - this.ty };
        return;
      }
    }
    this.aiRandom(maze);
  }

  aiGimli(maze) {
    // March the four cardinal perimeter tiles of the tomb in rotation, so
    // Gimli circles Balin's tomb like he's standing vigil over it.
    const targets = game.gimliTargets;
    if (!targets || targets.length === 0) return this.aiRandom(maze);
    let t = targets[this.targetIdx % targets.length];
    if (this.tx === t.x && this.ty === t.y) {
      this.targetIdx = (this.targetIdx + 1) % targets.length;
      t = targets[this.targetIdx];
    }
    const next = bfsNextStep(maze, this.tx, this.ty, t.x, t.y);
    if (next) {
      this.nextDir = { x: next.x - this.tx, y: next.y - this.ty };
    } else {
      this.aiRandom(maze);
    }
  }

  aiEscort(maze) {
    // L2 fellowship: random walk within `fellowshipEscortRadius` of Frodo,
    // then BFS straight across the bridge once we reach the last 3 cols
    // before it. The chasm/boat blocker passed to BFS keeps everyone off
    // lethal tiles, so paths route over the bridge.
    const lvl = LEVELS[game.level - 1];
    const approachX = lvl && lvl.fellowshipBridgeApproachX;
    if (approachX != null && this.tx >= approachX && this.exitTile) {
      const next = bfsNextStep(
        maze, this.tx, this.ty, this.exitTile.x, this.exitTile.y, tileBlockedForEnemy,
      );
      if (next) {
        this.nextDir = { x: next.x - this.tx, y: next.y - this.ty };
        return;
      }
    }
    if (game.player) {
      const radius = (lvl && lvl.fellowshipEscortRadius) || 5;
      const dist = Math.abs(this.tx - game.player.tx) + Math.abs(this.ty - game.player.ty);
      if (dist > radius) {
        const next = bfsNextStep(maze, this.tx, this.ty, game.player.tx, game.player.ty, tileBlockedForEnemy);
        if (next) {
          this.nextDir = { x: next.x - this.tx, y: next.y - this.ty };
          return;
        }
      }
    }
    this.aiRandom(maze);
  }
}

// Cave troll — BFS-chase Frodo, slower than him. Big sprite (1.6x render).
// Soaks fellowship hits via `hp`; instant-kills Frodo on touch (unless he
// has a mithril charge banked, see loseLife).
class CaveTroll extends Entity {
  constructor(tx, ty, speed, sprite, opts = {}) {
    super(tx, ty, speed, sprite);
    this.maxHp = opts.hp || 10;
    this.hp = this.maxHp;
    this.hitFlash = 0;
    // If true, ignore the wander/target args and always pick a random walk —
    // used by the L1 endgame trolls that lumber in for the final 15s.
    this.wanderOnly = !!opts.wanderOnly;
  }
  ai(maze, target, wander) {
    if (this.wanderOnly) wander = true;
    if (!this.atCenter()) return;
    if (this.tx === this.lastDecisionTile.x && this.ty === this.lastDecisionTile.y) return;
    if (wander) {
      // Ring is veiling Frodo — troll loses the scent, ambles randomly.
      const cands = DIR_LIST.filter(d => this.canMove(d, maze));
      if (cands.length === 0) return;
      const moving = this.dir.x !== 0 || this.dir.y !== 0;
      if (moving && cands.length > 1) {
        const isRev = (d) => d.x === -this.dir.x && d.y === -this.dir.y;
        const nonRev = cands.filter(d => !isRev(d));
        if (nonRev.length > 0) {
          this.nextDir = nonRev[Math.floor(Math.random() * nonRev.length)];
          return;
        }
      }
      this.nextDir = cands[Math.floor(Math.random() * cands.length)];
      return;
    }
    const next = bfsNextStep(maze, this.tx, this.ty, target.tx, target.ty);
    if (next) {
      this.nextDir = { x: next.x - this.tx, y: next.y - this.ty };
    }
  }
  draw(ctx) {
    const sz = TILE * 2.4;
    const flash = this.hitFlash > 0;
    if (flash) ctx.globalAlpha = 0.85;
    ctx.drawImage(this.sprite, Math.round(this.x - sz / 2), Math.round(this.y - sz / 2));
    ctx.globalAlpha = 1;
    if (flash) this.hitFlash--;
    // HP bar floating above.
    const w = TILE * 1.8;
    const x0 = Math.round(this.x - w / 2);
    const y0 = Math.round(this.y - sz / 2) - 6;
    ctx.fillStyle = '#000';
    ctx.fillRect(x0 - 1, y0 - 1, w + 2, 5);
    ctx.fillStyle = '#5a1010';
    ctx.fillRect(x0, y0, w, 3);
    ctx.fillStyle = '#d83030';
    const frac = Math.max(0, this.hp / this.maxHp);
    ctx.fillRect(x0, y0, Math.round(w * frac), 3);
  }
}

// Legolas projectile. Flies in a straight pixel-line in the spawn direction
// at constant pixel speed. Pierces — any goblin it overlaps dies, the arrow
// keeps going. Removed when it leaves the map or hits a wall tile.
class Arrow {
  constructor(x, y, dir, speed, opts = {}) {
    this.x = x;
    this.y = y;
    this.dir = { x: dir.x, y: dir.y };
    this.speed = speed;
    this.alive = true;
    // `hostile` arrows are aimed at the player (Lurtz on L3 sam-phase). They
    // pass through orcs and die on the player or on Boromir. Friendly arrows
    // (Legolas) pierce orcs and ignore the player.
    this.hostile = !!opts.hostile;
    // Pixel-trail tail for the render (last few positions).
    this.trail = [];
  }
  step(maze) {
    if (!this.alive) return;
    this.trail.push({ x: this.x, y: this.y });
    if (this.trail.length > 6) this.trail.shift();
    this.x += this.dir.x * this.speed;
    this.y += this.dir.y * this.speed;
    const tx = Math.floor(this.x / TILE);
    const ty = Math.floor(this.y / TILE);
    if (tx < 0 || ty < 0 || tx >= COLS || ty >= ROWS) { this.alive = false; return; }
    if (maze[ty][tx] === 1) { this.alive = false; return; }
  }
  draw(ctx) {
    if (!this.alive) return;
    ctx.strokeStyle = this.hostile ? '#3a1410' : '#e8d088';
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (this.trail.length > 0) {
      ctx.moveTo(this.trail[0].x, this.trail[0].y);
      for (const p of this.trail) ctx.lineTo(p.x, p.y);
      ctx.lineTo(this.x, this.y);
    } else {
      ctx.moveTo(this.x - this.dir.x * 6, this.y - this.dir.y * 6);
      ctx.lineTo(this.x, this.y);
    }
    ctx.stroke();
    ctx.lineWidth = 1;
    // Bright arrowhead — red for Lurtz, gold for Legolas.
    ctx.fillStyle = this.hostile ? '#c8302a' : '#fff8c8';
    ctx.fillRect(Math.round(this.x) - 2, Math.round(this.y) - 2, 4, 4);
  }
}

// Ghost alpha schedule keyed off the Ring of Power. Normal alpha is 0.7. On
// ring pickup, fade to 0 over 500ms; stay invisible for the rest of the ring
// duration; fade back to 0.7 over 500ms once the ring expires.
function ghostRingAlpha() {
  const baseAlpha = 0.7;
  const fadeMs = 500;
  if (!game.ringActiveUntil) return baseAlpha;
  const now = performance.now();
  const sinceEnd = now - game.ringActiveUntil;
  if (sinceEnd >= 0) {
    return sinceEnd < fadeMs ? baseAlpha * (sinceEnd / fadeMs) : baseAlpha;
  }
  const sinceStart = now - (game.ringActiveUntil - RING_DURATION_MS);
  if (sinceStart < fadeMs) return baseAlpha * (1 - sinceStart / fadeMs);
  return 0;
}

// Pathfinding predicate: avoid tiles that are currently lethal. State is
// computed against the current marshElapsedMs so AI re-plans every decision.
function marshHazardBlocker(x, y) {
  const k = `${x},${y}`;
  if (game.chasmTiles && game.chasmTiles.has(k)) return true;
  if (game.sinkingATiles && game.sinkingATiles.has(k) && !sinkingAUp(game.marshElapsedMs)) return true;
  if (game.sinkingBTiles && game.sinkingBTiles.has(k) && !sinkingBUp(game.marshElapsedMs)) return true;
  if (game.flameTiles && game.flameTiles.has(k) && flameLitAt(k, game.marshElapsedMs)) return true;
  return false;
}

// Marsh hazard cycle helpers — all deterministic functions of marshElapsedMs
// (which only advances during 'playing' state, so death overlays don't burn
// time the player can't react to).
function sinkingAUp(simMs) {
  const lvl = LEVELS[game.level - 1];
  const cycle = lvl?.sinkingCycleMs || 8000;
  return (simMs % cycle) < cycle / 2;
}
function sinkingBUp(simMs) {
  const lvl = LEVELS[game.level - 1];
  const cycle = lvl?.sinkingCycleMs || 8000;
  const offset = lvl?.sinkingBOffsetMs || 2000;
  return ((simMs + offset) % cycle) < cycle / 2;
}
function flameLitAt(key, simMs) {
  const lvl = LEVELS[game.level - 1];
  const cycle = lvl?.flameCycleMs || 5000;
  const onMs = lvl?.flameOnMs || 2000;
  const phase = (game.flamePhases && game.flamePhases.get(key)) || 0;
  return ((simMs + phase) % cycle) < onMs;
}
function ringPulseActive(simMs) {
  const lvl = LEVELS[game.level - 1];
  const cycle = lvl?.ringPulseCycleMs || 25000;
  const dur = lvl?.ringPulseDurationMs || 1500;
  return (simMs % cycle) < dur;
}
function mistThickActive(simMs) {
  const lvl = LEVELS[game.level - 1];
  const cycle = lvl?.mistCycleMs || 30000;
  const thick = lvl?.mistThickMs || 5000;
  return (simMs % cycle) < thick;
}

// BFS returns the next tile to move to from (sx,sy) toward (gx,gy), or null.
// `blocked(x, y)` is an optional predicate that excludes additional tiles.
// L9 audio — lightweight on-demand Web Audio for the lair's "skitter" and
// "hiss" beats. AudioContext is created lazily on first use (browsers
// disallow autoplay before user gesture; the first keydown counts). All other
// levels are silent; this is intentionally minimal.
let _l9AudioCtx = null;
function l9AudioCtx() {
  if (_l9AudioCtx) return _l9AudioCtx;
  try { _l9AudioCtx = new (window.AudioContext || window.webkitAudioContext)(); }
  catch (e) { _l9AudioCtx = null; }
  return _l9AudioCtx;
}
function l9PlaySkitter(durMs = 700) {
  const c = l9AudioCtx();
  if (!c) return;
  const bufLen = Math.max(1, Math.floor(c.sampleRate * (durMs / 1000)));
  const buf = c.createBuffer(1, bufLen, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < bufLen; i++) data[i] = (Math.random() * 2 - 1) * 0.35;
  const src = c.createBufferSource(); src.buffer = buf;
  const filter = c.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(2600, c.currentTime);
  filter.frequency.exponentialRampToValueAtTime(700, c.currentTime + durMs / 1000);
  filter.Q.value = 7;
  const gain = c.createGain();
  gain.gain.setValueAtTime(0.55, c.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + durMs / 1000);
  src.connect(filter).connect(gain).connect(c.destination);
  src.start(); src.stop(c.currentTime + durMs / 1000 + 0.02);
}
function l9PlayHiss(durMs = 500) {
  const c = l9AudioCtx();
  if (!c) return;
  const bufLen = Math.max(1, Math.floor(c.sampleRate * (durMs / 1000)));
  const buf = c.createBuffer(1, bufLen, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < bufLen; i++) data[i] = (Math.random() * 2 - 1) * 0.4;
  const src = c.createBufferSource(); src.buffer = buf;
  const filter = c.createBiquadFilter();
  filter.type = 'highpass';
  filter.frequency.value = 3500;
  filter.Q.value = 1.2;
  const gain = c.createGain();
  gain.gain.setValueAtTime(0.45, c.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + durMs / 1000);
  src.connect(filter).connect(gain).connect(c.destination);
  src.start(); src.stop(c.currentTime + durMs / 1000 + 0.02);
}

function bfsNextStep(maze, sx, sy, gx, gy, blocked) {
  if (sx === gx && sy === gy) return null;
  const visited = Array.from({ length: ROWS }, () => Array(COLS).fill(false));
  const parent = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  const q = [[sx, sy]];
  visited[sy][sx] = true;
  while (q.length > 0) {
    const [x, y] = q.shift();
    if (x === gx && y === gy) {
      let cx = x, cy = y;
      while (parent[cy][cx] && !(parent[cy][cx][0] === sx && parent[cy][cx][1] === sy)) {
        const [px, py] = parent[cy][cx];
        cx = px; cy = py;
      }
      return { x: cx, y: cy };
    }
    for (const d of DIR_LIST) {
      const nx = x + d.x, ny = y + d.y;
      if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
      if (visited[ny][nx] || maze[ny][nx] === 1) continue;
      if (blocked && blocked(nx, ny) && !(nx === gx && ny === gy)) continue;
      visited[ny][nx] = true;
      parent[ny][nx] = [x, y];
      q.push([nx, ny]);
    }
  }
  return null;
}

// Parse a hand-designed maze layout (array of '#'/'.'/'T' strings).
// Any non-'.' character is a wall for collision. Optionally carves a 3x3
// spawn room + south-door at the centre (for classic Pac-Man flow); pass
// `carveSpawnRoom: false` for levels with their own layout (e.g. survival
// chambers whose centre is a tomb). Connectivity is swept from the supplied
// start tile so disconnected pockets become walls.
function parseFixedMaze(layout, opts = {}) {
  const carveSpawnRoom = opts.carveSpawnRoom !== false;
  const shelobMode = !!opts.shelobMode;
  const towerMode = !!opts.towerMode;
  const startX = opts.connectFrom?.x ?? Math.floor(COLS / 2);
  const startY = opts.connectFrom?.y ?? Math.floor(ROWS / 2);

  const m = Array.from({ length: ROWS }, () => Array(COLS).fill(1));
  const chasmTiles = new Set();
  const bridgeTiles = new Set();
  const boatTiles = new Set();
  const treeTiles = new Set();
  const bushTiles = new Set();
  const logTiles = new Set();
  // Marsh-specific tile sets (L4). Each cell is walkable (m=0) but tracked
  // separately so per-frame hazard logic can render and kill on them.
  const corpseFaceTiles = new Set();
  const sinkingATiles = new Set();
  const sinkingBTiles = new Set();
  const flameTiles = new Set();
  const goalTiles = new Set();
  const hideBushTiles = new Set();
  // L5 Black Gate tile sets — hill terrain comes in four tiers stored as a
  // Map of "x,y" -> speed multiplier (q=0.75 fast, r=0.5 medium, p=0.25 slow,
  // L=0.5 lookout). Impassable rock ('X') is a wall, tracked separately so
  // the renderer can style it as the darkest jagged outcrop. Lookout + iron
  // gate + opening threshold each get their own set as before.
  const hillSpeed = new Map();
  const impassableHillTiles = new Set();
  const lookoutTiles = new Set();
  const gateIronTiles = new Set();
  const openingTiles = new Set();
  // L6 Henneth Annûn — walkable forest bushes ('c') slow Frodo, block
  // arrows, and break Haradrim LOS. Ring pickup ('R') is just a marker tile.
  const forestBushTiles = new Set();
  // L7 Osgiliath — shallow wade water ('w'): walkable, slows Frodo.
  const wadeTiles = new Set();
  // L7 — marble Gondor house walls ('M'): impassable, white-marble render
  // with burnt streaks. Distinct from generic rubble '#'.
  const marbleHouseTiles = new Set();
  // L7 — torches ('t'): impassable, flame render on top.
  const torchTiles = new Set();
  // L8 Cirith Ungol tile sets. crumbleTiles: walkable stones that collapse
  // 0.9 s after a unit steps on them (per-tile timer state lives in game).
  // lembasTiles: walkable pickup tiles, value defaults from char ('@'=250,
  // '$'=500). Stored as a Map of "x,y" -> value so the pickup loop is O(1).
  const crumbleTiles = new Set();
  const lembasTiles = new Map();
  // L8 — Watchers of Cirith Ungol ('Y'): impassable statue walls flanking
  // the gate, rendered as ugly tongue-out silhouettes.
  const watcherTiles = new Set();
  // L10 The Tower tile sets — populated only when opts.towerMode is true.
  //   towerDoorTiles: '[' / ']' faction spawn doors (impassable wall feature)
  //   towerDoorwayTiles: 'D' archway openings between rooms (walkable, 1-3 wide)
  //   towerFurnitureTiles: '=' furniture / impassable objects (wall; in-room blockages)
  //   towerSlitTiles: '*' arrow-slits / murder-holes (impassable wall feature)
  //   towerPillarTiles: 'p' hide-pockets (walkable; drop hunter aggro)
  //   towerParapetTiles: '^' open-edge switchback stair over the void (walkable, drop-adjacent)
  //   towerStairTiles: 'S' stair lanes (walkable; enemy stair-fall lanes)
  //   towerBarrelChuteTiles: 'B' chute tops (walkable; roll barrels down a stair)
  //   towerRingTiles: 'R' Ring power-ups (walkable; ~5 s invisibility on pickup)
  //   towerGateTile: '>' under-gate descent goal (walkable; used on the descent)
  const towerDoorTiles = new Set();
  const towerDoorwayTiles = new Set();
  const towerFurnitureTiles = new Set();
  const towerSlitTiles = new Set();
  const towerPillarTiles = new Set();
  const towerParapetTiles = new Set();
  const towerStairTiles = new Set();
  const towerBarrelChuteTiles = new Set();
  const towerRingTiles = new Set();
  let towerGateTile = null;
  // L9 Shelob's Lair tile sets — populated only when opts.shelobMode is true
  // so the chars 'w', 't', and 'G' (which collide with L7 wade water + L7
  // torch walls + L5 gate iron) don't double-register. Per L9.md v2:
  //   'w' web (walkable, slow + lock + spider summon on stuck)
  //   'e' egg sac (impassable, breakable, +adjacent spider drops)
  //   't' torch pickup (walkable, +2 radius for 10 s)
  //   'P' Phial of Galadriel (walkable, one-shot pickup arms SPACE invoke)
  //   'h' hide pocket (walkable, safe from Shelob corridor sweep)
  //   'S' Shelob corridor tag (walkable floor; tagged for sweep logic)
  //   'g' Gollum zone A marker (walkable; first ambush spawn)
  //   'G' Gollum zone B marker (walkable; second ambush spawn)
  const webTiles = new Set();
  const eggSacTiles = new Set();
  const torchPickupTiles = new Set();
  const shelobAnchorTiles = new Set();    // 'S'-tagged corridor cells (renders as floor)
  const hidePocketTiles = new Set();      // 'h' cells — safe from sweep
  let phialTile = null;
  let gollumSpawn = null;                 // 'g' zone A marker
  let gollumZoneBTile = null;             // 'G' zone B marker
  let forestRingTile = null;
  let frodoSpawn = null;
  let samSpawn = null;
  let smeagolSpawn = null;
  // Marsh walkable tile chars (peat-with-hazard variants) — collision treats
  // them as floor; hazard logic uses the typed sets above to decide damage.
  // 'h' = hide-bush — walkable shrub the renderer draws over entities.
  const isMarshWalkable = (c) =>
    c === '*' || c === '1' || c === '2' || c === '^' || c === '>' ||
    c === 'F' || c === 's' || c === 'm' || c === 'h';
  // L5 Black Gate walkable chars. 'G' (iron), 'o' (opening threshold), and
  // 'X' (impassable rock) are walls; the rest are walkable hill tiers.
  const isGateWalkable = (c) =>
    c === 'q' || c === 'r' || c === 'p' || c === 'L';
  // L6 forest walkable chars. 'c' = bush (walkable cover); 'R' = ring pickup.
  // ('O' tree stays a wall via the catch-all below.)
  const isForestWalkable = (c) => c === 'c' || c === 'R';
  // L7 Osgiliath walkable. 'w' = shallow wade (walkable, slow).
  const isOsgiliathWalkable = (c) => c === 'w';
  // L8 Cirith Ungol walkable. 'C' = crumble (timed), '@' = lembas (+250),
  // '$' = lembas (+500, hard-spur reward).
  const isCirithWalkable = (c) => c === 'C' || c === '@' || c === '$';
  // L9 Shelob walkable chars. Only consulted in shelobMode so the same
  // chars retain their L7/L5 semantics in other level modes.
  const isShelobWalkable = (c) =>
    shelobMode && (c === 'w' || c === 't' || c === 'P' || c === 'S' ||
                   c === 'g' || c === 'h' || c === 'G' || c === 'e');
  for (let y = 0; y < ROWS && y < layout.length; y++) {
    const row = layout[y];
    for (let x = 0; x < COLS && x < row.length; x++) {
      const c = row[x];
      // L10 The Tower — isolated tile handling so the tower's reused chars
      // (B, M, R, > …) don't collide with their L3-L9 meanings. Everything for
      // this mode is resolved here, then we skip the shared branches below.
      if (towerMode) {
        const k = `${x},${y}`;
        if (c === '#') { m[y][x] = 1; }
        else if (c === '=') { m[y][x] = 1; towerFurnitureTiles.add(k); }   // impassable furniture
        else if (c === '[' || c === ']') { m[y][x] = 1; towerDoorTiles.add(k); }
        else if (c === '*') { m[y][x] = 1; towerSlitTiles.add(k); }
        else if (c === 'Y') { m[y][x] = 1; watcherTiles.add(k); }
        else {
          m[y][x] = 0;
          if (c === '~') chasmTiles.add(k);
          else if (c === 'S') towerStairTiles.add(k);
          else if (c === 'D') towerDoorwayTiles.add(k);    // archway opening between rooms
          else if (c === 'p') towerPillarTiles.add(k);
          else if (c === '^') towerParapetTiles.add(k);
          else if (c === 'B') towerBarrelChuteTiles.add(k);
          else if (c === 'R') towerRingTiles.add(k);
          else if (c === '@') lembasTiles.set(k, 250);
          else if (c === 'C') goalTiles.add(k);            // ascent goal — Frodo's cell
          else if (c === '>') towerGateTile = { x, y };    // descent goal — under-gate
          else if (c === 'M') samSpawn = { x, y };
        }
        continue;
      }
      if (c === '.' || c === '~' || c === 'B' || c === 'W' ||
          isMarshWalkable(c) || isGateWalkable(c) || isForestWalkable(c) ||
          (!shelobMode && isOsgiliathWalkable(c)) || isCirithWalkable(c) ||
          isShelobWalkable(c)) {
        m[y][x] = 0;
        if (c === '~') chasmTiles.add(`${x},${y}`);
        else if (c === 'B') bridgeTiles.add(`${x},${y}`);
        else if (c === 'W') boatTiles.add(`${x},${y}`);
        else if (c === '*') corpseFaceTiles.add(`${x},${y}`);
        else if (c === '1') sinkingATiles.add(`${x},${y}`);
        else if (c === '2') sinkingBTiles.add(`${x},${y}`);
        else if (c === '^') flameTiles.add(`${x},${y}`);
        else if (c === '>') goalTiles.add(`${x},${y}`);
        else if (c === 'h') hideBushTiles.add(`${x},${y}`);
        else if (c === 'q') hillSpeed.set(`${x},${y}`, 0.75);
        else if (c === 'r') hillSpeed.set(`${x},${y}`, 0.5);
        else if (c === 'p') hillSpeed.set(`${x},${y}`, 0.25);
        else if (c === 'L') { lookoutTiles.add(`${x},${y}`); hillSpeed.set(`${x},${y}`, 0.5); }
        else if (c === 'F') { frodoSpawn = { x, y }; hillSpeed.set(`${x},${y}`, 0.5); }
        else if (c === 's') { samSpawn = { x, y }; hillSpeed.set(`${x},${y}`, 0.5); }
        else if (c === 'm') { smeagolSpawn = { x, y }; hillSpeed.set(`${x},${y}`, 0.5); }
        else if (c === 'c') forestBushTiles.add(`${x},${y}`);
        else if (c === 'R') forestRingTile = { x, y };
        else if (c === 'w' && !shelobMode) wadeTiles.add(`${x},${y}`);
        else if (c === 'w' && shelobMode)  webTiles.add(`${x},${y}`);
        else if (c === 't' && shelobMode)  torchPickupTiles.add(`${x},${y}`);
        else if (c === 'P' && shelobMode)  phialTile = { x, y };
        else if (c === 'S' && shelobMode) {
          // Shelob's corridor tiles double as web tiles — the entire central
          // pathway is silked under her body. Sweep logic still uses the
          // anchor set; movement uses webTiles. (L9.md §2.4 + corridor.)
          shelobAnchorTiles.add(`${x},${y}`);
          webTiles.add(`${x},${y}`);
        }
        else if (c === 'g' && shelobMode)  gollumSpawn = { x, y };
        else if (c === 'h' && shelobMode)  hidePocketTiles.add(`${x},${y}`);
        else if (c === 'G' && shelobMode)  gollumZoneBTile = { x, y };
        else if (c === 'e' && shelobMode)  eggSacTiles.add(`${x},${y}`);
        else if (c === 'C') crumbleTiles.add(`${x},${y}`);
        else if (c === '@') lembasTiles.set(`${x},${y}`, 250);
        else if (c === '$') lembasTiles.set(`${x},${y}`, 500);
      } else {
        m[y][x] = 1;
        if (c === 'O') treeTiles.add(`${x},${y}`);
        else if (c === 'b') bushTiles.add(`${x},${y}`);
        else if (c === 'l') logTiles.add(`${x},${y}`);
        else if (c === 'G') gateIronTiles.add(`${x},${y}`);
        else if (c === 'o') openingTiles.add(`${x},${y}`);
        else if (c === 'X') impassableHillTiles.add(`${x},${y}`);
        else if (c === 'M') marbleHouseTiles.add(`${x},${y}`);
        else if (c === 't' && !shelobMode) torchTiles.add(`${x},${y}`);
        else if (c === 'Y') watcherTiles.add(`${x},${y}`);
      }
    }
  }

  let roomCenter = null;
  let doorTile = null;
  if (carveSpawnRoom) {
    const cx = Math.floor(COLS / 2);
    const cy = Math.floor(ROWS / 2);
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) m[cy + dy][cx + dx] = 0;
    }
    m[cy + 2][cx] = 0;
    roomCenter = { x: cx, y: cy };
    doorTile = { x: cx, y: cy + 2 };
  }

  const reach = Array.from({ length: ROWS }, () => Array(COLS).fill(false));
  const q = [[startX, startY]];
  reach[startY][startX] = true;
  while (q.length) {
    const [x, y] = q.shift();
    for (const [dx, dy] of [[-1,0],[1,0],[0,-1],[0,1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
      if (m[ny][nx] === 0 && !reach[ny][nx]) {
        reach[ny][nx] = true;
        q.push([nx, ny]);
      }
    }
  }
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      if (m[y][x] === 0 && !reach[y][x]) {
        m[y][x] = 1;
        const k = `${x},${y}`;
        chasmTiles.delete(k);
        bridgeTiles.delete(k);
        boatTiles.delete(k);
        corpseFaceTiles.delete(k);
        sinkingATiles.delete(k);
        sinkingBTiles.delete(k);
        flameTiles.delete(k);
        goalTiles.delete(k);
        hideBushTiles.delete(k);
        hillSpeed.delete(k);
        impassableHillTiles.delete(k);
        lookoutTiles.delete(k);
        openingTiles.delete(k);
        forestBushTiles.delete(k);
        wadeTiles.delete(k);
        crumbleTiles.delete(k);
        lembasTiles.delete(k);
        towerDoorwayTiles.delete(k);
        towerPillarTiles.delete(k);
        towerParapetTiles.delete(k);
        towerStairTiles.delete(k);
        towerBarrelChuteTiles.delete(k);
        towerRingTiles.delete(k);
        webTiles.delete(k);
        torchPickupTiles.delete(k);
        shelobAnchorTiles.delete(k);
        hidePocketTiles.delete(k);
        if (phialTile && phialTile.x === x && phialTile.y === y) phialTile = null;
        if (gollumSpawn && gollumSpawn.x === x && gollumSpawn.y === y) gollumSpawn = null;
        if (gollumZoneBTile && gollumZoneBTile.x === x && gollumZoneBTile.y === y) gollumZoneBTile = null;
      }
    }
  }
  return {
    maze: m, roomCenter, doorTile,
    chasmTiles, bridgeTiles, boatTiles,
    treeTiles, bushTiles, logTiles,
    corpseFaceTiles, sinkingATiles, sinkingBTiles, flameTiles, goalTiles,
    hideBushTiles,
    hillSpeed, impassableHillTiles, lookoutTiles, gateIronTiles, openingTiles,
    forestBushTiles, forestRingTile,
    wadeTiles, marbleHouseTiles, torchTiles,
    crumbleTiles, lembasTiles, watcherTiles,
    towerDoorTiles, towerDoorwayTiles, towerFurnitureTiles, towerSlitTiles,
    towerPillarTiles, towerParapetTiles,
    towerStairTiles, towerBarrelChuteTiles, towerRingTiles, towerGateTile,
    webTiles, eggSacTiles, torchPickupTiles, shelobAnchorTiles, hidePocketTiles,
    phialTile, gollumSpawn, gollumZoneBTile,
    frodoSpawn, samSpawn, smeagolSpawn,
  };
}

// ---------- Setup / lifecycle ----------
function findOpenTiles(maze) {
  const open = [];
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      if (maze[y][x] === 0) open.push({ x, y });
    }
  }
  return open;
}

function pickFarTile(maze, fromX, fromY, minDist = 8) {
  const open = findOpenTiles(maze);
  const candidates = open.filter(t => Math.abs(t.x - fromX) + Math.abs(t.y - fromY) >= minDist);
  const pool = candidates.length > 0 ? candidates : open;
  return pool[Math.floor(Math.random() * pool.length)];
}

function spawnEnemy() {
  const t = game.enemySpawnTile;
  if (!t) return;
  const sprite = SPRITES[game.enemyType] || SPRITES.orc;
  game.orcs.push(new Orc(t.x, t.y, game.enemySpeed, sprite));
}

function startLevel() {
  const level = LEVELS[game.level - 1];
  if (!level) {
    game.state = 'completed';
    showMessage(`The Ring is destroyed.\nFinal score: ${game.score}`, 'Begin Again');
    return;
  }

  // Resize the grid + canvas for levels that aren't the default 21×21.
  COLS = level.cols || 21;
  ROWS = level.rows || 21;
  WIDTH = COLS * TILE;
  HEIGHT = ROWS * TILE;
  // Canvas clamps to the visible viewport so the camera can scroll vertically
  // for tall maps (L3 Amon Hen, 60 rows) and horizontally for wide maps
  // (L4 Dead Marshes, 60 cols).
  const viewportRows = Math.min(ROWS, level.viewportRows || ROWS);
  const viewportCols = Math.min(COLS, level.viewportCols || COLS);
  game.viewportH = viewportRows * TILE;
  game.viewportW = viewportCols * TILE;
  game.cameraY = 0;
  game.cameraX = 0;
  canvas.width = game.viewportW;
  canvas.height = game.viewportH;

  // Reset the SMB-style replay buffer — each level starts a fresh run.
  game.attempts = [];
  game.currentSamples = [];
  game.winnerIdx = -1;
  game.replayFrame = 0;
  hideReplayControls();

  game.layout = level.maze || null;
  game.theme = level.theme || 'default';
  game.mode = level.mode || 'classic';
  game.enemyType = level.enemyType || 'orc';
  game.enemySpeed = level.enemySpeed || 1.2;
  // L2 — orcs farther than this many Manhattan tiles from Frodo BFS straight
  // to him; once within range they revert to random walk. 0/undefined = off.
  game.goblinLeashTiles = level.goblinLeashTiles || 0;
  game.chasmTiles = null;
  game.bridgeTiles = null;
  game.boatTiles = null;
  game.treeTiles = null;
  game.bushTiles = null;
  game.logTiles = null;
  game.boromir = null;
  game.boromirStopped = false;
  game.ringTakenAt = 0;
  game.nextReinforcementAt = 0;
  game.chasePhase = 1;
  game.frodoStatue = null;
  game.samWinTiles = null;
  game.samPhaseUrukSpawns = null;
  game.fightingLurtz = null;
  // Marsh state — explicitly cleared so it doesn't leak into other levels.
  game.smeagol = null;
  game.sam = null;
  game.corpseFaceTiles = null;
  game.sinkingATiles = null;
  game.sinkingBTiles = null;
  game.flameTiles = null;
  game.goalTiles = null;
  game.hideBushTiles = null;
  game.flamePhases = null;
  // L5 Black Gate tile sets — per-tile hill speed lookup, impassable rock
  // outcrops, lookout trigger, iron gate wall, gate opening threshold.
  game.hillSpeed = null;
  game.impassableHillTiles = null;
  game.lookoutTiles = null;
  game.gateIronTiles = null;
  game.openingTiles = null;
  // L6 Henneth Annûn — forest tile sets + live ambush state. Cleared every
  // startLevel; populated by startForestLevel.
  game.forestBushTiles = null;
  game.forestArrows = [];           // {x1,y1,x2,y2, telegraphUntil, hitAt, expiresAt}
  game.nextArrowAtMs = 0;
  game.faramirCinematic = null;     // L6 ending cinematic state (or null)
  game.wildHaradrim = [];           // panicked Haradrim entities
  game.nextWildHaradrimSpawnMs = 0;
  game.oliphaunts = [];             // 3×3 trampling beasts
  game.oliphauntCorpses = [];       // {x, y, expiresAt} — 3×3 wall-of-corpse for 2s
  // L4 Nazgûl sweep — armed on Ring grab. 'warning' shows the big text and
  // pulls Sméagol back to Frodo at 2x speed; 'sweep' streaks the fell beast
  // overhead and kills Frodo if he isn't on a hide-bush tile. Sweeps repeat
  // on a NAZGUL_CYCLE_MS cadence until level end or death.
  game.nazgulPhase = null;
  game.nazgulPhaseStartMs = 0;
  game.nazgulNextWarningAt = 0;
  game.smeagolReturnToFrodo = false;
  game.marshRingSpawn = null;
  game.gollumGuidePath = null;
  game.gollumWaypointIndex = 0;
  game.gollumMode = 'smeagol';
  game.marshElapsedMs = 0;
  game.corpseLingerSec = 0;
  game.samLeashStartedAt = 0;
  game.ghosts = [];
  game.haradrim = [];
  game.nextHaradrimSpawnMs = 0;
  game.gatePhase = 'outbound';
  game.gatePendingBubble = null;
  game.smeagolReturnSubPhase = null;
  game.smeagolReturnDelayUntil = 0;
  game.smeagolTrailIdx = 0;
  game.pebbles = [];
  game.haradrimInvestigators = [];
  game.frodoLastMoveMs = performance.now();
  game.deathFreezeUntilMs = 0;
  game.fellowship = [];
  game.arrows = [];
  game.troll = null;
  game.trollSpawned = false;
  game.endTrolls = [];
  game.endTrollsSpawned = false;
  game.enemySpawnIntervalOverrideMs = 0;
  game.gimliTargets = null;
  game.drums = [];
  game.rubbleTiles = new Set();
  game.nextDrumAtMs = 0;
  game.shake = 0;
  game.bubble = null;
  game.nextBubbleAtMs = 0;
  game.mithrilCharges = 0;
  game.mithrilFlashUntilMs = 0;
  game.frodoFinaleTarget = null;
  game.finaleSpoken = false;
  game.finaleAcceptInputAt = 0;
  game.finalePhase = 'expanding';
  game.finaleLightCenter = null;
  game.finaleLightRadius = 0;
  game.finaleLightSpeed = 0;
  game.pendingGoblinSpawns = [];
  // L7 Osgiliath — formation, Sméagol-tank, orc tide, gated sweeps, bridge
  // collapse. All cleared so they don't leak into other levels.
  game.osgFormation = null;
  game.osgFormationPaused = false;
  game.osgWaypointIdx = 0;
  game.osgSweepsFired = 0;
  game.osgNextOrcSpawnAt = 0;
  game.osgWadeTiles = null;
  game.osgMarbleTiles = null;
  game.osgTorchTiles = null;
  game.osgBridgeCollapseTile = null;
  game.osgLevelStartMs = 0;
  game.osgRubbleWarnings = [];
  game.osgBuildingNextSpawnAt = 0;
  game.osgBuildingAdjacentTiles = null;
  game.osgNazgulSweepStartMs = 0;

  if (game.mode === 'survival') {
    startSurvivalLevel(level);
  } else if (game.mode === 'race') {
    startRaceLevel(level);
  } else if (game.mode === 'chase') {
    startChaseLevel(level);
  } else if (game.mode === 'marsh') {
    startMarshLevel(level);
  } else if (game.mode === 'gate') {
    startGateLevel(level);
  } else if (game.mode === 'forest') {
    startForestLevel(level);
  } else if (game.mode === 'osgiliath') {
    startOsgiliathLevel(level);
  } else if (game.mode === 'cirith') {
    startCirithUngolLevel(level);
  } else if (game.mode === 'shelob') {
    startShelobLevel(level);
  } else if (game.mode === 'tower') {
    startTowerLevel(level);
  } else {
    startClassicLevel(level);
  }
  updateCamera();
  game.state = 'playing';

  // Win-condition intro — shown every time a level loads. Title block plus
  // the per-level winCondition string. Click "Begin Journey" to play.
  if (level.winCondition) {
    game.state = 'level-intro';
    const head = `Level ${game.level} — ${level.name}\n${level.subtitle || ''}`;
    showMessage(`${head}\n\n${level.winCondition}`, 'Begin Journey');
  }
}

// Scrolling camera. For axes where the world fits entirely in the viewport
// the corresponding camera offset stays at 0; otherwise it centers on Frodo
// and clamps so we never reveal blank space past the world edge.
function updateCamera() {
  if (HEIGHT <= game.viewportH) {
    game.cameraY = 0;
  } else {
    const target = game.player.y - game.viewportH / 2;
    game.cameraY = Math.max(0, Math.min(HEIGHT - game.viewportH, target));
  }
  if (WIDTH <= game.viewportW) {
    game.cameraX = 0;
  } else {
    const target = game.player.x - game.viewportW / 2;
    game.cameraX = Math.max(0, Math.min(WIDTH - game.viewportW, target));
  }
}

// Build and place fellowship members from a level's spawn spec. Each fellow
// inherits speed + role from the level config. Optional spec.exitTile is
// stored on the fellow (used by 'escort' role for L2 bridge crossing).
function placeFellowship(level) {
  game.fellowship = [];
  if (!level.fellowshipSpawns) return;
  const speed = level.fellowshipSpeed || SPEED_FRODO * 0.9;
  for (const spec of level.fellowshipSpawns) {
    const sprite = SPRITES[spec.who];
    if (!sprite) continue;
    const t = nearestOpenTile(game.maze, spec.x, spec.y);
    const f = new Fellow(t.x, t.y, spec.speed || speed, sprite, spec.role || 'random', spec.who);
    if (spec.exitTile) f.exitTile = spec.exitTile;
    game.fellowship.push(f);
  }
}

// Scatter lembas + plant the Ring of Power for a survival level. Called on
// startSurvivalLevel and again on Frodo's death so each attempt gets a fresh
// stock (random placement, may differ each death).
function placeSurvivalLembasAndRing(level) {
  const sp = level.spawnTile;
  game.pellets = Array.from({ length: ROWS }, () => Array(COLS).fill(0));
  const used = new Set();
  used.add(`${sp.x},${sp.y}`);
  used.add(`${level.enemySpawnTile.x},${level.enemySpawnTile.y}`);
  let placed = 0, tries = 0;
  while (placed < level.lembasCount && tries < 2000) {
    tries++;
    const t = pickFarTile(game.maze, sp.x, sp.y, placed === 0 ? 6 : 3);
    const key = `${t.x},${t.y}`;
    if (used.has(key)) continue;
    used.add(key);
    game.pellets[t.y][t.x] = 1;
    placed++;
  }
  game.pelletsRemaining = placed;

  let ringTile, ringTries = 0;
  do {
    ringTile = pickFarTile(game.maze, sp.x, sp.y, 6);
    ringTries++;
  } while (used.has(`${ringTile.x},${ringTile.y}`) && ringTries < 100);
  game.ringTile = ringTile;
  game.ringActiveUntil = 0;
}

// Frodo-survives-N-seconds chamber (e.g. Balin's Tomb). One enemy spawn tile,
// enemies trickle in on a timer, no exit — win by lasting through the clock.
function startSurvivalLevel(level) {
  const gen = parseFixedMaze(level.maze, {
    carveSpawnRoom: false,
    connectFrom: level.spawnTile,
  });
  game.maze = gen.maze;
  game.roomCenter = null;
  game.doorTile = null;
  game.doorClosed = false;
  game.enemySpawnTile = level.enemySpawnTile;

  const sp = level.spawnTile;
  game.player = new Entity(sp.x, sp.y, SPEED_FRODO, SPRITES.frodo);

  // Lembas + ring placement is also re-run on Frodo's death (resetPositions),
  // so each fresh attempt sees a freshly-stocked chamber.
  placeSurvivalLembasAndRing(level);

  // Initial enemies + timer.
  game.orcs = [];
  for (let i = 0; i < (level.initialEnemyCount || 0); i++) spawnEnemy();
  game.gollum = null;
  game.surviveElapsedMs = 0;
  game.surviveDurationMs = level.surviveDurationMs;
  game.nextEnemySpawnAtMs = level.enemySpawnIntervalMs;

  // Fellowship allies — per-role AI (see Fellow class). They live in their
  // own `game.fellowship` array so Frodo doesn't take damage on contact and
  // so the per-role kill effects (Gandalf aura, Boromir cone, Legolas arrows)
  // can be applied separately from goblin collision.
  placeFellowship(level);

  // Per-level state for the chaos-spike systems.
  game.gimliTargets = level.gimliTargets || null;
  game.troll = null;
  game.trollSpawned = false;
  game.endTrolls = [];
  game.endTrollsSpawned = false;
  game.arrows = [];
  game.drums = [];
  game.rubbleTiles = new Set();
  game.nextDrumAtMs = level.drumIntervalMs || 0;
  game.shake = 0;
  game.bubble = null;
  game.nextBubbleAtMs = level.bubbleIntervalMs || 0;
  game.mithrilCharges = level.mithrilCharges || 0;
  game.mithrilFlashUntilMs = 0;
}

// Race across a wide map ahead of a sweeping wall of dark fire. Chasm tiles
// are walkable for Frodo (he dies on entry) but blocked for orcs (via
// tileBlockedForEnemy). For now, reaching the rightmost column triggers the
// level-cleared overlay — the Gandalf cutscene comes next phase.
// Scatter lembas + plant the Ring of Power for a race level. Called on
// startRaceLevel and again on Frodo's death (resetPositions) so each fresh
// attempt sees a freshly-stocked map (random placement may shift each death).
function placeRaceLembasAndRing(level) {
  const sp = level.spawnTile;
  game.pellets = Array.from({ length: ROWS }, () => Array(COLS).fill(0));
  const used = new Set([`${sp.x},${sp.y}`]);
  for (const k of game.chasmTiles) used.add(k);
  for (const k of game.bridgeTiles) used.add(k);
  let placed = 0, tries = 0;
  while (placed < (level.lembasCount || 0) && tries < 2000) {
    tries++;
    const t = pickFarTile(game.maze, sp.x, sp.y, placed === 0 ? 6 : 3);
    const key = `${t.x},${t.y}`;
    if (used.has(key)) continue;
    used.add(key);
    game.pellets[t.y][t.x] = 1;
    placed++;
  }
  game.pelletsRemaining = placed;

  let ringTile, ringTries = 0;
  do {
    ringTile = pickFarTile(game.maze, sp.x, sp.y, 8);
    ringTries++;
  } while (used.has(`${ringTile.x},${ringTile.y}`) && ringTries < 100);
  game.ringTile = ringTile;
  game.ringActiveUntil = 0;
}

function startRaceLevel(level) {
  const gen = parseFixedMaze(level.maze, {
    carveSpawnRoom: false,
    connectFrom: level.spawnTile,
  });
  game.maze = gen.maze;
  game.chasmTiles = gen.chasmTiles;
  game.bridgeTiles = gen.bridgeTiles;
  game.roomCenter = null;
  game.doorTile = null;
  game.doorClosed = false;
  game.enemySpawnTile = null;

  const sp = level.spawnTile;
  game.player = new Entity(sp.x, sp.y, SPEED_FRODO, SPRITES.frodo);

  placeRaceLembasAndRing(level);

  // Orcs at the level's explicit enemy spawn tiles.
  const enemySprite = SPRITES[level.enemyType] || SPRITES.orc;
  game.orcs = [];
  for (const s of level.enemySpawns || []) {
    const t = nearestOpenTile(game.maze, s.x, s.y);
    game.orcs.push(new Orc(t.x, t.y, level.enemySpeed, enemySprite));
  }
  game.gollum = null;

  // Dark-fire wave.
  game.fireX = level.fireStartX ?? -TILE;
  game.fireSpeed = level.fireSpeed || 50;

  // Pillar-crossing checkpoints: each time Frodo passes one of these column
  // thresholds for the first time, a new goblin spawns from the left edge.
  game.pillarsCrossed = new Set();

  // Fellowship (L2): escort Frodo across the bridge.
  placeFellowship(level);
}

// Scatter lembas across an Amon-Hen-style chase map. Used at level start
// AND at each chase-phase-1 death so Frodo always gets a full restock —
// otherwise repeated deaths would slowly drain the map of food and make the
// boat gate impossible to clear.
function placeChaseLembas(level) {
  const sp = level.spawnTile;
  game.pellets = Array.from({ length: ROWS }, () => Array(COLS).fill(0));
  const used = new Set([`${sp.x},${sp.y}`, `${level.ringTile.x},${level.ringTile.y}`]);
  if (game.chasmTiles) for (const k of game.chasmTiles) used.add(k);
  if (game.boatTiles)  for (const k of game.boatTiles)  used.add(k);
  let placed = 0, attempts = 0;
  while (placed < (level.lembasCount || 0) && attempts < 4000) {
    attempts++;
    const t = pickFarTile(game.maze, sp.x, sp.y, placed === 0 ? 8 : 3);
    const key = `${t.x},${t.y}`;
    if (used.has(key)) continue;
    used.add(key);
    game.pellets[t.y][t.x] = 1;
    placed++;
  }
  game.pelletsRemaining = placed;
}

// Amon Hen chase: tall vertical forest run. Boromir (single BFS pursuer)
// starts at the top alongside Frodo. Grabbing the One Ring at mid-map
// removes Boromir and spawns 7 uruks + 1 Lurtz at the top edge; further
// reinforcements drop in on a timer. Reaching any boat tile wins; stepping
// into river water is death (chasm semantics).
function startChaseLevel(level) {
  const gen = parseFixedMaze(level.maze, {
    carveSpawnRoom: false,
    connectFrom: level.spawnTile,
  });
  game.maze = gen.maze;
  game.chasmTiles = gen.chasmTiles;
  game.bridgeTiles = gen.bridgeTiles;
  game.boatTiles = gen.boatTiles;
  game.treeTiles = gen.treeTiles;
  game.bushTiles = gen.bushTiles;
  game.logTiles = gen.logTiles;
  game.roomCenter = null;
  game.doorTile = null;
  game.doorClosed = false;
  game.enemySpawnTile = null;

  const sp = level.spawnTile;
  game.player = new Entity(sp.x, sp.y, SPEED_FRODO, SPRITES.frodo);

  placeChaseLembas(level);

  // Ring is placed at a fixed mid-map tile (story beat — not random).
  game.ringTile = { x: level.ringTile.x, y: level.ringTile.y };
  game.ringActiveUntil = 0;

  // Boromir: lone BFS chaser, 20% slower than Frodo. Disappears on ring grab.
  const bt = level.boromirSpawnTile;
  game.boromir = new Gollum(bt.x, bt.y, level.boromirSpeed, SPRITES.boromir);
  // Initial facing — Frodo spawns to the west, so the cone faces him from
  // frame 1 instead of popping in once he takes his first step.
  game.boromir.facing = { x: -1, y: 0 };
  game.orcs = [];
  game.gollum = null;
  game.ringTakenAt = 0;
  game.nextReinforcementAt = 0;
  // L3 chase mechanics: lembas gate, sprint timer, trail-follow anchor.
  game.lembasCollected = 0;
  game.boromirSprintUntilMs = 0;
  // Absolute timestamp — performance.now() drift would make a bare interval
  // value (~10000ms) trigger immediately at level start since now >> 10000.
  game.boromirNextSprintAtMs = performance.now() + (level.boromirSprintIntervalMs || 0);
  // Continuous taunts: alternate between two lines while the chase is on.
  game.boromirLineIdx = 0;
  game.boromirNextLineAtMs = performance.now() + 1500;
  game.frodoLastStationary = { x: level.spawnTile.x, y: level.spawnTile.y };
}

// L4 Dead Marshes: wide horizontal traversal with timed hazards (water pools,
// sinking peat platforms, will-o'-the-wisp flames, dead-face trance tiles).
// Three characters: Frodo (player), Sam (BFS follower), Sméagol (scripted
// guide that periodically flips hostile). Win = reach the escape tile.
function startMarshLevel(level) {
  const gen = parseFixedMaze(level.maze, {
    carveSpawnRoom: false,
    connectFrom: level.spawnTile,
  });
  game.maze = gen.maze;
  game.chasmTiles = gen.chasmTiles;      // water pools = death (chasm semantics)
  game.corpseFaceTiles = gen.corpseFaceTiles;
  game.sinkingATiles = gen.sinkingATiles;
  game.sinkingBTiles = gen.sinkingBTiles;
  game.flameTiles = gen.flameTiles;
  game.goalTiles = gen.goalTiles;
  game.hideBushTiles = gen.hideBushTiles;
  game.roomCenter = null;
  game.doorTile = null;
  game.doorClosed = false;
  game.enemySpawnTile = null;
  game.pellets = Array.from({ length: ROWS }, () => Array(COLS).fill(0));
  game.pelletsRemaining = 0;
  // Ring spawn — must land in the left third of the map. Picks a random
  // peat tile in cols 1..floor(COLS/3), skipping hazards, water, bushes (so
  // it's visible), and Frodo/Sam/Sméagol's spawn alcove. Falls back to the
  // hand-placed level.ringTile if no valid slot is found. Saved on game
  // state so death-resets restore the same spot for this attempt.
  const leftMax = Math.floor(COLS / 3);
  const isRingSafe = (x, y) => {
    if (game.maze[y][x] !== 0) return false;
    const k = `${x},${y}`;
    if (game.chasmTiles && game.chasmTiles.has(k)) return false;
    if (game.corpseFaceTiles && game.corpseFaceTiles.has(k)) return false;
    if (game.sinkingATiles && game.sinkingATiles.has(k)) return false;
    if (game.sinkingBTiles && game.sinkingBTiles.has(k)) return false;
    if (game.flameTiles && game.flameTiles.has(k)) return false;
    if (game.goalTiles && game.goalTiles.has(k)) return false;
    if (game.hideBushTiles && game.hideBushTiles.has(k)) return false;
    if (x <= 5 && Math.abs(y - 10) <= 1) return false;  // spawn alcove
    return true;
  };
  const ringSlots = [];
  for (let y = 1; y < ROWS - 1; y++) {
    for (let x = 1; x <= leftMax; x++) if (isRingSafe(x, y)) ringSlots.push({ x, y });
  }
  if (ringSlots.length > 0) {
    game.marshRingSpawn = ringSlots[Math.floor(Math.random() * ringSlots.length)];
  } else {
    game.marshRingSpawn = level.ringTile ? { x: level.ringTile.x, y: level.ringTile.y } : null;
  }
  game.ringTile = game.marshRingSpawn ? { ...game.marshRingSpawn } : null;
  game.ringActiveUntil = 0;

  // Scatter lembas across every safe peat tile (no walls / water / hazards /
  // goal / character spawns). Only Frodo can pick them up — the pellet check
  // in tickOnce reads from game.player's tile, so Sméagol and ghosts walk
  // straight over lembas without affecting them.
  const skipTile = new Set();
  const addSpawn = (t) => { if (t) skipTile.add(`${t.x},${t.y}`); };
  addSpawn(level.spawnTile);
  addSpawn(level.samSpawnTile);
  addSpawn(level.smeagolSpawnTile);
  addSpawn(level.goalTile);
  addSpawn(level.ringTile);
  const isHazardKey = (k) =>
    (game.chasmTiles && game.chasmTiles.has(k)) ||
    (game.corpseFaceTiles && game.corpseFaceTiles.has(k)) ||
    (game.sinkingATiles && game.sinkingATiles.has(k)) ||
    (game.sinkingBTiles && game.sinkingBTiles.has(k)) ||
    (game.flameTiles && game.flameTiles.has(k)) ||
    (game.goalTiles && game.goalTiles.has(k));
  const lembasSlots = [];
  for (let y = 1; y < ROWS - 1; y++) {
    for (let x = 1; x < COLS - 1; x++) {
      if (game.maze[y][x] !== 0) continue;
      const k = `${x},${y}`;
      if (skipTile.has(k) || isHazardKey(k)) continue;
      lembasSlots.push({ x, y });
    }
  }
  // Deterministic shuffle so a given seed yields the same scatter every run.
  const rand = mulberry32(0xfeed1eaf);
  for (let i = lembasSlots.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [lembasSlots[i], lembasSlots[j]] = [lembasSlots[j], lembasSlots[i]];
  }
  const cap = Math.min(level.lembasCount || 0, lembasSlots.length);
  for (let i = 0; i < cap; i++) {
    const t = lembasSlots[i];
    game.pellets[t.y][t.x] = 1;
  }
  game.pelletsRemaining = cap;

  const sp = level.spawnTile;
  game.player = new Entity(sp.x, sp.y, SPEED_FRODO, SPRITES.frodo);

  const ss = level.samSpawnTile;
  game.sam = new Sam(ss.x, ss.y, level.samSpeed);

  const ms = level.smeagolSpawnTile;
  game.smeagol = new Smeagol(ms.x, ms.y, level.smeagolPassiveSpeed);

  game.orcs = [];
  game.gollum = null;
  game.boromir = null;

  game.gollumMode = 'smeagol';
  game.gollumGuidePath = level.gollumGuidePath || [];
  game.gollumWaypointIndex = 0;

  // Per-flame phase offsets — wave pattern based on tile x so flames "ripple"
  // left to right, giving the player a readable cadence for timed crossings.
  game.flamePhases = new Map();
  const cycleSec = (level.flameCycleMs || 5000) / 1000;
  for (const k of game.flameTiles) {
    const [x] = k.split(',').map(Number);
    game.flamePhases.set(k, (x * 0.4) % cycleSec);
  }

  game.marshElapsedMs = 0;
  game.corpseLingerSec = 0;
  game.samLeashStartedAt = 0;

  // Seed Frodo's footstep trail with his spawn tile so Sam has somewhere to
  // walk toward immediately. Every new tile Frodo enters in tickOnce gets
  // appended to this trail; Sam consumes it tile-by-tile.
  game.frodoTrail = [{ x: sp.x, y: sp.y }];
  game.samTrailIdx = 0;

  // Marsh-wights — spawn at the configured tiles. They patrol independently of
  // hazards and Sméagol/Sam; collision with Frodo is lethal.
  game.ghosts = [];
  if (level.ghostSpawns) {
    const gs = level.ghostSpeed || SPEED_FRODO * 0.85;
    for (const spec of level.ghostSpawns) {
      game.ghosts.push(new Ghost(spec.x, spec.y, gs));
    }
  }
}

// Scatter lembas + place the One Ring on the L5 Black Gate hills. Lembas go
// on hill tiles only (path tiles are reserved for the Haradrim column); the
// Ring lands on a far hill tile so it's an out-of-the-way grab rather than
// a freebie next to spawn.
function placeBlackGateLembasAndRing(level) {
  const sp = level.spawnTile;
  const lt = level.lookoutTile || { x: 4, y: 4 };
  game.pellets = Array.from({ length: ROWS }, () => Array(COLS).fill(0));
  const used = new Set([`${sp.x},${sp.y}`, `${lt.x},${lt.y}`]);

  // Build the candidate pool: every hill tile (must be in hillSpeed map AND
  // not the spawn / lookout). The marching path is excluded automatically
  // because path '.' tiles don't appear in hillSpeed.
  const hillTiles = [];
  for (const [key, mul] of game.hillSpeed.entries()) {
    if (used.has(key)) continue;
    // Skip the lookout marker tile (it's in hillSpeed but reserved).
    if (game.lookoutTiles && game.lookoutTiles.has(key)) continue;
    const [x, y] = key.split(',').map(Number);
    hillTiles.push({ x, y, key });
    // Don't filter by hill tier — let lembas land on q/r/p alike.
    void mul;
  }
  // Shuffle the pool so each attempt drops in a slightly different spread.
  for (let i = hillTiles.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [hillTiles[i], hillTiles[j]] = [hillTiles[j], hillTiles[i]];
  }

  const target = level.lembasCount || 8;
  let placed = 0;
  for (const t of hillTiles) {
    if (placed >= target) break;
    // Bias toward far-from-spawn tiles for the first few, so the player has
    // to actually traverse the path to collect them (Manhattan dist >= 6).
    if (placed < 3 && Math.abs(t.x - sp.x) + Math.abs(t.y - sp.y) < 6) continue;
    used.add(t.key);
    game.pellets[t.y][t.x] = 1;
    placed++;
  }
  // Top up if the bias rejected too many tiles.
  for (const t of hillTiles) {
    if (placed >= target) break;
    if (used.has(t.key)) continue;
    used.add(t.key);
    game.pellets[t.y][t.x] = 1;
    placed++;
  }
  game.pelletsRemaining = placed;

  // Ring — one far hill tile, ideally in a different band from spawn so the
  // player crosses the path at least once to grab it.
  game.ringTile = null;
  for (const t of hillTiles) {
    if (used.has(t.key)) continue;
    if (Math.abs(t.x - sp.x) + Math.abs(t.y - sp.y) < 12) continue;
    game.ringTile = { x: t.x, y: t.y };
    used.add(t.key);
    break;
  }
  if (!game.ringTile) {
    // Fallback: any free hill tile.
    for (const t of hillTiles) {
      if (used.has(t.key)) continue;
      game.ringTile = { x: t.x, y: t.y };
      break;
    }
  }
  game.ringActiveUntil = 0;
}

// L5 Black Gate — Frodo on hills bottom-right, Sam at his heels (trail-follow,
// same as L4), Sméagol leading the way (BFS toward the current goal — lookout
// outbound, spawn on the return leg). Haradrim march single-file up the
// winding centre path. Touching the lookout flips the level's gatePhase from
// 'outbound' to 'return'; touching the spawn tile in 'return' wins.
function startGateLevel(level) {
  const gen = parseFixedMaze(level.maze, { carveSpawnRoom: false });
  game.maze = gen.maze;
  game.roomCenter = null;
  game.doorTile = null;
  game.doorClosed = false;
  game.enemySpawnTile = null;
  game.hillSpeed = gen.hillSpeed;
  game.impassableHillTiles = gen.impassableHillTiles;
  game.lookoutTiles = gen.lookoutTiles;
  game.gateIronTiles = gen.gateIronTiles;
  game.openingTiles = gen.openingTiles;
  game.orcs = [];
  game.gollum = null;

  // Frodo from the 'F' marker (falls back to config).
  const sp = gen.frodoSpawn || level.spawnTile || { x: 22, y: 33 };
  game.player = new Entity(sp.x, sp.y, SPEED_FRODO, SPRITES.frodo);

  // Sam — same trail-follower he is in L4. He copies Frodo's footstep trail
  // tile-for-tile, so he's never on the path unless Frodo just was.
  const samT = gen.samSpawn || level.samSpawnTile || { x: 21, y: 33 };
  game.sam = new Sam(samT.x, samT.y, SPEED_FRODO * 0.95);

  // Sméagol — BFS leader. We reuse the generic Gollum class (BFS chaser)
  // with the smeagol sprite; updated each frame to target the current goal.
  const smT = gen.smeagolSpawn || level.smeagolSpawnTile || { x: 23, y: 33 };
  game.smeagol = new Gollum(smT.x, smT.y, SPEED_FRODO * 0.9, SPRITES.smeagol);
  // Keep gollumMode in the friendly default so the marsh-style sprite swap
  // in the render path leaves the smeagol sprite in place.
  game.gollumMode = 'smeagol';
  game.gollumGuidePath = null;

  // Outbound first — go touch the lookout. Flipped to 'return' on contact.
  game.gatePhase = 'outbound';
  game.gatePendingBubble = null;
  game.smeagolReturnSubPhase = null;
  game.smeagolReturnDelayUntil = 0;
  game.smeagolTrailIdx = 0;

  // Frodo trail for Sam's follow. Seed with his spawn tile so Sam knows
  // where to start walking from on tick one.
  game.frodoTrail = [{ x: sp.x, y: sp.y }];
  game.samTrailIdx = 0;

  // Lembas + ring scatter.
  placeBlackGateLembasAndRing(level);

  // Marching column. One Haradrim drips in every (marchStepMs *
  // marchSpacingTiles) ms, walking the BLACK_GATE_PATH_TILES centerline.
  // Pre-populate the path at level start so the road already reads "busy
  // marching column" from frame zero (rather than ramping up as ranks
  // drip in from the south).
  game.haradrim = [];
  game.haradrimSpeed = (TILE * 1000) / ((level.marchStepMs || 700) * 60);
  prePopulateHaradrim(level);
  const interval = (level.marchStepMs || 700) * (level.marchSpacingTiles || 4);
  game.nextHaradrimSpawnMs = performance.now() + interval;

  // Pebble + investigator state — fresh per attempt.
  game.pebbles = [];
  game.haradrimInvestigators = [];
  game.frodoLastMoveMs = performance.now();
}

// Pre-populate the marching path with evenly-spaced ranks at level start
// (and on death-reset), so the road already reads as a busy column instead
// of empty until the drip timer catches up. Seeds each rank's facing from
// the path so the flanks render the right way on frame zero.
function prePopulateHaradrim(level) {
  // Initial pre-pop is half the density of the live drip — the road
  // starts visibly busy but with breathing room between ranks. The drip
  // fills in over time at the tighter marchSpacingTiles cadence.
  const spacing = (level.marchSpacingTiles || 4) * 2;
  for (let i = 0; i < BLACK_GATE_PATH_TILES.length; i += spacing) {
    const t = BLACK_GATE_PATH_TILES[i];
    if (!t || game.maze[t.y][t.x] !== 0) continue;
    const h = new Haradrim(t.x, t.y, game.haradrimSpeed);
    const next = BLACK_GATE_NEXT_ON_PATH.get(`${t.x},${t.y}`);
    if (next) {
      const dx = next.x - t.x, dy = next.y - t.y;
      if (dx !== 0 || dy !== 0) h.facing = { x: dx, y: dy };
    }
    game.haradrim.push(h);
  }
}

// Spawn a single Haradrim at the path's bottom-left entry tile. The drip
// timer in update() calls this every (marchStepMs * marchSpacingTiles) ms,
// producing an evenly-spaced single-file column down the winding path.
function spawnHaradrim(level) {
  const speed = game.haradrimSpeed || (TILE * 1000) / ((level.marchStepMs || 700) * 60);
  const start = BLACK_GATE_PATH_TILES[0];
  if (!start || game.maze[start.y][start.x] !== 0) return;
  game.haradrim.push(new Haradrim(start.x, start.y, speed));
}

// L6 Henneth Annûn — forest ambush. Frodo + Sam run north through a chaotic
// ambush. Arrows telegraph from bush tiles, Oliphaunts trample lanes, wild
// Haradrim panic and chase. Win: Frodo on the goal tile with Sam alive.
function startForestLevel(level) {
  const gen = parseFixedMaze(level.maze, {
    carveSpawnRoom: false,
    connectFrom: level.spawnTile,
  });
  game.maze = gen.maze;
  game.treeTiles = gen.treeTiles;        // walls; can be trampled by Oliphaunts
  game.forestBushTiles = gen.forestBushTiles;
  game.impassableHillTiles = gen.impassableHillTiles; // 'X' rocks — reused render pass
  game.goalTiles = gen.goalTiles;
  // Snapshot of the original tree set so death-reset can rebuild trees that
  // Oliphaunts trampled during the attempt. We clone the Set so subsequent
  // mutations of game.treeTiles don't leak into the snapshot.
  game.forestOriginalTrees = new Set(gen.treeTiles);
  game.roomCenter = null;
  game.doorTile = null;
  game.doorClosed = false;
  game.orcs = [];
  game.gollum = null;
  game.haradrim = [];
  game.pellets = Array.from({ length: ROWS }, () => Array(COLS).fill(0));
  game.pelletsRemaining = 0;

  // Frodo + Sam.
  const sp = gen.frodoSpawn || level.spawnTile;
  game.player = new Entity(sp.x, sp.y, SPEED_FRODO, SPRITES.frodo);
  const ss = gen.samSpawn || level.samSpawnTile;
  game.sam = new Sam(ss.x, ss.y, level.samSpeed || SPEED_FRODO);

  // Spawn tiles are bushes (cover from frame one). The 'F'/'s' markers are
  // walkable but the parser doesn't mark them as forestBushTiles — augment.
  if (game.forestBushTiles) {
    game.forestBushTiles.add(`${sp.x},${sp.y}`);
    game.forestBushTiles.add(`${ss.x},${ss.y}`);
  }

  // Crossing trigger for the charging Oliphaunt — fires once per attempt
  // when Frodo first enters the upper 2/3 of the map.
  game.chargeOliphauntFired = false;
  // Second trigger — fires once when Frodo crosses the map midpoint going
  // up. Spawns two more charging Oliphaunts from the top.
  game.midOliphauntsFired = false;
  // Sam's last-move timestamp — mirrors game.frodoLastMoveMs. Used by the
  // bush-hide check to gate the green-tint camo on a small dwell time.
  game.samLastMoveMs = performance.now();
  // Per-frame computed: bushes Frodo or Sam are currently hiding in. Wild
  // Haradrim avoid these in both random walk and BFS chase.
  game.hiddenBushTiles = new Set();
  // Each Haradrim death increments this debt. The forest tick drains it by
  // spawning replacements from the side edges (left/right cols 1..3 and
  // COLS-4..COLS-2). The user-facing effect: kill one, two more swarm in.
  game.wildHaradrimRespawnDebt = 0;

  // Sam needs Frodo's trail to follow — seed with spawn tile.
  game.frodoTrail = [{ x: sp.x, y: sp.y }];
  game.samTrailIdx = 0;

  // Ring pickup — single panic-button veil, ringTile from parser or config.
  const rt = gen.forestRingTile || level.ringTile;
  game.ringTile = rt ? { x: rt.x, y: rt.y } : null;
  game.ringActiveUntil = 0;

  // Live ambush state — fresh every attempt.
  game.forestArrows = [];
  game.nextArrowAtMs = performance.now() + (level.arrowIntervalMs || 1500);
  game.wildHaradrim = [];
  game.oliphaunts = [];
  game.oliphauntCorpses = [];

  // Seed initial wild Haradrim. Place at random open tiles in the upper 70%
  // of the map (so they're already on the field when Frodo starts running).
  const wildCount = level.wildHaradrimMin || 4;
  for (let i = 0; i < wildCount; i++) {
    const t = pickForestSpawnTile(sp, ROWS - 5);
    if (!t) continue;
    game.wildHaradrim.push(new WildHaradrim(t.x, t.y, level.wildHaradrimSpeed || SPEED_FRODO * 0.85));
  }

  // Seed initial Oliphaunts. They walk straight horizontal lines across the
  // map at staggered heights — one near the top third, one near the middle.
  const oliphauntPxSpeed = SPEED_FRODO * (level.oliphauntSpeedMul || 0.25);
  spawnOliphaunt(level, 'east', 10, oliphauntPxSpeed);
  spawnOliphaunt(level, 'west', 25, oliphauntPxSpeed);
  game.nextOliphauntSpawnMs = performance.now() + 8000;
}

// Spawn one arrow from a given bush tile. Picks a random cardinal direction,
// optionally excluding `avoidDir` so consecutive shots from the same source
// don't repeat (prevents the "this bush fires the same lane over and over"
// feel). Walks the lane until it hits a wall/bush/maxLen. Returns the
// direction object the arrow used (caller stores it as the next `avoidDir`),
// or null if the arrow couldn't be placed.
function spawnForestArrowFrom(level, srcX, srcY, avoidDir) {
  let dirs = [{x:1,y:0},{x:-1,y:0},{x:0,y:1},{x:0,y:-1}];
  if (avoidDir) {
    const filtered = dirs.filter(d => d.x !== avoidDir.x || d.y !== avoidDir.y);
    if (filtered.length > 0) dirs = filtered;
  }
  const dir = dirs[Math.floor(Math.random() * dirs.length)];
  const minLen = level.arrowMinLen || 6;
  const maxLen = level.arrowMaxLen || 10;
  let len = 0;
  // Arrows pierce bushes. Only maze walls (trees, rocks, borders) stop them.
  for (let r = 1; r <= maxLen; r++) {
    const tx = srcX + dir.x * r, ty = srcY + dir.y * r;
    if (tx < 0 || ty < 0 || tx >= COLS || ty >= ROWS) break;
    if (game.maze[ty][tx] === 1) break;
    len = r;
  }
  if (len < minLen) return null;
  const now = performance.now();
  const telegraphMs = level.arrowTelegraphMs || 600;
  const flightMs = level.arrowFlightMs || 200;
  game.forestArrows.push({
    srcX, srcY,
    dirX: dir.x, dirY: dir.y,
    len,
    createdAt: now,
    flightStart: now + telegraphMs,
    expireAt: now + telegraphMs + flightMs,
    hitFrodo: false, hitSam: false,
    haradrimHit: new Set(),
    oliphauntHit: new Set(),
  });
  return dir;
}

// Pick a random walkable tile on the left or right edge of the map (cols
// 1..3 or COLS-4..COLS-2). Used by the death-driven respawn so dead
// Haradrim are replaced by fresh ones swarming in from the sides.
function pickForestSideTile() {
  const candidates = [];
  const leftMax = 3, rightMin = COLS - 4;
  for (let y = 1; y < ROWS - 1; y++) {
    for (let x = 1; x <= leftMax; x++) {
      if (game.maze[y][x] === 0) candidates.push({ x, y });
    }
    for (let x = rightMin; x < COLS - 1; x++) {
      if (game.maze[y][x] === 0) candidates.push({ x, y });
    }
  }
  if (candidates.length === 0) return null;
  return candidates[Math.floor(Math.random() * candidates.length)];
}

// Pick a random walkable tile at least 6 tiles from `spawn` and above row
// `maxY`. Used to seed wild Haradrim outside Frodo's immediate area.
function pickForestSpawnTile(spawn, maxY) {
  const candidates = [];
  for (let y = 2; y < maxY; y++) {
    for (let x = 1; x < COLS - 1; x++) {
      if (game.maze[y][x] !== 0) continue;
      if (game.forestBushTiles && game.forestBushTiles.has(`${x},${y}`)) continue;
      if (game.goalTiles && game.goalTiles.has(`${x},${y}`)) continue;
      const d = Math.abs(x - spawn.x) + Math.abs(y - spawn.y);
      if (d < 6) continue;
      candidates.push({ x, y });
    }
  }
  if (candidates.length === 0) return null;
  return candidates[Math.floor(Math.random() * candidates.length)];
}

// Spawn one Oliphaunt entering from a given map edge at the given row/col.
// Direction is set so it walks straight across the map.
function spawnOliphaunt(level, fromSide, lane, speed) {
  let tx, ty, dir;
  if (fromSide === 'east')      { tx = COLS + 1; ty = lane; dir = { x: -1, y: 0 }; }
  else if (fromSide === 'west') { tx = -2;       ty = lane; dir = { x:  1, y: 0 }; }
  else if (fromSide === 'north'){ tx = lane;     ty = -2;   dir = { x: 0, y:  1 }; }
  else                          { tx = lane;     ty = ROWS + 1; dir = { x: 0, y: -1 }; }
  game.oliphaunts.push(new Oliphaunt(tx, ty, dir, speed));
}

// Spawn the charging Oliphaunt — enters at the top of the map on Frodo's
// current column, walks straight south. Bigger arrow-HP than the ambient
// ones, and flagged so its death triggers the Haradrim flush.
function spawnChargingOliphaunt(level) {
  const col = Math.max(2, Math.min(COLS - 3, game.player.tx));
  const speed = SPEED_FRODO * (level.chargeOliphauntSpeedMul || 0.6);
  game.oliphaunts.push(new Oliphaunt(
    col, -2, { x: 0, y: 1 }, speed,
    { hp: level.chargeOliphauntArrowHits || 4, charging: true },
  ));
}

// Mid-map trigger — spawn two charging Oliphaunts flanking Frodo's column
// from the top, both walking south at him. Same charging flag so they
// drop Haradrim on death. Spread is wide enough that the player can't dodge
// both with a single sidestep.
function spawnTwoChargingOliphauntsFromTop(level) {
  const speed = SPEED_FRODO * (level.chargeOliphauntSpeedMul || 0.6);
  const hp = level.chargeOliphauntArrowHits || 4;
  const center = game.player.tx;
  const cols = [
    Math.max(2, center - 5),
    Math.min(COLS - 3, center + 5),
  ];
  for (const col of cols) {
    game.oliphaunts.push(new Oliphaunt(
      col, -2, { x: 0, y: 1 }, speed,
      { hp, charging: true },
    ));
  }
}

// Spawn N wild Haradrim around a tile (the charging Oliphaunt's death spot
// uses this). Skips occupied / wall tiles; falls back to the death tile
// itself when no clean adjacency is found.
function spawnHaradrimBurst(level, tx, ty, count) {
  const speed = level.wildHaradrimSpeed || SPEED_FRODO * 0.85;
  let placed = 0;
  for (let r = 0; r <= 3 && placed < count; r++) {
    for (let dy = -r; dy <= r && placed < count; dy++) {
      for (let dx = -r; dx <= r && placed < count; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const nx = tx + dx, ny = ty + dy;
        if (nx < 1 || ny < 1 || nx >= COLS - 1 || ny >= ROWS - 1) continue;
        if (game.maze[ny][nx] !== 0) continue;
        game.wildHaradrim.push(new WildHaradrim(nx, ny, speed));
        placed++;
      }
    }
  }
}

// L7 Osgiliath — escort/stealth level. v0 wiring: load the L-shape map, place
// Frodo + Sam (shared tile, layered render), Sméagol (tethered to Faramir),
// and the 5-unit formation. Walk-around mode for now — orc tide and Nazgûl
// sweeps land in a follow-up pass. Lose conditions: stepping into deep river
// (chasm semantics, already wired); reaching the sewer with Faramir alive
// completes the level.
function startOsgiliathLevel(level) {
  const gen = parseFixedMaze(level.maze, {
    carveSpawnRoom: false,
    connectFrom: level.spawnTile,
  });
  game.maze = gen.maze;
  game.chasmTiles = gen.chasmTiles;       // deep river — east edge
  game.bridgeTiles = gen.bridgeTiles;     // stone planks across the chasm band
  game.hideBushTiles = gen.hideBushTiles; // rubble cover (sweep-hide)
  game.osgWadeTiles = gen.wadeTiles;      // shallow wade (slow walking)
  game.osgMarbleTiles = gen.marbleHouseTiles; // white-marble Gondor houses
  game.osgTorchTiles = gen.torchTiles;        // flickering torches
  game.goalTiles = gen.goalTiles;         // sewer entrance
  game.roomCenter = null;
  game.doorTile = null;
  game.orcs = [];
  game.gollum = null;
  game.haradrim = [];
  game.pellets = Array.from({ length: ROWS }, () => Array(COLS).fill(0));
  game.pelletsRemaining = 0;

  // Frodo (Sam is layered on top — drawn in render, no separate entity yet).
  const sp = gen.frodoSpawn || level.spawnTile;
  game.player = new Entity(sp.x, sp.y, SPEED_FRODO, SPRITES.frodo);
  // Sam render-layer companion. Stored as a Sam entity for sprite reuse but
  // its (x,y) is slaved to Frodo's tile every tick — no independent movement.
  game.sam = new Sam(sp.x, sp.y, SPEED_FRODO);
  game.sam.layered = true;
  game.frodoTrail = [{ x: sp.x, y: sp.y }];
  game.samTrailIdx = 0;

  // Sméagol — tied to Faramir, immune tank, looser tether.
  const ms = gen.smeagolSpawn || level.smeagolSpawnTile;
  if (ms) {
    game.smeagol = new Smeagol(ms.x, ms.y, level.smeagolSpeed || SPEED_FRODO * 0.55);
    game.smeagol.immune = true;          // L7-specific: no damage of any kind
    game.smeagol.tetheredTo = 'faramir'; // resolved at update time
  }

  // Faramir's guard — placed via the standard fellow helper, then captured
  // into game.osgFormation for the per-tick formation walker (next pass).
  placeFellowship({
    fellowshipSpawns: level.formationSpawns,
    fellowshipSpeed: level.formationSpeed,
  });
  game.osgFormation = {
    units: game.fellowship.slice(),
    waypoints: level.formationWaypoints || [],
    waypointIdx: 0,
    paused: false,
    aliveCount: game.fellowship.length,
  };
  // Tag which rangers keep ahead of Faramir vs. trailing behind.
  // Odd-indexed rangers (1,3,5) roam forward; even-indexed (2,4,6) trail.
  // Rangers move at 2× Faramir's speed so they can dart out and rejoin
  // without falling behind the formation's hard 5-tile leash.
  for (let i = 1; i < game.osgFormation.units.length; i++) {
    game.osgFormation.units[i].wanderFront = (i % 2 === 1);
    game.osgFormation.units[i].speed = level.formationSpeed * 2;
  }

  // Orc tide + sweep state.
  game.osgSweepsFired = 0;
  game.osgNextOrcSpawnAt = performance.now() + (level.orcSpawnIntervalMs || 2800);
  game.osgLevelStartMs = performance.now();
  game.nazgulPhase = null;
  game.nazgulPhaseStartMs = 0;
  game.osgNazgulSweepStartMs = 0;
  game.osgRubbleWarnings = [];
  game.osgNazgulDiveTargetTile = null;
  game.osgNazgulSoldierTarget = null;
  game.osgCrumblingBuildingTiles = [];
  game.osgBuildingNextSpawnAt = performance.now() + 6000;

  // Precompute alley tiles adjacent to marble buildings for burst spawning.
  game.osgBuildingAdjacentTiles = [];
  if (gen.marbleHouseTiles) {
    const seen = new Set();
    for (const key of gen.marbleHouseTiles) {
      const [bx, by] = key.split(',').map(Number);
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        const nx = bx + dx, ny = by + dy;
        const nk = `${nx},${ny}`;
        if (seen.has(nk)) continue;
        if (nx < 1 || ny < 1 || nx >= COLS - 1 || ny >= ROWS - 1) continue;
        if (game.maze[ny][nx] === 0) { seen.add(nk); game.osgBuildingAdjacentTiles.push({ x: nx, y: ny }); }
      }
    }
  }

  // Seed orcs in north/south lanes on both banks — they immediately BFS
  // toward the nearest target once the formation is in range.
  const orcSpeed  = level.orcSpeed || SPEED_FRODO * 0.85;
  for (const [ox, oy] of [
    [10, 4], [10, 15], [12, 10],  // W1
    [20, 4], [20, 15],            // W2 center zone
    [30, 4], [30, 15], [28, 10],  // W3
    [45, 9], [47, 11],            // bridge
    [62, 4], [62, 15], [60, 10],  // E1
    [70, 4], [70, 15],            // E2
    [80, 4], [80, 15], [78, 10],  // E3
  ]) {
    const t = nearestOpenTile(game.maze, ox, oy);
    game.orcs.push(new Orc(t.x, t.y, orcSpeed, (() => { const r = Math.random(); return r < 0.35 ? SPRITES.orc : r < 0.65 ? SPRITES.orcLight : SPRITES.orcDark; })()));
  }
}

// L8 Cirith Ungol — pure precision platformer. v0 scaffold: load the 18×90
// vertical map, spawn Frodo/Sam/Gollum, expose crumble + lembas tile sets
// for the per-tick logic that lands in the next pass. No enemies. Stepping
// onto a void tile (~) is fatal via the existing chasm semantics.
function startCirithUngolLevel(level) {
  const gen = parseFixedMaze(level.maze, {
    carveSpawnRoom: false,
    connectFrom: level.spawnTile,
  });
  game.maze = gen.maze;
  game.chasmTiles = gen.chasmTiles;        // void on both sides — fatal on entry
  game.goalTiles = gen.goalTiles;          // tunnel mouth at top
  game.cirithCrumbleTiles = gen.crumbleTiles;
  game.cirithCrumbleState = new Map();     // "x,y" -> { steppedMs, collapsed }
  game.cirithLembas = new Map(gen.lembasTiles); // "x,y" -> value (mutated on pickup)
  game.cirithLembasGrabbed = 0;
  game.cirithWatcherTiles = gen.watcherTiles;   // tongue-out statues at the gate
  game.roomCenter = null;
  game.doorTile = null;
  game.orcs = [];
  game.haradrim = [];
  game.pellets = Array.from({ length: ROWS }, () => Array(COLS).fill(0));
  game.pelletsRemaining = 0;

  const fs = gen.frodoSpawn || level.spawnTile;
  game.player = new Entity(fs.x, fs.y, SPEED_FRODO, SPRITES.frodo);

  const ss = gen.samSpawn || level.samSpawnTile;
  game.sam = new Sam(ss.x, ss.y, SPEED_FRODO);
  // Seed Sam's trail with Frodo's spawn so his BFS-trail follower has a
  // valid anchor on tick 1 (otherwise samTrailIdx stays at 0 with no entries).
  game.frodoTrail = [{ x: fs.x, y: fs.y }];
  game.samTrailIdx = 0;

  // Gollum — spawn marker 'm' in the map repurposed for him here (no Sméagol
  // in this level). For the scaffold he stands still; the scripted lead-ahead
  // walker + vanish-into-tunnel behavior lands in the mechanic pass. Use the
  // Gollum class (which has a .ai method the per-tick loop expects) but
  // null-out the AI for now so he doesn't BFS-chase the player.
  const gs = gen.smeagolSpawn || level.gollumSpawnTile;
  game.gollum = new Gollum(gs.x, gs.y, SPEED_FRODO * 0.6, SPRITES.gollum);
  game.gollum.ai = () => {};
  game.gollumVanished = false;
}

// L10 The Tower — scaffold for the 18×100 vertical map (the map-build pass).
// Parses the tower tile types (stairs, pillars, parapet edges, void, faction
// doors, arrow-slits, barrel chutes, Ring power-ups, lembas, Watchers), and
// spawns SAM (the role reversal) at the under-gate. Void + parapet drops are
// fatal via the existing chasm semantics; Frodo's cell at the summit is the
// ascent goal. The faction-collision system (marchers, duels, hunters), the
// hazard cadences, the Ring invisibility effect, and the Frodo-follower descent
// all land in later mechanic passes — see L10.md's build checklist.
function startTowerLevel(level) {
  const ss = level.samSpawnTile;
  const gen = parseFixedMaze(level.maze, {
    carveSpawnRoom: false,
    towerMode: true,
    connectFrom: ss,
  });
  game.maze = gen.maze;
  game.chasmTiles = gen.chasmTiles;          // ~ void + the open side of parapets — fatal
  game.goalTiles = gen.goalTiles;            // Frodo's cell (C) — ascent goal
  game.towerGateTile = gen.towerGateTile;    // under-gate (>) — descent goal (later pass)
  game.towerDoorTiles = gen.towerDoorTiles;
  game.towerDoorwayTiles = gen.towerDoorwayTiles;    // archway openings between rooms
  game.towerFurnitureTiles = gen.towerFurnitureTiles; // impassable in-room objects
  game.towerSlitTiles = gen.towerSlitTiles;
  game.towerPillarTiles = gen.towerPillarTiles;
  game.towerParapetTiles = gen.towerParapetTiles;
  game.towerStairTiles = gen.towerStairTiles;
  game.towerBarrelChuteTiles = gen.towerBarrelChuteTiles;
  game.towerRings = new Set(gen.towerRingTiles);     // mutated as Sam grabs them
  game.towerLembas = new Map(gen.lembasTiles);       // "x,y" -> points (mutated on pickup)
  game.towerLembasGrabbed = 0;
  game.cirithWatcherTiles = gen.watcherTiles;        // reuse the L8 Watcher render at the gate
  game.towerInvisibleUntil = 0;                      // ms timestamp; > now means Ring is active
  game.roomCenter = null;
  game.doorTile = null;
  game.orcs = [];
  game.haradrim = [];
  game.pellets = Array.from({ length: ROWS }, () => Array(COLS).fill(0));
  game.pelletsRemaining = 0;                         // no pellets; win is the goal tile

  // Faction-collision system (the level-defining mechanic). Doors in the side
  // walls disgorge Morgul orcs and tower Uruk-hai in a near-steady stream; they
  // roam the whole tower seeking foes, lock into duels, and ONE wins and bursts
  // on to the next foe (the loser dies). Deterministic spawns/speeds/outcomes.
  game.towerStartMs = performance.now();
  game.towerSpawnSeq = 0;
  game.towerMarchers = [];
  game.towerDoors = buildTowerDoors(game.towerStartMs);

  // The player IS Sam this level. Reuse the standard player entity slot (so the
  // existing input/movement/render path drives him) with Sam's sprite. No
  // tethered follower during the ascent; Frodo joins on the descent (later pass).
  game.player = new Entity(ss.x, ss.y, SPEED_FRODO, SPRITES.sam);
  game.sam = null;
  game.gollum = null;
  game.gollumVanished = false;
  game.frodoTrail = [{ x: ss.x, y: ss.y }];
  game.samTrailIdx = 0;
}

// ---- L10 faction-collision system (a chaotic, self-destructing garrison) ----
// Orcs and Uruk-hai pour from doors in the side walls in a near-steady stream,
// roam the WHOLE combat region (rows 8-94 — they path between rooms via the
// doorways/stairs/parapet), and duke it out. A duel resolves with ONE winner who
// then BURSTS toward its next foe. Movement is smooth (continuous pixel glide
// along a BFS path), and it's all deterministic (seeded, no RNG) so a run is
// learnable. Sam's under-gate (rows >=95) and Frodo's cell (rows <=7) stay
// marcher-free, so the start and the goal are safe.
const TOWER_DUEL_MS = 1100;        // how long a duel-lock freezes the pair
const TOWER_FADE_MS = 380;         // loser's death fade
const TOWER_BASE_SPD = 0.85;       // marcher glide speed (px per tick) — calm roam (halved)
const TOWER_BURST_SPD = 1.7;       // post-duel charge speed (also halved)
const TOWER_BURST_MS = 800;        // how long the winner's burst lasts
const TOWER_TOP = 8, TOWER_BOT = 94;  // marchable row band (excludes cell + under-gate)
const TOWER_MAX_MARCHERS = 46;     // global swarm cap — bounds the churning melee
const TOWER_TELEGRAPH_MS = 800;    // door rumble/glow lead before an enemy emerges (~0.8 s)
const TOWER_DOOR_OPEN_MS = 600;    // how long a door stays slid-open after disgorging a fighter
// Patrol anchors (room centres) a foe-less marcher cycles through so it NEVER
// stalls — with no enemy in sight it keeps roaming the tower hunting for one.
const TOWER_PATROL = [[8, 89], [8, 77], [8, 65], [8, 51], [9, 25], [8, 13]];

// Step 4 — break-off-to-hunt. A marcher that finds Sam (he strays inside its
// aggro radius) BEFORE it has paired into a duel peels off and BFS-chases him
// (a red '!' pops over its head). The lone-hunter threat. Escapes, all
// deterministic: go invisible with the Ring, duck into a pillar hide-pocket
// (`p` — L9 `h` semantics), or simply outrun it past the leash radius. Aggro
// radius is the core difficulty knob (per-floor tuning is a later pass; one
// global value for now). Hunt speed sits below Sam's 2.0 px/tick so a clean
// straight-line flee always works — cornering yourself is what gets you caught.
const TOWER_AGGRO_TILES = 2.6;     // notice radius (tiles): stray inside → hunted
const TOWER_LEASH_TILES = 8;       // give-up radius: outrun a hunter this far → it reverts to roaming
const TOWER_HUNT_SPD = 1.55;       // BFS-chase glide speed (px/tick) — faster than roam, slower than Sam
const TOWER_HUNT_REPATH_MS = 120;  // how often a hunter recomputes its BFS path to Sam

// Door layout — many doors at varied edge rows, factions MIXED on both sides so
// matchups are unpredictable. (No per-room caps now; marchers roam freely and a
// single global cap bounds the swarm.)
const TOWER_DOOR_DEFS = [
  // F1 (84-94)
  { side: 'L', row: 86, fac: 'orc' }, { side: 'R', row: 87, fac: 'uruk' },
  { side: 'L', row: 92, fac: 'uruk' }, { side: 'R', row: 90, fac: 'orc' },
  // F2 (72-82)
  { side: 'L', row: 73, fac: 'uruk' }, { side: 'R', row: 74, fac: 'orc' },
  { side: 'L', row: 79, fac: 'orc' }, { side: 'R', row: 81, fac: 'uruk' }, { side: 'L', row: 76, fac: 'orc' },
  // F3 stair-fall (60-70)
  { side: 'L', row: 62, fac: 'orc' }, { side: 'R', row: 69, fac: 'uruk' },
  { side: 'R', row: 61, fac: 'orc' }, { side: 'L', row: 68, fac: 'uruk' },
  // F4 pillar courtyard (44-58)
  { side: 'L', row: 45, fac: 'orc' }, { side: 'R', row: 46, fac: 'uruk' },
  { side: 'L', row: 49, fac: 'uruk' }, { side: 'R', row: 53, fac: 'orc' },
  { side: 'L', row: 57, fac: 'orc' }, { side: 'R', row: 54, fac: 'uruk' }, { side: 'L', row: 51, fac: 'uruk' },
  // F6 arrow gallery (20-30)
  { side: 'L', row: 21, fac: 'orc' }, { side: 'R', row: 23, fac: 'uruk' },
  { side: 'L', row: 29, fac: 'uruk' }, { side: 'R', row: 27, fac: 'orc' },
  // spiral (8-18)
  { side: 'L', row: 10, fac: 'uruk' }, { side: 'R', row: 17, fac: 'orc' },
];

// Fast deterministic integer hash → non-periodic-feeling spawn intervals.
function towerHash(n) {
  n = (n >>> 0);
  n = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); n ^= n >>> 13;
  n = Math.imul(n, 0xc2b2ae35); n ^= n >>> 16;
  return n >>> 0;
}

function buildTowerDoors(startMs) {
  return TOWER_DOOR_DEFS.map((dd, i) => {
    const left = dd.side === 'L';
    return {
      id: i, side: dd.side, faction: dd.fac, row: dd.row,
      x: left ? 0 : COLS - 1, entryX: left ? 1 : COLS - 2,
      spawnSeq: 0,
      spawnAt: startMs + 400 + (towerHash(i * 9173) % 1800),  // staggered, varied start
      lastSpawnAt: -1e9,
    };
  });
}

// Is (x,y) a tile a marcher may occupy? Anywhere in the combat band on walkable
// non-void floor; parapet '^' and stairs 'S' count (they bridge the floors).
function towerMarchable(x, y) {
  if (x < 1 || x > COLS - 2 || y < TOWER_TOP || y > TOWER_BOT) return false;
  if (game.maze[y][x] === 1) return false;
  if (game.chasmTiles && game.chasmTiles.has(`${x},${y}`)) return false;
  return true;
}
const towerBlocked = (x, y) => !towerMarchable(x, y);

function spawnTowerMarcher(door, now) {
  const id = game.towerSpawnSeq++;
  const strength = (towerHash(id * 2477) % 1000) + (door.faction === 'uruk' ? 80 : 0);  // Uruk canon edge
  const spd = TOWER_BASE_SPD * (0.85 + (towerHash(id * 7 + 3) % 100) / 200);             // 0.85x..1.35x
  game.towerMarchers.push({
    id, faction: door.faction,
    tx: door.entryX, ty: door.row,
    px: door.entryX * TILE + TILE / 2, py: door.row * TILE + TILE / 2,
    step: null, spd, burstUntil: 0,
    state: 'march', duelUntil: 0, foe: null, strength, fadeUntil: 0,
  });
  door.lastSpawnAt = now;
}

// Decide a marcher's next path tile: BFS toward the nearest opposite-faction foe
// anywhere in the tower; if none, drift toward the nearest enemy door (so lone
// survivors converge and clash). Returns {x,y} or null.
function towerNextStep(m) {
  let gx, gy, found = false, best = 1e9;
  for (const o of game.towerMarchers) {
    if (o === m || o.faction === m.faction) continue;
    if (o.state !== 'march' && o.state !== 'duel' && o.state !== 'hunt') continue;
    const d = Math.abs(o.tx - m.tx) + Math.abs(o.ty - m.ty);
    if (d < best) { best = d; gx = o.tx; gy = o.ty; found = true; }
  }
  if (!found) {
    for (const d of game.towerDoors) {
      if (d.faction === m.faction) continue;
      const dd = Math.abs(d.entryX - m.tx) + Math.abs(d.row - m.ty);
      if (dd < best) { best = dd; gx = d.entryX; gy = d.row; found = true; }
    }
    if (!found) { gx = 8; gy = 51; }
  }
  if (m.tx === gx && m.ty === gy) return null;
  return bfsNextStep(game.maze, m.tx, m.ty, gx, gy, towerBlocked);
}

// Glide a marcher toward its current step-tile; on arrival snap + repath.
function towerMoveMarcher(m, now) {
  if (!m.step) { m.step = towerNextStep(m); if (!m.step) return; }
  const cx = m.step.x * TILE + TILE / 2, cy = m.step.y * TILE + TILE / 2;
  const dx = cx - m.px, dy = cy - m.py, dist = Math.hypot(dx, dy);
  const spd = now < m.burstUntil ? TOWER_BURST_SPD : m.spd;
  if (dist <= spd) { m.px = cx; m.py = cy; m.tx = m.step.x; m.ty = m.step.y; m.step = towerNextStep(m); }
  else { m.px += dx / dist * spd; m.py += dy / dist * spd; }
}

// Glide a HUNTING marcher toward Sam, re-pathing a few times a second so it
// tracks him around corners (L9-spider / Gollum BFS-chase style). Fixed speed,
// deterministic; no RNG. Returns nothing — mutates the marcher in place.
function towerHuntStep(m, now) {
  const gx = game.player.tx, gy = game.player.ty;
  if (!m.step || !m.repathAt || now >= m.repathAt) {
    m.step = bfsNextStep(game.maze, m.tx, m.ty, gx, gy, towerBlocked);
    m.repathAt = now + TOWER_HUNT_REPATH_MS;
  }
  if (!m.step) return;
  const cx = m.step.x * TILE + TILE / 2, cy = m.step.y * TILE + TILE / 2;
  const dx = cx - m.px, dy = cy - m.py, dist = Math.hypot(dx, dy);
  if (dist <= TOWER_HUNT_SPD) {
    m.px = cx; m.py = cy; m.tx = m.step.x; m.ty = m.step.y;
    m.step = bfsNextStep(game.maze, m.tx, m.ty, gx, gy, towerBlocked);
    m.repathAt = now + TOWER_HUNT_REPATH_MS;
  } else { m.px += dx / dist * TOWER_HUNT_SPD; m.py += dy / dist * TOWER_HUNT_SPD; }
}

// Per-tick update: steady-stream spawns (global cap), Sam aggro (break off to
// hunt / lose track), pixel-proximity duel locks, smooth roaming + BFS hunting,
// duel resolution (winner bursts on to the next foe), and cleanup.
function updateTowerMarchers(now) {
  const doors = game.towerDoors, marchers = game.towerMarchers;
  if (!doors) return;
  let live = 0;
  for (const m of marchers) if (m.state !== 'dying' && m.state !== 'gone') live++;

  // 1. spawns — near-steady stream up to the global cap.
  for (const d of doors) {
    if (now < d.spawnAt) continue;
    if (live < TOWER_MAX_MARCHERS && towerMarchable(d.entryX, d.row)) {
      spawnTowerMarcher(d, now); live++; d.spawnSeq++;
      d.spawnAt = now + 350 + (towerHash(d.id * 131 + d.spawnSeq * 97) % 1100);  // 0.35-1.45s, varied
    } else {
      d.spawnAt = now + 200 + (towerHash(d.id * 53 + d.spawnSeq * 17) % 260);    // capped → retry soon
    }
  }

  // 2. aggro: a marcher (roaming OR already hunting) tracks Sam unless he is
  //    hidden — invisible via the Ring, or ducked into a pillar hide-pocket.
  //    A roamer that finds him within the aggro radius BREAKS OFF to hunt; a
  //    hunter that loses him (hidden, or outrun past the leash) reverts to
  //    roaming. The under-gate start + cell goal stay safe (Sam can't be
  //    hunted there because no marcher is marchable in those bands anyway).
  const samInvisible = now < (game.towerInvisibleUntil || 0);
  const samHidden = samInvisible ||
    (game.towerPillarTiles && game.towerPillarTiles.has(`${game.player.tx},${game.player.ty}`));
  const sx = game.player.x, sy = game.player.y;
  const aggro2 = (TOWER_AGGRO_TILES * TILE) ** 2;
  const leash2 = (TOWER_LEASH_TILES * TILE) ** 2;
  for (const m of marchers) {
    if (m.state !== 'march' && m.state !== 'hunt') continue;
    const d2 = (m.px - sx) ** 2 + (m.py - sy) ** 2;
    if (m.state === 'march') {
      if (!samHidden && d2 <= aggro2) {
        m.state = 'hunt'; m.step = null; m.repathAt = 0; m.alertMs = now;  // '!' alert
      }
    } else {  // 'hunt'
      if (samHidden || d2 > leash2) { m.state = 'march'; m.step = null; }
    }
  }

  // 3. lock duels: opposite factions within ~a tile (pixels). A hunter is
  //    still part of the brawl — if it bumps a foe mid-chase it locks into a
  //    duel and forgets Sam (so a skilled player can lure a hunter into an
  //    enemy to be rid of it).
  for (let i = 0; i < marchers.length; i++) {
    const a = marchers[i];
    if (a.state !== 'march' && a.state !== 'hunt') continue;
    for (let j = i + 1; j < marchers.length; j++) {
      const b = marchers[j];
      if ((b.state !== 'march' && b.state !== 'hunt') || b.faction === a.faction) continue;
      const dx = a.px - b.px, dy = a.py - b.py;
      if (dx * dx + dy * dy <= (TILE * 0.85) * (TILE * 0.85)) {
        a.state = b.state = 'duel';
        a.duelUntil = b.duelUntil = now + TOWER_DUEL_MS;
        a.foe = b; b.foe = a; a.step = b.step = null;
      }
    }
  }

  // 4. roam / hunt / resolve.
  for (const m of marchers) {
    if (m.state === 'march') towerMoveMarcher(m, now);
    else if (m.state === 'hunt') towerHuntStep(m, now);
    else if (m.state === 'duel' && now >= m.duelUntil) {
      const foe = m.foe;
      if (foe && foe.state === 'duel') {           // resolve the pair exactly once
        const winner = (m.strength >= foe.strength) ? m : foe;
        const loser = (winner === m) ? foe : m;
        loser.state = 'dying'; loser.fadeUntil = now + TOWER_FADE_MS; loser.foe = null;
        winner.state = 'march'; winner.foe = null; winner.step = null;
        winner.burstUntil = now + TOWER_BURST_MS;  // BURST toward the next enemy
      }
    }
  }

  // 5. cleanup.
  for (let i = marchers.length - 1; i >= 0; i--) {
    const m = marchers[i];
    if (m.state === 'gone' || (m.state === 'dying' && now >= m.fadeUntil)) marchers.splice(i, 1);
  }
}

// L9 Shelob's Lair — scaffold for the v2 60×40 maze. Parses the new tile
// types (webs, egg sacs, torch pickups, Phial, hide pockets, corridor tag,
// two Gollum zone markers), spawns Frodo at the top-left entrance, and
// drops a stationary Gollum at the zone-A marker. Later passes will layer:
// fog-of-war visibility, light pickups (Phial SPACE invoke), Sting threat
// compass, web slow + lock + spider summon, egg-sac breakage, spider
// rappels, Gollum episodic ambush AI, Shelob corridor sweep, and the final
// burst at the goal approach. See L9.md for the full implementation order.
function startShelobLevel(level) {
  const gen = parseFixedMaze(level.maze, {
    carveSpawnRoom: false,
    shelobMode: true,
    connectFrom: level.spawnTile,
  });
  game.maze = gen.maze;
  game.goalTiles = gen.goalTiles;
  game.shelobWebTiles = gen.webTiles;
  game.shelobEggSacTiles = gen.eggSacTiles;
  game.shelobLembas = new Map();          // "x,y" -> points; populated when an egg sac bursts
  game.shelobTorchPickupTiles = gen.torchPickupTiles;
  game.shelobAnchorTiles = gen.shelobAnchorTiles;        // 'S' corridor cells — render as floor
  game.shelobHidePocketTiles = gen.hidePocketTiles;       // 'h' safe alcoves
  game.shelobPhialTile = gen.phialTile;
  game.shelobPhialCollected = false;
  game.shelobPhialInvoked = false;
  game.shelobPhialFlashUntil = 0;        // ms timestamp — white-flash invoke effect
  game.shelobPhialInvokeMs = 0;          // ms timestamp — start of fading Eärendil text
  game.shelobTorchUntil = 0;             // ms timestamp — when current torch burns out
  game.shelobVisibilityRadius = level.visibilityRadius || 3;
  // Web lock state — tracked here, not on the Entity, so the level can reset it cleanly.
  game.shelobWebTile = null;             // {x,y} of the web tile Frodo is currently on (or null)
  game.shelobWebStandSinceMs = 0;        // ms timestamp Frodo first entered shelobWebTile
  game.shelobStuck = false;              // true while Frodo is locked in a web
  game.shelobStuckCount = 0;             // struggle-mash counter; starts at 5, decrements per keypress
  game.shelobConsecutiveWebs = 0;        // count of consecutive web-tile entries; each adds -25% speed (4 → 0 speed → forced STUCK)
  game.shelobCorridorRow = level.shelobCorridorRow || 20;
  game.shelobCorridorColRange = level.shelobCorridorColRange || [12, 50];
  game.shelobGollumZoneA = gen.gollumSpawn || level.gollumSpawnTile || null;
  game.shelobGollumZoneB = gen.gollumZoneBTile || level.gollumZoneBTile || null;
  game.shelobGollumAFired = false;
  game.shelobGollumBFired = false;
  game.roomCenter = null;
  game.doorTile = null;
  game.orcs = [];
  game.haradrim = [];
  game.pellets = Array.from({ length: ROWS }, () => Array(COLS).fill(0));
  game.pelletsRemaining = 0;

  const fs = gen.frodoSpawn || level.spawnTile;
  game.player = new Entity(fs.x, fs.y, SPEED_FRODO, SPRITES.frodo);

  // Gollum starts unspawned. Entering a zone bounding-box arms a 1.5 s
  // telegraph (skitter sound + spider-sense arrow toward the spawn marker),
  // then Gollum spawns at the zone's marker and BFS-chases for 10 s.
  // Contact = wrestle-mash (4 presses; a held key does NOT count). On break,
  // Gollum FLEES for 15 s before re-arming the chase. Per zone, the latch
  // only fires once — re-entering a "done" zone does nothing.
  game.gollum = null;
  game.shelobGollumState = 'idle';      // 'idle' | 'telegraph' | 'chasing' | 'wrestling' | 'fleeing' | 'done'
  game.shelobGollumZone = null;         // 'A' | 'B' once armed
  game.shelobGollumTelegraphStart = 0;
  game.shelobGollumTelegraphUntil = 0;
  game.shelobGollumChaseStart = 0;
  game.shelobGollumFleeUntil = 0;
  game.shelobGollumNextMutterAt = 0;
  game.shelobGollumMutterIdx = 0;
  game.shelobWrestle = false;
  game.shelobWrestleCount = 0;

  // Shelob herself — patrols row 20 between cols 12 and 50. When Frodo
  // enters the corridor she approaches; when he ducks into a hide pocket /
  // side tunnel she pauses briefly, then resumes the patrol. Rendered as a
  // 3-tile-wide body manually; collision uses an AABB on her center.
  const [c0, c1] = game.shelobCorridorColRange;
  const midC = Math.round((c0 + c1) / 2);
  // Initial speed reflects her max intended (APPROACH) so the substep
  // normalizer in update() sizes N correctly. Per-state speed targets are
  // applied each tick inside the L9 block in tickOnce.
  game.shelob = new Entity(midC, game.shelobCorridorRow, SPEED_FRODO * 1.2, null);
  game.shelob.dir = { x: 1, y: 0 };
  game.shelob.nextDir = { x: 1, y: 0 };
  game.shelobBigState = 'patrolling';     // 'patrolling' | 'approaching' | 'waiting'
  game.shelobBigWaitUntil = 0;
  game.shelobBigLastPatrolDir = 1;        // remembered patrol heading so 'waiting' → 'patrolling' resumes coherently

  // Final burst — null until Frodo climbs into the goal approach (col ≥ 54,
  // rows 5–8). At that point Shelob bursts from the rock below to seal the
  // retreat; she does not chase. {x, y, spawnedMs} once triggered.
  game.shelobBurst = null;

  // Small spiders — ambient rappel drops on a 4–6 s cadence (2–3 s in the
  // south web maze when Frodo's nearby). Each spider telegraphs for 1 s,
  // then lands and BFS-chases Frodo for 5 s before retreating.
  game.shelobSpiders = [];
  game.shelobNextSpiderSpawnAt = performance.now() + 3000;  // grace window after level start
}

function startClassicLevel(level) {
  const gen = level.maze ? parseFixedMaze(level.maze) : generateMaze(COLS, ROWS);
  game.maze = gen.maze;
  game.roomCenter = gen.roomCenter;
  game.doorTile = gen.doorTile;
  game.doorClosed = false;
  game.enemySpawnTile = null;

  const spawnX = game.roomCenter.x, spawnY = game.roomCenter.y;

  game.pellets = Array.from({ length: ROWS }, () => Array(COLS).fill(0));
  const used = new Set();
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    used.add(`${spawnX + dx},${spawnY + dy}`);
  }
  used.add(`${game.doorTile.x},${game.doorTile.y}`);
  let placed = 0, attempts = 0;
  while (placed < level.lembasCount && attempts < 2000) {
    attempts++;
    const t = pickFarTile(game.maze, spawnX, spawnY, placed === 0 ? 8 : 4);
    const key = `${t.x},${t.y}`;
    if (used.has(key)) continue;
    used.add(key);
    game.pellets[t.y][t.x] = 1;
    placed++;
  }
  game.pelletsRemaining = placed;

  game.player = new Entity(spawnX, spawnY, SPEED_FRODO, SPRITES.frodo);

  let ringTile, ringTries = 0;
  do {
    ringTile = pickFarTile(game.maze, spawnX, spawnY, 6);
    ringTries++;
  } while (used.has(`${ringTile.x},${ringTile.y}`) && ringTries < 100);
  game.ringTile = ringTile;
  game.ringActiveUntil = 0;

  const enemySprite = SPRITES[level.enemyType] || SPRITES.orc;
  game.orcs = [];
  const enemySpawns = [
    { x: COLS - 2, y: 1 },
    { x: 1, y: ROWS - 2 },
    { x: COLS - 2, y: ROWS - 2 },
    { x: Math.floor(COLS / 2), y: 1 },
    { x: Math.floor(COLS / 2), y: ROWS - 2 },
  ];
  for (let i = 0; i < level.enemyCount; i++) {
    const s = enemySpawns[i % enemySpawns.length];
    const tile = nearestOpenTile(game.maze, s.x, s.y);
    game.orcs.push(new Orc(tile.x, tile.y, level.enemySpeed, enemySprite));
  }

  if (level.hasGollum) {
    const gtile = nearestOpenTile(game.maze, 1, 1);
    game.gollum = new Gollum(gtile.x, gtile.y, level.gollumSpeed);
  } else {
    game.gollum = null;
  }
}

function nearestOpenTile(maze, x, y) {
  if (maze[y]?.[x] === 0) return { x, y };
  for (let r = 1; r < Math.max(COLS, ROWS); r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
        if (maze[ny][nx] === 0) return { x: nx, y: ny };
      }
    }
  }
  return { x: 1, y: 1 };
}

function resetPositions() {
  const level = LEVELS[game.level - 1];

  // Reopen the spawn-room door if it had auto-closed (classic mode).
  if (game.doorClosed && game.doorTile) {
    game.maze[game.doorTile.y][game.doorTile.x] = 0;
    game.doorClosed = false;
  }

  // Frodo: back to his level-specific spawn (room centre, or explicit tile).
  const sp = (game.mode === 'survival' || game.mode === 'race' ||
              game.mode === 'chase' || game.mode === 'marsh' ||
              game.mode === 'gate' || game.mode === 'forest' || game.mode === 'osgiliath')
    ? level.spawnTile
    : game.roomCenter;
  game.player.x = sp.x * TILE + TILE / 2;
  game.player.y = sp.y * TILE + TILE / 2;
  game.player.dir = { x: 0, y: 0 };
  game.player.nextDir = { x: 0, y: 0 };
  game.player.lastDecisionTile = { x: -1, y: -1 };

  // Enemies: survival → south door; race → original explicit spawns; classic → corners.
  if (game.mode === 'survival' && game.enemySpawnTile) {
    const t = game.enemySpawnTile;
    game.orcs.forEach(orc => {
      orc.x = t.x * TILE + TILE / 2;
      orc.y = t.y * TILE + TILE / 2;
      orc.dir = { x: 0, y: 0 };
      orc.nextDir = { x: 0, y: 0 };
      orc.lastDecisionTile = { x: -1, y: -1 };
    });
    // Restart the 60-second countdown — each death is a fresh run, with the
    // first goblin scheduled at the same offset as level start.
    game.surviveElapsedMs = 0;
    game.nextEnemySpawnAtMs = level.enemySpawnIntervalMs;
    // Full stat-line reset: score, mithril vest, fresh lembas + ring drop.
    game.score = 0;
    game.mithrilCharges = level.mithrilCharges || 0;
    placeSurvivalLembasAndRing(level);
    // Send the fellowship back to their starting tiles too, so each fresh
    // attempt has the same chaos-spike opening.
    if (level.fellowshipSpawns) {
      game.fellowship.forEach((f, i) => {
        const spec = level.fellowshipSpawns[i];
        if (!spec) return;
        const t = nearestOpenTile(game.maze, spec.x, spec.y);
        f.x = t.x * TILE + TILE / 2;
        f.y = t.y * TILE + TILE / 2;
        f.dir = { x: 0, y: 0 };
        f.nextDir = { x: 0, y: 0 };
        f.lastDecisionTile = { x: -1, y: -1 };
        f.facing = { x: 1, y: 0 };
        f.fireTimer = 0;
        f.targetIdx = 0;
      });
    }
    // Reset cave-troll, projectiles, drum hazards, bubbles, screen shake.
    // Mithril charges DON'T reset — the vest is once-per-level, so once Frodo
    // uses it (or dies enough times to never use it), it stays consumed.
    game.troll = null;
    game.trollSpawned = false;
    game.endTrolls = [];
    game.endTrollsSpawned = false;
    game.enemySpawnIntervalOverrideMs = 0;
    game.arrows = [];
    game.drums = [];
    // Restore any settled-rubble walls back to floor so the fresh attempt
    // starts with a clean chamber (rubble persistence is per-attempt only).
    for (const key of game.rubbleTiles) {
      const [rx, ry] = key.split(',').map(Number);
      game.maze[ry][rx] = 0;
    }
    game.rubbleTiles = new Set();
    game.nextDrumAtMs = level.drumIntervalMs || 0;
    game.shake = 0;
    game.bubble = null;
    game.nextBubbleAtMs = level.bubbleIntervalMs || 0;
    game.mithrilFlashUntilMs = 0;
  } else if (game.mode === 'marsh') {
    // Reset Sam + Sméagol to their spawn tiles, clear leash + linger, reset
    // marsh sim clock so hazard phases start fresh (fair retries).
    if (game.sam) {
      const ss = level.samSpawnTile;
      game.sam.x = ss.x * TILE + TILE / 2;
      game.sam.y = ss.y * TILE + TILE / 2;
      game.sam.dir = { x: 0, y: 0 };
      game.sam.nextDir = { x: 0, y: 0 };
      game.sam.lastDecisionTile = { x: -1, y: -1 };
    }
    if (game.smeagol) {
      const ms = level.smeagolSpawnTile;
      game.smeagol.x = ms.x * TILE + TILE / 2;
      game.smeagol.y = ms.y * TILE + TILE / 2;
      game.smeagol.dir = { x: 0, y: 0 };
      game.smeagol.nextDir = { x: 0, y: 0 };
      game.smeagol.lastDecisionTile = { x: -1, y: -1 };
      game.smeagol.sprite = SPRITES.smeagol;
      game.smeagol.speed = level.smeagolPassiveSpeed;
    }
    game.gollumMode = 'smeagol';
    game.gollumWaypointIndex = 0;
    game.marshElapsedMs = 0;
    game.corpseLingerSec = 0;
    game.samLeashStartedAt = 0;
    // Reset Frodo's trail too — Sam should start fresh from his spawn after
    // a death, not retrace the (now-invalid) previous run's footprints.
    game.frodoTrail = [{ x: level.spawnTile.x, y: level.spawnTile.y }];
    game.samTrailIdx = 0;
    // Restore the Ring of Power so Frodo gets another chance at it. Uses
    // the per-attempt spawn picked in startMarshLevel (left third of map).
    game.ringTile = game.marshRingSpawn ? { ...game.marshRingSpawn } : null;
    game.ringActiveUntil = 0;
    // Clear any in-flight Nazgûl sweep so the next ring grab re-arms cleanly.
    // The cycle is paused on death — only the next Ring pickup will re-start
    // it. The bubble is wiped too so Sméagol's warning quote doesn't linger
    // from the previous attempt.
    game.nazgulPhase = null;
    game.nazgulPhaseStartMs = 0;
    game.nazgulNextWarningAt = 0;
    game.smeagolReturnToFrodo = false;
    game.bubble = null;
    game.shake = 0;
    // Send the marsh-wights back to their spawn tiles for a clean retry.
    if (level.ghostSpawns) {
      game.ghosts.forEach((ghost, i) => {
        const spec = level.ghostSpawns[i];
        if (!spec) return;
        ghost.x = spec.x * TILE + TILE / 2;
        ghost.y = spec.y * TILE + TILE / 2;
        ghost.dir = { x: 0, y: 0 };
        ghost.nextDir = { x: 0, y: 0 };
        ghost.lastDecisionTile = { x: -1, y: -1 };
      });
    }
  } else if (game.mode === 'chase' && game.chasePhase === 2) {
    // Sam-phase death: keep Frodo on his boat, keep Boromir frozen. Just put
    // Sam back at the top and snap the 6 uruks back to their starting tiles
    // so the player gets a clean retry of the Sam run.
    const sp = level.samSpawnTile;
    game.player.x = sp.x * TILE + TILE / 2;
    game.player.y = sp.y * TILE + TILE / 2;
    game.player.dir = { x: 0, y: 0 };
    game.player.nextDir = { x: 0, y: 0 };
    game.player.lastDecisionTile = { x: -1, y: -1 };
    // Rebuild the full uruk swarm from the saved spawn tiles so killed uruks
    // come back on death — death is a full retry, not "continue where you left
    // off with whichever uruks the allies happened to mop up."
    const spawns = game.samPhaseUrukSpawns || level.samPhaseUruks;
    game.orcs = [];
    for (const t of spawns) {
      game.orcs.push(new Orc(t.x, t.y, level.urukSpeed, SPRITES.uruk));
    }
    // Snap the three allies back to their spec spawns and wipe live arrows +
    // the Lurtz fire cadence so the dodge window resets cleanly.
    if (level.samPhaseAllies) {
      game.fellowship.forEach((f, i) => {
        const spec = level.samPhaseAllies[i];
        if (!spec) return;
        const t = nearestOpenTile(game.maze, spec.x, spec.y);
        f.x = t.x * TILE + TILE / 2;
        f.y = t.y * TILE + TILE / 2;
        f.dir = { x: 0, y: 0 };
        f.nextDir = { x: 0, y: 0 };
        f.lastDecisionTile = { x: -1, y: -1 };
        f.fireTimer = 0;
      });
    }
    game.arrows = [];
    game.lurtzFireTimer = 0;
  } else if (game.mode === 'gate') {
    // L5 — wipe the marching column and re-populate the whole road so each
    // retry starts with the same busy column the level launched with.
    game.haradrim = [];
    prePopulateHaradrim(level);
    const interval = (level.marchStepMs || 700) * (level.marchSpacingTiles || 4);
    game.nextHaradrimSpawnMs = performance.now() + interval;
    // Reset the level's outbound/return phase so a death mid-return sends
    // Frodo back to "go touch the lookout" again.
    game.gatePhase = 'outbound';
    game.smeagolReturnSubPhase = null;
    game.smeagolReturnDelayUntil = 0;
    game.smeagolTrailIdx = 0;
    game.gatePendingBubble = null;
    // Clear pebbles and any active investigation — death resets the alert.
    game.pebbles = [];
    game.haradrimInvestigators = [];
    game.frodoLastMoveMs = performance.now();
    // Sam + Sméagol back to spawn tiles + reset Frodo's trail for Sam.
    if (game.sam && level.samSpawnTile) {
      const ss = level.samSpawnTile;
      game.sam.x = ss.x * TILE + TILE / 2;
      game.sam.y = ss.y * TILE + TILE / 2;
      game.sam.dir = { x: 0, y: 0 };
      game.sam.nextDir = { x: 0, y: 0 };
      game.sam.lastDecisionTile = { x: -1, y: -1 };
    }
    if (game.smeagol && level.smeagolSpawnTile) {
      const ms = level.smeagolSpawnTile;
      game.smeagol.x = ms.x * TILE + TILE / 2;
      game.smeagol.y = ms.y * TILE + TILE / 2;
      game.smeagol.dir = { x: 0, y: 0 };
      game.smeagol.nextDir = { x: 0, y: 0 };
      game.smeagol.lastDecisionTile = { x: -1, y: -1 };
    }
    game.frodoTrail = [{ x: level.spawnTile.x, y: level.spawnTile.y }];
    game.samTrailIdx = 0;
  } else if (game.mode === 'forest') {
    // L6 — reset everything ambush-related back to level-start. Frodo and Sam
    // back to spawn tiles; arrows, oliphaunts, wild Haradrim, ring all reset.
    game.forestArrows = [];
    game.wildHaradrim = [];
    game.oliphaunts = [];
    game.oliphauntCorpses = [];
    game.faramirCinematic = null;
    game.ringActiveUntil = 0;
    game.ringTile = level.ringTile ? { x: level.ringTile.x, y: level.ringTile.y } : null;
    game.chargeOliphauntFired = false;
    game.midOliphauntsFired = false;
    game.wildHaradrimRespawnDebt = 0;
    game.nextSideRespawnMs = 0;
    // Restore any trees the Oliphaunts trampled during the failed attempt.
    // The snapshot in game.forestOriginalTrees holds the level-start set;
    // any tree that's no longer in game.treeTiles was trampled and gets
    // added back to both the wall tile-set and the maze grid.
    if (game.forestOriginalTrees) {
      for (const key of game.forestOriginalTrees) {
        if (!game.treeTiles.has(key)) {
          game.treeTiles.add(key);
          const [x, y] = key.split(',').map(Number);
          game.maze[y][x] = 1;
        }
      }
    }
    if (game.sam && level.samSpawnTile) {
      const ss = level.samSpawnTile;
      game.sam.x = ss.x * TILE + TILE / 2;
      game.sam.y = ss.y * TILE + TILE / 2;
      game.sam.dir = { x: 0, y: 0 };
      game.sam.nextDir = { x: 0, y: 0 };
      game.sam.lastDecisionTile = { x: -1, y: -1 };
    }
    game.frodoTrail = [{ x: level.spawnTile.x, y: level.spawnTile.y }];
    game.samTrailIdx = 0;
    // Re-seed initial population of Haradrim + ambient Oliphaunts.
    const sp = level.spawnTile;
    const wildCount = level.wildHaradrimMin || 16;
    for (let i = 0; i < wildCount; i++) {
      const t = pickForestSpawnTile(sp, ROWS - 5);
      if (!t) continue;
      game.wildHaradrim.push(new WildHaradrim(
        t.x, t.y, level.wildHaradrimSpeed || SPEED_FRODO * 0.85,
      ));
    }
    const oliphauntPxSpeed = SPEED_FRODO * (level.oliphauntSpeedMul || 0.25);
    spawnOliphaunt(level, 'east', 10, oliphauntPxSpeed);
    spawnOliphaunt(level, 'west', 25, oliphauntPxSpeed);
    game.nextArrowAtMs = performance.now() + (level.arrowIntervalMs || 700);
    game.nextWildHaradrimSpawnMs = 0;
    game.nextOliphauntSpawnMs = performance.now() + 8000;
  } else if (game.mode === 'chase') {
    // Phase-1 (Frodo) death. The Ring grab is sticky across deaths: once
    // Frodo has taken the Ring, Boromir stays frozen and the uruk swarm
    // stays on the map for every retry — only Frodo + the lembas pellets
    // reset. Pre-Ring death is a full restart (rebuild Boromir, re-place
    // the Ring, drop any uruks that had spawned).
    const ringGrabbed = game.ringTakenAt > 0;
    game.chasePhase = 1;
    game.frodoStatue = null;
    game.samWinTiles = null;
    game.fightingLurtz = null;
    game.ringActiveUntil = 0;
    placeChaseLembas(level);
    game.lembasCollected = 0;
    game.frodoLastStationary = { x: level.spawnTile.x, y: level.spawnTile.y };
    if (!ringGrabbed) {
      game.orcs.length = 0;
      game.ringTile = { x: level.ringTile.x, y: level.ringTile.y };
      game.ringTakenAt = 0;
      game.nextReinforcementAt = 0;
      game.boromirStopped = false;
      const bt = level.boromirSpawnTile;
      game.boromir = new Gollum(bt.x, bt.y, level.boromirSpeed, SPRITES.boromir);
      game.boromir.facing = { x: -1, y: 0 };
      game.boromirSprintUntilMs = 0;
      game.boromirNextSprintAtMs = performance.now() + (level.boromirSprintIntervalMs || 0);
    }
    // Post-Ring soft reset keeps: orcs (the 30 uruks), Boromir (frozen at
    // wherever he stopped), ringTile (null), ringTakenAt, nextReinforcementAt.
  } else if (game.mode === 'race' && level.enemySpawns) {
    // Drop any goblins that pillar-crossings added during the run.
    game.orcs.length = level.enemySpawns.length;
    game.pillarsCrossed = new Set();
    game.orcs.forEach((orc, i) => {
      const s = level.enemySpawns[i];
      const t = nearestOpenTile(game.maze, s.x, s.y);
      orc.x = t.x * TILE + TILE / 2;
      orc.y = t.y * TILE + TILE / 2;
      orc.dir = { x: 0, y: 0 };
      orc.nextDir = { x: 0, y: 0 };
      orc.lastDecisionTile = { x: -1, y: -1 };
    });
    // Reset the dark fire too — each attempt starts from a clean horizon.
    game.fireX = level.fireStartX ?? -TILE;
    // Full stat-line reset: score, fresh lembas + ring drop. Only the
    // successful run's score is ultimately preserved.
    game.score = 0;
    placeRaceLembasAndRing(level);
    // Drop any pillar-warning goblins still queued from the dead attempt.
    game.pendingGoblinSpawns = [];
    // Fellowship — snap each escort back to their starting tile so a fresh
    // attempt has the same opening formation around Frodo.
    if (level.fellowshipSpawns) {
      game.fellowship.forEach((f, i) => {
        const spec = level.fellowshipSpawns[i];
        if (!spec) return;
        const t = nearestOpenTile(game.maze, spec.x, spec.y);
        f.x = t.x * TILE + TILE / 2;
        f.y = t.y * TILE + TILE / 2;
        f.dir = { x: 0, y: 0 };
        f.nextDir = { x: 0, y: 0 };
        f.lastDecisionTile = { x: -1, y: -1 };
        f.facing = { x: 1, y: 0 };
        f.fireTimer = 0;
      });
    }
  } else {
    const orcSpawns = [
      { x: COLS - 2, y: 1 },
      { x: 1, y: ROWS - 2 },
      { x: COLS - 2, y: ROWS - 2 },
      { x: Math.floor(COLS / 2), y: 1 },
      { x: Math.floor(COLS / 2), y: ROWS - 2 },
    ];
    game.orcs.forEach((orc, i) => {
      const s = orcSpawns[i % orcSpawns.length];
      const t = nearestOpenTile(game.maze, s.x, s.y);
      orc.x = t.x * TILE + TILE / 2;
      orc.y = t.y * TILE + TILE / 2;
      orc.dir = { x: 0, y: 0 };
      orc.nextDir = { x: 0, y: 0 };
      orc.lastDecisionTile = { x: -1, y: -1 };
    });
  }

  if (game.gollum) {
    const gt = nearestOpenTile(game.maze, 1, 1);
    game.gollum.x = gt.x * TILE + TILE / 2;
    game.gollum.y = gt.y * TILE + TILE / 2;
    game.gollum.dir = { x: 0, y: 0 };
    game.gollum.nextDir = { x: 0, y: 0 };
    game.gollum.lastDecisionTile = { x: -1, y: -1 };
  }

  updateCamera();
}

// ---------- Input ----------
const KEY_TO_DIR = {
  ArrowUp: DIRS.up,
  ArrowDown: DIRS.down,
  ArrowLeft: DIRS.left,
  ArrowRight: DIRS.right,
  w: DIRS.up,
  s: DIRS.down,
  a: DIRS.left,
  d: DIRS.right,
};

// Stack of currently-held arrow/WASD keys (most recent at the end). Drives
// Frodo's nextDir: when the stack is non-empty he moves in the topmost key's
// direction; when it empties his nextDir becomes {0,0} so he halts at the
// next tile center. This replaces the previous "keep going until you hit a
// wall" Pac-Man feel with hold-to-move controls.
const heldDirKeys = [];

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    returnToMenu();
    e.preventDefault();
    return;
  }
  // Finale cinematic — any key dismisses Gandalf's line and starts replay.
  if (game.state === 'finale' && game.finaleAcceptInputAt > 0 &&
      performance.now() >= game.finaleAcceptInputAt) {
    finishFinale();
    e.preventDefault();
    return;
  }
  // L9 — struggle-mash takes priority over everything else. While STUCK in
  // a web OR locked in a Gollum wrestle, ANY *fresh* keypress decrements the
  // counter. `e.repeat === true` means the OS is auto-firing this event
  // because a key is being held — those DO NOT count, so the player has to
  // actually mash, not just lean on a key.
  if (game.state === 'playing' && game.mode === 'shelob' && !e.repeat &&
      (game.shelobStuck || game.shelobWrestle)) {
    if (game.shelobStuck) {
      game.shelobStuckCount = Math.max(0, game.shelobStuckCount - 1);
      if (game.shelobStuckCount === 0) {
        game.shelobStuck = false;
        // Clean break — reset both the standing-lock clock and the consecutive
        // web counter so the player gets the full 1 s grace + 4 fresh web
        // tiles before he can be re-locked.
        game.shelobWebStandSinceMs = performance.now();
        game.shelobConsecutiveWebs = 0;
      }
    } else if (game.shelobWrestle) {
      game.shelobWrestleCount = Math.max(0, game.shelobWrestleCount - 1);
      if (game.shelobWrestleCount === 0) {
        // Frodo throws Gollum off. Gollum FLEES for 15 s, then re-arms the
        // chase (resetting the 10 s no-contact timer when he comes back).
        game.shelobWrestle = false;
        game.shelobGollumState = 'fleeing';
        game.shelobGollumFleeUntil = performance.now() + 15000;
        // Clear Gollum's decision history so the next AI tick picks a flee
        // direction immediately instead of being skipped by the same-tile
        // gate.
        if (game.gollum) game.gollum.lastDecisionTile = { x: -1, y: -1 };
        l9PlaySkitter(400);
      }
    }
    e.preventDefault();
    return;
  }
  // Swallow auto-repeat keydowns while stuck/wrestling so the player can't
  // bypass the press-don't-hold rule via key-repeat.
  if (game.state === 'playing' && game.mode === 'shelob' && e.repeat &&
      (game.shelobStuck || game.shelobWrestle)) {
    e.preventDefault();
    return;
  }
  // L9 Shelob's Lair — SPACE invokes the Phial of Galadriel (one-shot).
  // Takes precedence over the DEBUG SPACE skip below so the L9 SPACE prompt
  // works as designed. If the Phial isn't yet collected (or already invoked),
  // SPACE in shelob mode is a no-op rather than the level-skip cheat.
  if (e.key === ' ' && game.state === 'playing' && game.mode === 'shelob') {
    if (game.shelobPhialCollected && !game.shelobPhialInvoked) {
      const now = performance.now();
      game.shelobPhialInvoked = true;
      game.shelobPhialFlashUntil = now + 400;     // 0.4 s white flash
      game.shelobPhialInvokeMs = now;             // start of the 2 s Eärendil text
      // Spider scatter + Shelob recoil + 2-tile auto-repel aura wire up
      // alongside the spider/Shelob AIs (L9.md TODO §2.6 / §2.9).
    }
    e.preventDefault();
    return;
  }
  // DEBUG: space bar = instant level clear. Remove before shipping.
  if (e.key === ' ' && game.state === 'playing') {
    onLevelCleared();
    e.preventDefault();
    return;
  }
  // DEBUG (survival levels): x = jump the survival clock to 1s remaining,
  // so the timer-up finale can be tested without playing through a full run.
  if ((e.key === 'x' || e.key === 'X') &&
      game.state === 'playing' && game.mode === 'survival') {
    game.surviveElapsedMs = Math.max(
      game.surviveElapsedMs,
      (game.surviveDurationMs || 0) - 1000,
    );
    e.preventDefault();
    return;
  }
  // DEBUG: x = toggle invincibility. Lets the tester walk through any threat
  // without resetting the attempt. Survival mode keeps the clock-skip binding
  // above; everywhere else 'x' flips the invuln flag.
  if ((e.key === 'x' || e.key === 'X') && game.state === 'playing') {
    game.debugInvincible = !game.debugInvincible;
    game.bubble = {
      text: game.debugInvincible ? 'INVINCIBLE' : 'mortal again',
      source: game.player,
      untilMs: performance.now() + 1500,
    };
    e.preventDefault();
    return;
  }
  const dir = KEY_TO_DIR[e.key];
  if (dir && game.player && game.state === 'playing') {
    if (!heldDirKeys.includes(e.key)) heldDirKeys.push(e.key);
    game.player.nextDir = dir;
    e.preventDefault();
  }
});

window.addEventListener('keyup', (e) => {
  if (!KEY_TO_DIR[e.key]) return;
  const i = heldDirKeys.indexOf(e.key);
  if (i !== -1) heldDirKeys.splice(i, 1);
  if (game.player) {
    if (heldDirKeys.length > 0) {
      game.player.nextDir = KEY_TO_DIR[heldDirKeys[heldDirKeys.length - 1]];
    } else {
      game.player.nextDir = { x: 0, y: 0 };
    }
  }
  e.preventDefault();
});

// If the window loses focus mid-press (alt-tab, etc.), browsers may swallow
// the keyup. Treat blur as "release everything" so Frodo doesn't keep walking.
window.addEventListener('blur', () => {
  heldDirKeys.length = 0;
  if (game.player) game.player.nextDir = { x: 0, y: 0 };
});

// ---------- Update ----------
// Wraps a single tick's worth of game logic. Called multiple times per frame
// when entities are moving fast enough that we'd otherwise skip past tile
// centers (snap/AI logic assumes per-tick speed < ~TILE/2).
function tickOnce() {
  const prevPx = game.player.tx, prevPy = game.player.ty;
  // L5 hill terrain — Frodo's speed is multiplied per-tile by the hill
  // tier under his feet (0.75 fast / 0.5 medium / 0.25 slow). NOTE: update()
  // already sub-ticks the player speed (game.player.speed = origPlayer / N)
  // before calling this, so the override SCALES the already-sub-ticked
  // value rather than replacing it with a fresh SPEED_FRODO multiple —
  // otherwise the multiplier would silently undo the sub-tick division.
  let _origPlayerSpeed = null;
  if (game.mode === 'gate' && game.hillSpeed) {
    const mul = game.hillSpeed.get(`${game.player.tx},${game.player.ty}`);
    if (mul !== undefined && mul < 1) {
      _origPlayerSpeed = game.player.speed;
      game.player.speed = _origPlayerSpeed * mul;
    }
  }
  // L6 forest — bush tiles slow Frodo (trade-off: cover but slower).
  if (game.mode === 'forest' && game.forestBushTiles &&
      game.forestBushTiles.has(`${game.player.tx},${game.player.ty}`)) {
    const lvl = LEVELS[game.level - 1];
    _origPlayerSpeed = game.player.speed;
    game.player.speed = _origPlayerSpeed * (lvl.bushSpeedMul || 0.7);
  }
  // L7 Osgiliath — shallow wade water slows Frodo to wadeSpeedMul.
  if (game.mode === 'osgiliath' && game.osgWadeTiles &&
      game.osgWadeTiles.has(`${game.player.tx},${game.player.ty}`)) {
    const lvl = LEVELS[game.level - 1];
    _origPlayerSpeed = game.player.speed;
    game.player.speed = _origPlayerSpeed * (lvl.wadeSpeedMul || 0.7);
  }
  // L9 Shelob's Lair — each consecutive web tile Frodo enters reduces his
  // speed by 25 percentage points. 1 web = 75%, 2 = 50%, 3 = 25%, 4 = 0
  // (forced STUCK — same struggle-mash escape as the 1-second standing lock).
  // STUCK and a Gollum wrestle both freeze him entirely (speed = 0); the
  // lock + struggle book-keeping itself runs in the shelob block in the
  // post-step section below.
  let _origGollumSpeed = null;
  if (game.mode === 'shelob') {
    if (game.shelobStuck || game.shelobWrestle) {
      _origPlayerSpeed = game.player.speed;
      game.player.speed = 0;
      if (game.shelobWrestle && game.gollum) {
        _origGollumSpeed = game.gollum.speed;
        game.gollum.speed = 0;
      }
    } else if (game.shelobWebTiles &&
               game.shelobWebTiles.has(`${game.player.tx},${game.player.ty}`)) {
      const consec = game.shelobConsecutiveWebs || 0;
      const mul = Math.max(0, 1 - 0.25 * consec);
      _origPlayerSpeed = game.player.speed;
      game.player.speed = _origPlayerSpeed * mul;
    }
  }
  game.player.step(game.maze);
  if (_origPlayerSpeed !== null) game.player.speed = _origPlayerSpeed;
  if (_origGollumSpeed !== null && game.gollum) game.gollum.speed = _origGollumSpeed;
  const px = game.player.tx, py = game.player.ty;
  // Marsh / gate trail — record every fresh tile Frodo enters so Sam can
  // retrace his steps exactly (L4: keeps Sam off water hazards; L5: keeps
  // him on hills wherever Frodo was, which was hills wherever it was safe).
  if ((game.mode === 'marsh' || game.mode === 'gate' || game.mode === 'forest' ||
       game.mode === 'cirith') &&
      (px !== prevPx || py !== prevPy)) {
    game.frodoTrail.push({ x: px, y: py });
  }

  // L5 hide / pebble — every fresh hill tile Frodo enters resets the
  // "stationary" clock (used by the elven-cloak hide check) AND rolls for a
  // pebble drop. The roll only applies if Frodo just stepped onto a hill
  // (skipping the path tiles he's on while crossing).
  if (game.mode === 'gate' && (px !== prevPx || py !== prevPy)) {
    game.frodoLastMoveMs = performance.now();
    const onHill = game.hillSpeed && game.hillSpeed.has(`${px},${py}`);
    const lvl = LEVELS[game.level - 1];
    if (onHill && Math.random() < (lvl.pebbleDropChance || 0)) {
      // Pebble lands on the nearest path tile (a '.' carve tile, i.e.
      // walkable and NOT a hill speed entry, NOT a lookout). Linear scan
      // outward by Manhattan distance.
      let best = null, bestDist = Infinity;
      for (let r = 1; r <= 8 && !best; r++) {
        for (let dy = -r; dy <= r; dy++) {
          for (let dx = -r; dx <= r; dx++) {
            if (Math.abs(dx) + Math.abs(dy) !== r) continue;
            const tx = px + dx, ty = py + dy;
            if (tx < 0 || ty < 0 || tx >= COLS || ty >= ROWS) continue;
            if (game.maze[ty][tx] !== 0) continue;
            if (game.hillSpeed && game.hillSpeed.has(`${tx},${ty}`)) continue;
            if (game.lookoutTiles && game.lookoutTiles.has(`${tx},${ty}`)) continue;
            const d = Math.abs(dx) + Math.abs(dy);
            if (d < bestDist) { best = { x: tx, y: ty }; bestDist = d; }
          }
        }
      }
      if (best) {
        const now = performance.now();
        game.pebbles.push({
          tx: best.x, ty: best.y,
          droppedAt: now,
          moveUntil: now + (lvl.pebbleMoveMs || 1500),
          expireAt: now + (lvl.pebbleLifetimeMs || 6000),
          investigated: false,
        });
      }
    }
    // Footprint penalty — every new path tile Frodo steps onto rolls
    // pathFootprintChance to drop a pebble RIGHT AT that tile. The next
    // rank that crosses it while it's still skittering detaches an
    // investigator. Sprinting up the road is now a real risk.
    if (!onHill && Math.random() < (lvl.pathFootprintChance || 0)) {
      const now = performance.now();
      game.pebbles.push({
        tx: px, ty: py,
        droppedAt: now,
        moveUntil: now + (lvl.pebbleMoveMs || 1500),
        expireAt: now + (lvl.pebbleLifetimeMs || 6000),
        investigated: false,
      });
    }
  }

  // Classic mode: close the spawn-room door once Frodo leaves it.
  if (game.doorTile && !game.doorClosed && !isInRoom(px, py) &&
      !(px === game.doorTile.x && py === game.doorTile.y)) {
    game.maze[game.doorTile.y][game.doorTile.x] = 1;
    game.doorClosed = true;
  }

  if (game.pellets[py][px] === 1) {
    game.pellets[py][px] = 0;
    game.pelletsRemaining--;
    game.lembasCollected++;
    game.score += 10;
  }
  if (game.ringTile && px === game.ringTile.x && py === game.ringTile.y) {
    game.ringTile = null;
    const lvlForRing = LEVELS[game.level - 1];
    const ringMs = (lvlForRing && lvlForRing.ringDurationMs) || RING_DURATION_MS;
    game.ringActiveUntil = performance.now() + ringMs;
    game.score += 100;
    if (game.mode === 'chase') onRingTakenChase();
    if (game.mode === 'marsh') onRingTakenMarsh();
  }

  // L5 Black Gate — lookout flip + return-home win.
  if (game.mode === 'gate') {
    const lvl = LEVELS[game.level - 1];
    if (game.gatePhase === 'outbound' && game.lookoutTiles &&
        game.lookoutTiles.has(`${px},${py}`)) {
      // Sméagol's warning at the lookout. Two-line beat: a movie-ish "don't
      // bring it to him" line first, then the new directive after a beat.
      game.gatePhase = 'return';
      game.smeagolReturnSubPhase = 'wait-frodo';
      // Snapshot the trail length at flip. Sméagol's follow-walk starts from
      // this index, so he picks up exactly where Frodo is when the timer
      // expires (instead of trying to retrace the whole outbound trail).
      game.smeagolTrailIdx = Math.max(0, game.frodoTrail.length - 1);
      game.bubble = {
        text: "Don't take it to Him! He wants the Precious!",
        source: game.smeagol,
        untilMs: performance.now() + 5000,
      };
      game.gatePendingBubble = {
        text: 'Back to the marshes — quick, before they catch us!',
        notBefore: performance.now() + 5000,
      };
    } else if (game.gatePhase === 'return' &&
               px === lvl.spawnTile.x && py === lvl.spawnTile.y) {
      // Home. Run cleared.
      return onLevelCleared();
    }
    // First tile-change after the flip — and only once Frodo has stepped OFF
    // the lookout — starts Sméagol's 2-second grace before he chases.
    if (game.gatePhase === 'return' &&
        game.smeagolReturnSubPhase === 'wait-frodo' &&
        (px !== prevPx || py !== prevPy) &&
        !(game.lookoutTiles && game.lookoutTiles.has(`${px},${py}`))) {
      game.smeagolReturnSubPhase = 'wait-timer';
      game.smeagolReturnDelayUntil = performance.now() + 2000;
    }
  }

  for (const orc of game.orcs) {
    orc.ai(game.maze);
    orc.step(game.maze);
  }
  // L10 — march the faction marchers (spawn / seek / duel / resolve).
  if (game.mode === 'tower') updateTowerMarchers(performance.now());
  // L5 Haradrim — march the path. Remove any rank that reaches the top path
  // row (row 3, just below the gate iron); the visual reads as walking
  // through the threshold and out of view.
  if (game.haradrim.length > 0) {
    for (const h of game.haradrim) {
      h.ai();
      h.step(game.maze);
    }
    for (let i = game.haradrim.length - 1; i >= 0; i--) {
      if (game.haradrim[i].ty <= 3) game.haradrim.splice(i, 1);
    }
  }

  // L5 pebble crossing — if a rank's lead OR flank tile sits on a pebble
  // while the pebble is still skittering (moveUntil in the future), detach
  // the flank closer to the pebble as an investigator. One alert at a time:
  // we skip ranks that already have a detached side, and skip pebbles that
  // have already triggered an investigation.
  if (game.mode === 'gate' && game.pebbles.length > 0 &&
      game.haradrim.length > 0 && game.haradrimInvestigators.length === 0) {
    const now = performance.now();
    for (const peb of game.pebbles) {
      if (peb.investigated) continue;
      if (now > peb.moveUntil) continue;
      for (const h of game.haradrim) {
        if (h.detachedSide) continue;
        const ranks = [{ x: h.tx, y: h.ty, side: null }];
        const p = h.perpendicular();
        ranks.push({ x: h.tx + p.x, y: h.ty + p.y, side: 'right' });
        ranks.push({ x: h.tx - p.x, y: h.ty - p.y, side: 'left' });
        let crosser = null;
        for (const r of ranks) {
          if (r.x === peb.tx && r.y === peb.ty) { crosser = r; break; }
        }
        if (!crosser) continue;
        // Pick which side detaches. If the lead crossed, use the flank
        // closer to the pebble; otherwise detach the flank that hit it.
        const side = crosser.side || (
          Math.abs(h.tx + p.x - peb.tx) + Math.abs(h.ty + p.y - peb.ty) <=
          Math.abs(h.tx - p.x - peb.tx) + Math.abs(h.ty - p.y - peb.ty)
            ? 'right' : 'left'
        );
        h.detachedSide = side;
        // Spawn the investigator at the detaching flank's tile so the
        // visual reads as "that one stepped away."
        const detachP = (side === 'right') ? p : { x: -p.x, y: -p.y };
        const lvl = LEVELS[game.level - 1];
        const inv = new Gollum(
          h.tx + detachP.x, h.ty + detachP.y,
          (game.haradrimSpeed || 1) * (lvl.investigatorSpeedMul || 1.1),
          SPRITES.haradrim,
        );
        inv.parentRank = h;
        inv.detachedSide = side;
        inv.state = 'pursuing';
        inv.searchUntil = 0;
        // Cap the chase so he eventually gives up if Frodo is unreachable —
        // (lvl.investigatorSearchMs) doubles as a sensible pursuit timeout.
        inv.pursueUntil = performance.now() + (lvl.investigatorSearchMs || 3000);
        game.haradrimInvestigators.push(inv);
        // Bubble feedback so the player understands *why* this figure just
        // broke ranks. Source is the investigator itself; bubble follows him.
        game.bubble = {
          text: "What's that?",
          source: inv,
          untilMs: performance.now() + 2200,
        };
        peb.investigated = true;
        break;
      }
      if (game.haradrimInvestigators.length > 0) break;
    }
  }
  // L5 sight cone — if Frodo is on a path tile AND inside any rank's
  // forward cone, that rank detaches an investigator. Hill cover is safe
  // (the rocks break LOS in fiction). Same one-investigator-at-a-time
  // guard as the pebble path; ringActive also veils Frodo here.
  if (game.mode === 'gate' && game.haradrim.length > 0 &&
      game.haradrimInvestigators.length === 0 &&
      performance.now() >= game.ringActiveUntil) {
    const onHill = game.hillSpeed && game.hillSpeed.has(`${game.player.tx},${game.player.ty}`);
    if (!onHill) {
      const lvl = LEVELS[game.level - 1];
      const depth = lvl.haradrimConeDepth || 3;
      for (const h of game.haradrim) {
        if (h.detachedSide) continue;
        const cone = haradrimConeTiles(h.tx, h.ty, h.facing.x, h.facing.y, depth);
        let spotted = false;
        for (const c of cone) {
          if (c.x === game.player.tx && c.y === game.player.ty) { spotted = true; break; }
        }
        if (!spotted) continue;
        // Detach the flank on Frodo's side (perpendicular projection onto
        // his offset from the lead) so the visual reads as the right guard
        // stepping out.
        const p = h.perpendicular();
        const dot = (game.player.tx - h.tx) * p.x + (game.player.ty - h.ty) * p.y;
        const side = dot >= 0 ? 'right' : 'left';
        h.detachedSide = side;
        const detachP = (side === 'right') ? p : { x: -p.x, y: -p.y };
        const inv = new Gollum(
          h.tx + detachP.x, h.ty + detachP.y,
          (game.haradrimSpeed || 1) * (lvl.investigatorSpeedMul || 1.1),
          SPRITES.haradrim,
        );
        inv.parentRank = h;
        inv.detachedSide = side;
        inv.state = 'pursuing';
        inv.searchUntil = 0;
        inv.pursueUntil = performance.now() + (lvl.investigatorSearchMs || 3000);
        game.haradrimInvestigators.push(inv);
        game.bubble = {
          text: "What's that?",
          source: inv,
          untilMs: performance.now() + 2200,
        };
        break;
      }
    }
  }
  if (game.gollum) {
    game.gollum.ai(game.maze, game.player);
    game.gollum.step(game.maze);
  }
  if (game.boromir && !game.boromirStopped) {
    // Trail-follow: Boromir BFS-chases the last tile Frodo was stationary on
    // (not Frodo himself). Frodo's dir resets to {0,0} when no key is held
    // AND when he runs into a wall/tree — so navigating obstacles or stopping
    // for a beat updates the anchor and Boromir snaps in. Falls back to
    // Frodo's tile if the anchor's been wiped (e.g. level start, pre-init).
    if (game.player.dir.x === 0 && game.player.dir.y === 0) {
      game.frodoLastStationary = { x: game.player.tx, y: game.player.ty };
    }
    const anchor = game.frodoLastStationary || { x: game.player.tx, y: game.player.ty };
    game.boromir.ai(game.maze, { tx: anchor.x, ty: anchor.y });
    game.boromir.step(game.maze);
    // Track facing so his cone attack (L3) points where he's actually moving.
    if (game.boromir.dir.x !== 0 || game.boromir.dir.y !== 0) {
      game.boromir.facing = { x: game.boromir.dir.x, y: game.boromir.dir.y };
    }
  }
  if (game.smeagol) {
    if (game.mode === 'osgiliath' && game.nazgulPhase === 'warning') {
      // Sméagol seeks nearest bush tile, same as the rangers.
      if (game.smeagol.atCenter()) {
        let bestBush = null, bestDist = Infinity;
        if (game.hideBushTiles) {
          for (const bk of game.hideBushTiles) {
            const [bx, by] = bk.split(',').map(Number);
            const d = Math.abs(game.smeagol.tx - bx) + Math.abs(game.smeagol.ty - by);
            if (d < bestDist) { bestDist = d; bestBush = { x: bx, y: by }; }
          }
        }
        if (bestBush && (game.smeagol.tx !== bestBush.x || game.smeagol.ty !== bestBush.y)) {
          const nxt = bfsNextStep(game.maze, game.smeagol.tx, game.smeagol.ty, bestBush.x, bestBush.y, tileBlockedForEnemy);
          game.smeagol.nextDir = nxt ? { x: nxt.x - game.smeagol.tx, y: nxt.y - game.smeagol.ty } : { x: 0, y: 0 };
        } else {
          game.smeagol.nextDir = { x: 0, y: 0 };
        }
      }
    } else if (game.mode === 'gate') {
      const lvl = LEVELS[game.level - 1];
      if (game.gatePhase === 'outbound') {
        // BFS toward the lookout, but route around the marching column —
        // Sméagol shouldn't shoulder through ranks like they aren't there.
        // Blocks every tile occupied by a lead, either flank (even detached
        // sides — the rank sprite still stands there), or any investigator.
        const goal = lvl.lookoutTile || { x: 4, y: 4 };
        if (game.smeagol.atCenter() &&
            (game.smeagol.tx !== game.smeagol.lastDecisionTile.x ||
             game.smeagol.ty !== game.smeagol.lastDecisionTile.y)) {
          const haradrimTiles = new Set();
          for (const h of game.haradrim) {
            haradrimTiles.add(`${h.tx},${h.ty}`);
            for (const f of h.flankTiles()) haradrimTiles.add(`${f.x},${f.y}`);
          }
          for (const inv of game.haradrimInvestigators) {
            haradrimTiles.add(`${inv.tx},${inv.ty}`);
          }
          const blocker = (x, y) =>
            tileBlockedForEnemy(x, y) || haradrimTiles.has(`${x},${y}`);
          const next = bfsNextStep(
            game.maze, game.smeagol.tx, game.smeagol.ty,
            goal.x, goal.y, blocker,
          );
          if (next) {
            game.smeagol.nextDir = {
              x: next.x - game.smeagol.tx,
              y: next.y - game.smeagol.ty,
            };
          }
        }
      } else if (game.smeagolReturnSubPhase === 'follow') {
        // Sam-style trail-walk: target the next unfollowed Frodo tile, taking
        // the one-step move when adjacent or BFSing the gap when not.
        if (game.smeagol.atCenter()) {
          const trail = game.frodoTrail;
          let acted = false;
          while (game.smeagolTrailIdx < trail.length) {
            const t = trail[game.smeagolTrailIdx];
            if (game.smeagol.tx === t.x && game.smeagol.ty === t.y) {
              game.smeagolTrailIdx++;
              continue;
            }
            const dx = t.x - game.smeagol.tx;
            const dy = t.y - game.smeagol.ty;
            if (Math.abs(dx) + Math.abs(dy) === 1) {
              game.smeagol.nextDir = { x: Math.sign(dx), y: Math.sign(dy) };
            } else {
              const next = bfsNextStep(
                game.maze, game.smeagol.tx, game.smeagol.ty,
                t.x, t.y, tileBlockedForEnemy,
              );
              if (next) {
                game.smeagol.nextDir = {
                  x: next.x - game.smeagol.tx,
                  y: next.y - game.smeagol.ty,
                };
              }
            }
            acted = true;
            break;
          }
          if (!acted) game.smeagol.nextDir = { x: 0, y: 0 };
        }
      } else {
        // 'wait-frodo' or 'wait-timer' — stand still on the lookout.
        game.smeagol.nextDir = { x: 0, y: 0 };
      }
    } else {
      game.smeagol.ai(game.maze);
    }
    game.smeagol.step(game.maze);
    // L7 — Sméagol tanks orcs: any orc touching her tile dies.
    if (game.mode === 'osgiliath' && game.smeagol.immune) {
      for (let i = game.orcs.length - 1; i >= 0; i--) {
        if (collide(game.smeagol, game.orcs[i])) {
          game.orcs.splice(i, 1);
          game.score += 3;
        }
      }
    }
  }
  if (game.sam) {
    const prevSamTx = game.sam.tx, prevSamTy = game.sam.ty;
    game.sam.ai(game.maze, game.player);
    game.sam.step(game.maze);
    if (game.sam.tx !== prevSamTx || game.sam.ty !== prevSamTy) {
      game.samLastMoveMs = performance.now();
    }
  }
  for (const ghost of game.ghosts) {
    ghost.ai(game.maze);
    ghost.step(game.maze);
  }
  // L7 Osgiliath — formation march. Set nextDir on each unit so step() uses it
  // this frame. Must run before the fellowship loop.
  if (game.mode === 'osgiliath' && game.osgFormation) {
    const lvl7 = LEVELS[game.level - 1];
    const fmn = game.osgFormation;
    // Diamond offsets from formation leader (Faramir).
    const OSG_OFFSETS = [{ dx: -1, dy: -1 }, { dx: -1, dy: 1 }, { dx: 1, dy: -1 }, { dx: 1, dy: 1 }];

    // --- Waypoint advance ---
    const wps = fmn.waypoints;
    const leader = fmn.units[0];
    if (leader && fmn.waypointIdx < wps.length) {
      if (leader.tx === wps[fmn.waypointIdx].x && leader.ty === wps[fmn.waypointIdx].y) fmn.waypointIdx++;
    }

    // --- nextDir for each unit ---
    if (game.nazgulPhase === 'warning') {
      // Formation seeks nearest bush tile to hide during the warning window.
      // On soldier-kill passes (even sweepIdx) the last ranger is deliberately
      // left exposed — the Nazgûl will take him specifically.
      const isRangerKillSweep = game.osgSweepsFired % 2 === 0;
      const sacrificedUnit = (isRangerKillSweep && fmn.units.length > 1)
        ? fmn.units[fmn.units.length - 1]
        : null;
      for (const u of fmn.units) {
        if (u === sacrificedUnit) {
          // Panics — wanders randomly rather than hiding, sealed by fate.
          if (u.atCenter()) {
            const openDirs = DIR_LIST.filter(d => {
              const nx = u.tx + d.x, ny = u.ty + d.y;
              return nx >= 0 && ny >= 0 && nx < COLS && ny < ROWS && game.maze[ny][nx] === 0;
            });
            u.nextDir = openDirs.length > 0
              ? openDirs[Math.floor(Math.random() * openDirs.length)]
              : { x: 0, y: 0 };
          }
          continue;
        }
        let bestBush = null, bestDist = Infinity;
        if (game.hideBushTiles) {
          for (const bk of game.hideBushTiles) {
            const [bx, by] = bk.split(',').map(Number);
            const d = Math.abs(u.tx - bx) + Math.abs(u.ty - by);
            if (d < bestDist) { bestDist = d; bestBush = { x: bx, y: by }; }
          }
        }
        if (bestBush && (u.tx !== bestBush.x || u.ty !== bestBush.y)) {
          const nxt = bfsNextStep(game.maze, u.tx, u.ty, bestBush.x, bestBush.y, tileBlockedForEnemy);
          u.nextDir = nxt ? { x: nxt.x - u.tx, y: nxt.y - u.ty } : { x: 0, y: 0 };
        } else {
          u.nextDir = { x: 0, y: 0 }; // already in bush or no bush found
        }
      }
    } else if (game.nazgulPhase === 'sweep') {
      for (const u of fmn.units) u.nextDir = { x: 0, y: 0 };
    } else if (leader && wps.length > 0) {
      const wpIdx = Math.min(fmn.waypointIdx, wps.length - 1);
      const wp = wps[wpIdx];
      // Leader BFS toward waypoint. When rubble blocks a waypoint, scan forward
      // for the next reachable one; if all forward waypoints are cut off,
      // backtrack to the most recently reachable one instead.
      if (leader.tx !== wp.x || leader.ty !== wp.y) {
        let nxt = bfsNextStep(game.maze, leader.tx, leader.ty, wp.x, wp.y, tileBlockedForEnemy);
        if (!nxt) {
          // Current waypoint unreachable — search forward then backward.
          let found = false;
          for (let scan = fmn.waypointIdx + 1; scan < wps.length && !found; scan++) {
            nxt = bfsNextStep(game.maze, leader.tx, leader.ty, wps[scan].x, wps[scan].y, tileBlockedForEnemy);
            if (nxt) { fmn.waypointIdx = scan; found = true; }
          }
          if (!found) {
            for (let scan = fmn.waypointIdx - 1; scan >= 0 && !found; scan--) {
              nxt = bfsNextStep(game.maze, leader.tx, leader.ty, wps[scan].x, wps[scan].y, tileBlockedForEnemy);
              if (nxt) { fmn.waypointIdx = scan; found = true; }
            }
          }
        }
        leader.nextDir = nxt ? { x: nxt.x - leader.tx, y: nxt.y - leader.ty } : { x: 0, y: 0 };
      } else {
        leader.nextDir = { x: 0, y: 0 };
      }
      // Rangers wander around leader. Front-tagged rangers roam ahead of leader;
      // others cluster at or slightly behind. Hard 5-tile leash: if a ranger
      // ever exceeds 5 Manhattan tiles from Faramir, drop the wander target
      // and BFS straight back to his tile.
      const wanderR = 5;
      const LEASH = 5;
      for (let i = 1; i < fmn.units.length; i++) {
        const u = fmn.units[i];
        const distToLeader = Math.abs(u.tx - leader.tx) + Math.abs(u.ty - leader.ty);
        if (distToLeader > LEASH) {
          const nxt = bfsNextStep(game.maze, u.tx, u.ty, leader.tx, leader.ty, tileBlockedForEnemy);
          u.nextDir = nxt ? { x: nxt.x - u.tx, y: nxt.y - u.ty } : { x: 0, y: 0 };
          u.wanderTarget = null;
          continue;
        }
        if (!u.wanderTarget || (u.tx === u.wanderTarget.x && u.ty === u.wanderTarget.y) || distToLeader > wanderR) {
          const candidates = [];
          for (let dy = -wanderR; dy <= wanderR; dy++) {
            for (let dx = -wanderR; dx <= wanderR; dx++) {
              // Front rangers: only tiles strictly ahead of leader (dx >= 1).
              // Rear rangers: behind or beside leader (dx <= 0).
              if (u.wanderFront && dx < 1) continue;
              if (!u.wanderFront && dx > 0) continue;
              if (Math.abs(dx) + Math.abs(dy) > LEASH) continue;
              const nx = leader.tx + dx, ny = leader.ty + dy;
              if (nx >= 0 && ny >= 0 && nx < COLS && ny < ROWS && game.maze[ny][nx] === 0) {
                candidates.push({ x: nx, y: ny });
              }
            }
          }
          u.wanderTarget = candidates.length > 0
            ? candidates[Math.floor(Math.random() * candidates.length)]
            : { x: leader.tx, y: leader.ty };
        }
        if (u.tx !== u.wanderTarget.x || u.ty !== u.wanderTarget.y) {
          const nxt = bfsNextStep(game.maze, u.tx, u.ty, u.wanderTarget.x, u.wanderTarget.y, tileBlockedForEnemy);
          u.nextDir = nxt ? { x: nxt.x - u.tx, y: nxt.y - u.ty } : { x: 0, y: 0 };
        } else {
          u.nextDir = { x: 0, y: 0 };
        }
      }
    }

    // --- Orc target assignment (Manhattan nearest, within 20 tiles) ---
    // Newly spawned orcs random-walk for 3 s before locking on.
    const osgTargets = [...fmn.units, ...(game.smeagol ? [game.smeagol] : []), game.player].filter(Boolean);
    const now2 = performance.now();
    for (const orc of game.orcs) {
      if (!orc.spawnMs) orc.spawnMs = now2;
      if (now2 - orc.spawnMs < 3000) { orc.osgTarget = null; continue; }
      let best = null, bestD = Infinity;
      for (const t of osgTargets) {
        const d = Math.abs(orc.tx - t.tx) + Math.abs(orc.ty - t.ty);
        if (d < bestD) { bestD = d; best = t; }
      }
      orc.osgTarget = bestD <= 20 ? best : null;
    }
  }

  // Fellowship — chaos-spike allies. Per-role AI ticks below; abilities
  // (Gandalf aura, Boromir cone, direct contact) resolve after movement.
  for (const f of game.fellowship) {
    f.ai(game.maze);
    f.step(game.maze);
  }
  if (game.fellowship.length > 0 && game.orcs.length > 0) {
    for (const f of game.fellowship) {
      for (let i = game.orcs.length - 1; i >= 0; i--) {
        const orc = game.orcs[i];
        let kill = false;
        if (collide(f, orc)) kill = true;
        else if (f.who === 'gandalf' &&
                 Math.max(Math.abs(orc.tx - f.tx), Math.abs(orc.ty - f.ty)) <= 1) {
          // Gandalf light aura — full 3×3 around him.
          kill = true;
        } else if (f.who === 'aragorn') {
          // Aragorn Andúril sweep — plus-shape (4 cardinal neighbours only).
          const dx = orc.tx - f.tx, dy = orc.ty - f.ty;
          if ((Math.abs(dx) === 1 && dy === 0) || (Math.abs(dy) === 1 && dx === 0)) {
            kill = true;
          }
        } else if (f.who === 'boromir') {
          const cone = boromirConeTiles(f.tx, f.ty, f.facing.x, f.facing.y);
          for (const c of cone) {
            if (orc.tx === c.x && orc.ty === c.y) { kill = true; break; }
          }
        }
        if (kill) {
          game.orcs.splice(i, 1);
          game.score += 5;
        }
      }
    }
  }

  // Arrows — step each, then resolve hits. Friendly (Legolas) arrows pierce
  // any orc overlapped; hostile (Lurtz) arrows pass through orcs entirely and
  // kill the player on overlap, dying when they reach Boromir.
  for (const a of game.arrows) {
    a.step(game.maze);
    if (!a.alive) continue;
    if (a.hostile) {
      if (game.player &&
          Math.abs(a.x - game.player.x) < TILE * 0.5 &&
          Math.abs(a.y - game.player.y) < TILE * 0.5) {
        return loseLife();
      }
      if (game.boromir &&
          Math.abs(a.x - game.boromir.x) < TILE * 0.5 &&
          Math.abs(a.y - game.boromir.y) < TILE * 0.5) {
        a.alive = false;
      }
    } else {
      for (let i = game.orcs.length - 1; i >= 0; i--) {
        const orc = game.orcs[i];
        if (Math.abs(a.x - orc.x) < TILE * 0.5 && Math.abs(a.y - orc.y) < TILE * 0.5) {
          game.orcs.splice(i, 1);
          game.score += 5;
        }
      }
    }
  }
  game.arrows = game.arrows.filter(a => a.alive);

  const ringActive = performance.now() < game.ringActiveUntil;

  // Cave troll(s) — boss troll BFS-chases Frodo; endgame trolls always
  // wander. Frodo's touch = death unless ring-veiled (or mithril save). Each
  // fellow whittles a troll's HP on a per-fellow cooldown. Collision uses a
  // wider radius to match the 2.4× sprite. We collect every active troll
  // into one list so the per-troll logic stays uniform.
  const allTrolls = [];
  if (game.troll) allTrolls.push({ troll: game.troll, isBoss: true });
  for (const et of game.endTrolls) allTrolls.push({ troll: et, isBoss: false });
  if (allTrolls.length > 0) {
    const trollR = TILE * 1.0;
    for (const entry of allTrolls) {
      const tr = entry.troll;
      tr.ai(game.maze, game.player, ringActive);
      tr.step(game.maze);
      const hits = (other) => Math.abs(other.x - tr.x) < trollR &&
                               Math.abs(other.y - tr.y) < trollR;
      if (!ringActive && hits(game.player)) return loseLife();
      for (const f of game.fellowship) {
        if (!hits(f)) continue;
        const now = performance.now();
        if (now < (f.nextTrollHitAtMs || 0)) continue;
        tr.hp--;
        tr.hitFlash = 4;
        f.nextTrollHitAtMs = now + 350; // each fellow ~3 hits/sec while overlapping
        if (tr.hp <= 0) {
          if (entry.isBoss) {
            game.troll = null;
            game.score += 200;
            game.shake = 12;
            triggerBubble('gimli', 'Khazâd ai-mênu!');
            // Boss troll's death tightens the goblin spawn cadence.
            const lvl = LEVELS[game.level - 1];
            if (lvl && lvl.postTrollSpawnIntervalMs) {
              game.enemySpawnIntervalOverrideMs = lvl.postTrollSpawnIntervalMs;
            }
          } else {
            game.endTrolls = game.endTrolls.filter(t => t !== tr);
            game.score += 150;
            game.shake = Math.max(game.shake, 8);
          }
          break;
        }
      }
    }
  }

  // Drums in the deep — once a drum's telegraph window ends, the tile is
  // briefly lethal: kills goblins on it, and kills Frodo unless ring-veiled.
  if (game.drums.length > 0) {
    const t = game.surviveElapsedMs;
    for (const drum of game.drums) {
      if (t < drum.telegraphUntilMs || t >= drum.killUntilMs) continue;
      for (let i = game.orcs.length - 1; i >= 0; i--) {
        if (game.orcs[i].tx === drum.tx && game.orcs[i].ty === drum.ty) {
          game.orcs.splice(i, 1);
        }
      }
      if (!ringActive && game.player.tx === drum.tx && game.player.ty === drum.ty) {
        return loseLife();
      }
    }
  }

  for (const orc of game.orcs) {
    if (ringActive) continue;
    if (collide(game.player, orc)) return loseLife();
  }
  // L5 — touch any tile in a marching rank (lead + 2 flanks) and Frodo dies.
  for (const h of game.haradrim) {
    if (ringActive) continue;
    if (collide(game.player, h)) return loseLife();
    const p = h.perpendicular();
    if (h.detachedSide !== 'right') {
      const fx = h.x + p.x * TILE, fy = h.y + p.y * TILE;
      if (Math.abs(game.player.x - fx) < TILE * 0.5 &&
          Math.abs(game.player.y - fy) < TILE * 0.5) return loseLife();
    }
    if (h.detachedSide !== 'left') {
      const fx = h.x - p.x * TILE, fy = h.y - p.y * TILE;
      if (Math.abs(game.player.x - fx) < TILE * 0.5 &&
          Math.abs(game.player.y - fy) < TILE * 0.5) return loseLife();
    }
  }
  // L5 investigators — Gollum-class BFS chasers spawned from a pebble alert.
  // State machine:
  //   'pursuing'  BFS toward Frodo. Transitions to 'searching' on contact-
  //               range, or to 'returning' after pursueUntil expires.
  //   'searching' Stands still. Sight + contact both kill. Timer expires
  //               into 'returning'.
  //   'returning' BFS toward the nearest path tile. Once standing on one,
  //               transitions to 'marching'.
  //   'marching'  Follows the path centerline like a regular Haradrim,
  //               just by himself. Despawns at the gate row (ty <= 3).
  // The detached rank stays at 2 figures from now on — the investigator
  // never rejoins the formation.
  if (game.haradrimInvestigators.length > 0) {
    const lvl = LEVELS[game.level - 1];
    const sight = lvl.investigatorSightTiles || 2;
    for (const inv of game.haradrimInvestigators) {
      if (inv.state === 'pursuing') {
        inv.ai(game.maze, game.player);
        inv.step(game.maze);
        const d = Math.abs(inv.tx - game.player.tx) + Math.abs(inv.ty - game.player.ty);
        if (d <= 1) {
          inv.state = 'searching';
          inv.searchUntil = performance.now() + (lvl.investigatorSearchMs || 3000);
          inv.nextDir = { x: 0, y: 0 };
        } else if (performance.now() >= inv.pursueUntil) {
          // Lost the trail — give up wherever he is, then start walking back.
          inv.state = 'returning';
          inv.nextDir = { x: 0, y: 0 };
          // BFS decision cache is keyed on (tile, target); clear it so the
          // next ai() tick actually re-plans toward the path instead of
          // skipping due to "same tile as last decision."
          inv.lastDecisionTile = { x: -1, y: -1 };
          game.bubble = {
            text: 'Ah, nothing.',
            source: inv,
            untilMs: performance.now() + 2200,
          };
        }
      } else if (inv.state === 'searching') {
        // Stand still while looking around — sight check below handles spotting.
        // When the search timer expires, give up out loud and walk back to the
        // path. Without this, an investigator that closed to contact range
        // would freeze in the hills forever.
        inv.nextDir = { x: 0, y: 0 };
        inv.step(game.maze);
        if (performance.now() >= inv.searchUntil) {
          inv.state = 'returning';
          inv.lastDecisionTile = { x: -1, y: -1 };
          game.bubble = {
            text: 'Ah, nothing.',
            source: inv,
            untilMs: performance.now() + 2200,
          };
        }
      } else if (inv.state === 'returning') {
        // Already standing on the path? Switch straight to marching.
        if (BLACK_GATE_NEXT_ON_PATH.has(`${inv.tx},${inv.ty}`)) {
          inv.state = 'marching';
        } else {
          // BFS toward the nearest path tile we can reach.
          let nearest = null, bestDist = Infinity;
          for (const t of BLACK_GATE_PATH_TILES) {
            const d = Math.abs(t.x - inv.tx) + Math.abs(t.y - inv.ty);
            if (d < bestDist) { nearest = t; bestDist = d; }
          }
          if (nearest) {
            inv.ai(game.maze, { tx: nearest.x, ty: nearest.y });
            inv.step(game.maze);
          }
        }
      } else if (inv.state === 'marching') {
        // Path centerline follow, same lookup the ranks use. By himself.
        if (inv.atCenter()) {
          const next = BLACK_GATE_NEXT_ON_PATH.get(`${inv.tx},${inv.ty}`);
          if (next) {
            inv.nextDir = { x: next.x - inv.tx, y: next.y - inv.ty };
          } else {
            inv.nextDir = { x: 0, y: 0 };
          }
        }
        inv.step(game.maze);
      }
    }
    // Sight check — only while actively searching (he's looking around then).
    // Direct contact always kills regardless of state.
    if (!ringActive) {
      const hidden = frodoIsHidden();
      for (const inv of game.haradrimInvestigators) {
        if (collide(game.player, inv)) return loseLife();
        if (inv.state !== 'searching') continue;
        if (hidden) continue;
        const d = Math.max(Math.abs(inv.tx - game.player.tx),
                           Math.abs(inv.ty - game.player.ty));
        if (d <= sight) return loseLife();
      }
    }
  }
  // L8 Cirith Ungol — Gollum is a guide, not a threat. He stands on the stair
  // and Frodo may share his tile while squeezing past.
  // L9 Shelob's Lair — Gollum contact triggers the wrestle-mash beat (not
  // implemented yet); for the v2 scaffold he's a stationary background
  // entity Frodo may walk past freely so the new map is fully explorable.
  if (game.gollum && game.mode !== 'cirith' && game.mode !== 'shelob' &&
      collide(game.player, game.gollum)) return loseLife();
  if (game.boromir && !game.boromirStopped && !ringActive) {
    if (collide(game.player, game.boromir)) return loseLife();
    // Cone attack — same shape as L1/L2 fellowship Boromir, but here it kills
    // Frodo if he stands on a cone tile. Facing tracked off his movement dir.
    if (game.boromir.facing) {
      const cone = boromirConeTiles(
        game.boromir.tx, game.boromir.ty,
        game.boromir.facing.x, game.boromir.facing.y,
      );
      for (const c of cone) {
        if (game.player.tx === c.x && game.player.ty === c.y) return loseLife();
      }
    }
  }
  // L3 Sam phase: Boromir and Lurtz are locked in melee on the combat row.
  // Stationary, but lethal to touch — Sam can't shoulder past them, only the
  // arrow-dodge lane between them is crossable.
  if (game.mode === 'chase' && game.chasePhase === 2) {
    if (game.boromir && collide(game.player, game.boromir)) return loseLife();
    if (game.fightingLurtz && collide(game.player, game.fightingLurtz)) return loseLife();
  }
  // Marsh: only the hostile-mode Sméagol kills on touch.
  if (game.smeagol && game.gollumMode === 'gollum' && collide(game.player, game.smeagol)) return loseLife();
  // Marsh-wights — lethal on touch, but the Ring of Power veils Frodo from
  // them while active (spirits feel the Ring's pull, not Frodo himself).
  for (const ghost of game.ghosts) {
    if (ringActive) continue;
    if (collide(game.player, ghost)) return loseLife();
  }

  // Chase mode (L3 Amon Hen):
  //  - water tile = death (always).
  //  - Phase 1 (Frodo): any boat reached = trigger Sam phase.
  //  - Phase 2 (Sam):   reaching Frodo's boat pair = level clear. Other boats
  //                     are walkable but don't win — Sam stands awkwardly on
  //                     a different boat and must navigate back.
  if (game.mode === 'chase') {
    if (game.chasmTiles && game.chasmTiles.has(`${px},${py}`)) return loseLife();
    if (game.boatTiles && game.boatTiles.has(`${px},${py}`)) {
      // Boats are inert until Frodo has gathered enough lembas — he can stand
      // on one early but can't depart without supplies for the journey.
      const lvl = LEVELS[game.level - 1];
      const gate = (lvl && lvl.boatUnlockLembasCount) || 0;
      const unlocked = game.lembasCollected >= gate;
      if (game.chasePhase === 1 && unlocked) return enterSamPhase();
      if (game.chasePhase === 2 && game.samWinTiles && game.samWinTiles.has(`${px},${py}`)) {
        return onLevelCleared();
      }
    }
  }

  // Marsh mode: per-tile hazard checks + ring-pulse + goal-tile win.
  // (Linger-trance + Sam leash live in update() because they need dt.)
  if (game.mode === 'marsh') {
    const k = `${px},${py}`;
    if (game.chasmTiles && game.chasmTiles.has(k)) return loseLife();
    if (game.sinkingATiles && game.sinkingATiles.has(k) && !sinkingAUp(game.marshElapsedMs)) return loseLife();
    if (game.sinkingBTiles && game.sinkingBTiles.has(k) && !sinkingBUp(game.marshElapsedMs)) return loseLife();
    if (game.flameTiles && game.flameTiles.has(k) && flameLitAt(k, game.marshElapsedMs)) return loseLife();
    if (ringPulseActive(game.marshElapsedMs) && game.corpseFaceTiles) {
      const radius = LEVELS[game.level - 1].ringPulseRadius || 2;
      for (const ck of game.corpseFaceTiles) {
        const [cx, cy] = ck.split(',').map(Number);
        if (Math.max(Math.abs(cx - px), Math.abs(cy - py)) <= radius) return loseLife();
      }
    }
    if (game.goalTiles && game.goalTiles.has(k)) return onLevelCleared();
  }

  // L6 forest: tick all the ambush entities + resolve collisions.
  if (game.mode === 'forest') {
    const lvl = LEVELS[game.level - 1];
    const now = performance.now();
    const frodoTile = `${px},${py}`;

    // Compute which bush tiles Frodo / Sam are currently *hiding* in (on
    // a bush AND dwelled forestHideDelayMs). Those tiles become Haradrim
    // no-go and the player sprite tints green.
    game.hiddenBushTiles = new Set();
    if (frodoIsForestHidden()) {
      game.hiddenBushTiles.add(`${game.player.tx},${game.player.ty}`);
    }
    if (samIsForestHidden()) {
      game.hiddenBushTiles.add(`${game.sam.tx},${game.sam.ty}`);
    }

    // Wild Haradrim AI + step. Chase arms purely on Chebyshev proximity —
    // ≤sightTiles away AND Frodo not in a bush at all AND Ring inactive.
    // The Haradrim also AVOID any hiding-bush tile in both random walk and
    // BFS — see WildHaradrim.ai for the filter.
    const sight = lvl.wildHaradrimSightTiles || 4;
    const frodoInBush = (game.forestBushTiles && game.forestBushTiles.has(frodoTile));
    const sees = (fromX, fromY) => {
      if (ringActive) return false;
      if (frodoInBush) return false;
      const dCheb = Math.max(Math.abs(fromX - px), Math.abs(fromY - py));
      return dCheb <= sight;
    };
    for (const wh of game.wildHaradrim) {
      if (!wh.alive) continue;
      wh.ai(game.maze, px, py, sees(wh.tx, wh.ty), lvl, now);
      wh.step(game.maze);
    }

    // Oliphaunt step. Each one walks straight; trample logic lives in their
    // step(). Squash any wild Haradrim caught under the 3×3 footprint.
    for (const oli of game.oliphaunts) {
      if (!oli.alive) continue;
      oli.step(game.maze);
      if (!oli.alive) continue;
      const fp = oli.footprint();
      const fpKeys = new Set(fp.map(t => `${t.x},${t.y}`));
      for (const wh of game.wildHaradrim) {
        if (!wh.alive) continue;
        if (fpKeys.has(`${wh.tx},${wh.ty}`)) {
          wh.alive = false;
          game.wildHaradrimRespawnDebt += 1;
        }
      }
      // Frodo / Sam contact with footprint = death.
      if (fpKeys.has(frodoTile)) return loseLife();
      if (game.sam && fpKeys.has(`${game.sam.tx},${game.sam.ty}`)) return loseLife();
    }
    game.wildHaradrim = game.wildHaradrim.filter(wh => wh.alive);

    // Arrow lane resolution. While the arrow is in flight, the ENTIRE lane
    // (src+1 .. src+len) is lethal — not just where the visible tip is.
    // The arrow IS the lane for the flight window. This catches Haradrim
    // who walk into a tile after the tip has already passed it. Only maze
    // walls (trees, rocks, borders) stop the arrow; bushes are pierced.
    for (const ar of game.forestArrows) {
      if (now < ar.flightStart) continue;
      for (let r = 1; r <= ar.len; r++) {
        const tx = ar.srcX + ar.dirX * r;
        const ty = ar.srcY + ar.dirY * r;
        if (tx < 0 || ty < 0 || tx >= COLS || ty >= ROWS) break;
        if (game.maze[ty][tx] === 1) break;
        // Frodo / Sam hits.
        if (!ar.hitFrodo && tx === px && ty === py) {
          ar.hitFrodo = true;
          return loseLife();
        }
        if (!ar.hitSam && game.sam && tx === game.sam.tx && ty === game.sam.ty) {
          ar.hitSam = true;
          return loseLife();
        }
        // Wild Haradrim hits — die instantly. Death queues exactly ONE
        // side-edge replacement so the steady-state count stays constant.
        for (let i = 0; i < game.wildHaradrim.length; i++) {
          const wh = game.wildHaradrim[i];
          if (!wh.alive) continue;
          if (wh.tx === tx && wh.ty === ty && !ar.haradrimHit.has(wh)) {
            wh.alive = false;
            ar.haradrimHit.add(wh);
            game.wildHaradrimRespawnDebt += 1;
          }
        }
        // Oliphaunt hits — 3 HP each. Use tile-in-footprint test.
        for (const oli of game.oliphaunts) {
          if (!oli.alive) continue;
          if (ar.oliphauntHit.has(oli)) continue;
          const fp = oli.footprint();
          if (fp.some(t => t.x === tx && t.y === ty)) {
            oli.hp -= 1;
            ar.oliphauntHit.add(oli);
            if (oli.hp <= 0) {
              oli.alive = false;
              game.oliphauntCorpses.push({
                tx: oli.tx, ty: oli.ty,
                expiresAt: now + 2000,
              });
              // Charging Oliphaunts crack open and spew Haradrim on death.
              if (oli.charging) {
                spawnHaradrimBurst(
                  lvl, oli.tx, oli.ty,
                  lvl.chargeOliphauntDeathHaradrim || 5,
                );
              }
            }
          }
        }
      }
    }
    game.wildHaradrim = game.wildHaradrim.filter(wh => wh.alive);

    // Direct contact death — Frodo / Sam touching a wild Haradrim. Ring veil
    // makes the Haradrim ignore Frodo entirely (sight + contact both pass
    // through). Sam is never veiled — he still dies on Haradrim contact.
    for (const wh of game.wildHaradrim) {
      if (!ringActive && collide(game.player, wh)) return loseLife();
      if (game.sam && collide(game.sam, wh)) return loseLife();
    }

    // Win — Frodo reaches Faramir's marker at the top of the ridge. The
    // marker tile triggers the cinematic: kill any Haradrim caught above
    // the V, freeze gameplay, walk Faramir down from the top, deliver his
    // line, and finish the level. The cinematic itself calls onLevelCleared
    // once Faramir's done speaking, so we don't fall through here.
    if (!game.faramirCinematic && game.goalTiles && game.goalTiles.has(frodoTile)) {
      startFaramirCinematic();
    }
  }

  // L7 Osgiliath — full mechanics: formation escort, orc tide, Nazgûl sweeps,
  // rubble collapses, sewer goal.
  // L8 Cirith Ungol — pure precision climb. Void = death, tunnel = win,
  // crumble tiles arm a 0.9 s timer when stepped on and collapse to void at
  // expiry. Lembas pickups award score on entry.
  if (game.mode === 'cirith') {
    const lvl = LEVELS[game.level - 1];
    const now = performance.now();
    const key = `${px},${py}`;

    // Lembas grab.
    if (game.cirithLembas && game.cirithLembas.has(key)) {
      const val = game.cirithLembas.get(key);
      game.score += val;
      game.cirithLembas.delete(key);
      game.cirithLembasGrabbed = (game.cirithLembasGrabbed || 0) + 1;
      game.bubble = { text: `+${val} lembas`, source: game.player, untilMs: now + 1200 };
    }

    // Crumble timer arm — Frodo or Sam stepping onto a crumble tile starts the
    // collapse countdown (Gollum is weightless, per the L8 design). Tile only
    // arms once; subsequent entries don't reset.
    const armCrumble = (k) => {
      if (!game.cirithCrumbleTiles || !game.cirithCrumbleTiles.has(k)) return;
      if (game.cirithCrumbleState.has(k)) return;
      game.cirithCrumbleState.set(k, { steppedMs: now, collapsed: false });
    };
    armCrumble(key);
    if (game.sam) armCrumble(`${game.sam.tx},${game.sam.ty}`);

    // Crumble collapse — any tile whose timer has elapsed becomes void. We
    // convert the maze tile to a wall (m=1) and add it to chasmTiles so the
    // death check below catches anyone standing on it.
    const timer = (lvl && lvl.crumbleTimerMs) || 900;
    for (const [k, state] of game.cirithCrumbleState) {
      if (state.collapsed) continue;
      if (now - state.steppedMs >= timer) {
        state.collapsed = true;
        const [cx, cy] = k.split(',').map(Number);
        game.chasmTiles.add(k);
        // Don't flip m to 1 — chasm semantics already kill on entry, and
        // leaving m=0 lets in-flight entities finish their substep cleanly
        // instead of stuttering against a freshly-spawned wall.
      }
    }

    // Void = fall. Frodo stepping onto any chasm tile (original void or
    // newly-collapsed crumble) loses a life.
    if (game.chasmTiles && game.chasmTiles.has(key)) return loseLife();

    // Sam falling = level lost (same as Frodo dying, per L8 design). The
    // SAM! rescue beat for crumble-drops lands in the next mechanic pass.
    if (game.sam && game.chasmTiles &&
        game.chasmTiles.has(`${game.sam.tx},${game.sam.ty}`)) {
      return loseLife();
    }

    // Tunnel mouth = win.
    if (game.goalTiles && game.goalTiles.has(key)) return onLevelCleared();
  }

  // L10 The Tower — Sam's ascent. Lembas + Ring pickups, void/parapet death,
  // Frodo's cell = win. The faction marchers/duels/hunters, hazard cadences,
  // the Ring's invisibility effect on enemies, and the descent are later passes.
  if (game.mode === 'tower') {
    const now = performance.now();
    const key = `${px},${py}`;

    // Lembas — bonus points (the level's scattered "dots").
    if (game.towerLembas && game.towerLembas.has(key)) {
      const val = game.towerLembas.get(key);
      game.score += val;
      game.towerLembas.delete(key);
      game.towerLembasGrabbed = (game.towerLembasGrabbed || 0) + 1;
      game.bubble = { text: `+${val} lembas`, source: game.player, untilMs: now + 1200 };
    }

    // Ring power-up — grab for ~5 s of invisibility. For now this arms the timer
    // + telegraph; the hunter-aggro-drop and wraith-vision render land with the
    // faction pass (there are no enemies to lose track of Sam yet).
    if (game.towerRings && game.towerRings.has(key)) {
      const lvl = LEVELS[game.level - 1];
      game.towerRings.delete(key);
      game.towerInvisibleUntil = now + ((lvl && lvl.ringInvisibilityMs) || 5000);
      game.bubble = { text: 'The Ring — invisible!', source: game.player, untilMs: now + 1500 };
    }

    // Void / parapet drop = fall (chasm semantics, reused from L8).
    if (game.chasmTiles && game.chasmTiles.has(key)) return loseLife();

    // Marcher contact = death — a marching OR dueling enemy is lethal to the
    // touch (duels are cover you route AROUND, never through). Wearing the Ring
    // (invisible) lets Sam slip through untouched.
    if (now >= (game.towerInvisibleUntil || 0) && game.towerMarchers) {
      for (const m of game.towerMarchers) {
        if (m.state === 'dying' || m.state === 'gone') continue;
        if (Math.abs(m.px - game.player.x) < TILE * 0.7 &&
            Math.abs(m.py - game.player.y) < TILE * 0.7) return loseLife();
      }
    }

    // Frodo's cell (C) at the summit = win (ascent goal).
    if (game.goalTiles && game.goalTiles.has(key)) return onLevelCleared();
  }

  if (game.mode === 'shelob') {
    // L9 — goal check first so the win lands before any other tile effects.
    const key = `${px},${py}`;
    if (game.goalTiles && game.goalTiles.has(key)) return onLevelCleared();

    const now = performance.now();

    // Torch pickup — picking up a second torch resets the burn timer at +2 (does NOT stack to +4).
    if (game.shelobTorchPickupTiles && game.shelobTorchPickupTiles.has(key)) {
      game.shelobTorchPickupTiles.delete(key);
      game.shelobTorchUntil = now + 10000;
    }

    // Phial pickup — arms the SPACE invoke (no immediate effect; player chooses when to spend it).
    if (game.shelobPhialTile && game.shelobPhialTile.x === px && game.shelobPhialTile.y === py &&
        !game.shelobPhialCollected) {
      game.shelobPhialCollected = true;
      game.shelobPhialTile = null;
    }

    // Egg sac — bursts the instant Frodo steps onto it, spraying lembas onto
    // every walkable tile around it (the tile he's standing on included, so
    // there's always at least one to grab). A skitter sells the pop (no screen
    // shake, per user note).
    if (game.shelobEggSacTiles && game.shelobEggSacTiles.has(key)) {
      game.shelobEggSacTiles.delete(key);
      l9PlaySkitter(300);
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = px + dx, ny = py + dy;
          if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
          if (game.maze[ny][nx] !== 0) continue;
          const nk = `${nx},${ny}`;
          if (game.goalTiles && game.goalTiles.has(nk)) continue;
          if (game.shelobLembas.has(nk)) continue;
          game.shelobLembas.set(nk, 150);
        }
      }
    }

    // Lembas grab (dropped by burst egg sacs).
    if (game.shelobLembas && game.shelobLembas.has(key)) {
      const val = game.shelobLembas.get(key);
      game.score += val;
      game.shelobLembas.delete(key);
      game.bubble = { text: `+${val} lembas`, source: game.player, untilMs: now + 1000 };
    }

    // Web lock book-keeping. Two ways to become STUCK:
    //   (1) 1.0 s standing still on a single web tile.
    //   (2) 4 consecutive web tiles entered in a row (each web reduces speed
    //       by 25 percentage points → 4th web is 0 % → forced STUCK).
    // Struggle-mash escape is the same in both cases; on escape, the
    // consecutive count resets so the player gets a clean break before the
    // next 4-web stretch threatens him. (Spider summon on stuck wires in
    // alongside the spider-rappel system per L9.md TODO §2.4 + §2.6.)
    const onWeb = game.shelobWebTiles && game.shelobWebTiles.has(key);
    if (game.shelobStuck) {
      // Stuck — no tile change can happen (speed is 0 during STUCK). The
      // struggle-mash counter is decremented from the keydown handler.
    } else if (onWeb) {
      const freshTile = !game.shelobWebTile ||
        game.shelobWebTile.x !== px || game.shelobWebTile.y !== py;
      if (freshTile) {
        game.shelobWebTile = { x: px, y: py };
        game.shelobWebStandSinceMs = now;
        game.shelobConsecutiveWebs = (game.shelobConsecutiveWebs || 0) + 1;
        if (game.shelobConsecutiveWebs >= 4) {
          game.shelobStuck = true;
          game.shelobStuckCount = 5;
        }
      } else if (now - game.shelobWebStandSinceMs >= 1000) {
        game.shelobStuck = true;
        game.shelobStuckCount = 5;
      }
    } else {
      game.shelobWebTile = null;
      game.shelobWebStandSinceMs = 0;
      game.shelobConsecutiveWebs = 0;
    }

    // ----- Gollum (episodic ambush) state machine -----
    // Zone bbox check + per-zone latch. Only one Gollum encounter at a time;
    // re-entering a zone that's already "done" does nothing.
    const inZoneA =
      px >= 8 && px <= 14 && py >= 7 && py <= 11 &&
      !game.shelobGollumAFired && game.shelobGollumState === 'idle';
    const inZoneB =
      px >= 50 && px <= 55 && py >= 13 && py <= 17 &&
      !game.shelobGollumBFired && game.shelobGollumState === 'idle';

    if (inZoneA || inZoneB) {
      const zone = inZoneA ? 'A' : 'B';
      const marker = zone === 'A' ? game.shelobGollumZoneA : game.shelobGollumZoneB;
      if (marker) {
        if (zone === 'A') game.shelobGollumAFired = true;
        else              game.shelobGollumBFired = true;
        game.shelobGollumState = 'telegraph';
        game.shelobGollumZone = zone;
        game.shelobGollumTelegraphStart = now;
        game.shelobGollumTelegraphUntil = now + 1500;
        l9PlaySkitter(750);
      }
    }

    // Telegraph → spawn.
    if (game.shelobGollumState === 'telegraph' && now >= game.shelobGollumTelegraphUntil) {
      const marker = game.shelobGollumZone === 'A'
        ? game.shelobGollumZoneA : game.shelobGollumZoneB;
      const g = new Gollum(marker.x, marker.y, SPEED_FRODO * 0.25, SPRITES.gollum);
      g.ai = function (maze) {
        if (!this.atCenter()) return;
        if (this.tx === this.lastDecisionTile.x && this.ty === this.lastDecisionTile.y) return;
        if (game.shelobWrestle) { this.nextDir = { x: 0, y: 0 }; return; }
        if (game.shelobGollumState === 'fleeing') {
          // Flee — greedy step away from Frodo. Pick the open neighbor that
          // maximises Manhattan distance from Frodo; tiebreak by avoiding
          // doubling back on lastDecisionTile.
          let bestDir = { x: 0, y: 0 }, bestD = -Infinity;
          for (const d of DIR_LIST) {
            const nx = this.tx + d.x, ny = this.ty + d.y;
            if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
            if (maze[ny][nx] !== 0) continue;
            const dist = Math.abs(nx - game.player.tx) + Math.abs(ny - game.player.ty);
            if (dist > bestD) { bestD = dist; bestDir = d; }
          }
          this.nextDir = bestDir;
          return;
        }
        // chasing — straight BFS toward Frodo.
        const next = bfsNextStep(maze, this.tx, this.ty,
          game.player.tx, game.player.ty);
        if (next) this.nextDir = { x: next.x - this.tx, y: next.y - this.ty };
      };
      game.gollum = g;
      game.shelobGollumState = 'chasing';
      game.shelobGollumChaseStart = now;
      game.shelobGollumNextMutterAt = now + 1200;
      l9PlayHiss(500);
    }

    // 10-second chase clock — gives up if Frodo evades.
    if (game.shelobGollumState === 'chasing' &&
        now - game.shelobGollumChaseStart >= 10000) {
      game.shelobGollumState = 'done';
      game.gollum = null;
    }

    // Wrestle on contact during chase.
    if (game.shelobGollumState === 'chasing' && game.gollum &&
        collide(game.player, game.gollum)) {
      game.shelobWrestle = true;
      game.shelobWrestleCount = 4;
      game.shelobGollumState = 'wrestling';
    }

    // Flee timer — 15 s away from Frodo, then back to chasing.
    if (game.shelobGollumState === 'fleeing' && now >= game.shelobGollumFleeUntil) {
      game.shelobGollumState = 'chasing';
      game.shelobGollumChaseStart = now;
      game.shelobGollumNextMutterAt = now + 1500;
      l9PlayHiss(450);
    }

    // Mutter bubbles during chase.
    if ((game.shelobGollumState === 'chasing' || game.shelobGollumState === 'fleeing') &&
        game.gollum && now >= game.shelobGollumNextMutterAt) {
      const MUTTERS_CHASE = [
        "sneaky little hobbit…",
        "we hates it, precious…",
        "where is it…",
        "we wants it…",
      ];
      const MUTTERS_FLEE = [
        "nasty Baggins!",
        "it hurts us!",
        "away, away…",
      ];
      const lines = game.shelobGollumState === 'fleeing' ? MUTTERS_FLEE : MUTTERS_CHASE;
      game.bubble = {
        text: lines[(game.shelobGollumMutterIdx++) % lines.length],
        source: game.gollum,
        untilMs: now + 2000,
      };
      game.shelobGollumNextMutterAt = now + 2000 + Math.random() * 1000;
    }

    // ----- Shelob (the great spider) — corridor patroller -----
    // She walks row 20 between cols 12 and 50 at normal (Frodo) speed — the
    // whole corridor is webbed, but webs don't slow her. When Frodo steps
    // into the hallway she simply turns to face him and walks his way (no
    // speed boost, so he can always outrun her by ducking into a side
    // tunnel / hide pocket); otherwise she patrols, reversing at the edges.
    // Lethal on contact via a 3-tile-wide AABB on her center.
    if (game.shelob && !game.debugInvincible) {
      const [sc0, sc1] = game.shelobCorridorColRange;
      const corridorRow = game.shelobCorridorRow;
      const frodoInCorridor =
        py === corridorRow && px >= sc0 && px <= sc1;
      const subN = game._substepN || 1;
      // Stay strictly below SUBSTEP_MAX=1.5 so Entity.atCenter() snaps cleanly.
      // Half of Frodo's clear-floor speed — slow, looming dread (per user note).
      game.shelob.speed = (SPEED_FRODO * 0.5) / subN;

      if (frodoInCorridor) {
        // Turn toward Frodo.
        const desiredDir = Math.sign(px - game.shelob.tx);
        if (desiredDir !== 0) {
          game.shelob.nextDir = { x: desiredDir, y: 0 };
          game.shelobBigLastPatrolDir = desiredDir;
        }
      } else {
        // Patrolling — reverse at corridor edges. nextDir set each tick so
        // Entity.step picks it up at the next tile center.
        if (game.shelob.tx >= sc1) {
          game.shelob.nextDir = { x: -1, y: 0 };
          game.shelobBigLastPatrolDir = -1;
        } else if (game.shelob.tx <= sc0) {
          game.shelob.nextDir = { x: 1, y: 0 };
          game.shelobBigLastPatrolDir = 1;
        } else if (!game.shelob.nextDir.x) {
          game.shelob.nextDir = { x: game.shelobBigLastPatrolDir || 1, y: 0 };
        } else {
          game.shelobBigLastPatrolDir = game.shelob.nextDir.x;
        }
      }
      // Step her. She walks pure-horizontal along row 20; canMove uses the
      // maze grid so she naturally stops at cols 12 / 50 walls but the
      // dir-reversal above flips her before that happens.
      game.shelob.step(game.maze);

      // Death check — 3-tile-wide AABB on her center (1.5 tiles each side).
      const sxd = Math.abs(game.player.x - game.shelob.x);
      const syd = Math.abs(game.player.y - game.shelob.y);
      if (sxd < TILE * 1.5 && syd < TILE * 1.0) return loseLife();
    }

    // ----- Shelob final burst (top-east approach to the goal) -----
    // The instant Frodo climbs into the goal approach (col ≥ 54, rows 5–8),
    // Shelob bursts from the rock just below — a wall of dread cutting off any
    // retreat. She does NOT chase: she's a one-way gate. Touching the goal
    // (handled at the top of this block) is the win and ends the level. The
    // only way to die here is to flee back down (row ≥ 9) in the east columns
    // (col ≥ 53), straight into her. The patrol Shelob (down at row 20, which
    // is on-screen when the camera is clamped to the top) is removed so only
    // the bursting Shelob is visible — it reads as the same spider relocating.
    if (!game.shelobBurst && px >= 54 && py >= 5 && py <= 8) {
      game.shelobBurst = { x: 54, y: 9, spawnedMs: now };
      game.shelob = null;
      game.shake = Math.max(game.shake, 22);
      l9PlayHiss(900);
    }
    if (game.shelobBurst && !game.debugInvincible && px >= 53 && py >= 9) {
      return loseLife();
    }

    // ----- Small spiders — ambient rappel drops -----
    // Spawn cadence: 4–6 s by default, 2–3 s when Frodo is anywhere in the
    // south web-maze region (rows 30–34). Spawn tile is picked OUTSIDE
    // Frodo's current visibility radius so the drop is a real ambush.
    if (now >= game.shelobNextSpiderSpawnAt) {
      const torchActive = now < game.shelobTorchUntil;
      const radius =
        (game.shelobVisibilityRadius || 3) +
        (torchActive ? 2 : 0) +
        (game.shelobPhialInvoked ? 3 : 0);
      // Random walkable tile within 8 tiles of Frodo but outside the lit ring.
      // Cap the attempt count so a fully-lit Frodo doesn't burn the loop.
      let pick = null;
      for (let attempt = 0; attempt < 40; attempt++) {
        const dx = Math.floor(Math.random() * 17) - 8;  // -8 to +8
        const dy = Math.floor(Math.random() * 17) - 8;
        const tx = px + dx, ty = py + dy;
        if (tx < 0 || ty < 0 || tx >= COLS || ty >= ROWS) continue;
        if (game.maze[ty][tx] !== 0) continue;
        // Don't drop ON Frodo or directly on the goal.
        if (tx === px && ty === py) continue;
        if (game.goalTiles && game.goalTiles.has(`${tx},${ty}`)) continue;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d <= radius + 0.5) continue;        // skip if inside the lit ring
        if (d > 8) continue;
        pick = { x: tx, y: ty };
        break;
      }
      if (pick) {
        // Phial auto-repel — telegraph drops within 2 tiles of Frodo just
        // never happen after the Phial is invoked.
        const dToFrodo =
          Math.sqrt((pick.x - px) ** 2 + (pick.y - py) ** 2);
        if (!game.shelobPhialInvoked || dToFrodo > 2) {
          game.shelobSpiders.push(new Spider(pick.x, pick.y));
        }
      }
      // Reschedule. Faster cadence inside the south web-maze region.
      const inWebMaze = py >= 30 && py <= 34;
      const minMs = inWebMaze ? 2000 : 4000;
      const maxMs = inWebMaze ? 3000 : 6000;
      game.shelobNextSpiderSpawnAt = now + minMs + Math.random() * (maxMs - minMs);
    }

    // Per-spider tick: telegraph → land (or retract on light) → chase → despawn.
    for (let i = game.shelobSpiders.length - 1; i >= 0; i--) {
      const sp = game.shelobSpiders[i];
      if (sp.state === 'telegraph') {
        if (now >= sp.telegraphEndMs) {
          // Light check — if Frodo's effective radius now covers this tile,
          // the spider retracts and never lands. Same for the Phial aura.
          const torchActive = now < game.shelobTorchUntil;
          const radius =
            (game.shelobVisibilityRadius || 3) +
            (torchActive ? 2 : 0) +
            (game.shelobPhialInvoked ? 3 : 0);
          const dt =
            Math.sqrt((sp.tx - px) ** 2 + (sp.ty - py) ** 2);
          if (dt <= radius + 0.5) {
            game.shelobSpiders.splice(i, 1);
            continue;
          }
          sp.state = 'chasing';
          sp.despawnMs = now + 5000;
          sp.lastDecisionTile = { x: -1, y: -1 };
        }
      } else if (sp.state === 'chasing') {
        sp.ai(game.maze);
        sp.step(game.maze);
        // Once the spider steps into Frodo's lit ring, give it a 4-tile pursuit
        // budget; when it runs out it gives up and skitters off. This keeps
        // spiders threatening-but-escapable rather than instant kills.
        const torchActive = now < game.shelobTorchUntil;
        const radius =
          (game.shelobVisibilityRadius || 3) +
          (torchActive ? 2 : 0) +
          (game.shelobPhialInvoked ? 3 : 0);
        const dt = Math.sqrt((sp.tx - px) ** 2 + (sp.ty - py) ** 2);
        if (!sp.engaged && dt <= radius + 0.5) {
          sp.engaged = true;
          sp.lightTilesLeft = 4;
          sp.lastCountedTile = `${sp.tx},${sp.ty}`;
        }
        if (sp.engaged) {
          const curTile = `${sp.tx},${sp.ty}`;
          if (curTile !== sp.lastCountedTile) {
            sp.lastCountedTile = curTile;
            sp.lightTilesLeft--;
          }
          if (sp.lightTilesLeft <= 0) {
            sp.state = 'retreat';
            sp.retreatStartMs = now;
          }
        }
        if (collide(game.player, sp) && !game.debugInvincible) return loseLife();
        if (sp.state === 'chasing' && now >= sp.despawnMs) {
          sp.state = 'retreat';
          sp.retreatStartMs = now;
        }
      } else if (sp.state === 'retreat') {
        // Brief upward retreat animation (~300ms) then despawn.
        if (now - sp.retreatStartMs >= 300) {
          game.shelobSpiders.splice(i, 1);
        }
      }
    }
    // Phial-invoke scatter — when SPACE was just pressed and shelobPhialFlashUntil > now,
    // any currently-active spiders flee back up their threads. We trigger this
    // once when the flash starts: detect by sp.spawnMs < phialInvokeMs and not yet retreating.
    if (game.shelobPhialInvokeMs > 0 &&
        now - game.shelobPhialInvokeMs < 100) {
      for (const sp of game.shelobSpiders) {
        if (sp.state !== 'retreat') {
          sp.state = 'retreat';
          sp.retreatStartMs = now;
        }
      }
    }
  }

  if (game.mode === 'osgiliath') {
    const lvl = LEVELS[game.level - 1];
    const now = performance.now();

    // Sam layered on Frodo (same tile, same pixel).
    if (game.sam && game.sam.layered) {
      game.sam.tx = game.player.tx; game.sam.ty = game.player.ty;
      game.sam.x  = game.player.x;  game.sam.y  = game.player.y;
    }

    // Chasm = deep river = death.
    if (game.chasmTiles && game.chasmTiles.has(`${px},${py}`)) return loseLife();

    // Sewer gate = win.
    if (game.goalTiles && game.goalTiles.has(`${px},${py}`)) return onLevelCleared();

    // --- Orc edge spawning ---
    if (now >= game.osgNextOrcSpawnAt && game.orcs.length < (lvl.orcMaxOnMap || 14)) {
      const interval = lvl.orcSpawnIntervalMs || 2800;
      const minMs    = lvl.orcSpawnIntervalMinMs || 1300;
      const accelMs  = lvl.orcSpawnAccelMs || 60000;
      const elapsed  = now - game.osgLevelStartMs;
      const t        = Math.min(1, elapsed / accelMs);
      const nextInt  = interval - (interval - minMs) * t;
      game.osgNextOrcSpawnAt = now + nextInt;

      const fronts = lvl.orcFronts || [];
      if (fronts.length > 0) {
        const totalWeight = fronts.reduce((s, f) => s + (f.weight || 1), 0);
        let r = Math.random() * totalWeight;
        let chosen = fronts[0];
        for (const f of fronts) { r -= (f.weight || 1); if (r <= 0) { chosen = f; break; } }
        const yMin = chosen.yMin ?? 1, yMax = chosen.yMax ?? (ROWS - 2);
        const spawnY = Math.floor(Math.random() * (yMax - yMin + 1)) + yMin;
        const spawnX = chosen.edge === 'west' ? 1 : COLS - 2;
        const t2 = nearestOpenTile(game.maze, spawnX, spawnY);
        game.orcs.push(new Orc(t2.x, t2.y, lvl.orcSpeed || SPEED_FRODO * 0.85, (() => { const r = Math.random(); return r < 0.35 ? SPRITES.orc : r < 0.65 ? SPRITES.orcLight : SPRITES.orcDark; })()));
      }
    }

    // --- Building burst spawn ---
    // When the formation is within 4 tiles of a building alley tile, burst an orc
    // from there on a cooldown.
    if (now >= game.osgBuildingNextSpawnAt &&
        game.osgBuildingAdjacentTiles && game.osgBuildingAdjacentTiles.length > 0 &&
        game.osgFormation && game.orcs.length < (lvl.orcMaxOnMap || 14)) {
      const fmn = game.osgFormation;
      const near = game.osgBuildingAdjacentTiles.filter(bt =>
        fmn.units.some(u => Math.abs(bt.x - u.tx) + Math.abs(bt.y - u.ty) <= 6));
      if (near.length > 0) {
        const st = near[Math.floor(Math.random() * near.length)];
        game.orcs.push(new Orc(st.x, st.y, lvl.orcSpeed || SPEED_FRODO * 0.85, (() => { const r = Math.random(); return r < 0.35 ? SPRITES.orc : r < 0.65 ? SPRITES.orcLight : SPRITES.orcDark; })()));
        game.osgBuildingNextSpawnAt = now + 3500;
      } else {
        game.osgBuildingNextSpawnAt = now + 1500;
      }
    }

    // --- Ranger arrow fire (Legolas-style, one per unit on a per-unit timer) ---
    if (game.nazgulPhase === null && game.osgFormation) {
      const rangerFireMs = 2400;
      const rangerArrowRange = 10; // tiles
      for (let i = 1; i < game.osgFormation.units.length; i++) {
        const u = game.osgFormation.units[i];
        if (!u.lastArrowFiredAt) u.lastArrowFiredAt = now - Math.random() * rangerFireMs;
        if (now - u.lastArrowFiredAt < rangerFireMs) continue;
        // Find nearest orc within range.
        let bestOrc = null, bestDist = Infinity;
        for (const orc of game.orcs) {
          const d = Math.abs(orc.tx - u.tx) + Math.abs(orc.ty - u.ty);
          if (d < rangerArrowRange && d < bestDist) { bestDist = d; bestOrc = orc; }
        }
        if (bestOrc) {
          const dx = bestOrc.x - u.x, dy = bestOrc.y - u.y;
          const len = Math.hypot(dx, dy) || 1;
          game.arrows.push(new Arrow(u.x, u.y, { x: dx / len, y: dy / len }, 4));
          u.lastArrowFiredAt = now;
        }
      }
    }

    // --- Position-gated Nazgûl sweeps ---
    if (game.nazgulPhase === null && game.osgFormation) {
      const sweeps = lvl.nazgulSweeps || [];
      if (game.osgSweepsFired < sweeps.length) {
        const next = sweeps[game.osgSweepsFired];
        if (next.trigger === 'frodoX>=' && game.player.tx >= next.value) {
          game.nazgulPhase = 'warning';
          game.osgNazgulSweepStartMs = now;
          // formation halts and seeks bushes (handled in march block via nazgulPhase)
          if (game.osgFormation.units.length > 0) {
            game.bubble = {
              text: 'Down! Down, you fools!',
              source: game.osgFormation.units[0],
              untilMs: now + (lvl.nazgulWarningMs || 2000),
            };
          }
        }
      }
    }

    // Warning → sweep transition.
    if (game.nazgulPhase === 'warning') {
      const elapsed = now - game.osgNazgulSweepStartMs;
      if (elapsed >= (lvl.nazgulWarningMs || 2000)) {
        game.nazgulPhase = 'sweep';
        game.osgNazgulSweepStartMs = now;
        game.shake = 20;

        // EVEN sweep: lock in the sacrificed soldier's pixel position so the
        // dive animation knows exactly where to aim.
        game.osgNazgulSoldierTarget = null;
        if (game.osgSweepsFired % 2 === 0 && game.osgFormation && game.osgFormation.units.length > 1) {
          const sacrificed = game.osgFormation.units[game.osgFormation.units.length - 1];
          game.osgNazgulSoldierTarget = { px: sacrificed.x, py: sacrificed.y };
        }

        // Orc surge — every Nazgûl pass spawns extra orcs from both edges.
        const surgeCount = 6;
        for (let s = 0; s < surgeCount && game.orcs.length < (lvl.orcMaxOnMap || 30) + surgeCount; s++) {
          const edge = s % 2 === 0 ? 'east' : 'west';
          const spawnX = edge === 'west' ? 1 : COLS - 2;
          const spawnY = Math.floor(Math.random() * 14) + 4;
          const t2 = nearestOpenTile(game.maze, spawnX, spawnY);
          game.orcs.push(new Orc(t2.x, t2.y, lvl.orcSpeed || SPEED_FRODO * 0.85, (() => { const r = Math.random(); return r < 0.35 ? SPRITES.orc : r < 0.65 ? SPRITES.orcLight : SPRITES.orcDark; })()));
        }

        // ODD sweeps (1,3): building collapse — scattered rubble pattern,
        // spread far across a corridor to create lasting maze changes.
        if (game.osgSweepsFired % 2 === 1 && game.osgMarbleTiles && game.osgMarbleTiles.size > 0) {
          const marbleArr = Array.from(game.osgMarbleTiles);
          // Pick the marble building tile nearest to Frodo as the collapse epicentre.
          let pick = null, bestPickDist = Infinity;
          for (const k of marbleArr) {
            const [mx, my] = k.split(',').map(Number);
            const d = Math.abs(mx - game.player.tx) + Math.abs(my - game.player.ty);
            if (d < bestPickDist) { bestPickDist = d; pick = k; }
          }
          if (!pick) pick = marbleArr[Math.floor(Math.random() * marbleArr.length)];
          const [bx, by] = pick.split(',').map(Number);
          // Scatter ~10 open-floor tiles within radius 5 of the epicentre.
          const warnTiles = [];
          const seen = new Set();
          let attempts = 0;
          while (warnTiles.length < 10 && attempts < 60) {
            attempts++;
            const dx = Math.floor(Math.random() * 11) - 5;
            const dy = Math.floor(Math.random() * 9) - 4;
            const nx = bx + dx, ny = by + dy;
            const nk = `${nx},${ny}`;
            if (seen.has(nk)) continue;
            seen.add(nk);
            if (nx < 1 || ny < 1 || nx >= COLS - 1 || ny >= ROWS - 1) continue;
            if (game.maze[ny][nx] !== 0) continue; // only walkable tiles
            warnTiles.push({ x: nx, y: ny });
          }
          if (warnTiles.length > 0) {
            game.osgRubbleWarnings.push({
              tiles: warnTiles,
              // Falls after the sweep ends + brief extra warning
              dueMs: now + (lvl.nazgulSweepMs || 700) + (lvl.nazgulRubbleWarningMs || 700),
            });
          }
          // Store the epicentre so the dive animation knows where to aim.
          game.osgNazgulDiveTargetTile = { x: bx, y: by };
          // Mark the N nearest marble building tiles as visually crumbling —
          // same count as rubble pieces so the building "sheds" what falls.
          const sortedByDist = Array.from(game.osgMarbleTiles)
            .map(k => { const [mx, my] = k.split(',').map(Number); return { x: mx, y: my, d: Math.abs(mx - bx) + Math.abs(my - by) }; })
            .sort((a, b) => a.d - b.d);
          game.osgCrumblingBuildingTiles = sortedByDist.slice(0, warnTiles.length).map(m => ({ x: m.x, y: m.y }));
        }
      }
    }

    // Sweep phase — Frodo must be in a bush or he dies. No other cover counts.
    if (game.nazgulPhase === 'sweep') {
      const tx = game.player.tx, ty = game.player.ty;
      const inBush = game.hideBushTiles && game.hideBushTiles.has(`${tx},${ty}`);
      if (!inBush) {
        loseLife();
        return;
      }
      const sweepElapsed = now - game.osgNazgulSweepStartMs;
      if (sweepElapsed >= (lvl.nazgulSweepMs || 700)) {
        game.nazgulPhase = null;
        game.shake = 0;
        const sweepIdx = game.osgSweepsFired;
        game.osgSweepsFired++;
        // EVEN sweeps (0,2,4): kill the outermost ranger.
        if (sweepIdx % 2 === 0 && game.osgFormation && game.osgFormation.units.length > 1) {
          const fallen = game.osgFormation.units[game.osgFormation.units.length - 1];
          const src = { x: fallen.x, y: fallen.y };
          game.osgFormation.units.pop();
          // Remove from the render list so the sprite disappears from the map.
          game.fellowship = game.fellowship.filter(f => f !== fallen);
          game.bubble = {
            text: RANGER_LAST_WORDS[Math.floor(sweepIdx / 2) % RANGER_LAST_WORDS.length],
            source: src,
            untilMs: now + 2800,
          };
        }
      }
    }

    // --- Rubble warning resolution ---
    for (let i = game.osgRubbleWarnings.length - 1; i >= 0; i--) {
      const w = game.osgRubbleWarnings[i];
      if (now < w.dueMs) continue;

      // Flood-fill connectivity helper — can Frodo still reach the goal?
      const goalArr = game.goalTiles ? Array.from(game.goalTiles) : [];
      const [gxGoal, gyGoal] = goalArr.length > 0
        ? goalArr[0].split(',').map(Number)
        : [86, 10];
      const canReachGoal = () => {
        const sx = game.player.tx, sy = game.player.ty;
        if (sx === gxGoal && sy === gyGoal) return true;
        const visited = new Set([`${sx},${sy}`]);
        const queue = [{ x: sx, y: sy }];
        while (queue.length > 0) {
          const { x, y } = queue.shift();
          for (const [ddx, ddy] of [[-1,0],[1,0],[0,-1],[0,1]]) {
            const nx = x + ddx, ny = y + ddy;
            if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
            if (game.maze[ny][nx] !== 0) continue;
            const k = `${nx},${ny}`;
            if (!visited.has(k)) {
              visited.add(k);
              if (nx === gxGoal && ny === gyGoal) return true;
              queue.push({ x: nx, y: ny });
            }
          }
        }
        return false;
      };

      // Convert walkable tiles in zone to impassable rubble, one at a time,
      // skipping any tile whose collapse would trap Frodo.
      for (const t of w.tiles) {
        if (t.x < 0 || t.y < 0 || t.x >= COLS || t.y >= ROWS) continue;
        if (game.maze[t.y][t.x] !== 0) continue; // already wall
        // Kill Frodo if he's standing there (collapses on top of him).
        if (game.player.tx === t.x && game.player.ty === t.y) { loseLife(); return; }
        // Tentatively collapse; check connectivity; revert if it traps Frodo.
        game.maze[t.y][t.x] = 1;
        if (!canReachGoal()) {
          game.maze[t.y][t.x] = 0; // revert — would trap Frodo
          continue;
        }
        // Safe — finalize collapse.
        if (game.osgFormation) {
          game.osgFormation.units = game.osgFormation.units.filter(u => !(u.tx === t.x && u.ty === t.y));
        }
        game.orcs = game.orcs.filter(o => !(o.tx === t.x && o.ty === t.y));
        if (game.osgMarbleTiles) game.osgMarbleTiles.add(`${t.x},${t.y}`);
        if (game.hideBushTiles)  game.hideBushTiles.delete(`${t.x},${t.y}`);
      }
      game.osgRubbleWarnings.splice(i, 1);
      // Rubble has hit the ground — clear the crumble overlay.
      game.osgCrumblingBuildingTiles = [];
    }
  }

  // Race mode: chasm = death, dark-fire wall = death, far column = win.
  if (game.mode === 'race') {
    if (game.chasmTiles && game.chasmTiles.has(`${px},${py}`)) return loseLife();
    if (game.player.x <= game.fireX + TILE / 2) return loseLife();

    // Each time Frodo passes a pillar group's right edge for the first
    // time, queue a goblin spawn at EVERY pillar across the entire map
    // (16 columns × 4 bands = 64 spawns per crossing). Each pending spawn
    // flashes red on the pillar tile as a "they're coming from there"
    // tell, then a real goblin emerges on the Frodo-side corridor tile.
    const lvl = LEVELS[game.level - 1];
    const cols = lvl.pillarCols || [];
    const bands = lvl.pillarBands || [];
    const warningMs = lvl.pillarSpawnWarningMs || 600;
    for (let i = 0; i < cols.length; i++) {
      const rightEdge = cols[i] + 2; // 3-tile pillar → right edge col
      if (px > rightEdge && !game.pillarsCrossed.has(i)) {
        game.pillarsCrossed.add(i);
        const due = performance.now() + warningMs;
        for (const col of cols) {
          const centerX = col + 1;
          for (const band of bands) {
            game.pendingGoblinSpawns.push({
              pillarTileX: centerX,
              pillarTileY: band.pillarY,
              spawnTileX: centerX,
              spawnTileY: band.spawnY,
              warningUntilMs: due,
            });
          }
        }
        // Rear spawns — N goblins emerge from the leftmost open tiles in each
        // corridor band, chasing Frodo from behind ahead of the dark fire.
        const rearCount = lvl.leftSpawnsPerPillar || 0;
        if (rearCount > 0) {
          const fireCol = Math.max(0, Math.floor(game.fireX / TILE) + 1);
          let placed = 0;
          let scanCol = fireCol;
          while (placed < rearCount && scanCol < cols[0]) {
            for (const band of bands) {
              if (placed >= rearCount) break;
              const t = nearestOpenTile(game.maze, scanCol, band.spawnY);
              game.pendingGoblinSpawns.push({
                pillarTileX: t.x,
                pillarTileY: t.y,
                spawnTileX: t.x,
                spawnTileY: t.y,
                warningUntilMs: due,
              });
              placed++;
            }
            scanCol++;
          }
        }
      }
    }

    if (px >= COLS - 1) return onLevelCleared();
  }

  // Win conditions are mode-specific.
  if (game.mode === 'classic' && game.pelletsRemaining <= 0) {
    onLevelCleared();
  }
}

// L4 Nazgûl sweep timings — warning gives Frodo ~1.5s to dive into a bush,
// then the fell beast streaks overhead in ~600ms. If Frodo's tile isn't a
// hide-bush at any point during the sweep, the Witch-king spots him. Once
// armed by the Ring grab, the warning+sweep cycle repeats every
// NAZGUL_CYCLE_MS (measured from one warning start to the next).
const NAZGUL_WARNING_MS = 1500;
const NAZGUL_SWEEP_MS = 600;
const NAZGUL_CYCLE_MS = 6660;

// Triggered when Frodo grabs the One Ring on L4: the Witch-king is alerted.
// Sméagol snaps back toward Frodo at 2x his passive speed, the warning text
// goes up for ~1.5s, and then the Nazgûl pass kicks off.
function onRingTakenMarsh() {
  const level = LEVELS[game.level - 1];
  game.nazgulPhase = 'warning';
  game.nazgulPhaseStartMs = game.marshElapsedMs;
  // Schedule the next warning relative to this one so the cadence is exactly
  // NAZGUL_CYCLE_MS from warning-start to warning-start.
  game.nazgulNextWarningAt = game.marshElapsedMs + NAZGUL_CYCLE_MS;
  game.smeagolReturnToFrodo = true;
  if (game.smeagol) {
    const base = level.smeagolPassiveSpeed || SPEED_FRODO * 0.85;
    game.smeagol.speed = base * 2;
    // Snap to tile center + clear decision history so the new "head for
    // Frodo" target is picked up on the next AI tick.
    game.smeagol.x = game.smeagol.tx * TILE + TILE / 2;
    game.smeagol.y = game.smeagol.ty * TILE + TILE / 2;
    game.smeagol.dir = { x: 0, y: 0 };
    game.smeagol.nextDir = { x: 0, y: 0 };
    game.smeagol.lastDecisionTile = { x: -1, y: -1 };
    // Sméagol warns Frodo each time the Nazgûl is incoming. Bubble lives for
    // the full warning window so the player has time to read it.
    game.bubble = {
      text: "Hide, he's watching!",
      source: game.smeagol,
      untilMs: performance.now() + NAZGUL_WARNING_MS,
    };
  }
}

// Triggered when Frodo grabs the One Ring on L3: Boromir comes to his senses
// (vanishes from pursuit) and the uruk-hai war-party crashes in from the top
// — 7 uruks plus Lurtz, the painted captain.
function onRingTakenChase() {
  const level = LEVELS[game.level - 1];
  // Boromir comes to his senses and stays frozen for the rest of the run —
  // his arc is finished. He cries out, the uruk-hai pour in, and from here
  // on the threat is the swarm + Frodo's race to gather lembas.
  const now = performance.now();
  game.boromirStopped = true;
  if (game.boromir) {
    game.boromir.dir = { x: 0, y: 0 };
    game.boromir.nextDir = { x: 0, y: 0 };
    game.bubble = {
      text: 'What have I done?!',
      source: game.boromir,
      untilMs: now + 3500,
    };
  }
  game.boromirSprintUntilMs = 0;
  game.ringTakenAt = now;
  game.nextReinforcementAt = level.reinforcementIntervalMs;

  // Wave of uruk-hai dropping from the top. Distribute across the top few
  // rows (rows 1..urukDropRows) and evenly across the playable width. Lurtz
  // anchors the middle index so he reliably shows up in the swarm.
  const total = level.urukRingDropCount || level.urukCount || 8;
  const dropRows = level.urukDropRows || 3;
  const cols = COLS - 2;
  const perRow = Math.ceil(total / dropRows);
  const lurtzIdx = Math.floor(total / 2);
  for (let i = 0; i < total; i++) {
    const row = 1 + (i % dropRows);
    const colIdx = Math.floor(i / dropRows);
    const x = 1 + Math.round((cols - 1) * (colIdx / Math.max(1, perRow - 1)));
    const tile = nearestOpenTile(game.maze, x, row);
    const isLurtz = (i === lurtzIdx);
    const sprite = isLurtz ? SPRITES.lurtz : SPRITES.uruk;
    const speed = isLurtz ? level.lurtzSpeed : level.urukSpeed;
    game.orcs.push(new Orc(tile.x, tile.y, speed, sprite));
  }
}

// Frodo just stepped onto a boat — instead of clearing the level, hand the
// reins to Sam. Frodo freezes in place on his boat, Boromir stays where he
// stopped, the existing uruk-hai swarm is cleared and replaced by exactly 6
// uruks (one Lurtz) distributed across the map. Pauses with an overlay so
// the player has time to read the beat.
function enterSamPhase() {
  const level = LEVELS[game.level - 1];

  // Bank the Frodo-phase run before swapping the controllable entity to Sam
  // — otherwise the post-level replay would show a single ghost teleporting
  // from Frodo's boat to Sam's top spawn mid-path. After this, the Sam
  // segment records into a fresh attempt (and bankAttempt will tag it with
  // the Sam sprite, since game.player is replaced just below).
  bankAttempt();

  // Snap Frodo to tile center so his stationary sprite renders cleanly.
  game.player.x = game.player.tx * TILE + TILE / 2;
  game.player.y = game.player.ty * TILE + TILE / 2;
  game.player.dir = { x: 0, y: 0 };
  game.player.nextDir = { x: 0, y: 0 };
  game.frodoStatue = game.player;

  // Sam must reach Frodo's boat *pair* — find both tiles of it.
  const fx = game.player.tx, fy = game.player.ty;
  const pairs = [[3, 4], [9, 10], [15, 16]];
  game.samWinTiles = new Set();
  for (const [a, b] of pairs) {
    if (fx === a || fx === b) {
      game.samWinTiles.add(`${a},${fy}`);
      game.samWinTiles.add(`${b},${fy}`);
      break;
    }
  }

  // Wipe the existing uruk swarm and stop reinforcements; spawn the Sam-phase
  // uruks (all regulars — Lurtz is no longer roaming). The first 6 anchor at
  // the hand-placed positions across the map; the rest scatter at random
  // open tiles, avoiding Sam's spawn row and the combat row. Save the chosen
  // tiles on game state so death-reset can snap them back to the same spots.
  game.orcs = [];
  game.ringTakenAt = 0;
  game.nextReinforcementAt = 0;
  const samSpawnY = level.samSpawnTile.y;
  const combatRow = level.boromirCombatRow;
  const totalUruks = level.samPhaseUrukCount || level.samPhaseUruks.length;
  const chosen = [];
  for (const spec of level.samPhaseUruks) {
    chosen.push(nearestOpenTile(game.maze, spec.x, spec.y));
    if (chosen.length >= totalUruks) break;
  }
  let scatterTries = 0;
  while (chosen.length < totalUruks && scatterTries < 2000) {
    scatterTries++;
    const x = 1 + Math.floor(Math.random() * (COLS - 2));
    const y = 2 + Math.floor(Math.random() * (ROWS - 6));
    if (y === samSpawnY || y === combatRow) continue;
    if (game.maze[y][x] !== 0) continue;
    chosen.push({ x, y });
  }
  game.samPhaseUrukSpawns = chosen;
  for (const t of chosen) {
    game.orcs.push(new Orc(t.x, t.y, level.urukSpeed, SPRITES.uruk));
  }

  // Carve a clear combat row for Boromir vs Lurtz. Open every tile from
  // col 1 to cols-2 on that row, and drop any decorative tiles tracked for
  // those tiles so Lurtz's arrows have a clean line of sight to Boromir and
  // Sam has a single arrow-dodge lane to navigate.
  if (combatRow != null) {
    for (let x = 1; x < COLS - 1; x++) {
      game.maze[combatRow][x] = 0;
      const key = `${x},${combatRow}`;
      if (game.treeTiles) game.treeTiles.delete(key);
      if (game.bushTiles) game.bushTiles.delete(key);
      if (game.logTiles)  game.logTiles.delete(key);
    }
    // Relocate Boromir (frozen) to the left side of the row, Lurtz (also
    // frozen) to the right. They visually duel here for the rest of the run.
    if (game.boromir) {
      const bx = level.boromirCombatLeftX, by = combatRow;
      game.boromir.x = bx * TILE + TILE / 2;
      game.boromir.y = by * TILE + TILE / 2;
      game.boromir.dir = { x: 0, y: 0 };
      game.boromir.nextDir = { x: 0, y: 0 };
      game.boromir.facing = { x: 1, y: 0 };
      game.boromir.lastDecisionTile = { x: bx, y: by };
    }
    const lx = level.boromirCombatRightX, ly = combatRow;
    game.fightingLurtz = new Entity(lx, ly, 0, SPRITES.lurtz);
  } else {
    // Fallback to the legacy "Lurtz next to Boromir wherever he stopped" if a
    // level doesn't declare a combat row.
    game.fightingLurtz = null;
    if (game.boromir) {
      const bx = game.boromir.tx, by = game.boromir.ty;
      const candidates = [[bx + 1, by], [bx - 1, by], [bx, by + 1], [bx, by - 1]];
      let chosen = null;
      for (const [x, y] of candidates) {
        if (x > 0 && y > 0 && x < COLS - 1 && y < ROWS - 1 && game.maze[y][x] === 0) {
          chosen = { x, y };
          break;
        }
      }
      if (!chosen) chosen = nearestOpenTile(game.maze, bx + 1, by);
      game.fightingLurtz = new Entity(chosen.x, chosen.y, 0, SPRITES.lurtz);
    }
  }

  // Three allies (Aragorn, Gimli, Legolas) random-walk the map killing uruks.
  // They use the existing Fellow class — `who` drives Aragorn's plus aura and
  // Legolas's arrow firing; direct contact handles Gimli.
  game.fellowship = [];
  if (level.samPhaseAllies) {
    const allySpeed = level.samPhaseAllySpeed || SPEED_FRODO * 0.9;
    for (const spec of level.samPhaseAllies) {
      const sprite = SPRITES[spec.who];
      if (!sprite) continue;
      const t = nearestOpenTile(game.maze, spec.x, spec.y);
      game.fellowship.push(new Fellow(t.x, t.y, allySpeed, sprite, spec.role || 'random', spec.who));
    }
  }
  game.arrows = [];
  game.lurtzFireTimer = 0;

  // Switch the controllable entity to Sam at the very top of the map.
  const sp = level.samSpawnTile;
  game.player = new Entity(sp.x, sp.y, SPEED_FRODO, SPRITES.sam);

  // Cancel any lingering Ring invisibility (it was Frodo's, not Sam's).
  game.ringActiveUntil = 0;

  game.chasePhase = 2;
  game.state = 'sam-coming';
  updateCamera();
  showMessage("Sam: I'm coming too!\n\nGuide Sam through the uruk-hai to Frodo's boat.", 'Go');
}

// L1 cinematic ending — three phases:
//  1. 'expanding' — Gandalf's light grows outward from him, sweeping
//                   enemies, arrows, drums, and rubble off the map as the
//                   leading edge passes over each.
//  2. 'marching'  — Light done. Fellowship + Frodo BFS-march to their
//                   assigned tomb-perimeter tiles.
//  3. 'speaking'  — Gandalf's line appears, "press any key" arms.
// The winning attempt is banked at the start of phase 1 so the post-level
// replay shows the survival run, not the cinematic.
function enterFinale() {
  if (game.currentSamples.length > 1) {
    game.attempts.push({
      samples: game.currentSamples,
      sprite: game.player ? game.player.sprite : SPRITES.frodo,
    });
    game.winnerIdx = game.attempts.length - 1;
  } else {
    game.winnerIdx = -1;
  }
  game.currentSamples = [];

  // Pin the survival clock so the goblin spawner won't fire any more orcs.
  game.surviveElapsedMs = game.surviveDurationMs;
  game.bubble = null;
  game.shake = 0;

  // Assign tomb-approach targets per fellow (used in the 'marching' phase).
  const lvl = LEVELS[game.level - 1];
  const approach = lvl.finaleTombApproach || {};
  for (const f of game.fellowship) {
    f.finaleTarget = approach[f.role] || null;
    f.dir = { x: 0, y: 0 };
    f.nextDir = { x: 0, y: 0 };
    f.lastDecisionTile = { x: -1, y: -1 };
  }
  game.frodoFinaleTarget = lvl.finaleFrodoTarget || null;
  game.finaleSpoken = false;
  game.finaleAcceptInputAt = 0;
  game.finaleStartedAt = performance.now();

  // Light starts at Gandalf's current pixel position (fallback: chamber centre).
  const gandalf = game.fellowship.find(f => f.role === 'gandalf');
  game.finaleLightCenter = gandalf
    ? { x: gandalf.x, y: gandalf.y }
    : { x: WIDTH / 2, y: HEIGHT / 2 };
  game.finaleLightRadius = 0;
  game.finaleLightSpeed = lvl.finaleLightSpeed || 600;
  game.finalePhase = 'expanding';

  // Pre-bake march start/end pixel positions for each fellow + Frodo. The
  // marching phase will lerp them directly between these points so movement
  // is smooth and unmissable (no BFS / step-snap mid-cinematic).
  for (const f of game.fellowship) {
    if (!f.finaleTarget) continue;
    f.finaleStartX = f.x;
    f.finaleStartY = f.y;
    f.finaleEndX = f.finaleTarget.x * TILE + TILE / 2;
    f.finaleEndY = f.finaleTarget.y * TILE + TILE / 2;
  }
  if (game.frodoFinaleTarget) {
    game.player.finaleStartX = game.player.x;
    game.player.finaleStartY = game.player.y;
    game.player.finaleEndX = game.frodoFinaleTarget.x * TILE + TILE / 2;
    game.player.finaleEndY = game.frodoFinaleTarget.y * TILE + TILE / 2;
  }
  game.finaleMarchStartedAt = 0; // set the first time updateFinaleMarch runs
  game.finaleMarchDurationMs = lvl.finaleMarchMs || 2200;

  // Empty held keys so a held arrow doesn't override the auto-march later.
  heldDirKeys.length = 0;
  game.player.nextDir = { x: 0, y: 0 };
  game.player.dir = { x: 0, y: 0 };

  game.state = 'finale';
}

function updateFinale(dt) {
  if (game.finalePhase === 'expanding') {
    updateFinaleLight(dt);
  } else if (game.finalePhase === 'marching') {
    updateFinaleMarch(dt);
  } else if (game.finalePhase === 'speaking') {
    // Bubble + keypress prompt are both static state; nothing to tick.
  }
  updateCamera();
}

// Phase 1 — Gandalf's light expands outward. Anything the leading edge has
// reached this frame is annihilated: goblins, the boss troll, the endgame
// trolls, in-flight arrows, drum hazards, and even settled rubble revert to
// floor. Phase ends once the radius exceeds the chamber diagonal.
function updateFinaleLight(dt) {
  game.finaleLightRadius += game.finaleLightSpeed * dt;
  const cx = game.finaleLightCenter.x;
  const cy = game.finaleLightCenter.y;
  const r = game.finaleLightRadius;
  const r2 = r * r;
  const within = (ex, ey) => {
    const dx = ex - cx, dy = ey - cy;
    return dx * dx + dy * dy <= r2;
  };

  game.orcs = game.orcs.filter(o => !within(o.x, o.y));
  if (game.troll && within(game.troll.x, game.troll.y)) game.troll = null;
  game.endTrolls = game.endTrolls.filter(t => !within(t.x, t.y));
  game.arrows = game.arrows.filter(a => !within(a.x, a.y));
  game.drums = game.drums.filter(d => {
    const dxPx = d.tx * TILE + TILE / 2;
    const dyPx = d.ty * TILE + TILE / 2;
    return !within(dxPx, dyPx);
  });
  // Rubble walls also fall under the light — they revert to floor so the
  // fellowship's march in phase 2 has a clear path.
  if (game.rubbleTiles && game.rubbleTiles.size > 0) {
    const toRemove = [];
    for (const key of game.rubbleTiles) {
      const [rx, ry] = key.split(',').map(Number);
      const rxPx = rx * TILE + TILE / 2;
      const ryPx = ry * TILE + TILE / 2;
      if (within(rxPx, ryPx)) {
        toRemove.push(key);
        game.maze[ry][rx] = 0;
      }
    }
    for (const k of toRemove) game.rubbleTiles.delete(k);
  }

  // Light covers the whole map once radius exceeds the chamber's diagonal —
  // transition to the march phase.
  const diag = Math.sqrt(WIDTH * WIDTH + HEIGHT * HEIGHT);
  if (r >= diag) {
    game.finalePhase = 'marching';
    game.finaleStartedAt = performance.now(); // restart stuck-timeout for phase 2
  }
}

// Phase 2 — fellowship + Frodo lerp from their start positions to their
// scripted tomb-perimeter tiles. Pixel-space interpolation (no BFS, no
// tile-snap) so the movement reads as a clean scripted animation. Transitions
// to 'speaking' the moment the lerp completes.
function updateFinaleMarch(dt) {
  if (game.finaleMarchStartedAt === 0) {
    game.finaleMarchStartedAt = performance.now();
  }
  const elapsed = performance.now() - game.finaleMarchStartedAt;
  const dur = game.finaleMarchDurationMs || 2200;
  const t = Math.min(1, elapsed / dur);
  // Ease-out cubic so they decelerate as they touch the stone.
  const ease = 1 - Math.pow(1 - t, 3);

  const animate = (e) => {
    if (e.finaleStartX == null) return;
    e.x = e.finaleStartX + (e.finaleEndX - e.finaleStartX) * ease;
    e.y = e.finaleStartY + (e.finaleEndY - e.finaleStartY) * ease;
    // Keep dir/nextDir at rest so any other code that consults them sees a
    // stationary entity; we drive position directly here.
    e.dir = { x: 0, y: 0 };
    e.nextDir = { x: 0, y: 0 };
  };
  for (const f of game.fellowship) animate(f);
  animate(game.player);

  if (t >= 1) {
    const lvl = LEVELS[game.level - 1];
    triggerBubble('gandalf', lvl.finaleGandalfLine || 'We must get out of here, follow me!');
    if (game.bubble) game.bubble.untilMs = performance.now() + 1e9;
    game.finaleSpoken = true;
    game.finaleAcceptInputAt = performance.now() + 600;
    game.finalePhase = 'speaking';
  }
}

// Keypress (any key) during finale → cinematic ends, replay begins.
function finishFinale() {
  game.bubble = null;
  game.replayFrame = 0;
  game.state = 'replay';
  showReplayControls();
}

function onLevelCleared() {
  // Bank the winning attempt and switch into Super-Meat-Boy-style replay:
  // all attempts this run play in parallel, winner full-opacity (camera
  // follows), ghosts faded. The floating "Next Level" button is the only
  // way out other than the menu — replay loops until skipped.
  const hadSamples = game.currentSamples.length > 1;
  bankAttempt();
  game.winnerIdx = hadSamples ? game.attempts.length - 1 : -1;
  game.replayFrame = 0;
  // Reset the race-mode fire wall so the replay opens with the Balrog flame
  // sweeping from the left again, not parked wherever the winning run ended.
  const lvl = LEVELS[game.level - 1];
  if (game.mode === 'race' && lvl) {
    game.fireX = lvl.fireStartX ?? -TILE;
  }
  game.state = 'replay';
  showReplayControls();
}

// L6 Faramir cinematic — armed when Frodo crosses above the V. Freezes
// normal gameplay, kills any Haradrim still loitering above the ridge,
// then walks Faramir down from the top of the map toward Frodo. Once he
// arrives the bubble fires; a couple of seconds later the level finishes.
function startFaramirCinematic() {
  // Snapshot every Haradrim tile on the map. Each marked tile gets a
  // blinking red arrow during the cinematic's "walking" phase — the
  // ambush-reveal moment before Faramir delivers the line.
  const targets = [];
  if (game.wildHaradrim) {
    for (const wh of game.wildHaradrim) targets.push({ tx: wh.tx, ty: wh.ty });
  }
  if (game.haradrim) {
    for (const h of game.haradrim) targets.push({ tx: h.tx, ty: h.ty });
  }
  game.faramirCinematic = {
    phase: 'walking',
    startMs: performance.now(),
    tx: 12, ty: 0,
    targetTx: game.player.tx,
    targetTy: Math.max(1, game.player.ty - 1),
    speakStartMs: 0,
    haradrimTargets: targets,
    rangers: [],  // populated each tick during walking; reseated on arrival
  };
  // Clear in-flight Gondorian arrows — the rangers are re-aiming.
  if (game.forestArrows) game.forestArrows.length = 0;
}

// Ranger flank offsets *during the descent* — two on each side of Faramir,
// sharing his row, so the line marches in formation behind/beside him.
const FARAMIR_WALK_FLANK_DX = [-3, -2, 2, 3];

// Semi-circle offsets *around Frodo* once Faramir arrives. Five-point
// arc opening south, so the rangers ring Frodo from the north and sides.
const FARAMIR_RING_OFFSETS = [
  { dx: -2, dy:  0 },
  { dx: -1, dy: -1 },
  { dx:  0, dy: -2 },
  { dx:  1, dy: -1 },
  { dx:  2, dy:  0 },
];

function updateFaramirCinematic(dt) {
  const c = game.faramirCinematic;
  if (!c) return;
  if (c.phase === 'walking') {
    // Tile-space descent at ~4 tiles/sec, plus a lateral drift toward
    // Frodo's column so Faramir ends up directly north of him.
    c.ty += dt * 4;
    const dx = c.targetTx - c.tx;
    const step = dt * 4;
    c.tx += Math.sign(dx) * Math.min(Math.abs(dx), step);
    // Rangers follow in Faramir's row, two per side.
    c.rangers = FARAMIR_WALK_FLANK_DX.map(off => ({ tx: c.tx + off, ty: c.ty }));
    if (c.ty >= c.targetTy) {
      c.ty = c.targetTy;
      c.tx = c.targetTx;
      c.phase = 'speaking';
      c.speakStartMs = performance.now();
      // Kill EVERY Haradrim on the map the moment Faramir arrives — both
      // marching ranks and panicked wild ones. The blinking arrows have
      // resolved into a volley.
      if (game.wildHaradrim) game.wildHaradrim.length = 0;
      if (game.haradrim) game.haradrim.length = 0;
      if (game.haradrimInvestigators) game.haradrimInvestigators.length = 0;
      // Rangers fan out into a semi-circle around Frodo. Tiles that land
      // on a wall are dropped — better to have an asymmetric ring than
      // overlap impassable terrain.
      const fx = game.player.tx, fy = game.player.ty;
      c.rangers = [];
      for (const off of FARAMIR_RING_OFFSETS) {
        const rx = fx + off.dx, ry = fy + off.dy;
        if (rx < 0 || ry < 0 || rx >= COLS || ry >= ROWS) continue;
        if (game.maze && game.maze[ry] && game.maze[ry][rx] === 1) continue;
        c.rangers.push({ tx: rx, ty: ry });
      }
      game.bubble = {
        text: "Mordor spies? I'll take you to my father!",
        source: { x: c.tx * TILE + TILE / 2, y: c.ty * TILE + TILE / 2 },
        untilMs: performance.now() + 4000,
      };
    }
  } else if (c.phase === 'speaking') {
    if (performance.now() - c.speakStartMs >= 3500) {
      c.phase = 'done';
      onLevelCleared();
    }
  }
}

function update(dt) {
  if (game.state === 'replay') { updateReplay(dt); return; }
  if (game.state === 'finale') { updateFinale(dt); return; }
  // L6 Faramir freeze — animate the cinematic, suppress everything else.
  if (game.faramirCinematic && game.faramirCinematic.phase !== 'done') {
    updateFaramirCinematic(dt);
    return;
  }
  // L5 death pause — wait out the 500ms freeze, then run the deferred reset
  // and rejoin the normal play loop.
  if (game.state === 'dying') {
    if (performance.now() >= game.deathFreezeUntilMs) {
      resetPositions();
      game.deathFreezeUntilMs = 0;
      game.state = 'playing';
    }
    return;
  }
  if (game.state !== 'playing') return;

  // L3 chase: Boromir's sprint bursts. He shouts and lunges at sprintSpeed
  // for sprintDurationMs every sprintIntervalMs. Speed is mutated here, before
  // the substep snapshot below picks it up. Only runs while he's actively
  // chasing (not stopped, not ring-veiled). Speed transitions (live↔sprint)
  // snap Boromir to tile center + clear his decision history so AI re-runs
  // next tick — otherwise the new (smaller) atCenter threshold can miss a
  // snap, leaving him frozen with dir=0 if his old heading now hits a wall.
  if (game.mode === 'chase' && game.boromir && !game.boromirStopped &&
      performance.now() >= game.ringActiveUntil) {
    const lvl = LEVELS[game.level - 1];
    const now = performance.now();
    const sprintActive = now < game.boromirSprintUntilMs;
    const targetSpeed = sprintActive ? lvl.boromirSprintSpeed : lvl.boromirSpeed;
    if (game.boromir.speed !== targetSpeed) {
      game.boromir.speed = targetSpeed;
      game.boromir.x = game.boromir.tx * TILE + TILE / 2;
      game.boromir.y = game.boromir.ty * TILE + TILE / 2;
      game.boromir.lastDecisionTile = { x: -1, y: -1 };
    }
    if (!sprintActive && lvl.boromirSprintIntervalMs &&
        now >= game.boromirNextSprintAtMs) {
      game.boromirSprintUntilMs = now + (lvl.boromirSprintDurationMs || 3000);
      game.boromirNextSprintAtMs = game.boromirSprintUntilMs + lvl.boromirSprintIntervalMs;
      game.boromir.speed = lvl.boromirSprintSpeed;
      game.boromir.x = game.boromir.tx * TILE + TILE / 2;
      game.boromir.y = game.boromir.ty * TILE + TILE / 2;
      game.boromir.lastDecisionTile = { x: -1, y: -1 };
      game.bubble = {
        text: 'It is a gift!',
        source: game.boromir,
        untilMs: now + 1800,
      };
      // Sync the rolling-taunt cadence so we don't overwrite the sprint shout
      // immediately.
      game.boromirLineIdx = 1;
      game.boromirNextLineAtMs = now + 2200;
    }
    // Rolling Boromir taunts — alternates "It is a gift!" / "Give me the ring!"
    // the entire chase so the player feels hunted whenever Boromir is on screen.
    const TAUNTS = ['It is a gift!', 'Give me the ring!'];
    if (now >= game.boromirNextLineAtMs) {
      game.bubble = {
        text: TAUNTS[game.boromirLineIdx % TAUNTS.length],
        source: game.boromir,
        untilMs: now + 2000,
      };
      game.boromirLineIdx = (game.boromirLineIdx + 1) % TAUNTS.length;
      game.boromirNextLineAtMs = now + 2200;
    }
  }

  // Sub-step so per-tick speed stays small enough for the snap-to-center
  // movement logic to work cleanly. Total distance moved per frame is unchanged.
  const SUBSTEP_MAX = 1.5;
  const speeds = [game.player.speed, ...game.orcs.map(o => o.speed),
                  ...game.haradrim.map(h => h.speed),
                  ...game.haradrimInvestigators.map(i => i.speed)];
  if (game.gollum) speeds.push(game.gollum.speed);
  if (game.boromir) speeds.push(game.boromir.speed);
  if (game.smeagol) speeds.push(game.smeagol.speed);
  if (game.sam) speeds.push(game.sam.speed);
  for (const ghost of game.ghosts) speeds.push(ghost.speed);
  for (const f of game.fellowship) speeds.push(f.speed);
  if (game.troll) speeds.push(game.troll.speed);
  for (const et of game.endTrolls) speeds.push(et.speed);
  for (const a of game.arrows) speeds.push(a.speed);
  if (game.shelob) speeds.push(game.shelob.speed);
  if (game.shelobSpiders) for (const sp of game.shelobSpiders) speeds.push(sp.speed);
  const maxSpeed = Math.max(...speeds);
  const N = Math.max(1, Math.ceil(maxSpeed / SUBSTEP_MAX));

  const origPlayer = game.player.speed;
  const origGollumRef = game.gollum;
  const origGollum = game.gollum ? game.gollum.speed : 0;
  const origBoromir = game.boromir ? game.boromir.speed : 0;
  const origSmeagol = game.smeagol ? game.smeagol.speed : 0;
  const origSam = game.sam ? game.sam.speed : 0;
  const origTroll = game.troll ? game.troll.speed : 0;
  const origOrcs = game.orcs.map(o => o.speed);
  const origHaradrim = game.haradrim.map(h => h.speed);
  const origInvestigators = game.haradrimInvestigators.map(i => i.speed);
  const origGhosts = game.ghosts.map(g => g.speed);
  const origFellowship = game.fellowship.map(f => f.speed);
  const origArrows = game.arrows.map(a => a.speed);
  const origEndTrolls = game.endTrolls.map(t => t.speed);
  const origShelobRef = game.shelob;
  const origShelob = game.shelob ? game.shelob.speed : 0;
  const origSpiders = (game.shelobSpiders || []).map(s => s.speed);
  game.player.speed = origPlayer / N;
  if (game.shelob) game.shelob.speed = origShelob / N;
  if (game.shelobSpiders) game.shelobSpiders.forEach((s, i) => { s.speed = origSpiders[i] / N; });
  // Expose the substep count so the L9 Shelob state machine can match her
  // per-state speed targets (APPROACH/PATROL) against it inside tickOnce.
  game._substepN = N;
  if (game.gollum) game.gollum.speed = origGollum / N;
  if (game.boromir) game.boromir.speed = origBoromir / N;
  if (game.smeagol) game.smeagol.speed = origSmeagol / N;
  if (game.sam) game.sam.speed = origSam / N;
  if (game.troll) game.troll.speed = origTroll / N;
  game.orcs.forEach((o, i) => { o.speed = origOrcs[i] / N; });
  game.haradrim.forEach((h, i) => { h.speed = origHaradrim[i] / N; });
  game.haradrimInvestigators.forEach((inv, i) => { inv.speed = origInvestigators[i] / N; });
  game.ghosts.forEach((g, i) => { g.speed = origGhosts[i] / N; });
  game.fellowship.forEach((f, i) => { f.speed = origFellowship[i] / N; });
  game.arrows.forEach((a, i) => { a.speed = origArrows[i] / N; });
  game.endTrolls.forEach((t, i) => { t.speed = origEndTrolls[i] / N; });

  for (let s = 0; s < N && game.state === 'playing'; s++) {
    tickOnce();
  }

  game.player.speed = origPlayer;
  // Only restore if this is the SAME Gollum we snapshotted at the top of the
  // frame. L9 may spawn a Gollum mid-tick (zone latch) — that one has its
  // full-speed value and shouldn't be reset to origGollum (which was 0).
  if (game.gollum && game.gollum === origGollumRef) game.gollum.speed = origGollum;
  if (game.shelob && game.shelob === origShelobRef) game.shelob.speed = origShelob;
  if (game.shelobSpiders) {
    game.shelobSpiders.forEach((s, i) => {
      if (i < origSpiders.length) s.speed = origSpiders[i];
    });
  }
  if (game.boromir) game.boromir.speed = origBoromir;
  if (game.smeagol) game.smeagol.speed = origSmeagol;
  if (game.sam) game.sam.speed = origSam;
  // Note: game.orcs can grow mid-loop (race mode spawns goblins on pillar
  // crossings, chase mode spawns the uruk-hai war-party on ring pickup). Only
  // restore the ones we snapshotted — newly-added orcs already have full speed
  // from their constructor.
  game.orcs.forEach((o, i) => {
    if (i < origOrcs.length) o.speed = origOrcs[i];
  });
  game.haradrim.forEach((h, i) => {
    if (i < origHaradrim.length) h.speed = origHaradrim[i];
  });
  game.haradrimInvestigators.forEach((inv, i) => {
    if (i < origInvestigators.length) inv.speed = origInvestigators[i];
  });
  game.ghosts.forEach((g, i) => {
    if (i < origGhosts.length) g.speed = origGhosts[i];
  });
  game.fellowship.forEach((f, i) => {
    if (i < origFellowship.length) f.speed = origFellowship[i];
  });
  if (game.troll) game.troll.speed = origTroll;
  game.arrows.forEach((a, i) => {
    if (i < origArrows.length) a.speed = origArrows[i];
  });
  game.endTrolls.forEach((t, i) => {
    if (i < origEndTrolls.length) t.speed = origEndTrolls[i];
  });

  // Race mode: advance the dark-fire wall (px per real second; only ticks
  // forward while the level is actually being played, so death overlays don't
  // unfairly burn ground).
  if (game.state === 'playing' && game.mode === 'race') {
    game.fireX += game.fireSpeed * dt;
    // Resolve pending pillar-spawn goblins whose warning window has lapsed.
    if (game.pendingGoblinSpawns.length > 0) {
      const now = performance.now();
      const sprite = SPRITES[game.enemyType] || SPRITES.goblin;
      const remaining = [];
      for (const p of game.pendingGoblinSpawns) {
        if (now >= p.warningUntilMs) {
          const t = nearestOpenTile(game.maze, p.spawnTileX, p.spawnTileY);
          game.orcs.push(new Orc(t.x, t.y, game.enemySpeed, sprite));
        } else {
          remaining.push(p);
        }
      }
      game.pendingGoblinSpawns = remaining;
    }
  }

  // Survival mode: drive the timer with dt (only counts time spent in 'playing'
  // state, so death overlays don't eat the player's clock). Drip in new enemies
  // at the configured interval, and clear the level once the duration is up.
  if (game.state === 'playing' && game.mode === 'survival') {
    game.surviveElapsedMs += dt * 1000;
    const lvl = LEVELS[game.level - 1];
    while (game.surviveElapsedMs >= game.nextEnemySpawnAtMs &&
           game.surviveElapsedMs < game.surviveDurationMs) {
      spawnEnemy();
      const interval = game.enemySpawnIntervalOverrideMs || lvl.enemySpawnIntervalMs;
      game.nextEnemySpawnAtMs += interval;
    }

    // L1 chaos-spike timers (no-ops for survival levels that don't set the
    // corresponding config fields).
    // Cave troll bursts in at trollDelayMs into the run. The trollSpawned
    // flag prevents him respawning after the fellowship takes him down.
    if (!game.troll && !game.trollSpawned && lvl.trollDelayMs &&
        game.surviveElapsedMs >= lvl.trollDelayMs) {
      const t = nearestOpenTile(game.maze, lvl.trollSpawnTile.x, lvl.trollSpawnTile.y);
      game.troll = new CaveTroll(t.x, t.y, lvl.trollSpeed || SPEED_FRODO * 0.55, SPRITES.caveTroll,
        { hp: lvl.trollHp || 10 });
      game.trollSpawned = true;
      game.shake = 18;
      triggerBubble('boromir', 'They have a cave troll.');
    }
    // Endgame trolls — last 15s of the run, two random-walk trolls lumber in
    // from the back of the chamber. They don't track Frodo (wanderOnly), but
    // they still kill on contact and soak fellowship hits.
    if (!game.endTrollsSpawned && lvl.endTrollSpawns && lvl.endTrollAtRemainingMs) {
      const remaining = game.surviveDurationMs - game.surviveElapsedMs;
      if (remaining <= lvl.endTrollAtRemainingMs) {
        for (const spec of lvl.endTrollSpawns) {
          const t = nearestOpenTile(game.maze, spec.x, spec.y);
          game.endTrolls.push(new CaveTroll(
            t.x, t.y,
            lvl.endTrollSpeed || SPEED_FRODO * 0.45,
            SPRITES.caveTroll,
            { hp: lvl.endTrollHp || 10, wanderOnly: true },
          ));
        }
        game.endTrollsSpawned = true;
        game.shake = 22;
        triggerBubble('legolas', 'They are coming.');
      }
    }
    // Drums in the deep — spawn the next rubble at the configured cadence,
    // and prune expired ones.
    if (lvl.drumIntervalMs && game.surviveElapsedMs >= game.nextDrumAtMs) {
      spawnDrumHazard(lvl);
      game.nextDrumAtMs += lvl.drumIntervalMs;
    }
    if (game.drums.length > 0) {
      // Trigger screen shake on the frame a drum transitions into its kill
      // phase (boulder lands). Then, once the kill phase ends, the rubble
      // settles permanently: mark the tile as a wall in game.maze and add
      // it to game.rubbleTiles for the render pass + reset bookkeeping.
      const t = game.surviveElapsedMs;
      for (const d of game.drums) {
        if (!d.thudded && t >= d.telegraphUntilMs && t < d.killUntilMs) {
          d.thudded = true;
          game.shake = Math.max(game.shake, 10);
        }
        if (!d.settled && t >= d.killUntilMs) {
          d.settled = true;
          game.maze[d.ty][d.tx] = 1;
          game.rubbleTiles.add(`${d.tx},${d.ty}`);
          // Clear any lembas crushed under the rubble (cosmetic — lembas
          // don't gate survival win, but unreachable pellets shouldn't pulse).
          if (game.pellets && game.pellets[d.ty]) game.pellets[d.ty][d.tx] = 0;
        }
      }
      game.drums = game.drums.filter(d => t < d.killUntilMs);
    }
    // Speech bubbles — random fellowship line on a fixed cadence. Cleared
    // when their display window elapses.
    if (lvl.bubbleIntervalMs && game.surviveElapsedMs >= game.nextBubbleAtMs) {
      triggerRandomBubble();
      game.nextBubbleAtMs += lvl.bubbleIntervalMs;
    }
    if (game.bubble && performance.now() >= game.bubble.untilMs) game.bubble = null;

    if (game.shake > 0) game.shake--;

    if (game.surviveElapsedMs >= game.surviveDurationMs) {
      // Levels with a fellowship get the cinematic "approach Balin's tomb"
      // beat first; vanilla survival levels go straight to the replay.
      if (lvl.fellowshipSpawns && lvl.finaleTombApproach) {
        enterFinale();
      } else {
        onLevelCleared();
      }
    }
  }

  // Legolas — fires arrows on a fixed cadence in any mode. Identity-keyed off
  // f.who so escort fellows in race mode also fire.
  if (game.state === 'playing' && game.fellowship.length > 0) {
    const lvl = LEVELS[game.level - 1];
    if (lvl && lvl.legolasFireMs) {
      for (const f of game.fellowship) {
        if (f.who !== 'legolas') continue;
        f.fireTimer += dt * 1000;
        while (f.fireTimer >= lvl.legolasFireMs) {
          f.fireTimer -= lvl.legolasFireMs;
          const fd = (f.facing.x !== 0 || f.facing.y !== 0) ? f.facing : { x: 0, y: 1 };
          game.arrows.push(new Arrow(f.x, f.y, fd, lvl.legolasArrowSpeed || 4));
        }
      }
    }
  }

  // Lurtz — fires hostile arrows at Boromir on a fixed cadence during the L3
  // Sam phase. Sam (the player) has to time his crossing of the combat row
  // to dodge them. Direction is computed at fire time toward Boromir.
  if (game.state === 'playing' && game.fightingLurtz && game.boromir) {
    const lvl = LEVELS[game.level - 1];
    if (lvl && lvl.lurtzFireMs) {
      game.lurtzFireTimer += dt * 1000;
      while (game.lurtzFireTimer >= lvl.lurtzFireMs) {
        game.lurtzFireTimer -= lvl.lurtzFireMs;
        const dx = game.boromir.x - game.fightingLurtz.x;
        const dy = game.boromir.y - game.fightingLurtz.y;
        const len = Math.hypot(dx, dy) || 1;
        const dir = { x: dx / len, y: dy / len };
        game.arrows.push(new Arrow(
          game.fightingLurtz.x, game.fightingLurtz.y, dir,
          lvl.lurtzArrowSpeed || 3, { hostile: true },
        ));
      }
    }
  }

  // Gate mode: drip new Haradrim ranks (3 abreast) at a fixed cadence so a
  // uniform marching column climbs the path. Only ticks during 'playing' so
  // death overlays don't keep spawning ranks against the player.
  if (game.state === 'playing' && game.mode === 'gate') {
    const lvl = LEVELS[game.level - 1];
    const now = performance.now();
    if (now >= game.nextHaradrimSpawnMs) {
      spawnHaradrim(lvl);
      const interval = (lvl.marchStepMs || 700) * (lvl.marchSpacingTiles || 4);
      game.nextHaradrimSpawnMs = now + interval;
    }
    // Fire the queued "new directive" bubble after the first one expires.
    if (game.gatePendingBubble && now >= game.gatePendingBubble.notBefore) {
      game.bubble = {
        text: game.gatePendingBubble.text,
        source: game.smeagol,
        untilMs: now + 5000,
      };
      game.gatePendingBubble = null;
    }
    // Promote Sméagol from waiting to trail-chasing once his 2s grace is up.
    if (game.smeagolReturnSubPhase === 'wait-timer' &&
        now >= game.smeagolReturnDelayUntil) {
      game.smeagolReturnSubPhase = 'follow';
    }
    // Pebble expiry — drop any pebble past its lifetime.
    if (game.pebbles.length > 0) {
      game.pebbles = game.pebbles.filter(p => now < p.expireAt);
    }
    // Investigator life-cycle housekeeping. Searching → returning at the
    // end of the search timer (he gives up). Marching investigators despawn
    // at the gate row, same rule as ranks. The parent rank stays at 2
    // figures: the investigator never rejoins formation.
    for (let i = game.haradrimInvestigators.length - 1; i >= 0; i--) {
      const inv = game.haradrimInvestigators[i];
      if (inv.state === 'searching' && now >= inv.searchUntil) {
        inv.state = 'returning';
        game.bubble = {
          text: 'Ah, nothing.',
          source: inv,
          untilMs: now + 2200,
        };
      }
      if (inv.state === 'marching' && inv.ty <= 3) {
        game.haradrimInvestigators.splice(i, 1);
      }
    }
  }

  // L6 forest: arrow life-cycle, wild-Haradrim drip, Oliphaunt re-spawn,
  // corpse expiry. Per-frame collisions live in tickOnce.
  if (game.state === 'playing' && game.mode === 'forest') {
    const lvl = LEVELS[game.level - 1];
    const now = performance.now();

    // Arrows can come from ANY bush — there's no special "archer bush" set.
    // The arrowIntervalMs knob controls the global cadence; every tick that
    // expires picks one random bush and fires. Tracks the last direction so
    // consecutive shots prefer different lanes (no machine-gun in one dir).
    // Gondorian rangers fire from the trees (not the bushes). Pick a random
    // tree tile each tick; the arrow flies outward into the adjacent walkable
    // tiles, exactly as before.
    if (now >= game.nextArrowAtMs && game.treeTiles && game.treeTiles.size > 0) {
      const treeKeys = Array.from(game.treeTiles);
      const src = treeKeys[Math.floor(Math.random() * treeKeys.length)];
      const [sx, sy] = src.split(',').map(Number);
      const usedDir = spawnForestArrowFrom(lvl, sx, sy, game.lastArrowDir);
      if (usedDir) game.lastArrowDir = usedDir;
      game.nextArrowAtMs = now + (lvl.arrowIntervalMs || 50);
    }

    // Charging-Oliphaunt trigger — the first time Frodo crosses into the
    // upper 2/3 of the map, spawn an Oliphaunt at the top of his column
    // that bears straight down on him. One-shot per attempt.
    if (!game.chargeOliphauntFired) {
      const triggerY = Math.floor(ROWS * 2 / 3);
      if (game.player.ty <= triggerY) {
        spawnChargingOliphaunt(lvl);
        game.chargeOliphauntFired = true;
      }
    }
    // Midpoint trigger — when Frodo crosses the halfway line going up, two
    // more charging Oliphaunts drop from the top, flanking his column.
    // Compounds with the first trigger if he sprints past both lines.
    if (!game.midOliphauntsFired) {
      const midY = Math.floor(ROWS / 2);
      if (game.player.ty <= midY) {
        spawnTwoChargingOliphauntsFromTop(lvl);
        game.midOliphauntsFired = true;
      }
    }

    // Expire dead arrows.
    if (game.forestArrows.length > 0) {
      game.forestArrows = game.forestArrows.filter(a => now < a.expireAt);
    }

    // Drain the death-respawn debt — exactly one side-edge replacement per
    // death, instant (no throttle), so the steady-state Haradrim count is
    // a strict constant: kill one, one new one runs in from the side. The
    // only thing that raises the steady-state is an Oliphaunt death (its
    // burst adds 5 directly without going through the debt counter).
    const speedH = lvl.wildHaradrimSpeed || SPEED_FRODO * 0.85;
    while (game.wildHaradrimRespawnDebt > 0) {
      const t = pickForestSideTile();
      if (!t) { game.wildHaradrimRespawnDebt = 0; break; }
      game.wildHaradrim.push(new WildHaradrim(t.x, t.y, speedH));
      game.wildHaradrimRespawnDebt -= 1;
    }

    // Re-spawn Oliphaunts as old ones leave. Cap at oliphauntCount.
    const wantOliph = lvl.oliphauntCount || 2;
    if (game.oliphaunts.filter(o => o.alive).length < wantOliph &&
        now >= (game.nextOliphauntSpawnMs || 0)) {
      const sides = ['east', 'west'];
      const side = sides[Math.floor(Math.random() * sides.length)];
      const lane = 4 + Math.floor(Math.random() * (ROWS - 10));
      spawnOliphaunt(lvl, side, lane,
        SPEED_FRODO * (lvl.oliphauntSpeedMul || 0.25));
      game.nextOliphauntSpawnMs = now + 6000 + Math.random() * 4000;
    }
    // Drop dead oliphaunts.
    game.oliphaunts = game.oliphaunts.filter(o => o.alive);

    // Oliphaunt corpses expire after their wall-of-corpse window.
    if (game.oliphauntCorpses.length > 0) {
      game.oliphauntCorpses = game.oliphauntCorpses.filter(c => now < c.expiresAt);
    }
  }

  // Marsh mode: drive the hazard sim clock, flip Sméagol's passive/hostile
  // mode on its fixed cycle, accumulate corpse-face linger and Sam-leash
  // timers. All of these only tick during 'playing' so death overlays don't
  // burn time against the player.
  if (game.state === 'playing' && game.mode === 'marsh') {
    const lvl = LEVELS[game.level - 1];
    game.marshElapsedMs += dt * 1000;

    // Crossing-the-ring-line trigger: if Frodo pushes further east than the
    // Ring tile, the Witch-king starts hunting whether or not he picked it up
    // — the Eye notices the Ringbearer's approach regardless of the choice.
    if (game.marshRingSpawn &&
        game.nazgulPhase === null &&
        game.nazgulNextWarningAt === 0 &&
        game.player.tx > game.marshRingSpawn.x) {
      onRingTakenMarsh();
    }

    // Nazgûl sweep state machine. Armed by onRingTakenMarsh; warning is the
    // hide grace, sweep is the lethal pass. During the sweep, Frodo must be
    // standing on a hide-bush tile every frame or the Witch-king spots him.
    // After the sweep ends the cycle re-arms on a NAZGUL_CYCLE_MS cadence
    // until level end or death.
    if (game.nazgulPhase === 'warning') {
      if (game.marshElapsedMs - game.nazgulPhaseStartMs >= NAZGUL_WARNING_MS) {
        game.nazgulPhase = 'sweep';
        game.nazgulPhaseStartMs = game.marshElapsedMs;
        // The warning blurb is tied to the countdown — drop it the instant
        // the sweep begins so the bubble lifetime always matches the timer
        // shown to the player (no drift between performance.now() and
        // marshElapsedMs, no leftover bubble during the lethal pass).
        if (game.bubble && game.bubble.source === game.smeagol) game.bubble = null;
        // Kick the screen-shake hard at the moment the Witch-king arrives;
        // it'll decay through the ~600ms sweep and we force-zero it below
        // when the pass ends so the world stops shaking the instant Frodo's
        // safe to move again.
        game.shake = 20;
      }
    } else if (game.nazgulPhase === 'sweep') {
      const sweepElapsed = game.marshElapsedMs - game.nazgulPhaseStartMs;
      const tx = game.player.tx, ty = game.player.ty;
      const inBush = game.hideBushTiles && game.hideBushTiles.has(`${tx},${ty}`);
      if (!inBush) {
        loseLife();
        return;
      }
      if (sweepElapsed >= NAZGUL_SWEEP_MS) {
        game.nazgulPhase = null;
        // Sméagol resumes her guide path between sweeps; she only rushes
        // back to Frodo during the active threat window.
        game.smeagolReturnToFrodo = false;
        if (game.smeagol) {
          game.smeagol.speed = lvl.smeagolPassiveSpeed || SPEED_FRODO * 0.85;
        }
        // Stop the shake the instant the Nazgûl is past — the screen going
        // still is the "you can move again" tell.
        game.shake = 0;
      }
    } else if (game.nazgulNextWarningAt > 0 && game.marshElapsedMs >= game.nazgulNextWarningAt) {
      // Idle rest period over — re-trigger the warning+sweep cycle and
      // schedule the following one exactly NAZGUL_CYCLE_MS later, so the
      // cadence stays consistent regardless of frame jitter.
      game.nazgulPhase = 'warning';
      game.nazgulPhaseStartMs = game.marshElapsedMs;
      game.nazgulNextWarningAt = game.marshElapsedMs + NAZGUL_CYCLE_MS;
      game.smeagolReturnToFrodo = true;
      if (game.smeagol) {
        const base = lvl.smeagolPassiveSpeed || SPEED_FRODO * 0.85;
        game.smeagol.speed = base * 2;
        game.smeagol.x = game.smeagol.tx * TILE + TILE / 2;
        game.smeagol.y = game.smeagol.ty * TILE + TILE / 2;
        game.smeagol.dir = { x: 0, y: 0 };
        game.smeagol.nextDir = { x: 0, y: 0 };
        game.smeagol.lastDecisionTile = { x: -1, y: -1 };
        game.bubble = {
          text: "Hide, he's watching!",
          source: game.smeagol,
          untilMs: performance.now() + NAZGUL_WARNING_MS,
        };
      }
    }

    // Mode flip cycle. Skipped when the level locks Sméagol to passive mode
    // (lvl.smeagolNeverHostile / smeagolHostileMs === 0).
    if (!lvl.smeagolNeverHostile && lvl.smeagolHostileMs > 0) {
      const cycleMs = (lvl.smeagolPassiveMs || 8000) + lvl.smeagolHostileMs;
      const cyclePos = game.marshElapsedMs % cycleMs;
      const newMode = cyclePos < (lvl.smeagolPassiveMs || 8000) ? 'smeagol' : 'gollum';
      if (newMode !== game.gollumMode) {
        game.gollumMode = newMode;
        if (game.smeagol) {
          // Snap so the new AI re-targets cleanly from the current tile center.
          game.smeagol.x = game.smeagol.tx * TILE + TILE / 2;
          game.smeagol.y = game.smeagol.ty * TILE + TILE / 2;
          game.smeagol.dir = { x: 0, y: 0 };
          game.smeagol.nextDir = { x: 0, y: 0 };
          game.smeagol.lastDecisionTile = { x: -1, y: -1 };
          game.smeagol.speed = newMode === 'gollum'
            ? (lvl.smeagolHostileSpeed || SPEED_FRODO * 0.9)
            : (lvl.smeagolPassiveSpeed || SPEED_FRODO * 0.85);
        }
      }
    } else {
      game.gollumMode = 'smeagol';
    }

    const px = game.player.tx, py = game.player.ty;

    // Corpse-face linger: dies after lvl.corpseLingerSec near any corpse face.
    let nearCorpse = false;
    if (game.corpseFaceTiles) {
      for (const ck of game.corpseFaceTiles) {
        const [cx, cy] = ck.split(',').map(Number);
        if (Math.max(Math.abs(cx - px), Math.abs(cy - py)) <= 1) {
          nearCorpse = true;
          break;
        }
      }
    }
    if (nearCorpse) {
      game.corpseLingerSec += dt;
      if (game.corpseLingerSec >= (lvl.corpseLingerSec || 2.5)) {
        loseLife();
        return;
      }
    } else {
      game.corpseLingerSec = 0;
    }

    // Sam-leash: > trigger tiles = countdown begins; <= reset tiles = clears.
    if (game.sam) {
      const dist = Math.abs(game.sam.tx - px) + Math.abs(game.sam.ty - py);
      const trigger = lvl.samLeashTilesTrigger || 7;
      const resetD = lvl.samLeashTilesReset || 3;
      const limitSec = lvl.samLeashCountdownSec || 5;
      if (game.samLeashStartedAt === 0 && dist > trigger) {
        game.samLeashStartedAt = game.marshElapsedMs;
      } else if (game.samLeashStartedAt > 0 && dist <= resetD) {
        game.samLeashStartedAt = 0;
      }
      if (game.samLeashStartedAt > 0) {
        const elapsedSec = (game.marshElapsedMs - game.samLeashStartedAt) / 1000;
        if (elapsedSec >= limitSec) {
          loseLife();
          return;
        }
      }
    }
  }

  // Chase mode: once the Ring has been taken, drop in fresh uruk-hai from the
  // top edge on a fixed interval. Cosmetic top-row spawn (mid-column) is fine
  // — the player is by then far enough south that exact placement doesn't
  // matter, but the relentless trickle ratchets up pressure.
  if (game.state === 'playing' && game.mode === 'chase' && game.ringTakenAt > 0) {
    const sinceRing = performance.now() - game.ringTakenAt;
    const lvl = LEVELS[game.level - 1];
    while (sinceRing >= game.nextReinforcementAt) {
      const x = 2 + Math.floor(Math.random() * (COLS - 4));
      const tile = nearestOpenTile(game.maze, x, 1);
      game.orcs.push(new Orc(tile.x, tile.y, lvl.urukSpeed, SPRITES.uruk));
      game.nextReinforcementAt += lvl.reinforcementIntervalMs;
    }
  }

  // Record this frame's Frodo position for the post-level replay. We sample
  // once per render-frame (post-substep) so playback advances at frame rate
  // and replay length matches real play length. State may have flipped to
  // 'died'/'replay' during tickOnce; only sample if we're still playing.
  if (game.state === 'playing' && game.player) {
    game.currentSamples.push({ x: game.player.x, y: game.player.y });
  }

  updateCamera();
}

// SMB-style replay: drive a frame counter, snap the live player entity to
// the winner's recorded position so the existing camera/render code can be
// reused, and loop when every recorded attempt has finished (plus a brief
// pause so the player can see the win pose before everything restarts).
function updateReplay(dt) {
  game.replayFrame++;
  const maxLen = game.attempts.reduce((m, a) => Math.max(m, a.samples.length), 0);
  const PAUSE_FRAMES = 60;
  if (maxLen > 0 && game.replayFrame > maxLen + PAUSE_FRAMES) {
    game.replayFrame = 0;
    // Reset race-mode fire on each replay loop so it sweeps the chamber again
    // from the left rather than staying parked at its end-of-run position.
    const lvl = LEVELS[game.level - 1];
    if (game.mode === 'race' && lvl) {
      game.fireX = lvl.fireStartX ?? -TILE;
    }
  }
  if (game.winnerIdx >= 0 && game.player) {
    const w = game.attempts[game.winnerIdx].samples;
    const idx = Math.min(game.replayFrame, w.length - 1);
    const s = w[Math.max(0, idx)];
    if (s) {
      game.player.x = s.x;
      game.player.y = s.y;
    }
  }
  // Race mode: keep the Balrog's flame wall sweeping during the replay at the
  // same px/s as live play. Purely cosmetic — it can't kill in replay state.
  if (game.mode === 'race' && dt) {
    game.fireX += game.fireSpeed * dt;
  }
  updateCamera();
}

function collide(a, b) {
  return Math.abs(a.x - b.x) < TILE * 0.5 && Math.abs(a.y - b.y) < TILE * 0.5;
}

// L5 — Frodo's elven-cloak hide check. Standing still on a 'q' (fast/lightest)
// hill tile for at least hideDelayMs blends his sprite into the rock; while
// hidden, the Haradrim investigator's ranged sight skips him (touching still
// kills, of course). Anywhere else, or any movement, breaks hiding.
function frodoIsHidden() {
  if (game.mode !== 'gate' || !game.hillSpeed || !game.player) return false;
  const speed = game.hillSpeed.get(`${game.player.tx},${game.player.ty}`);
  if (speed !== 0.75) return false;
  const lvl = LEVELS[game.level - 1];
  const delay = (lvl && lvl.hideDelayMs) || 333;
  return performance.now() - game.frodoLastMoveMs >= delay;
}

// L6 — Frodo / Sam hidden in a forest bush. Standing on a bush tile for
// forestHideDelayMs flushes the sprite green and makes the Haradrim avoid
// that tile entirely (per-frame computed `game.hiddenBushTiles`).
function frodoIsForestHidden() {
  if (game.mode !== 'forest' || !game.forestBushTiles || !game.player) return false;
  if (!game.forestBushTiles.has(`${game.player.tx},${game.player.ty}`)) return false;
  const lvl = LEVELS[game.level - 1];
  const delay = (lvl && lvl.forestHideDelayMs) || 200;
  return performance.now() - game.frodoLastMoveMs >= delay;
}
function samIsForestHidden() {
  if (game.mode !== 'forest' || !game.forestBushTiles || !game.sam) return false;
  if (!game.forestBushTiles.has(`${game.sam.tx},${game.sam.ty}`)) return false;
  const lvl = LEVELS[game.level - 1];
  const delay = (lvl && lvl.forestHideDelayMs) || 200;
  return performance.now() - (game.samLastMoveMs || 0) >= delay;
}

function loseLife() {
  // DEBUG invincibility — toggled with 'x'. Lets the tester wander a level
  // without resetting on every collision.
  if (game.debugInvincible) return;
  // Mithril vest (L1) — while the silver-flash window is open the damage is
  // already absorbed, so this collision is a no-op.
  if (performance.now() < game.mithrilFlashUntilMs) return;
  // ...and if Frodo has a charge banked, the next would-be-death is absorbed
  // (silver flash + brief invulnerability) instead of resetting the attempt.
  // The replay still records this as one continuous run.
  if (game.mithrilCharges > 0) {
    game.mithrilCharges--;
    const ms = LEVELS[game.level - 1]?.mithrilInvulnMs || 1500;
    game.mithrilFlashUntilMs = performance.now() + ms;
    game.shake = Math.max(game.shake, 14);
    triggerBubble('boromir', "He's alive!");
    return;
  }
  // Infinite lives — Frodo's death just restarts the level (resetPositions).
  // No overlay, no game-over; the red flash is the only feedback.
  game.flash = 20;
  // Bank the just-finished failed attempt for the post-level replay.
  bankAttempt();
  // L5 — pause everything for half a second so the death reads (Frodo + Sam
  // dimmed, the killing Haradrim still standing on top). The 'dying' state
  // is checked in update() to skip tickOnce; the timer expiry calls
  // resetPositions and returns to 'playing'.
  if (game.mode === 'gate') {
    game.state = 'dying';
    game.deathFreezeUntilMs = performance.now() + 500;
    return;
  }
  // L7 — full level restart: formation, orcs, nazgul, rubble all reset.
  if (game.mode === 'osgiliath') {
    game.shake = 0;
    const level = LEVELS[game.level - 1];
    startOsgiliathLevel(level);
    updateCamera();
    return;
  }
  // L8 — full restart: rearm crumbles, restore collapsed tiles, reseed spawns,
  // wipe lembas grabbed state. resetPositions alone leaves chasmTiles polluted
  // with collapsed crumbles, which would re-kill Frodo the moment he spawns
  // near one.
  if (game.mode === 'cirith') {
    game.shake = 0;
    const level = LEVELS[game.level - 1];
    startCirithUngolLevel(level);
    updateCamera();
    return;
  }
  // L9 — full restart: rebuild the maze, re-arm webs/torches/Phial, clear the
  // spider swarm, reset Gollum zones, and (critically) restore the patrol
  // Shelob, which the final-burst trigger nulls out. resetPositions alone
  // would leave game.shelob null and game.shelobBurst stuck on.
  if (game.mode === 'shelob') {
    game.shake = 0;
    const level = LEVELS[game.level - 1];
    startShelobLevel(level);
    updateCamera();
    return;
  }
  // L10 — full restart: rebuild the tower so collected lembas/Rings respawn and
  // any future per-floor enemy/hazard state starts clean.
  if (game.mode === 'tower') {
    game.shake = 0;
    const level = LEVELS[game.level - 1];
    startTowerLevel(level);
    updateCamera();
    return;
  }
  resetPositions();
}

// Pick a random walkable, non-pillar, non-tomb tile within the chamber that
// isn't already telegraphed by another active drum hazard, then schedule its
// telegraph and kill windows.
// Tiles in Boromir's cone of attack — depth 2 ahead, widening 1→3 tiles
// (4 tiles total). Skips out-of-bounds tiles and walls. Used by both the
// kill check (tickOnce) and the floor render. fx/fy is the facing unit
// vector; perpendicular is (-fy, fx).
function boromirConeTiles(tx, ty, fx, fy) {
  const out = [];
  for (let r = 1; r <= 2; r++) {
    const halfW = r - 1; // depth 1 → width 1, depth 2 → width 3
    for (let w = -halfW; w <= halfW; w++) {
      const cx = tx + fx * r + w * (-fy);
      const cy = ty + fy * r + w * (fx);
      if (cx < 0 || cy < 0 || cx >= COLS || cy >= ROWS) continue;
      if (game.maze[cy][cx] === 1) continue;
      out.push({ x: cx, y: cy });
    }
  }
  return out;
}

// L5 — Haradrim forward sight cone. Each rank looks `depth` tiles down its
// facing direction, widening to 3 tiles wide from depth 2 onward. Walls stop
// the row from extending further (rocks break LOS). Used both for the spot
// check and for rendering the cone subtly on the path so the player can
// read "don't walk through here."
function haradrimConeTiles(tx, ty, fx, fy, depth = 3) {
  const out = [];
  for (let r = 1; r <= depth; r++) {
    const halfW = Math.min(r - 1, 1); // depth 1 → 1 wide, depth 2+ → 3 wide
    for (let w = -halfW; w <= halfW; w++) {
      const cx = tx + fx * r + w * (-fy);
      const cy = ty + fy * r + w * (fx);
      if (cx < 0 || cy < 0 || cx >= COLS || cy >= ROWS) continue;
      if (game.maze[cy][cx] === 1) continue;
      out.push({ x: cx, y: cy });
    }
  }
  return out;
}

function spawnDrumHazard(level) {
  const tel = level.drumTelegraphMs || 1400;
  const kil = level.drumKillMs || 500;
  for (let tries = 0; tries < 24; tries++) {
    const x = 1 + Math.floor(Math.random() * (COLS - 2));
    const y = 1 + Math.floor(Math.random() * (ROWS - 2));
    if (game.maze[y][x] !== 0) continue;
    if (game.drums.some(d => d.tx === x && d.ty === y)) continue;
    game.drums.push({
      tx: x,
      ty: y,
      telegraphUntilMs: game.surviveElapsedMs + tel,
      killUntilMs: game.surviveElapsedMs + tel + kil,
      thudded: false,
    });
    return;
  }
}

// Lore-flavored one-liners keyed by fellowship role. Drawn as a speech
// bubble above the source fellow for a couple of seconds.
const BUBBLES_BY_ROLE = {
  gandalf: ['You shall not pass!', 'Fly, you fools!', 'A wizard is never late.'],
  aragorn: ['For Frodo!', 'For the Shire!', 'I would have gone with you to the end.'],
  boromir: ['They have a cave troll.', 'We will not abandon you.', 'One does not simply...'],
  legolas: ['They are coming.', 'A diversion!', 'Their stronghold is near.'],
  gimli: ['And my axe!', 'Nobody tosses a dwarf!', 'Khazâd ai-mênu!'],
};

function triggerBubble(role, text) {
  const source = game.fellowship.find(f => f.role === role) || game.fellowship[0];
  if (!source) return;
  game.bubble = { text, source, untilMs: performance.now() + 2200 };
}

// L6 — Faramir greets Frodo on the win tile. The bubble's source is the
// goal tile itself (Frodo is standing on it), so it floats above Frodo.
function triggerForestWinBubble() {
  if (!game.player) return;
  game.bubble = {
    text: 'You came farther than I knew. Go — both of you.',
    source: game.player,
    untilMs: performance.now() + 3000,
  };
}

function triggerRandomBubble() {
  if (game.fellowship.length === 0) return;
  const f = game.fellowship[Math.floor(Math.random() * game.fellowship.length)];
  const lines = BUBBLES_BY_ROLE[f.role];
  if (!lines || lines.length === 0) return;
  const text = lines[Math.floor(Math.random() * lines.length)];
  game.bubble = { text, source: f, untilMs: performance.now() + 2200 };
}

// Move whatever's in currentSamples into attempts[], tagged with the current
// player sprite. Used by death, level-clear, and the L3 enterSamPhase swap.
function bankAttempt() {
  if (game.currentSamples.length > 1) {
    game.attempts.push({
      samples: game.currentSamples,
      sprite: game.player ? game.player.sprite : SPRITES.frodo,
    });
  }
  game.currentSamples = [];
}

// ---------- Render ----------
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
ctx.imageSmoothingEnabled = false;

const THEMES = {
  default: {
    bg: '#000',
    wallDark: '#1f2a4a', wallMid: '#2c3a60', wallShadow: '#1a2440',
    floor: null, // transparent (use bg)
  },
  tomb: {
    bg: '#0a0805',
    wallDark: '#3a2818', wallMid: '#5a4028', wallShadow: '#1c0e06',
    floor: '#1c1410', // warm Mazarbul flagstone
    tombStone: '#7a6248', tombHighlight: '#9c7e58', tombShadow: '#3a2c1c',
  },
  forest: {
    bg: '#06100a',
    wallDark: '#091808', wallMid: '#14241a', wallShadow: '#040a06',
    floor: '#1a2814',  // mossy forest floor
    bushDark: '#1f3a1c', bushLight: '#3a6a32',
    logDark: '#3a2410', logLight: '#7a4a20',
    chasmDark: '#0a1c3a', chasmMid: '#1a3a6a', chasmLight: '#3868a8', // river water
    boatDark: '#9090a0', boatLight: '#e8e8f0',
  },
  marsh: {
    bg: '#080a06',
    wallDark: '#0a0e08', wallMid: '#16201a', wallShadow: '#03050a',
    floor: '#1c2218',  // murky peat
    // Stagnant corpse-water — dark teal/black with greenish sheen.
    chasmDark: '#04100c', chasmMid: '#0a1a18', chasmLight: '#1a3028',
    peatDark: '#1c2218', peatMid: '#2a3424', peatHi: '#3a4a30',
    sinkDark: '#16201a', sinkMid: '#243024', sinkHi: '#36482e',
    fogColor: 'rgba(8, 14, 10, 0.78)',
    goalGlow: '#a8e0a0',
  },
  osgiliath: {
    // L7 Osgiliath — ruined Gondorian river-city. Pale broken stone, ash sky,
    // dark river water on the east edge; bridge planks read as worn stone.
    bg: '#0a0a10',
    wallDark: '#2a2620', wallMid: '#4a4438', wallShadow: '#161410',
    floor: '#3a3830',         // cracked stone plaza
    chasmDark: '#04080e', chasmMid: '#0c1428', chasmLight: '#1c2c50', // deep river
    wadeDark: '#10202c', wadeMid: '#1c364a', wadeHi: '#3a5e7a',       // shallow water
    bridgeDark: '#5a5044', bridgeMid: '#7a6e5c', bridgeHi: '#9a8e7c', // stone planks
    rubbleDark: '#3a3428', rubbleMid: '#5a4e3c', rubbleHi: '#7a6e58', // cover piles
    sewerDark: '#0a0608', sewerArch: '#3a302a',
  },
  cirith: {
    // L8 Cirith Ungol — Mordor mountains: black volcanic rock layered over
    // deep midnight-blue void. Stair stones read as pale weathered grey;
    // void tiles get jagged peak silhouettes (drawn separately, see below).
    bg: '#04060c',
    wallDark: '#08080e', wallMid: '#10101a', wallShadow: '#020308',
    floor: '#2a2a30',                                                    // dark rocky stair base
    stairDark: '#1a1a20', stairMid: '#3a3a44', stairHi: '#5a5a64',       // chiseled rock layers
    chasmDark: '#02040a', chasmMid: '#08101c', chasmLight: '#1a2238',    // midnight Mordor void
    peakDark: '#000000', peakMid: '#0a0a14',                             // jagged rock silhouettes
    crumbleDark: '#3a322a', crumbleMid: '#7a6a58', crumbleHi: '#a89684', // cracked stone
    crumbleWarn: '#a83020',                                              // shake-warning tint
    lembasDark: '#3a3018', lembasMid: '#a89048', lembasHi: '#e8d680',    // wrapped leaf bundle
    watcherDark: '#0a0810', watcherMid: '#1a1820', watcherHi: '#322830', // statue silhouette
    tunnelMouth: '#000000',
  },
  tower: {
    // L10 The Tower (Cirith Ungol) — a black basalt watchtower lit red from
    // within. Rough mortared blocks, torchlit ember glow, a black drop off the
    // parapets. The decor motifs (chains, hanging meat, weapon racks, armor,
    // spider-webs, bones, stray dogs, iron doors) are drawn procedurally in the
    // tower render pass; these are the base palette + named accent colors.
    bg: '#06040a',
    wallDark: '#100a0c', wallMid: '#221a1c', wallShadow: '#060305',   // basalt blocks
    wallMortar: '#0a0608',                                            // mortar joints
    floor: '#241e20',                                                 // dark flagstone
    floorGrime: '#1a1416', floorHi: '#3a302e',                        // grime + worn highlight
    stairDark: '#1c1618', stairMid: '#3a3032', stairHi: '#5a4a48',    // worn stone steps
    chasmDark: '#020104', chasmMid: '#0a0608', chasmLight: '#160c0e', // the black drop
    ember: '#c8501c', emberHi: '#ff9a40', emberDim: '#5a1c0c',        // torch / brazier glow
    blood: '#5a0e10', bloodDark: '#2a0608',                           // stains + hanging meat
    iron: '#3a3640', ironHi: '#5a5664',                               // chains, weapons, bars
    bone: '#cabfa0', boneDark: '#6a6048',                             // bones + skulls
    web: '#b0acc4',                                                   // spider-webs in the corners
    wood: '#3a2410', woodHi: '#5a3818',                               // barrels, hafts
    dogFur: '#2a2420', dogFurHi: '#4a4038',                           // mangy stray hounds
    watcherDark: '#0a0810', watcherMid: '#1a1820', watcherHi: '#322830',
    cellGlow: '#e8c060',                                              // Frodo's cell beacon
  },
  shelob: {
    // L9 Shelob's Lair — pitch-black cavern with faint phosphor-lichen
    // accents on the walls. Floor reads as dark matted silk + dust; webs
    // are pale silvery strands; egg sacs are pale greenish growths.
    // Most of the level renders dark by default — the fog-of-war pass
    // (next step) will overpaint everything outside Frodo's lit radius.
    bg: '#020306',
    wallDark: '#08070a', wallMid: '#14121a', wallShadow: '#020205',
    wallLichenDim:   '#0e2a18',   // dark phosphor-green flecks on cave walls
    wallLichenLit:   '#3a7a5a',   // brighter flecks (renders in lit radius)
    floor:           '#1a161a',   // matted silk + dust
    floorDust:       '#26201e',
    webDim:          '#2a2632',   // web strands in fog
    webLit:          '#a8a4c8',   // pale silver web strands in lit radius
    webPhial:        '#dce0ff',   // shimmer under Phial light (later step)
    eggSacDark:      '#1a2014',   // pale greenish growth shadow
    eggSacMid:       '#3a4a2a',
    eggSacHi:        '#7a8a4a',
    torchFlame:      '#ffb060',
    torchHandle:     '#5a3a1a',
    phialDark:       '#3a4a6c',   // Phial of Galadriel — Eärendil's star
    phialMid:        '#a8c0e8',
    phialHi:         '#ffffff',
    shelobBody:      '#040406',   // near-black silhouette
    shelobLeg:       '#0a080c',
    shelobEye:       '#7afcb8',   // pale-green compound eye glow
    goalGlow:        '#f8e8b0',   // daylight slit at the exit
  },
  gate: {
    // L5 Black Gate — dead basalt plain under a smoke-red sky. The path is
    // smooth trodden ash (lighter floor tint); hill terrain is darker,
    // rougher rock. The gate iron is near-black; the opening reads as a
    // dark threshold with pulsing red glow.
    bg: '#0a0805',
    wallDark: '#1a1612', wallMid: '#2c2620', wallShadow: '#0a0805',
    floor: '#3a2e22',  // trodden ash path — lighter than hills
    ironDark: '#08070a', ironMid: '#1c1a20', ironHi: '#322830',
    ironGlow: '#a82010',
    hillDark: '#1a1612', hillMid: '#2a221a', hillHi: '#3a3026',
    lookoutGlow: '#e8c060',
  },
};

// Nazgûl-on-fell-beast silhouette. `t` is the [0..1] fraction of ring time
// elapsed — the shadow sweeps from off-screen left to off-screen right over
// that span, with wings flapping at ~3Hz. Pure dark ellipses; reads as a
// passing horror, not a sprite.
function drawNazgulShadow(ctx, vw, vh, t, now) {
  const shadowW = 520;
  const cx = -shadowW / 2 + (vw + shadowW) * t;
  const cy = vh * 0.38;
  const flap = Math.sin(now / 180);
  const wingY = flap * 10;
  const wingScale = 1 + flap * 0.18;

  ctx.save();
  ctx.globalAlpha = 0.6;
  ctx.fillStyle = '#000';

  // Inner wings.
  ctx.beginPath();
  ctx.ellipse(cx - 80, cy + wingY, 85 * wingScale, 28 * wingScale, -0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(cx + 80, cy + wingY, 85 * wingScale, 28 * wingScale, 0.18, 0, Math.PI * 2);
  ctx.fill();

  // Mid wings.
  ctx.beginPath();
  ctx.ellipse(cx - 155, cy + wingY - 14, 65 * wingScale, 20 * wingScale, -0.42, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(cx + 155, cy + wingY - 14, 65 * wingScale, 20 * wingScale, 0.42, 0, Math.PI * 2);
  ctx.fill();

  // Wing tips — knuckled out to the sides, even more rotated.
  ctx.beginPath();
  ctx.ellipse(cx - 215, cy + wingY - 32, 34 * wingScale, 11 * wingScale, -0.65, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(cx + 215, cy + wingY - 32, 34 * wingScale, 11 * wingScale, 0.65, 0, Math.PI * 2);
  ctx.fill();

  // Body, head, tail — drawn last so they overlap the wing roots.
  ctx.beginPath();
  ctx.ellipse(cx, cy, 26, 60, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(cx, cy - 55, 13, 19, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(cx, cy + 70, 9, 28, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

// SMB-style replay: every recorded attempt is drawn as a faded Frodo at its
// `replayFrame`-th sample (clamped to the last sample so failed runs freeze
// at the death position). The winning attempt renders at full opacity on
// top. Camera follows the winner (see updateReplay).
function drawReplayGhosts() {
  // Live ghost still mid-run: upright sprite at the current sample.
  const drawLive = (sample, sprite, alpha) => {
    if (!sample || !sprite) return;
    ctx.globalAlpha = alpha;
    ctx.drawImage(sprite, Math.round(sample.x - TILE / 2), Math.round(sample.y - TILE / 2));
  };
  // Finished ghost: collapsed on the tile where they died. Rotated 90° (lying
  // on his right side) with a small dark stain underneath so the death pose
  // reads at a glance versus a still-running ghost frozen mid-step.
  const drawDead = (sample, sprite, alpha) => {
    if (!sample || !sprite) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(Math.round(sample.x), Math.round(sample.y) + Math.floor(TILE / 6));
    ctx.fillStyle = '#100604';
    ctx.beginPath();
    ctx.ellipse(0, Math.floor(TILE / 3), TILE * 0.45, TILE * 0.18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(Math.PI / 2);
    ctx.drawImage(sprite, -TILE / 2, -TILE / 2);
    ctx.restore();
  };
  const drawAttempt = (a, alpha) => {
    const finished = game.replayFrame >= a.samples.length;
    const idx = Math.min(game.replayFrame, a.samples.length - 1);
    const sample = a.samples[Math.max(0, idx)];
    if (finished) drawDead(sample, a.sprite, alpha);
    else drawLive(sample, a.sprite, alpha);
  };
  for (let i = 0; i < game.attempts.length; i++) {
    if (i === game.winnerIdx) continue;
    drawAttempt(game.attempts[i], 0.45);
  }
  // Winner is always alive at the end, so render with the live pose at full alpha.
  if (game.winnerIdx >= 0) {
    const a = game.attempts[game.winnerIdx];
    const idx = Math.min(game.replayFrame, a.samples.length - 1);
    drawLive(a.samples[Math.max(0, idx)], a.sprite, 1);
  }
  ctx.globalAlpha = 1;
}

function render() {
  const theme = THEMES[game.theme] || THEMES.default;
  const vh = game.viewportH || HEIGHT;
  const vw = game.viewportW || WIDTH;
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, vw, vh);

  if (!game.maze) return;

  // World rendering is offset by the camera. Tall maps (L3) scroll
  // vertically; wide maps (L4 Dead Marshes) scroll horizontally. For maps
  // that fit, both camera offsets stay 0 and this is a no-op.
  // Screen shake — small random pixel-offset on the world transform while
  // game.shake > 0. Decay happens in update(); during replay shake is 0.
  let shakeX = 0, shakeY = 0;
  if (game.shake > 0) {
    const mag = Math.min(6, game.shake);
    shakeX = (Math.random() - 0.5) * mag * 2;
    shakeY = (Math.random() - 0.5) * mag * 2;
  }
  ctx.save();
  ctx.translate(-game.cameraX + shakeX, -game.cameraY + shakeY);

  // Floor tint for every walkable tile (theme-driven; default = no tint).
  if (theme.floor) {
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (game.maze[y][x] === 0) {
          ctx.fillStyle = theme.floor;
          ctx.fillRect(x * TILE, y * TILE, TILE, TILE);
        }
      }
    }
  }

  // L8 — rocky stair texture. After the flat dark-grey floor base, paint a
  // deterministic chiseled-rock pattern on every walkable tile (chasm tiles
  // get overpainted by the void render below, so it's safe to draw on them
  // here — the rock won't actually show through). Crumble + lembas + goal
  // tiles get their own custom render later that overrides this layer.
  if (game.mode === 'cirith') {
    const sDark = theme.stairDark || '#1a1a20';
    const sMid  = theme.stairMid  || '#3a3a44';
    const sHi   = theme.stairHi   || '#5a5a64';
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (game.maze[y][x] !== 0) continue;
        // Skip chasm tiles — the void/mountain render below replaces them.
        if (game.chasmTiles && game.chasmTiles.has(`${x},${y}`)) continue;
        const px2 = x * TILE, py2 = y * TILE;
        const seed = (x * 73 + y * 131) & 0xff;
        // Layered rock face — dark base with mid-tone chunks and a couple of
        // lighter chip highlights so it reads as broken stone, not flat fill.
        ctx.fillStyle = sDark;
        ctx.fillRect(px2 + 1, py2 + 1, TILE - 2, TILE - 2);
        ctx.fillStyle = sMid;
        ctx.fillRect(px2 + 3, py2 + 3, TILE - 6, TILE - 6);
        // Chiseled corner notches (varied by seed)
        ctx.fillStyle = sDark;
        const n = seed % 4;
        if (n === 0) { ctx.fillRect(px2 + 4, py2 + 4, 5, 4); ctx.fillRect(px2 + TILE - 10, py2 + TILE - 9, 6, 4); }
        if (n === 1) { ctx.fillRect(px2 + TILE - 11, py2 + 4, 6, 5); ctx.fillRect(px2 + 5, py2 + TILE - 8, 5, 4); }
        if (n === 2) { ctx.fillRect(px2 + 6, py2 + 10, 4, 4); ctx.fillRect(px2 + TILE - 12, py2 + 14, 5, 4); }
        if (n === 3) { ctx.fillRect(px2 + 10, py2 + 6, 6, 3); ctx.fillRect(px2 + 8, py2 + TILE - 10, 5, 4); }
        // Two small light highlights — rocky chips catching the dim light.
        ctx.fillStyle = sHi;
        const h1x = (seed * 3) % (TILE - 10) + 4;
        const h1y = (seed * 5) % (TILE - 10) + 4;
        ctx.fillRect(px2 + h1x, py2 + h1y, 2, 2);
        const h2x = (seed * 7) % (TILE - 10) + 4;
        const h2y = (seed * 11) % (TILE - 10) + 4;
        ctx.fillRect(px2 + h2x, py2 + h2y, 2, 1);
      }
    }
  }

  // L6 — rocky ridge above the V. Rows 0–5 paint over the mossy forest
  // floor with a stone palette + crag flecks so the elevation reads as
  // weathered Gondorian highland. Per-row gradient: row 5 (touching the
  // forest below) blends green-tinted mossy stone into the rock; row 0
  // (the summit) is the darkest, coldest grey. Linear interp between
  // a "bottom" mossy-stone palette and a "top" cold-stone palette.
  if (game.mode === 'forest') {
    const lerp = (a, b, t) => Math.round(a + (b - a) * t);
    const mix = (c1, c2, t) => {
      const p = (c) => [parseInt(c.slice(1,3),16), parseInt(c.slice(3,5),16), parseInt(c.slice(5,7),16)];
      const [r1,g1,b1] = p(c1), [r2,g2,b2] = p(c2);
      const r = lerp(r1,r2,t), g = lerp(g1,g2,t), b = lerp(b1,b2,t);
      return `rgb(${r},${g},${b})`;
    };
    // Top of ridge (y=0) ↔ bottom (y=5). Bottom palette mixes forest moss
    // into the stone; top palette is colder and darker.
    const baseTop = '#22201c', baseBot = '#3a4030';
    const midTop  = '#34302a', midBot  = '#566450';
    const speckTop = '#0e0e0a', speckBot = '#1a2818';
    const hiTop   = '#4a4438', hiBot   = '#7a8a6c';
    for (let y = 0; y <= 5; y++) {
      const t = y / 5;  // 0 at top → 1 at bottom (closer to forest)
      const base = mix(baseTop, baseBot, t);
      const mid  = mix(midTop, midBot, t);
      const spk  = mix(speckTop, speckBot, t);
      const hi   = mix(hiTop, hiBot, t);
      for (let x = 0; x < COLS; x++) {
        if (game.maze[y][x] !== 0) continue;
        const px = x * TILE, py = y * TILE;
        ctx.fillStyle = base;
        ctx.fillRect(px, py, TILE, TILE);
        ctx.fillStyle = mid;
        ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
        // Deterministic speckle so the stone looks weathered, not flat.
        const seed = (x * 53 + y * 19) & 31;
        ctx.fillStyle = spk;
        ctx.fillRect(px + 4 + (seed & 7), py + 5 + ((seed >> 2) & 7), 3, 2);
        ctx.fillRect(px + 16 + ((seed >> 1) & 7), py + 18 + ((seed >> 3) & 7), 3, 2);
        ctx.fillStyle = hi;
        ctx.fillRect(px + 22 + ((seed >> 2) & 5), py + 9 + ((seed >> 4) & 5), 2, 2);
      }
    }
  }

  // Spawn-room floor (classic mode only — marks where Frodo started).
  if (game.roomCenter) {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const x = game.roomCenter.x + dx, y = game.roomCenter.y + dy;
        ctx.fillStyle = '#1d3624';
        ctx.fillRect(x * TILE, y * TILE, TILE, TILE);
        ctx.fillStyle = '#2a4a32';
        ctx.fillRect(x * TILE + 3, y * TILE + 3, TILE - 6, TILE - 6);
      }
    }
  }

  // Walls + tomb tiles. 'T' tiles in the layout are still walls collision-wise
  // but rendered as a stone sarcophagus. Trees / bushes / logs are walls too,
  // but their distinctive sprites are drawn in a later pass so we skip them
  // here.
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      if (game.maze[y][x] !== 1) continue;
      const layoutCh = game.layout ? game.layout[y]?.[x] : null;
      if (layoutCh === 'O' || layoutCh === 'b' || layoutCh === 'l') continue;
      if (layoutCh === 'G' || layoutCh === 'o' || layoutCh === 'X') continue;  // Gate iron / opening / impassable rock — own passes.
      if (layoutCh === 'M' || layoutCh === 't') continue;  // L7 marble house / torch — own passes.
      if (layoutCh === 'Y') continue;  // L8 Watcher statue — own pass below.
      if (game.mode === 'shelob' && layoutCh === 'e') continue;  // L9 egg sac — own pass below.
      const isTomb = layoutCh === 'T';
      if (isTomb) {
        ctx.fillStyle = theme.tombShadow || '#3a2c1c';
        ctx.fillRect(x * TILE, y * TILE, TILE, TILE);
        ctx.fillStyle = theme.tombStone || '#7a6248';
        ctx.fillRect(x * TILE + 2, y * TILE + 2, TILE - 4, TILE - 4);
        ctx.fillStyle = theme.tombHighlight || '#9c7e58';
        ctx.fillRect(x * TILE + 4, y * TILE + 4, TILE - 8, 3);
      } else {
        ctx.fillStyle = theme.wallDark;
        ctx.fillRect(x * TILE, y * TILE, TILE, TILE);
        ctx.fillStyle = theme.wallMid;
        ctx.fillRect(x * TILE + 1, y * TILE + 1, TILE - 2, TILE - 2);
        ctx.fillStyle = theme.wallShadow;
        ctx.fillRect(x * TILE + 2, y * TILE + TILE - 4, TILE - 4, 2);
      }
    }
  }

  // L10 The Tower (Cirith Ungol) — the watchtower interior. A dark basalt
  // shaft lit red from within: mortared blocks hung with chains, weapon racks,
  // armor, hanging meat, spider-webs and mounted bones; flagstone floors strewn
  // with rubble, bones and old blood; mangy stray dogs scavenging the lower
  // landings; iron faction-doors and arrow-slits in the walls; a parapet
  // walkway over a black drop; the flaming barrel chute on the stair-fall; and
  // Frodo's barred cell at the summit. Decor is deterministic (seeded per tile)
  // so it never shimmers — only torch/ember glow flickers with time. Lembas and
  // Ring pickups are painted last so they always read on top (this is also what
  // fixes them not showing: tower mode had no render pass before).
  if (game.mode === 'tower') {
    const now = performance.now();
    const T = theme;
    const seedAt = (x, y) => (x * 73 + y * 131 + ((x * 7 + 3) ^ (y * 13))) >>> 0;
    const X0 = (x) => x * TILE, Y0 = (y) => y * TILE;
    const isWalk = (x, y) => x >= 0 && x < COLS && y >= 0 && y < ROWS && game.maze[y][x] === 0;
    const inSet = (s, x, y) => s && s.has(`${x},${y}`);
    const H = TILE / 2;

    // ---- decor motif painters (X,Y = tile top-left) ----
    const drawMortar = (X, Y) => {
      ctx.fillStyle = T.wallMortar;
      ctx.fillRect(X, Y + TILE - 1, TILE, 1);                 // course seam
      ctx.fillRect(X + TILE - 1, Y, 1, TILE);
      const off = ((Y / TILE) & 1) ? H : 0;                   // staggered vertical joint
      ctx.fillRect(X + off, Y, 1, H);
    };
    const drawBrazier = (X, Y) => {
      const fl = 0.6 + 0.4 * Math.sin(now / 180 + X);
      ctx.fillStyle = T.iron;     ctx.fillRect(X + H - 4, Y + 14, 8, 4);
      ctx.fillStyle = T.emberDim; ctx.fillRect(X + H - 5, Y + 8, 10, 7);
      ctx.fillStyle = T.ember;    ctx.fillRect(X + H - 4, Y + 6, 8, 7);
      ctx.fillStyle = `rgba(255,154,64,${fl})`; ctx.fillRect(X + H - 2, Y + 3, 4, 7);
      ctx.fillStyle = `rgba(200,80,28,${0.18 * fl})`; ctx.fillRect(X - 2, Y - 2, TILE + 4, TILE + 4);
    };
    const drawChains = (X, Y) => {
      ctx.fillStyle = T.iron;
      const cx = X + 6 + (seedAt(X, Y) % 6);
      for (let i = 0; i < TILE - 4; i += 5) { ctx.fillRect(cx, Y + i, 3, 3); ctx.fillRect(cx + 1, Y + i + 3, 1, 2); }
      ctx.fillStyle = T.ironHi; ctx.fillRect(cx, Y + 1, 1, 1);
    };
    const drawMeat = (X, Y) => {
      ctx.fillStyle = T.iron;      ctx.fillRect(X + H - 1, Y + 2, 2, 6);     // hook
      ctx.fillStyle = T.bloodDark; ctx.fillRect(X + H - 5, Y + 7, 11, 12);
      ctx.fillStyle = T.blood;     ctx.fillRect(X + H - 4, Y + 8, 9, 9);
      ctx.fillStyle = '#7a1a1c';   ctx.fillRect(X + H - 2, Y + 10, 4, 3);    // marbled fat
      ctx.fillStyle = T.bone;      ctx.fillRect(X + H - 1, Y + 16, 2, 3);    // bone end
    };
    const drawWeapons = (X, Y) => {
      ctx.fillStyle = T.ironHi; ctx.fillRect(X + 5, Y + 4, 2, TILE - 10);    // blade
      ctx.fillStyle = T.iron;   ctx.fillRect(X + TILE - 8, Y + 4, 2, TILE - 10);  // spear
      ctx.fillStyle = T.wood;   ctx.fillRect(X + 3, Y + TILE - 8, 8, 2); ctx.fillRect(X + TILE - 11, Y + TILE - 8, 8, 2);
      ctx.fillStyle = T.ironHi; ctx.fillRect(X + 5, Y + 3, 2, 2); ctx.fillRect(X + TILE - 8, Y + 3, 2, 2);
    };
    const drawArmor = (X, Y) => {                                            // orc helm
      ctx.fillStyle = T.iron;   ctx.fillRect(X + H - 6, Y + 8, 12, 9); ctx.fillRect(X + H - 5, Y + 5, 10, 4);
      ctx.fillStyle = T.ironHi; ctx.fillRect(X + H - 5, Y + 9, 10, 2);       // brow ridge
      ctx.fillStyle = T.wallShadow; ctx.fillRect(X + H - 3, Y + 12, 2, 3); ctx.fillRect(X + H + 1, Y + 12, 2, 3);  // eye slits
    };
    const drawWeb = (X, Y) => {                                             // corner spider-web
      ctx.fillStyle = T.web; ctx.globalAlpha = 0.5;
      for (let r = 4; r < TILE; r += 5) { ctx.fillRect(X + 1, Y + r, r, 1); ctx.fillRect(X + r, Y + 1, 1, r); }
      ctx.fillRect(X + 1, Y + 1, TILE - 2, 1);
      for (let i = 2; i < TILE - 2; i += 3) ctx.fillRect(X + i, Y + i, 1, 1);
      ctx.globalAlpha = 1;
    };
    const drawBones = (X, Y) => {                                           // mounted skull
      ctx.fillStyle = T.bone; ctx.fillRect(X + H - 4, Y + 5, 9, 8); ctx.fillRect(X + H - 3, Y + 13, 7, 2);
      ctx.fillStyle = T.wallShadow; ctx.fillRect(X + H - 2, Y + 7, 2, 3); ctx.fillRect(X + H + 1, Y + 7, 2, 3);
      ctx.fillStyle = T.boneDark; ctx.fillRect(X + 3, Y + TILE - 7, TILE - 6, 2);
    };
    const drawRubbleWall = (X, Y) => {
      const s = seedAt(X, Y);
      ctx.fillStyle = T.wallShadow;
      ctx.fillRect(X + 3 + (s % 6), Y + 5 + ((s >> 3) % 6), 5, 4);
      ctx.fillRect(X + TILE - 10 - ((s >> 2) % 5), Y + TILE - 9 - ((s >> 4) % 5), 6, 4);
      ctx.fillStyle = T.floorHi; ctx.fillRect(X + 6 + (s % 5), Y + 9, 2, 2);
    };
    const drawBanner = (X, Y) => {                                          // Saruman/Sauron banner w/ white hand
      ctx.fillStyle = T.wood; ctx.fillRect(X + 3, Y + 2, TILE - 6, 2);      // hanging rail
      ctx.fillStyle = '#14100f'; ctx.fillRect(X + 5, Y + 4, TILE - 10, TILE - 7);
      ctx.fillStyle = '#d8d2c4';                                           // white hand
      ctx.fillRect(X + H - 1, Y + 8, 2, 7);
      ctx.fillRect(X + H - 4, Y + 9, 2, 4); ctx.fillRect(X + H + 2, Y + 9, 2, 4);
      ctx.fillRect(X + H - 2, Y + 9, 1, 5); ctx.fillRect(X + H + 1, Y + 9, 1, 5);
    };
    const drawSkullSpikes = (X, Y) => {                                     // severed heads on iron spikes
      ctx.fillStyle = T.iron;                                              // three spikes
      for (const sx of [X + 4, X + H - 1, X + TILE - 7]) ctx.fillRect(sx, Y + 9, 2, TILE - 9);
      for (const [sx, sy] of [[X + 2, Y + 5], [X + H - 4, Y + 2], [X + TILE - 10, Y + 6]]) {
        ctx.fillStyle = T.bone;       ctx.fillRect(sx, sy, 7, 7); ctx.fillRect(sx + 1, sy + 7, 5, 2);  // skull + jaw
        ctx.fillStyle = T.wallShadow; ctx.fillRect(sx + 1, sy + 2, 2, 3); ctx.fillRect(sx + 4, sy + 2, 2, 3);  // sockets
        ctx.fillStyle = T.boneDark;   ctx.fillRect(sx + 3, sy + 5, 1, 2);
      }
    };
    const drawShields = (X, Y) => {                                         // mounted orc shields
      ctx.fillStyle = T.iron; ctx.fillRect(X + 3, Y + 5, 6, 9); ctx.fillRect(X + 4, Y + 4, 4, 11);
      ctx.fillStyle = T.ironHi; ctx.fillRect(X + 5, Y + 8, 2, 2);
      ctx.fillStyle = T.wood; ctx.fillRect(X + TILE - 10, Y + 7, 6, 9); ctx.fillRect(X + TILE - 9, Y + 6, 4, 11);
      ctx.fillStyle = T.rust || '#6a4a2a'; ctx.fillRect(X + TILE - 8, Y + 10, 2, 2);
    };
    // pick a wall motif, biased by altitude band so floors feel distinct
    const WALL_MOTIFS = [drawChains, drawMeat, drawWeapons, drawArmor, drawWeb, drawBones, drawBanner, drawSkullSpikes, drawShields];
    const wallMotif = (X, Y, band) => WALL_MOTIFS[((seedAt(X, Y) >> 2) + band) % WALL_MOTIFS.length](X, Y);

    // furniture / impassable objects ('='): one map tile, but rendered OVERSIZE
    // and high-contrast (a dark outline behind + a bright highlight) so it pops
    // off the screen as an obvious solid blockage. Pieces bleed several px past
    // the tile edge. `box` paints an outlined, highlighted slab.
    const box = (x, y, w, h, fill, hi) => {
      ctx.fillStyle = T.wallShadow; ctx.fillRect(x - 1, y - 1, w + 2, h + 2);  // outline
      ctx.fillStyle = fill;         ctx.fillRect(x, y, w, h);
      if (hi) { ctx.fillStyle = hi; ctx.fillRect(x + 1, y + 1, w - 2, 2); }    // top highlight
    };
    const drawFurniture = (X, Y) => {
      const s = seedAt(X, Y);
      ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(X - 3, Y + TILE - 5, TILE + 6, 6);  // contact shadow
      switch (s % 6) {
        case 0: {  // big crate stack — fills the tile, a second crate stacked above
          box(X - 2, Y + 4, TILE + 4, TILE - 4, T.wood, T.woodHi);
          ctx.fillStyle = T.wallShadow; ctx.fillRect(X - 2, Y + H + 2, TILE + 4, 2); ctx.fillRect(X + H - 1, Y + 4, 2, TILE - 4);
          box(X + 2, Y - 8, TILE - 8, 16, T.wood, T.woodHi);                  // upper crate bleeds over the top
          ctx.fillStyle = T.wallShadow; ctx.fillRect(X + 4, Y - 2, TILE - 12, 1);
          break;
        }
        case 1: {  // heavy table / butcher's bench — wide top + thick legs
          ctx.fillStyle = T.wood; ctx.fillRect(X + 3, Y + 14, 5, TILE - 12); ctx.fillRect(X + TILE - 8, Y + 14, 5, TILE - 12);  // legs
          box(X - 3, Y + 6, TILE + 6, 9, T.wood, T.woodHi);                   // tabletop overhangs
          ctx.fillStyle = T.blood; ctx.fillRect(X + 4, Y + 8, 9, 4);          // gore on the bench
          ctx.fillStyle = T.ironHi; ctx.fillRect(X + TILE - 14, Y + 2, 3, 9); ctx.fillRect(X + TILE - 16, Y + 2, 7, 3);  // cleaver
          break;
        }
        case 2: {  // big anvil on a stump
          ctx.fillStyle = T.wood; box(X + 5, Y + TILE - 12, TILE - 10, 12, T.wood, T.woodHi);  // stump
          box(X + 2, Y + 13, TILE - 4, 8, T.iron, T.ironHi);                  // anvil body
          ctx.fillStyle = T.iron; ctx.fillRect(X - 2, Y + 9, 16, 6);          // horn bleeds left
          ctx.fillStyle = T.wallShadow; ctx.fillRect(X - 2, Y + 14, 16, 1);
          ctx.fillStyle = T.ironHi; ctx.fillRect(X + 2, Y + 10, 8, 1);
          break;
        }
        case 3: {  // two tall barrels, full tile height + a bit over
          for (const bx of [X - 1, X + H]) {
            box(bx, Y - 3, H - 1, TILE + 3, T.wood, T.woodHi);
            ctx.fillStyle = T.iron; ctx.fillRect(bx, Y + 2, H - 1, 2); ctx.fillRect(bx, Y + H, H - 1, 2); ctx.fillRect(bx, Y + TILE - 4, H - 1, 2);
          }
          break;
        }
        case 4: {  // weapon stand — tall spears/axes jutting above the tile
          box(X - 2, Y + TILE - 9, TILE + 4, 9, T.wood, T.woodHi);            // base
          for (const sx of [X + 3, X + 9, X + 15, X + 21, X + 27]) {
            ctx.fillStyle = T.wood;   ctx.fillRect(sx, Y - 6, 2, TILE - 2);   // haft
            ctx.fillStyle = T.ironHi; ctx.fillRect(sx - 1, Y - 9, 4, 5);      // spearhead bleeds up
          }
          break;
        }
        default: { // big iron-bound chest
          box(X - 2, Y + 8, TILE + 4, TILE - 8, T.wood, null);
          ctx.fillStyle = T.wallShadow; ctx.fillRect(X - 2, Y + 4, TILE + 4, 6);   // domed lid
          ctx.fillStyle = T.wood;       ctx.fillRect(X - 1, Y + 5, TILE + 2, 4);
          ctx.fillStyle = T.iron;       ctx.fillRect(X - 2, Y + 16, TILE + 4, 3); ctx.fillRect(X + 2, Y + 8, 3, TILE - 8); ctx.fillRect(X + TILE - 5, Y + 8, 3, TILE - 8);
          ctx.fillStyle = T.ironHi;     ctx.fillRect(X + H - 2, Y + 15, 4, 5);     // lock
        }
      }
    };

    // ---- floor: flagstone seams + grime, scattered rubble / bone / blood ----
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (game.maze[y][x] !== 0) continue;
        if (inSet(game.chasmTiles, x, y)) continue;            // void — drawn later
        if (inSet(game.towerParapetTiles, x, y)) continue;     // parapet — own pass
        if (inSet(game.towerStairTiles, x, y)) continue;       // stairs — own pass
        if (inSet(game.towerDoorwayTiles, x, y)) continue;     // archway doorway — own pass
        const X = X0(x), Y = Y0(y), s = seedAt(x, y);
        ctx.fillStyle = T.floorGrime;
        ctx.fillRect(X, Y + TILE - 1, TILE, 1); ctx.fillRect(X + TILE - 1, Y, 1, TILE);   // flagstone seam
        if (s % 3 === 0) { ctx.fillStyle = T.floorGrime; ctx.fillRect(X + 3 + (s % 8), Y + 4 + ((s >> 3) % 8), 6, 4); }
        if (s % 4 === 1) { ctx.fillStyle = T.floorHi; ctx.fillRect(X + 5 + (s % 6), Y + 6, 3, 2); }
        if (s % 7 === 0) { ctx.fillStyle = T.stairMid; ctx.fillRect(X + 6 + (s % 6), Y + 14, 3, 3); ctx.fillRect(X + 10, Y + 17, 2, 2); }  // rubble
        if (s % 11 === 2) { ctx.fillStyle = T.bloodDark; ctx.fillRect(X + 4, Y + 8 + (s % 6), 8, 5); ctx.fillStyle = T.blood; ctx.fillRect(X + 6, Y + 10, 4, 3); }  // old blood
        if (s % 13 === 5) { ctx.fillStyle = T.bone; ctx.fillRect(X + 8, Y + 12, 6, 2); ctx.fillRect(X + 8, Y + 11, 2, 4); }  // bone fragment
      }
    }

    // ---- walls: mortared basalt courses + hung decor on lane-facing blocks ----
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (game.maze[y][x] !== 1) continue;
        if (inSet(game.cirithWatcherTiles, x, y)) continue;    // Watcher — own pass
        if (inSet(game.towerDoorTiles, x, y)) continue;        // faction door — own pass
        if (inSet(game.towerSlitTiles, x, y)) continue;        // slit — own pass
        if (inSet(game.towerFurnitureTiles, x, y)) continue;   // furniture — own pass
        const X = X0(x), Y = Y0(y);
        drawMortar(X, Y);
        if (!(isWalk(x - 1, y) || isWalk(x + 1, y) || isWalk(x, y - 1) || isWalk(x, y + 1))) continue;  // only lane-facing blocks
        const s = seedAt(x, y);
        if (y % 5 === 0 && s % 2 === 0) { drawBrazier(X, Y); continue; }     // regular torches → "lit from within"
        if (s % 3 !== 0) { if (s % 6 === 1) drawRubbleWall(X, Y); continue; }  // mostly plain stone
        wallMotif(X, Y, (y / 11) | 0);                                       // motif set shifts per floor band
      }
    }

    // ---- furniture / impassable objects: clearly-solid in-room blockages ----
    if (game.towerFurnitureTiles) {
      for (const key of game.towerFurnitureTiles) {
        const [x, y] = key.split(',').map(Number);
        drawFurniture(X0(x), Y0(y));
      }
    }

    // ---- archway doorways between rooms (1-3 wide) — distinct from the
    // ground-floor faction doors and from the stair-fall's stone steps ----
    if (game.towerDoorwayTiles) {
      for (const key of game.towerDoorwayTiles) {
        const [x, y] = key.split(',').map(Number);
        const X = X0(x), Y = Y0(y);
        ctx.fillStyle = '#000'; ctx.fillRect(X, Y, TILE, TILE);             // dark passage
        ctx.fillStyle = T.stairMid;                                        // worn threshold underfoot
        ctx.fillRect(X + 1, Y + TILE - 6, TILE - 2, 6);
        ctx.fillStyle = T.wallShadow;                                      // arch jambs (only where a wall abuts)
        if (!inSet(game.towerDoorwayTiles, x - 1, y) && !isWalk(x - 1, y)) ctx.fillRect(X, Y, 3, TILE);
        if (!inSet(game.towerDoorwayTiles, x + 1, y) && !isWalk(x + 1, y)) ctx.fillRect(X + TILE - 3, Y, 3, TILE);
        ctx.fillStyle = T.stairHi; ctx.fillRect(X, Y, TILE, 3);            // stone lintel above
        ctx.fillStyle = T.wallMortar; ctx.fillRect(X, Y + 3, TILE, 1);
      }
    }

    // ---- stairs: worn stone steps ----
    if (game.towerStairTiles) {
      for (const key of game.towerStairTiles) {
        const [x, y] = key.split(',').map(Number);
        const X = X0(x), Y = Y0(y);
        ctx.fillStyle = T.stairDark; ctx.fillRect(X, Y, TILE, TILE);
        ctx.fillStyle = T.stairMid;  ctx.fillRect(X + 2, Y + 2, TILE - 4, TILE - 4);
        ctx.fillStyle = T.stairHi;   ctx.fillRect(X + 3, Y + 5, TILE - 6, 2); ctx.fillRect(X + 3, Y + 12, TILE - 6, 2);
        ctx.fillStyle = T.stairDark; ctx.fillRect(X + 3, Y + 9, TILE - 6, 2); ctx.fillRect(X + 3, Y + 16, TILE - 6, 2);
      }
    }

    // ---- parapet: switchback stone STAIRCASE over the drop. Each tread reads
    // as a step (bright nosing on the up-side, shadowed riser on the down-side),
    // with a broken iron rail on whichever edges hang over the void. ----
    if (game.towerParapetTiles) {
      for (const key of game.towerParapetTiles) {
        const [x, y] = key.split(',').map(Number);
        const X = X0(x), Y = Y0(y);
        const stepUp = inSet(game.towerParapetTiles, x, y - 1) || inSet(game.towerDoorwayTiles, x, y - 1);
        ctx.fillStyle = T.stairDark; ctx.fillRect(X, Y, TILE, TILE);
        ctx.fillStyle = T.stairMid;  ctx.fillRect(X + 1, Y + 3, TILE - 2, TILE - 5);   // tread
        ctx.fillStyle = T.stairHi;   ctx.fillRect(X + 1, Y + 3, TILE - 2, 2);          // bright nosing (up-side)
        ctx.fillStyle = T.wallShadow; ctx.fillRect(X + 1, Y + TILE - 3, TILE - 2, 2);  // riser shadow (down-side)
        if (stepUp) { ctx.fillStyle = T.stairHi; ctx.fillRect(X + 2, Y, TILE - 4, 2); } // connects to the step above
        ctx.fillStyle = T.iron;                                                        // broken rail over the void
        if (inSet(game.chasmTiles, x - 1, y)) { ctx.fillRect(X, Y + 1, 2, TILE - 2); ctx.fillRect(X, Y + 1, 2, 2); }
        if (inSet(game.chasmTiles, x + 1, y)) { ctx.fillRect(X + TILE - 2, Y + 1, 2, TILE - 2); ctx.fillRect(X + TILE - 2, Y + 1, 2, 2); }
        if (inSet(game.chasmTiles, x, y - 1)) ctx.fillRect(X + 2, Y, TILE - 4, 2);
        if (inSet(game.chasmTiles, x, y + 1)) ctx.fillRect(X + 2, Y + TILE - 2, TILE - 4, 2);
      }
    }

    // ---- spawn doors: real iron-banded doors set in the side walls that slide
    // OPEN to disgorge a fighter (no blinking — the leaf physically slides back,
    // revealing a torchlit opening, then eases shut). Tinted by faction. ----
    if (game.towerDoors) {
      for (const d of game.towerDoors) {
        const X = X0(d.x), Y = Y0(d.row);
        // open amount: creaks open before a spawn, stays open briefly after one.
        const lead = d.spawnAt - now;
        let open = (lead > 0 && lead <= TOWER_TELEGRAPH_MS) ? 1 - lead / TOWER_TELEGRAPH_MS : 0;
        const since = now - d.lastSpawnAt;
        if (since >= 0 && since < TOWER_DOOR_OPEN_MS) open = Math.max(open, 1 - since / TOWER_DOOR_OPEN_MS);
        const tint = d.faction === 'orc' ? '60,128,52' : '170,168,156';   // faction sigil colour
        // stone doorframe + arch
        ctx.fillStyle = T.wallShadow; ctx.fillRect(X, Y - 1, TILE, TILE + 2);
        ctx.fillStyle = T.stairHi;    ctx.fillRect(X + 1, Y, TILE - 2, 2);            // lintel
        // dark opening with a steady (non-pulsing) torch glow behind the door
        ctx.fillStyle = '#000';                ctx.fillRect(X + 2, Y + 2, TILE - 4, TILE - 4);
        ctx.fillStyle = 'rgba(196,80,28,0.55)'; ctx.fillRect(X + 3, Y + 6, TILE - 6, TILE - 10);
        ctx.fillStyle = 'rgba(255,150,70,0.45)'; ctx.fillRect(X + 5, Y + 9, TILE - 10, TILE - 16);
        // the sliding door leaf — covers (1-open) of the gap, slid toward the wall edge
        const inner = TILE - 4, leafW = Math.max(0, Math.round(inner * (1 - open)));
        if (leafW > 0) {
          const leafX = d.side === 'L' ? X + 2 + (inner - leafW) : X + 2;   // slides toward the outer wall
          ctx.fillStyle = T.wood;    ctx.fillRect(leafX, Y + 2, leafW, TILE - 4);
          ctx.fillStyle = T.woodHi;  ctx.fillRect(leafX, Y + 3, leafW, 2);
          ctx.fillStyle = T.iron;    ctx.fillRect(leafX, Y + 8, leafW, 2); ctx.fillRect(leafX, Y + TILE - 9, leafW, 2);  // iron bands
          ctx.fillStyle = `rgb(${tint})`; ctx.fillRect(leafX + (leafW >> 1) - 1, Y + TILE / 2 - 2, 3, 4);                // faction mark
        }
      }
    }

    // ---- arrow-slits / murder-holes: vertical slit + cross, faint light ----
    if (game.towerSlitTiles) {
      for (const key of game.towerSlitTiles) {
        const [x, y] = key.split(',').map(Number);
        const X = X0(x), Y = Y0(y);
        drawMortar(X, Y);
        const gl = 0.4 + 0.3 * Math.sin(now / 220 + x);
        ctx.fillStyle = T.wallShadow; ctx.fillRect(X + H - 2, Y + 4, 4, TILE - 8);
        ctx.fillStyle = `rgba(255,200,120,${gl})`; ctx.fillRect(X + H - 1, Y + 6, 2, TILE - 12);
        ctx.fillStyle = T.wallShadow; ctx.fillRect(X + 4, Y + H - 1, TILE - 8, 3);
      }
    }

    // ---- barrel chute: a flaming pitch-barrel cresting the stair ----
    if (game.towerBarrelChuteTiles) {
      for (const key of game.towerBarrelChuteTiles) {
        const [x, y] = key.split(',').map(Number);
        const X = X0(x), Y = Y0(y);
        ctx.fillStyle = T.wood;   ctx.fillRect(X + 4, Y + 6, TILE - 8, TILE - 10);
        ctx.fillStyle = T.woodHi; ctx.fillRect(X + 6, Y + 8, TILE - 12, TILE - 14);
        ctx.fillStyle = T.iron;   ctx.fillRect(X + 4, Y + 9, TILE - 8, 2); ctx.fillRect(X + 4, Y + TILE - 7, TILE - 8, 2);
        const fl = 0.6 + 0.4 * Math.sin(now / 150 + x);
        ctx.fillStyle = `rgba(255,154,64,${fl})`; ctx.fillRect(X + H - 3, Y + 2, 6, 6);
        ctx.fillStyle = `rgba(200,80,28,${0.2 * fl})`; ctx.fillRect(X - 2, Y - 2, TILE + 4, TILE + 4);
      }
    }

    // ---- mangy stray dogs scavenging the lower landings ----
    for (const [x, y] of [[3, 97], [14, 92], [5, 85], [12, 80], [3, 73]]) {
      if (!isWalk(x, y)) continue;
      const X = X0(x), Y = Y0(y);
      const tw = (Math.sin(now / 400 + x) > 0.6) ? 1 : 0;     // occasional tail twitch
      ctx.fillStyle = T.dogFur;
      ctx.fillRect(X + 4, Y + 12, 12, 6); ctx.fillRect(X + 13, Y + 9, 4, 5); ctx.fillRect(X + 2, Y + 11, 3, 2 + tw);
      ctx.fillStyle = T.dogFurHi; ctx.fillRect(X + 5, Y + 13, 9, 2);
      ctx.fillStyle = T.dogFur;   ctx.fillRect(X + 5, Y + 17, 2, 3); ctx.fillRect(X + 12, Y + 17, 2, 3);
      ctx.fillStyle = T.ember;    ctx.fillRect(X + 15, Y + 11, 1, 1);  // eye glint
    }

    // ---- Frodo's barred cell at the summit (the ascent goal beacon) ----
    if (game.goalTiles) {
      for (const key of game.goalTiles) {
        const [x, y] = key.split(',').map(Number);
        const X = X0(x), Y = Y0(y);
        const gl = 0.5 + 0.3 * Math.sin(now / 300);
        ctx.fillStyle = '#000'; ctx.fillRect(X + 2, Y + 2, TILE - 4, TILE - 4);
        ctx.fillStyle = '#caa06a'; ctx.fillRect(X + H - 3, Y + 9, 6, 7);     // Frodo huddled
        ctx.fillStyle = '#e8c8a0'; ctx.fillRect(X + H - 2, Y + 7, 4, 3);
        ctx.fillStyle = T.iron;
        for (let bx = X + 4; bx < X + TILE - 3; bx += 5) ctx.fillRect(bx, Y + 2, 2, TILE - 4);  // bars
        ctx.fillRect(X + 2, Y + 2, TILE - 4, 2);
        ctx.fillStyle = `rgba(232,192,96,${0.25 * gl + 0.1})`; ctx.fillRect(X - 3, Y - 3, TILE + 6, TILE + 6);  // beacon
      }
    }

    // ---- lembas (bonus points) + Ring power-ups, painted on top ----
    if (game.towerLembas) {
      const pulse = 0.7 + 0.3 * Math.sin(now / 250);
      for (const key of game.towerLembas.keys()) {
        const [x, y] = key.split(',').map(Number);
        ctx.globalAlpha = pulse; ctx.drawImage(SPRITES.lembas, X0(x), Y0(y)); ctx.globalAlpha = 1;
      }
    }
    if (game.towerRings) {
      const pulse = 0.6 + 0.4 * Math.sin(now / 200);
      for (const key of game.towerRings) {
        const [x, y] = key.split(',').map(Number);
        const X = X0(x), Y = Y0(y);
        ctx.fillStyle = `rgba(232,200,96,${0.3 * pulse})`; ctx.fillRect(X - 2, Y - 2, TILE + 4, TILE + 4);  // gold glow
        ctx.globalAlpha = 0.85 + 0.15 * pulse; ctx.drawImage(SPRITES.ring, X, Y); ctx.globalAlpha = 1;
      }
    }

    // (Door telegraph is now the sliding-open animation in the door pass above.)

    // ---- faction marchers: Morgul orcs vs tower Uruk-hai, and duel clash sparks ----
    if (game.towerMarchers) {
      for (const m of game.towerMarchers) {
        const sx = Math.round(m.px - TILE / 2), sy = Math.round(m.py - TILE / 2);
        const jx = m.state === 'duel' ? ((Math.sin(now / 35 + m.id * 2) * 2) | 0) : 0;  // shudder while locked
        if (m.state === 'dying') ctx.globalAlpha = Math.max(0, (m.fadeUntil - now) / TOWER_FADE_MS);
        const spr = m.faction === 'uruk' ? (SPRITES.uruk || SPRITES.orc) : (SPRITES.orc);
        ctx.drawImage(spr, sx + jx, sy);
        ctx.globalAlpha = 1;
        // Hunter '!' alert — a red exclamation bobbing over any marcher that
        // has broken off to chase Sam. Flashes brighter for the first ~0.4 s
        // after acquisition so the break-off reads instantly.
        if (m.state === 'hunt') {
          const bob = Math.sin(now / 120 + m.id) * 2;
          const fresh = now - (m.alertMs || 0) < 400;
          ctx.globalAlpha = fresh ? (0.6 + 0.4 * Math.sin(now / 50)) : 0.95;
          ctx.font = 'bold 18px monospace';
          ctx.textAlign = 'center';
          ctx.fillStyle = '#000';
          ctx.fillText('!', m.px + 1, sy - 4 + bob + 1);
          ctx.fillStyle = '#ff3030';
          ctx.fillText('!', m.px, sy - 4 + bob);
          ctx.globalAlpha = 1;
          ctx.textAlign = 'left';
        }
      }
      // clash sparks at the midpoint of each locked pair (drawn once per pair)
      for (const m of game.towerMarchers) {
        if (m.state !== 'duel' || !m.foe || m.id >= m.foe.id) continue;
        const mx = (m.px + m.foe.px) / 2, my = (m.py + m.foe.py) / 2;
        for (let k = 0; k < 5; k++) {
          const a = now / 55 + k * 1.7, r = 3 + ((now / 45 + k * 6) % 9);
          ctx.fillStyle = (k & 1) ? '#ffe080' : '#ffffff';
          ctx.fillRect(Math.round(mx + Math.cos(a) * r), Math.round(my + Math.sin(a) * r), 2, 2);
        }
      }
    }
  }

  // L9 Shelob's Lair — basic tile renders. Fully lit for now; fog-of-war
  // (next implementation step) will black-out everything outside Frodo's
  // visibility radius. Paints decorative lichen flecks on cave walls, then
  // webs, egg sacs, torch pickups, the Phial, Shelob's anchor footprint
  // (encounter 1), and the daylight goal slit.
  if (game.mode === 'shelob') {
    // Phosphor lichen flecks scattered on a subset of cave walls — gives the
    // dark cavern a sense of depth even in fog. Deterministic per-tile.
    ctx.fillStyle = theme.wallLichenLit;
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (game.maze[y][x] !== 1) continue;
        const layoutCh = game.layout ? game.layout[y]?.[x] : null;
        if (layoutCh !== '#') continue;
        const seed = (x * 73 + y * 131) >>> 0;
        if ((seed % 7) !== 0) continue;  // ~14% of walls get a fleck
        const fx = x * TILE + 3 + (seed % 18);
        const fy = y * TILE + 3 + ((seed >> 3) % 16);
        ctx.fillRect(fx, fy, 2, 2);
        ctx.fillRect(fx + 3, fy + 4, 1, 1);
      }
    }

    // Web tiles — pale silver strand pattern over the floor. Two crossed
    // diagonals + a faint outline so it reads as silk webbing.
    if (game.shelobWebTiles) {
      for (const key of game.shelobWebTiles) {
        const [x, y] = key.split(',').map(Number);
        const px = x * TILE, py = y * TILE;
        ctx.fillStyle = theme.webDim;
        ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
        ctx.fillStyle = theme.webLit;
        // Diagonal strands — manual line via small rects to match the pixel
        // aesthetic of the rest of the renderer.
        for (let i = 1; i < TILE - 1; i++) {
          ctx.fillRect(px + i, py + i, 1, 1);
          ctx.fillRect(px + i, py + (TILE - 1 - i), 1, 1);
        }
        // Cross strands.
        ctx.fillRect(px + TILE / 2 | 0, py + 2, 1, TILE - 4);
        ctx.fillRect(px + 2, py + (TILE / 2 | 0), TILE - 4, 1);
      }
    }

    // Egg sacs — impassable pale-green growths. Skip if the tile got pruned
    // as unreachable (set already excludes those).
    if (game.shelobEggSacTiles) {
      for (const key of game.shelobEggSacTiles) {
        const [x, y] = key.split(',').map(Number);
        const px = x * TILE, py = y * TILE;
        ctx.fillStyle = theme.eggSacDark;
        ctx.fillRect(px, py, TILE, TILE);
        ctx.fillStyle = theme.eggSacMid;
        // Bulbous oval body.
        ctx.fillRect(px + 3, py + 4, TILE - 6, TILE - 8);
        ctx.fillRect(px + 4, py + 3, TILE - 8, TILE - 6);
        ctx.fillStyle = theme.eggSacHi;
        // Highlight nubs that hint at clustered eggs inside.
        ctx.fillRect(px + 6, py + 6, 2, 2);
        ctx.fillRect(px + 10, py + 9, 2, 2);
        ctx.fillRect(px + 14, py + 7, 2, 2);
      }
    }

    // Lembas dropped by burst egg sacs — only rendered within Frodo's lit
    // ring (they share the maze's dark-aesthetic fog rules with the spiders).
    if (game.shelobLembas && game.shelobLembas.size > 0) {
      const torchActive = performance.now() < game.shelobTorchUntil;
      const litR =
        (game.shelobVisibilityRadius || 3) +
        (torchActive ? 2 : 0) +
        (game.shelobPhialInvoked ? 3 : 0);
      const fx = game.player.tx, fy = game.player.ty;
      const pulse = 0.7 + 0.3 * Math.sin(performance.now() / 250);
      for (const key of game.shelobLembas.keys()) {
        const [x, y] = key.split(',').map(Number);
        if (Math.sqrt((x - fx) ** 2 + (y - fy) ** 2) > litR + 1) continue;
        ctx.globalAlpha = pulse;
        ctx.drawImage(SPRITES.lembas, x * TILE, y * TILE);
        ctx.globalAlpha = 1;
      }
    }

    // Torch pickups — small wall-sconce flame on a stub of wood. Walkable.
    if (game.shelobTorchPickupTiles) {
      for (const key of game.shelobTorchPickupTiles) {
        const [x, y] = key.split(',').map(Number);
        const px = x * TILE, py = y * TILE;
        ctx.fillStyle = theme.torchHandle;
        ctx.fillRect(px + (TILE / 2 | 0) - 1, py + TILE - 9, 3, 8);
        ctx.fillStyle = theme.torchFlame;
        ctx.fillRect(px + (TILE / 2 | 0) - 2, py + 4, 5, 6);
        ctx.fillStyle = '#fff0a0';
        ctx.fillRect(px + (TILE / 2 | 0) - 1, py + 6, 3, 3);
      }
    }

    // Phial of Galadriel — Eärendil's star. Bright white-blue jewel that
    // reads even at the edge of the lit radius. Single tile.
    if (game.shelobPhialTile && !game.shelobPhialCollected) {
      const px = game.shelobPhialTile.x * TILE;
      const py = game.shelobPhialTile.y * TILE;
      ctx.fillStyle = theme.phialDark;
      ctx.fillRect(px + 4, py + 4, TILE - 8, TILE - 8);
      ctx.fillStyle = theme.phialMid;
      ctx.fillRect(px + 6, py + 6, TILE - 12, TILE - 12);
      ctx.fillStyle = theme.phialHi;
      ctx.fillRect(px + (TILE / 2 | 0) - 1, py + (TILE / 2 | 0) - 1, 3, 3);
      // Soft radial glow — four cardinal pixel rays.
      const cx = px + (TILE / 2 | 0), cy = py + (TILE / 2 | 0);
      ctx.fillRect(cx, py + 2, 1, 2);
      ctx.fillRect(cx, py + TILE - 4, 1, 2);
      ctx.fillRect(px + 2, cy, 2, 1);
      ctx.fillRect(px + TILE - 4, cy, 2, 1);
    }

    // Hide pockets ('h') — subtly recessed alcoves the player can duck into
    // during Shelob's sweep. Slightly darker base than normal floor with a
    // thin archway-shoulder shadow on the corridor-facing edge, plus a faint
    // edge highlight so the alcove silhouette reads. (When fog-of-war lands,
    // these will also get a gentle brightness boost at the radius edge so the
    // player can spot them before the sweep telegraph.)
    if (game.shelobHidePocketTiles) {
      for (const key of game.shelobHidePocketTiles) {
        const [x, y] = key.split(',').map(Number);
        const px = x * TILE, py = y * TILE;
        // Recessed darker base over the floor tint.
        ctx.fillStyle = '#0a0a10';
        ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
        ctx.fillStyle = '#1a1820';
        ctx.fillRect(px + 3, py + 3, TILE - 6, TILE - 6);
        // Archway shoulders — thin shadow on the side facing the corridor.
        // Corridor is at row 20; pockets at row 18 (north) face DOWN, pockets
        // at row 22 (south) face UP.
        ctx.fillStyle = '#020205';
        if (y === 18) {
          // North pocket — shoulder on bottom edge (faces corridor below).
          ctx.fillRect(px + 1, py + TILE - 3, TILE - 2, 2);
        } else if (y === 22) {
          // South pocket — shoulder on top edge (faces corridor above).
          ctx.fillRect(px + 1, py + 1, TILE - 2, 2);
        }
        // Faint inner-corner highlights so the alcove reads as carved stone.
        ctx.fillStyle = '#3a3848';
        ctx.fillRect(px + 4, py + 4, 2, 1);
        ctx.fillRect(px + TILE - 6, py + TILE - 5, 2, 1);
      }
    }

    // Goal — daylight slit. Warm gold glow that should be visible from a
    // few tiles out even before the fog-of-war pass lands.
    if (game.goalTiles) {
      for (const key of game.goalTiles) {
        const [x, y] = key.split(',').map(Number);
        const px = x * TILE, py = y * TILE;
        ctx.fillStyle = theme.goalGlow;
        ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(px + (TILE / 2 | 0) - 1, py + 4, 3, TILE - 8);
      }
    }

    // ----- Fog-of-war mask -----
    // Paint near-black over every tile outside Frodo's effective light
    // radius. Soft falloff over the last tile so the edge "breathes" rather
    // than reading as a hard disc. Radius = base + torch (+2) + Phial (+3).
    // Walls outside the radius still get a faint phosphor wash so the player
    // can sense geometry without seeing entities or pickups.
    {
      const now = performance.now();
      const torchActive = now < game.shelobTorchUntil;
      const baseR = game.shelobVisibilityRadius || 3;
      const breath = 0.05 * Math.sin(now / 480);
      const radius =
        baseR + (torchActive ? 2 : 0) + (game.shelobPhialInvoked ? 3 : 0) + breath;

      // Frodo's tile-center (pixel space).
      const fcx = game.player.x;
      const fcy = game.player.y;

      // Distance (in tiles) at which the goal's halo punches through the fog,
      // and the threshold at which hide pockets become faintly visible.
      const goalHaloR = radius + 2.5;   // beacon visible from ~5 tiles when radius=3
      const pocketEdgeR = radius + 1.2;

      ctx.save();
      for (let y = 0; y < ROWS; y++) {
        for (let x = 0; x < COLS; x++) {
          const tcx = x * TILE + TILE / 2;
          const tcy = y * TILE + TILE / 2;
          const dTiles = Math.sqrt((tcx - fcx) ** 2 + (tcy - fcy) ** 2) / TILE;
          if (dTiles <= radius - 1) continue;            // fully lit
          let alpha;
          if (dTiles <= radius) {
            // Soft falloff band: 0 at (r-1) → 0.92 at (r).
            alpha = 0.92 * (dTiles - (radius - 1));
          } else {
            alpha = 0.94;                                 // near-black (leaves wall flecks visible)
          }
          // Goal halo punches through within goalHaloR.
          if (game.goalTiles && game.goalTiles.has(`${x},${y}`) && dTiles <= goalHaloR) {
            const t = Math.max(0, (goalHaloR - dTiles) / (goalHaloR - radius + 0.01));
            alpha = Math.min(alpha, 0.85 * (1 - t));
          }
          // Hide pockets get a subtle reveal at the edge so the player spots them just before they're fully lit.
          if (game.shelobHidePocketTiles && game.shelobHidePocketTiles.has(`${x},${y}`) &&
              dTiles <= pocketEdgeR) {
            alpha *= 0.8;
          }
          // Walls outside the radius stay slightly less dark so the cavern
          // geometry hints through (phosphor lichen wash).
          if (game.maze[y][x] === 1 && dTiles > radius) alpha = Math.min(alpha, 0.86);
          ctx.fillStyle = `rgba(2, 2, 6, ${alpha.toFixed(3)})`;
          ctx.fillRect(x * TILE, y * TILE, TILE, TILE);
        }
      }
      ctx.restore();

      // Phial invoke white flash — full-viewport overlay, 0.4 s.
      if (now < game.shelobPhialFlashUntil) {
        const tFlash = (game.shelobPhialFlashUntil - now) / 400;
        ctx.fillStyle = `rgba(255, 255, 255, ${(tFlash * 0.85).toFixed(3)})`;
        ctx.fillRect(0, 0, COLS * TILE, ROWS * TILE);
      }

      // Fading Eärendil text above Frodo for ~2 s after invoke.
      if (game.shelobPhialInvokeMs > 0 && now - game.shelobPhialInvokeMs < 2000) {
        const tText = 1 - (now - game.shelobPhialInvokeMs) / 2000;
        ctx.save();
        ctx.globalAlpha = Math.max(0, tText);
        ctx.font = 'bold 14px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillStyle = '#000';
        ctx.fillText('Aiya Eärendil Elenion Ancalima!', game.player.x + 1, game.player.y - 22 + 1);
        ctx.fillStyle = '#fff8e0';
        ctx.fillText('Aiya Eärendil Elenion Ancalima!', game.player.x, game.player.y - 22);
        ctx.restore();
      }

      // STUCK struggle counter — floats above Frodo while locked in a web.
      if (game.shelobStuck) {
        ctx.save();
        ctx.font = 'bold 22px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillStyle = '#000';
        ctx.fillText(String(game.shelobStuckCount), game.player.x + 2, game.player.y - 22 + 2);
        ctx.fillStyle = '#ffd870';
        ctx.fillText(String(game.shelobStuckCount), game.player.x, game.player.y - 22);
        ctx.restore();
      }
      // Gollum-wrestle counter — same style, red so it reads as a different
      // beat than the gold web-stuck mash.
      if (game.shelobWrestle) {
        ctx.save();
        ctx.font = 'bold 22px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillStyle = '#000';
        ctx.fillText(String(game.shelobWrestleCount), game.player.x + 2, game.player.y - 22 + 2);
        ctx.fillStyle = '#ff6850';
        ctx.fillText(String(game.shelobWrestleCount), game.player.x, game.player.y - 22);
        ctx.restore();
      }
    }
  }

  // L7 — white-marble Gondor house walls. Pale stone with blackened/burnt
  // streaks at varying positions (deterministic per-tile so it doesn't
  // shimmer). Distinct from generic '#' rubble piles — these are tall
  // proud structures, scorched but still standing.
  if (game.osgMarbleTiles) {
    for (const key of game.osgMarbleTiles) {
      const [x, y] = key.split(',').map(Number);
      const px = x * TILE, py = y * TILE;
      // Shadow base.
      ctx.fillStyle = '#1a1814';
      ctx.fillRect(px, py, TILE, TILE);
      // Pale marble body.
      ctx.fillStyle = '#cfc8b8';
      ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 3);
      // Veining + highlight.
      ctx.fillStyle = '#e8e2d2';
      ctx.fillRect(px + 2, py + 2, TILE - 6, 2);
      ctx.fillRect(px + 4, py + 6, 2, TILE - 12);
      // Blackened burn streaks — deterministic mask from (x+y).
      ctx.fillStyle = '#1c140e';
      const m = (x * 7 + y * 13) % 8;
      if (m < 3) {
        ctx.fillRect(px + 6, py + 10, 4, TILE - 16);
        ctx.fillRect(px + TILE - 10, py + 14, 3, TILE - 20);
      } else if (m < 5) {
        ctx.fillRect(px + 10, py + 4, TILE - 16, 3);
        ctx.fillRect(px + 4, py + TILE - 8, TILE - 10, 3);
      } else if (m < 7) {
        ctx.fillRect(px + TILE - 8, py + 8, 3, TILE - 14);
      }
      // Dust line at bottom.
      ctx.fillStyle = '#6a5e4c';
      ctx.fillRect(px + 2, py + TILE - 3, TILE - 4, 2);
    }
  }

  // L7 — torches. Drawn AS a tile (the torch base + a flickering flame).
  // Flame shimmers based on performance.now so it reads as live.
  if (game.osgTorchTiles) {
    const now = performance.now();
    for (const key of game.osgTorchTiles) {
      const [x, y] = key.split(',').map(Number);
      const px = x * TILE, py = y * TILE;
      // Sconce base — dark iron block at bottom.
      ctx.fillStyle = '#0a0806';
      ctx.fillRect(px + TILE / 2 - 4, py + TILE - 12, 8, 10);
      ctx.fillStyle = '#3a2418';
      ctx.fillRect(px + TILE / 2 - 3, py + TILE - 11, 6, 8);
      // Flame — three layered ellipses (outer orange, mid yellow, core white).
      const flick = Math.sin(now / 90 + x * 0.7 + y * 1.3) * 0.5 + 0.5;
      const fh = 12 + flick * 5;
      const fw = 7 + flick * 2;
      const fx = px + TILE / 2;
      const fy = py + TILE - 14;
      // Glow halo.
      const grad = ctx.createRadialGradient(fx, fy - fh / 2, 0, fx, fy - fh / 2, TILE);
      grad.addColorStop(0, 'rgba(255, 200, 100, 0.35)');
      grad.addColorStop(1, 'rgba(255, 100, 30, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(px - TILE / 2, py - TILE / 2, TILE * 2, TILE * 2);
      // Outer orange.
      ctx.fillStyle = '#e84818';
      ctx.beginPath();
      ctx.ellipse(fx, fy - fh / 2, fw, fh, 0, 0, Math.PI * 2);
      ctx.fill();
      // Mid yellow.
      ctx.fillStyle = '#ffb030';
      ctx.beginPath();
      ctx.ellipse(fx, fy - fh / 2 + 1, fw - 2, fh - 3, 0, 0, Math.PI * 2);
      ctx.fill();
      // Core bright.
      ctx.fillStyle = '#fff0c8';
      ctx.beginPath();
      ctx.ellipse(fx, fy - fh / 2 + 2, fw - 4, fh - 6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // L8 — Watchers of Cirith Ungol. Squat, ugly statues flanking the gate.
  // Hunched body, oversized leering head, eyes glowing red, and a long
  // tongue lolling out. Deterministic per-tile mirror so the two statues
  // face one another across the gate.
  if (game.cirithWatcherTiles) {
    for (const key of game.cirithWatcherTiles) {
      const [x, y] = key.split(',').map(Number);
      const px = x * TILE, py = y * TILE;
      // Face inward: if statue sits left of center, it faces right (+1);
      // if right of center, it faces left (-1).
      const facing = x < COLS / 2 ? 1 : -1;
      const cx = px + TILE / 2;
      // Shadow base / plinth.
      ctx.fillStyle = '#080608';
      ctx.fillRect(px, py + TILE - 6, TILE, 6);
      // Body — squat hunched torso, dark basalt.
      ctx.fillStyle = '#1a1418';
      ctx.fillRect(px + 4, py + 12, TILE - 8, TILE - 18);
      ctx.fillStyle = '#2a2026';
      ctx.fillRect(px + 6, py + 14, TILE - 12, TILE - 22);
      // Hunched shoulders — lumpy outline.
      ctx.fillStyle = '#1a1418';
      ctx.fillRect(px + 2, py + 10, 6, 6);
      ctx.fillRect(px + TILE - 8, py + 10, 6, 6);
      // Oversized leering head.
      ctx.fillStyle = '#241a20';
      ctx.fillRect(px + 5, py + 2, TILE - 10, 12);
      ctx.fillStyle = '#382a30';
      ctx.fillRect(px + 7, py + 3, TILE - 14, 8);
      // Brow ridge — heavy shadow over eyes.
      ctx.fillStyle = '#0a0608';
      ctx.fillRect(px + 6, py + 5, TILE - 12, 2);
      // Eyes — glowing red, two slits.
      ctx.fillStyle = '#c81818';
      ctx.fillRect(px + 8, py + 7, 2, 2);
      ctx.fillRect(px + TILE - 10, py + 7, 2, 2);
      ctx.fillStyle = '#ff5028';
      ctx.fillRect(px + 8, py + 7, 1, 1);
      ctx.fillRect(px + TILE - 10, py + 7, 1, 1);
      // Gaping mouth — black slit across the lower face.
      ctx.fillStyle = '#000000';
      ctx.fillRect(px + 7, py + 11, TILE - 14, 2);
      // Tongue — long red strip drooping out to the side it faces.
      const tongueStartX = facing > 0 ? cx : cx - 1;
      ctx.fillStyle = '#8a1018';
      // Horizontal extension out of the mouth.
      ctx.fillRect(tongueStartX, py + 11, 5 * facing, 2);
      // Drooping tip below the mouth line.
      const tipX = tongueStartX + 4 * facing;
      ctx.fillRect(tipX, py + 12, 2 * facing, 4);
      // Bright tongue highlight.
      ctx.fillStyle = '#c83048';
      ctx.fillRect(tongueStartX, py + 11, 4 * facing, 1);
    }
  }

  // Forest decor: bushes and logs render before trees so canopies overlap.
  if (game.bushTiles) {
    const dark = theme.bushDark || '#1f3a1c';
    const light = theme.bushLight || '#3a6a32';
    for (const key of game.bushTiles) {
      const [x, y] = key.split(',').map(Number);
      const px = x * TILE, py = y * TILE;
      ctx.fillStyle = dark;
      ctx.fillRect(px + 4, py + 8, TILE - 8, TILE - 14);
      ctx.fillStyle = light;
      ctx.fillRect(px + 6, py + 10, TILE - 12, TILE - 20);
      ctx.fillStyle = dark;
      ctx.fillRect(px + 8, py + 12, 3, 3);
      ctx.fillRect(px + TILE - 11, py + 14, 3, 3);
    }
  }
  if (game.logTiles) {
    const dark = theme.logDark || '#3a2410';
    const light = theme.logLight || '#7a4a20';
    for (const key of game.logTiles) {
      const [x, y] = key.split(',').map(Number);
      const px = x * TILE, py = y * TILE;
      ctx.fillStyle = dark;
      ctx.fillRect(px, py + TILE / 2 - 8, TILE, 16);
      ctx.fillStyle = light;
      ctx.fillRect(px, py + TILE / 2 - 6, TILE, 12);
      ctx.fillStyle = dark;
      // grain stripes
      ctx.fillRect(px + 4, py + TILE / 2 - 4, 2, 8);
      ctx.fillRect(px + TILE - 8, py + TILE / 2 - 4, 2, 8);
    }
  }
  if (game.treeTiles && SPRITES.tree) {
    for (const key of game.treeTiles) {
      const [x, y] = key.split(',').map(Number);
      ctx.drawImage(SPRITES.tree, x * TILE, y * TILE);
    }
  }

  // L6 walkable forest bushes — drawn shorter than trees so entities standing
  // on them still read. Each is a mossy clump that visually says "hide here."
  if (game.forestBushTiles) {
    const dark = theme.bushDark || '#1f3a1c';
    const light = theme.bushLight || '#3a6a32';
    for (const key of game.forestBushTiles) {
      const [x, y] = key.split(',').map(Number);
      const px = x * TILE, py = y * TILE;
      // Low scrub at the bottom — leaves room for the sprite standing on it.
      ctx.fillStyle = dark;
      ctx.fillRect(px + 3, py + TILE - 14, TILE - 6, 12);
      ctx.fillStyle = light;
      ctx.fillRect(px + 5, py + TILE - 12, TILE - 10, 8);
      // A couple of leaf dots up top to suggest taller fronds.
      const seed = (x * 73 + y * 31) & 7;
      ctx.fillStyle = dark;
      ctx.fillRect(px + 6 + seed, py + TILE - 22, 4, 8);
      ctx.fillRect(px + TILE - 12 - (seed & 3), py + TILE - 20, 3, 6);
    }
  }

  // L7 sewer grate — render the 5×3 goal block as a dark recessed iron grate
  // (vertical bars + horizontal cross-bars) set into stone. Glows faintly so
  // the player can spot it from across the east bank.
  if (game.mode === 'osgiliath' && game.goalTiles) {
    const glow = 0.55 + 0.25 * Math.sin(performance.now() / 320);
    for (const k of game.goalTiles) {
      const [x, y] = k.split(',').map(Number);
      const px = x * TILE, py = y * TILE;
      // Recessed stone frame.
      ctx.fillStyle = '#1c1814';
      ctx.fillRect(px, py, TILE, TILE);
      ctx.fillStyle = '#3a3026';
      ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
      // Black grate interior.
      ctx.fillStyle = '#050402';
      ctx.fillRect(px + 3, py + 3, TILE - 6, TILE - 6);
      // Iron bars — three vertical, two horizontal.
      ctx.fillStyle = '#2c2820';
      const inner = TILE - 6;
      ctx.fillRect(px + 3 + inner * 0.20, py + 3, 3, inner);
      ctx.fillRect(px + 3 + inner * 0.46, py + 3, 3, inner);
      ctx.fillRect(px + 3 + inner * 0.72, py + 3, 3, inner);
      ctx.fillRect(px + 3, py + 3 + inner * 0.30, inner, 3);
      ctx.fillRect(px + 3, py + 3 + inner * 0.62, inner, 3);
      // Faint amber inner glow so the grate reads as "safety beyond."
      ctx.fillStyle = `rgba(200, 140, 60, ${glow * 0.25})`;
      ctx.fillRect(px + 4, py + 4, TILE - 8, TILE - 8);
    }
  }

  // L7 Osgiliath — rubble collapse warning: pulsing red/orange flash on tiles
  // that are about to become impassable (0.5 s window to escape).
  if (game.mode === 'osgiliath' && game.osgRubbleWarnings && game.osgRubbleWarnings.length > 0) {
    const nowR = performance.now();
    for (const w of game.osgRubbleWarnings) {
      const remain = w.dueMs - nowR;
      if (remain <= 0) continue;
      const flash = 0.55 + 0.35 * Math.sin(nowR / 60); // fast flicker
      ctx.fillStyle = `rgba(220, 60, 10, ${flash * 0.72})`;
      for (const t of w.tiles) {
        ctx.fillRect(t.x * TILE, t.y * TILE, TILE, TILE);
      }
    }
  }

  // L7 Osgiliath — rope line from Faramir to Sméagol.
  if (game.mode === 'osgiliath' && game.osgFormation && game.osgFormation.units.length > 0 && game.smeagol) {
    const faramir = game.osgFormation.units[0];
    ctx.save();
    ctx.strokeStyle = 'rgba(160, 110, 50, 0.75)';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(Math.round(faramir.x), Math.round(faramir.y));
    ctx.lineTo(Math.round(game.smeagol.x), Math.round(game.smeagol.y));
    ctx.stroke();
    ctx.restore();
  }

  // L7 Osgiliath — crumbling building tiles: dark broken overlay on the marble
  // tiles that are actively shedding rubble (shows which part of the building
  // is about to collapse — equal count to rubble tiles on the ground).
  if (game.mode === 'osgiliath' && game.osgCrumblingBuildingTiles && game.osgCrumblingBuildingTiles.length > 0) {
    const flicker = 0.62 + 0.28 * Math.sin(performance.now() / 65);
    for (const c of game.osgCrumblingBuildingTiles) {
      const px2 = c.x * TILE, py2 = c.y * TILE;
      // Dark stone base
      ctx.fillStyle = `rgba(22, 18, 14, ${flicker * 0.85})`;
      ctx.fillRect(px2, py2, TILE, TILE);
      // Diagonal crack lines — like masonry splitting
      ctx.save();
      ctx.strokeStyle = `rgba(100, 80, 55, ${flicker * 0.65})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(px2 + 2, py2 + 2); ctx.lineTo(px2 + TILE - 2, py2 + TILE - 2);
      ctx.moveTo(px2 + TILE - 2, py2 + 2); ctx.lineTo(px2 + 2, py2 + TILE - 2);
      ctx.moveTo(px2 + TILE / 2, py2); ctx.lineTo(px2 + TILE / 2 + 4, py2 + TILE / 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  // L7 Osgiliath — escort radius halo: faint gold overlay on tiles within
  // escortRadius of any living formation unit.  Shrinks with ranger count.
  if (game.mode === 'osgiliath' && game.osgFormation && game.osgFormation.units.length > 0) {
    const escR = LEVELS[game.level - 1]?.escortRadius || 5;
    const alpha = 0.08 + 0.04 * (game.osgFormation.units.length / 5);
    ctx.fillStyle = `rgba(240, 200, 80, ${alpha})`;
    const seen = new Set();
    for (const u of game.osgFormation.units) {
      for (let dy = -escR; dy <= escR; dy++) {
        for (let dx = -escR; dx <= escR; dx++) {
          if (Math.abs(dx) + Math.abs(dy) > escR) continue;
          const tx = u.tx + dx, ty = u.ty + dy;
          const k = `${tx},${ty}`;
          if (seen.has(k)) continue;
          seen.add(k);
          if (tx < 0 || ty < 0 || tx >= COLS || ty >= ROWS) continue;
          ctx.fillRect(tx * TILE, ty * TILE, TILE, TILE);
        }
      }
    }
  }

  // L6 Faramir's overlook — pulsing amber crown on the goal tile.
  if (game.mode === 'forest' && game.goalTiles) {
    for (const k of game.goalTiles) {
      const [x, y] = k.split(',').map(Number);
      const px = x * TILE, py = y * TILE;
      const pulse = 0.5 + 0.3 * Math.sin(performance.now() / 260);
      ctx.fillStyle = `rgba(232, 196, 96, ${pulse})`;
      ctx.fillRect(px + 6, py + 6, TILE - 12, TILE - 12);
      ctx.fillStyle = '#fff0c8';
      ctx.fillRect(px + TILE / 2 - 2, py + 4, 4, TILE - 8);
      ctx.fillRect(px + 4, py + TILE / 2 - 2, TILE - 8, 4);
    }
  }

  // L6 oliphaunt corpses — 3×3 collapsed-beast mound, blocks the lane for ~2s
  // after death. Rendered before entities so live actors can stand in front.
  if (game.mode === 'forest' && game.oliphauntCorpses && game.oliphauntCorpses.length > 0) {
    for (const c of game.oliphauntCorpses) {
      const cx = c.tx * TILE + TILE / 2;
      const cy = c.ty * TILE + TILE / 2;
      ctx.fillStyle = '#3a2c1c';
      ctx.fillRect(cx - TILE * 1.4, cy - TILE * 0.8, TILE * 2.8, TILE * 1.6);
      ctx.fillStyle = '#5a4838';
      ctx.fillRect(cx - TILE * 1.2, cy - TILE * 0.6, TILE * 2.4, TILE * 1.2);
    }
  }

  // L5 hill terrain — tiered by speed multiplier. Lighter shades = faster
  // movement. Each tile gets a deterministic pebble-speck pattern on top
  // for texture. The lookout tile's medium hill colour is overdrawn later
  // by the gold-crown lookout pass.
  if (game.hillSpeed) {
    const tiers = {
      0.75: ['#3a302a', '#564838', '#7a6850'],  // fast — lightest
      0.5:  ['#241f18', '#3a3024', '#564838'],  // medium
      0.25: ['#16110c', '#241d14', '#3a3024'],  // slow — darker
    };
    for (const [key, mul] of game.hillSpeed.entries()) {
      const [x, y] = key.split(',').map(Number);
      const px = x * TILE, py = y * TILE;
      const palette = tiers[mul] || tiers[0.5];
      const [dark, mid, hi] = palette;
      ctx.fillStyle = dark;
      ctx.fillRect(px, py, TILE, TILE);
      ctx.fillStyle = mid;
      ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
      const seed = (x * 73 + y * 31) & 31;
      ctx.fillStyle = hi;
      ctx.fillRect(px + 4 + (seed & 3),          py + 5 + ((seed >> 1) & 3), 4, 3);
      ctx.fillRect(px + 18 + ((seed >> 2) & 3),  py + 9 + (seed & 3),        5, 4);
      ctx.fillRect(px + 9 + (seed & 3),          py + 22 + ((seed >> 3) & 3), 3, 3);
      ctx.fillRect(px + 24 + ((seed >> 1) & 3),  py + 24 + (seed & 3),        4, 3);
      ctx.fillStyle = dark;
      ctx.fillRect(px + 13 + (seed & 3),         py + 16 + ((seed >> 1) & 3), 2, 2);
    }
  }

  // L5 impassable rock outcrops — darkest jagged silhouette. Tile-walls
  // collision-wise (m=1); rendered distinct from default stone walls so
  // the player can read "I cannot cross this" at a glance.
  if (game.impassableHillTiles) {
    for (const key of game.impassableHillTiles) {
      const [x, y] = key.split(',').map(Number);
      const px = x * TILE, py = y * TILE;
      // Pure black base — sharper contrast against the surrounding hills.
      ctx.fillStyle = '#050405';
      ctx.fillRect(px, py, TILE, TILE);
      ctx.fillStyle = '#100c0a';
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      // Jagged outcrop top edge — irregular notches make it read as a rock
      // crag rather than a smooth wall.
      const seed = (x * 41 + y * 17) & 15;
      ctx.fillStyle = '#1a1410';
      ctx.fillRect(px + 4,          py + 4 + (seed & 3), 4, TILE - 12);
      ctx.fillRect(px + 12,         py + 6,              5, TILE - 14);
      ctx.fillRect(px + 22,         py + 4 + ((seed >> 2) & 3), 5, TILE - 12);
      ctx.fillStyle = '#241814';
      ctx.fillRect(px + 6,          py + 9,              2, 8);
      ctx.fillRect(px + 18,         py + 12,             2, 9);
      ctx.fillRect(px + 28,         py + 10,             2, 7);
    }
  }

  // L5 Black Gate iron — original per-tile render: solid dark iron with
  // rivets at the four corners of each tile and a forge-glow seam under
  // the bottom row.
  if (game.gateIronTiles) {
    const dark = theme.ironDark || '#08070a';
    const mid  = theme.ironMid  || '#1c1a20';
    const hi   = theme.ironHi   || '#322830';
    for (const key of game.gateIronTiles) {
      const [x, y] = key.split(',').map(Number);
      const px = x * TILE, py = y * TILE;
      ctx.fillStyle = dark;
      ctx.fillRect(px, py, TILE, TILE);
      ctx.fillStyle = mid;
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.fillStyle = hi;
      // Rivets at the four corners.
      ctx.fillRect(px + 3,        py + 3,        2, 2);
      ctx.fillRect(px + TILE - 5, py + 3,        2, 2);
      ctx.fillRect(px + 3,        py + TILE - 5, 2, 2);
      ctx.fillRect(px + TILE - 5, py + TILE - 5, 2, 2);
      // Bottom-row forge-glow seam — only on the lowest iron tile in this
      // column, so the under-gate light reads as the doors lit from inside.
      const below = `${x},${y + 1}`;
      if (!game.gateIronTiles.has(below) && !game.openingTiles?.has(below)) {
        const pulse = 0.4 + 0.25 * Math.sin(performance.now() / 380 + x * 0.6);
        ctx.fillStyle = `rgba(168, 32, 16, ${pulse})`;
        ctx.fillRect(px + 2, py + TILE - 3, TILE - 4, 2);
      }
    }
  }

  // L5 gate opening — the threshold "into Mordor." Dark inner archway with
  // a pulsing red glow that brightens toward the bottom (suggesting the
  // fires of Orodruin beyond).
  if (game.openingTiles) {
    for (const key of game.openingTiles) {
      const [x, y] = key.split(',').map(Number);
      const px = x * TILE, py = y * TILE;
      ctx.fillStyle = '#04030a';
      ctx.fillRect(px, py, TILE, TILE);
      const pulse = 0.30 + 0.20 * Math.sin(performance.now() / 360 + x * 0.4);
      ctx.fillStyle = `rgba(180, 48, 24, ${pulse})`;
      ctx.fillRect(px + 2, py + 4, TILE - 4, TILE - 6);
      ctx.fillStyle = `rgba(232, 96, 40, ${pulse * 0.9})`;
      ctx.fillRect(px + 6, py + TILE - 6, TILE - 12, 4);
    }
  }

  // L5 lookout — pulsing gold crown on the lookout hill tile so the player
  // can spot the trigger from across the map.
  if (game.lookoutTiles) {
    const glow = theme.lookoutGlow || '#e8c060';
    for (const key of game.lookoutTiles) {
      const [x, y] = key.split(',').map(Number);
      const px = x * TILE, py = y * TILE;
      const pulse = 0.5 + 0.3 * Math.sin(performance.now() / 280);
      ctx.fillStyle = `rgba(232, 192, 96, ${pulse})`;
      ctx.fillRect(px + 8, py + 4, TILE - 16, 4);
      ctx.fillStyle = glow;
      ctx.fillRect(px + TILE / 2 - 2, py + 2, 4, 6);
    }
  }

  // L5 sight cones — each marching rank casts a faint amber cone forward
  // along its facing. Reads as "they're looking this way"; Frodo on any
  // cone tile while on the path detaches an investigator.
  if (game.mode === 'gate' && game.haradrim.length > 0) {
    const lvl = LEVELS[game.level - 1];
    const depth = lvl.haradrimConeDepth || 3;
    const pulse = 0.10 + 0.05 * Math.sin(performance.now() / 320);
    for (const h of game.haradrim) {
      if (h.detachedSide) continue;
      const cone = haradrimConeTiles(h.tx, h.ty, h.facing.x, h.facing.y, depth);
      for (const c of cone) {
        ctx.fillStyle = `rgba(232, 168, 80, ${pulse})`;
        ctx.fillRect(c.x * TILE, c.y * TILE, TILE, TILE);
      }
    }
  }

  // Classic spawn-room door — wooden plank when open.
  if (game.doorTile && !game.doorClosed) {
    const dxp = game.doorTile.x * TILE, dyp = game.doorTile.y * TILE;
    ctx.fillStyle = '#3a2410';
    ctx.fillRect(dxp, dyp, TILE, TILE);
    ctx.fillStyle = '#5a3818';
    ctx.fillRect(dxp + 3, dyp + 3, TILE - 6, TILE - 6);
    ctx.fillStyle = '#2a1808';
    ctx.fillRect(dxp + TILE / 2 - 1, dyp + 4, 2, TILE - 8);
    ctx.fillStyle = '#c89818';
    ctx.fillRect(dxp + TILE - 8, dyp + TILE / 2 - 1, 3, 3);
  }

  // Survival-mode enemy door: render as a dark archway opening at the south
  // wall, with a faint red glow underneath to suggest goblins approaching.
  if (game.enemySpawnTile) {
    const sx = game.enemySpawnTile.x * TILE;
    const sy = game.enemySpawnTile.y * TILE;
    ctx.fillStyle = '#000';
    ctx.fillRect(sx, sy, TILE, TILE);
    ctx.fillStyle = '#1a0a08';
    ctx.fillRect(sx + 2, sy + 2, TILE - 4, TILE - 4);
    const glow = 0.4 + 0.2 * Math.sin(performance.now() / 400);
    ctx.fillStyle = `rgba(160, 40, 20, ${glow})`;
    ctx.fillRect(sx + 6, sy + TILE - 10, TILE - 12, 6);
  }

  // Chasm tiles — deep cold-blue abyss in Khazad-dûm; the forest theme
  // recolours these as river water (boat-adjacent tiles on L3). In cirith
  // mode, each tile picks one of several Mordor-toned base palettes so the
  // void doesn't read as a flat repeating fill — it shifts subtly between
  // dark blue, near-black, and slate-grey.
  if (game.chasmTiles) {
    const chasmDark = theme.chasmDark || '#04081a';
    const chasmMid = theme.chasmMid || '#0a1638';
    const chasmLight = theme.chasmLight || '#142a5a';
    // Cirith-only varied palettes (5 swatches). Picked deterministically by
    // tile coords so neighboring tiles read as distinct rock outcrops.
    const cirithPalettes = game.mode === 'cirith' ? [
      ['#02040a', '#08101c', '#1a2238'],  // base dark
      ['#06080e', '#12141c', '#22262e'],  // slate grey
      ['#000004', '#04060e', '#10141e'],  // near black
      ['#040614', '#0c1424', '#1c2a44'],  // deeper blue
      ['#08090a', '#161618', '#2a2a2c'],  // ashen grey
    ] : null;
    for (const key of game.chasmTiles) {
      const [x, y] = key.split(',').map(Number);
      let cDark = chasmDark, cMid = chasmMid, cHi = chasmLight;
      if (cirithPalettes) {
        const pick = ((x * 73 + y * 131) >>> 0) % cirithPalettes.length;
        [cDark, cMid, cHi] = cirithPalettes[pick];
      }
      ctx.fillStyle = cDark;
      ctx.fillRect(x * TILE, y * TILE, TILE, TILE);
      ctx.fillStyle = cMid;
      ctx.fillRect(x * TILE + 2, y * TILE + 2, TILE - 4, TILE - 4);
      ctx.fillStyle = cHi;
      ctx.fillRect(x * TILE + 6, y * TILE + 6, TILE - 12, TILE - 12);
    }
  }

  // L8 — Mordor mountain peaks over void tiles. Each chasm tile gets a
  // procedural jagged silhouette so the abyss reads as sharp rock, not flat
  // water. Pattern is deterministic per-tile (x*7+y*13) so it doesn't shimmer.
  if (game.mode === 'cirith' && game.chasmTiles) {
    const pDark = theme.peakDark || '#000000';
    const pMid  = theme.peakMid  || '#0a0a14';
    for (const key of game.chasmTiles) {
      const [x, y] = key.split(',').map(Number);
      const px2 = x * TILE, py2 = y * TILE;
      const seed = (x * 73 + y * 131) % 5;
      // Two overlapping mountain peaks per tile — back range darker, front range
      // mid. Heights vary by seed so neighboring tiles read as a continuous
      // jagged ridge.
      const h1 = 16 + (seed * 3);
      const h2 = 22 + ((seed * 5) % 9);
      ctx.fillStyle = pMid;
      ctx.beginPath();
      ctx.moveTo(px2,            py2 + TILE);
      ctx.lineTo(px2 + 6,        py2 + TILE - h1);
      ctx.lineTo(px2 + 12,       py2 + TILE - h1 + 6);
      ctx.lineTo(px2 + 18,       py2 + TILE - h1 - 2);
      ctx.lineTo(px2 + 26,       py2 + TILE - h1 + 4);
      ctx.lineTo(px2 + TILE,     py2 + TILE - h1 + 2);
      ctx.lineTo(px2 + TILE,     py2 + TILE);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = pDark;
      ctx.beginPath();
      ctx.moveTo(px2,            py2 + TILE);
      ctx.lineTo(px2 + 4,        py2 + TILE - 4);
      ctx.lineTo(px2 + 10,       py2 + TILE - h2);
      ctx.lineTo(px2 + 16,       py2 + TILE - h2 + 8);
      ctx.lineTo(px2 + 22,       py2 + TILE - h2 - 2);
      ctx.lineTo(px2 + 28,       py2 + TILE - h2 + 6);
      ctx.lineTo(px2 + TILE,     py2 + TILE - 8);
      ctx.lineTo(px2 + TILE,     py2 + TILE);
      ctx.closePath();
      ctx.fill();
    }
  }

  // L8 — tunnel mouth at the goal tile, leading "down into L9 / Shelob's Lair".
  // Painted as a dark stone archway with a black opening, plus a thin red ember
  // glow inside so the entrance reads as a target from a screen away.
  if (game.mode === 'cirith' && game.goalTiles) {
    for (const key of game.goalTiles) {
      const [x, y] = key.split(',').map(Number);
      const px2 = x * TILE, py2 = y * TILE;
      // Outer arch stones (3-tile-wide silhouette behind the opening)
      ctx.fillStyle = '#181820';
      ctx.fillRect(px2 - TILE, py2 - 2, TILE * 3, TILE + 4);
      ctx.fillStyle = '#0a0a10';
      ctx.fillRect(px2 - TILE + 4, py2 + 2, TILE * 3 - 8, TILE);
      // The opening itself — pure black recess
      ctx.fillStyle = '#000000';
      const ox = px2 + 4, oy = py2 + 4, ow = TILE - 8, oh = TILE - 4;
      ctx.fillRect(ox, oy, ow, oh);
      // Rounded arch top — two black rectangles tapering inward
      ctx.fillRect(ox - 3, oy + 4, ow + 6, oh - 4);
      // Faint ember glow inside (slow pulse so it doesn't distract)
      const glow = 0.20 + 0.10 * Math.sin(performance.now() / 600);
      ctx.fillStyle = `rgba(168, 48, 16, ${glow})`;
      ctx.fillRect(ox + 4, oy + oh - 10, ow - 8, 6);
      // Keystone notch at the very top of the arch
      ctx.fillStyle = '#2a2a32';
      ctx.fillRect(px2 + TILE / 2 - 3, py2 - 4, 6, 8);
    }
  }

  // L8 — crumble stones (cracked tiles that collapse a beat after a step).
  // Visible cracks from the start so the player can see the hazard before
  // stepping. Once armed (steppedMs set), shake and redden as the timer ticks.
  if (game.cirithCrumbleTiles) {
    const cDark = theme.crumbleDark || '#3a322a';
    const cMid  = theme.crumbleMid  || '#7a6a58';
    const cHi   = theme.crumbleHi   || '#a89684';
    const warn  = theme.crumbleWarn || '#a83020';
    const timer = (LEVELS[game.level - 1] && LEVELS[game.level - 1].crumbleTimerMs) || 900;
    const shakeStart = (LEVELS[game.level - 1] && LEVELS[game.level - 1].crumbleShakeStartMs) || 300;
    const nowMs = performance.now();
    for (const key of game.cirithCrumbleTiles) {
      const state = game.cirithCrumbleState && game.cirithCrumbleState.get(key);
      if (state && state.collapsed) continue; // collapsed → already painted as chasm above
      const [x, y] = key.split(',').map(Number);
      let ox = 0, oy = 0;
      let redMix = 0;
      if (state) {
        const elapsed = nowMs - state.steppedMs;
        if (elapsed > shakeStart) {
          const t = Math.min(1, (elapsed - shakeStart) / Math.max(1, timer - shakeStart));
          const amp = 1 + t * 2;
          ox = (Math.random() - 0.5) * amp;
          oy = (Math.random() - 0.5) * amp;
          redMix = t;
        }
      }
      const px2 = x * TILE + ox, py2 = y * TILE + oy;
      ctx.fillStyle = cDark;
      ctx.fillRect(px2, py2, TILE, TILE);
      ctx.fillStyle = cMid;
      ctx.fillRect(px2 + 2, py2 + 2, TILE - 4, TILE - 4);
      ctx.fillStyle = cHi;
      ctx.fillRect(px2 + 5, py2 + 5, TILE - 10, TILE - 10);
      // Hairline cracks — two short diagonal lines for a "cracked stone" read.
      ctx.fillStyle = cDark;
      ctx.fillRect(px2 + 8,  py2 + 6,  2, 10);
      ctx.fillRect(px2 + TILE - 14, py2 + TILE - 16, 2, 10);
      ctx.fillRect(px2 + 6,  py2 + TILE - 12, 12, 2);
      if (redMix > 0) {
        ctx.fillStyle = `rgba(${parseInt(warn.slice(1,3),16)},${parseInt(warn.slice(3,5),16)},${parseInt(warn.slice(5,7),16)},${0.4 * redMix})`;
        ctx.fillRect(px2, py2, TILE, TILE);
      }
    }
  }

  // L8 — lembas pickups on the side spurs. Same green-orb sprite as L3 so the
  // visual language stays consistent across the campaign. Pulsing alpha to
  // make them readable against the dark stone.
  if (game.cirithLembas) {
    const pulse = 0.7 + 0.3 * Math.sin(performance.now() / 250);
    for (const key of game.cirithLembas.keys()) {
      const [x, y] = key.split(',').map(Number);
      ctx.globalAlpha = pulse;
      ctx.drawImage(SPRITES.lembas, x * TILE, y * TILE);
      ctx.globalAlpha = 1;
    }
  }

  // L7 — shallow wade water. Slower than wading deep, drawn as a layered
  // teal so it reads as "still walkable but you're in the river."
  if (game.osgWadeTiles) {
    const wDark = theme.wadeDark || '#10202c';
    const wMid  = theme.wadeMid  || '#1c364a';
    const wHi   = theme.wadeHi   || '#3a5e7a';
    for (const key of game.osgWadeTiles) {
      const [x, y] = key.split(',').map(Number);
      ctx.fillStyle = wDark;
      ctx.fillRect(x * TILE, y * TILE, TILE, TILE);
      ctx.fillStyle = wMid;
      ctx.fillRect(x * TILE + 2, y * TILE + 2, TILE - 4, TILE - 4);
      // Subtle ripple — single horizontal highlight band that shifts with x+y.
      ctx.fillStyle = wHi;
      const band = ((x + y) % 3) * 4;
      ctx.fillRect(x * TILE + 4, y * TILE + 10 + band, TILE - 8, 2);
    }
  }

  // Elven boats — white hulls with silver trim, sitting on river water.
  // When the L3 lembas gate is in effect, locked boats render dim and
  // unlocked boats pulse with a faint gold glow.
  if (game.boatTiles) {
    const dark = theme.boatDark || '#9090a0';
    const light = theme.boatLight || '#e8e8f0';
    const waterMid = theme.chasmMid || '#1a3a6a';
    const lvl = LEVELS[game.level - 1];
    const gate = (lvl && lvl.boatUnlockLembasCount) || 0;
    const inChasePhase1 = game.mode === 'chase' && game.chasePhase === 1;
    const locked = inChasePhase1 && gate > 0 && game.lembasCollected < gate;
    const unlocked = inChasePhase1 && gate > 0 && !locked;
    for (const key of game.boatTiles) {
      const [x, y] = key.split(',').map(Number);
      const px = x * TILE, py = y * TILE;
      ctx.fillStyle = waterMid;
      ctx.fillRect(px, py, TILE, TILE);
      if (unlocked) {
        // Soft gold glow under unlocked boats so the player knows it's ready.
        const glow = 0.30 + 0.20 * Math.sin(performance.now() / 320);
        ctx.fillStyle = `rgba(232, 196, 107, ${glow})`;
        ctx.fillRect(px, py, TILE, TILE);
      }
      if (locked) ctx.globalAlpha = 0.45;
      ctx.fillStyle = dark;
      ctx.fillRect(px + 1, py + TILE / 2 - 9, TILE - 2, 18);
      ctx.fillStyle = light;
      ctx.fillRect(px + 2, py + TILE / 2 - 7, TILE - 4, 14);
      ctx.fillStyle = dark;
      ctx.fillRect(px + 4, py + TILE / 2 - 1, TILE - 8, 2);
      ctx.globalAlpha = 1;
    }
  }

  // Marsh sinking platforms — render as peat when up (with a 0.5s darken
  // warning before sinking), as water when down. Hazard logic uses the same
  // sinkingAUp / sinkingBUp predicates so the visuals never lie.
  if (game.mode === 'marsh' && (game.sinkingATiles?.size || game.sinkingBTiles?.size)) {
    const peatDark = theme.peatDark || '#1c2218';
    const peatMid = theme.peatMid || '#2a3424';
    const peatHi = theme.peatHi || '#3a4a30';
    const sinkDark = theme.sinkDark || '#16201a';
    const sinkMid = theme.sinkMid || '#243024';
    const waterDark = theme.chasmDark || '#04100c';
    const waterMid = theme.chasmMid || '#0a1a18';

    const drawPlatform = (px, py, up, warning) => {
      if (up) {
        ctx.fillStyle = peatDark;
        ctx.fillRect(px, py, TILE, TILE);
        ctx.fillStyle = warning ? sinkMid : peatMid;
        ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
        ctx.fillStyle = warning ? sinkDark : peatHi;
        ctx.fillRect(px + 5, py + 5, TILE - 10, TILE - 10);
        // Edge tufts so the platform reads as separate from the surrounding peat.
        ctx.fillStyle = peatHi;
        ctx.fillRect(px + 3, py + TILE - 6, 3, 3);
        ctx.fillRect(px + TILE - 6, py + 3, 3, 3);
      } else {
        ctx.fillStyle = waterDark;
        ctx.fillRect(px, py, TILE, TILE);
        ctx.fillStyle = waterMid;
        ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      }
    };

    const sim = game.marshElapsedMs;
    const lvl = LEVELS[game.level - 1];
    const cycle = lvl.sinkingCycleMs || 8000;
    const aPhase = sim % cycle;
    const bPhase = (sim + (lvl.sinkingBOffsetMs || 2000)) % cycle;
    const aUp = aPhase < cycle / 2;
    const bUp = bPhase < cycle / 2;
    // Warning frame: last 0.5s of the "up" half-cycle.
    const aWarn = aUp && aPhase > (cycle / 2 - 500);
    const bWarn = bUp && bPhase > (cycle / 2 - 500);
    if (game.sinkingATiles) {
      for (const k of game.sinkingATiles) {
        const [x, y] = k.split(',').map(Number);
        drawPlatform(x * TILE, y * TILE, aUp, aWarn);
      }
    }
    if (game.sinkingBTiles) {
      for (const k of game.sinkingBTiles) {
        const [x, y] = k.split(',').map(Number);
        drawPlatform(x * TILE, y * TILE, bUp, bWarn);
      }
    }
  }

  // Marsh corpse-face tiles. During the "ring pulse" window they flare bright
  // and the kill-radius around them snaps to lvl.ringPulseRadius (handled in
  // tickOnce). The render shows the pulse so the player can see it coming.
  if (game.mode === 'marsh' && game.corpseFaceTiles) {
    const pulse = ringPulseActive(game.marshElapsedMs);
    const t = performance.now();
    for (const k of game.corpseFaceTiles) {
      const [x, y] = k.split(',').map(Number);
      const px = x * TILE, py = y * TILE;
      // Murky water under the face.
      ctx.fillStyle = theme.chasmDark || '#04100c';
      ctx.fillRect(px, py, TILE, TILE);
      ctx.fillStyle = theme.chasmMid || '#0a1a18';
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      // Skull silhouette — two hollow eyes + a stubby jaw.
      const bone = pulse ? '#fff4d0' : (theme.boneColor || '#c8d4b8');
      const boneShadow = '#7a8470';
      ctx.fillStyle = boneShadow;
      ctx.fillRect(px + 8, py + 9, TILE - 16, TILE - 17);
      ctx.fillStyle = bone;
      ctx.fillRect(px + 9, py + 10, TILE - 18, TILE - 19);
      // Eye sockets.
      ctx.fillStyle = '#0a0a0a';
      ctx.fillRect(px + 11, py + 14, 4, 4);
      ctx.fillRect(px + TILE - 15, py + 14, 4, 4);
      // Mouth slit.
      ctx.fillRect(px + 12, py + TILE - 12, TILE - 24, 2);
      // Pulse halo.
      if (pulse) {
        const phase = (Math.sin(t / 80) + 1) / 2;
        ctx.fillStyle = `rgba(255, 220, 180, ${0.18 + phase * 0.18})`;
        ctx.fillRect(px - 2, py - 2, TILE + 4, TILE + 4);
      }
    }
  }

  // Marsh goal tile — pulsing greenish glow so the escape is unmistakable from
  // a distance even through fog.
  if (game.mode === 'marsh' && game.goalTiles) {
    const glow = theme.goalGlow || '#a8e0a0';
    const pulse = 0.55 + 0.35 * Math.sin(performance.now() / 280);
    for (const k of game.goalTiles) {
      const [x, y] = k.split(',').map(Number);
      const px = x * TILE, py = y * TILE;
      ctx.fillStyle = '#1c2418';
      ctx.fillRect(px, py, TILE, TILE);
      ctx.globalAlpha = pulse;
      ctx.fillStyle = glow;
      ctx.fillRect(px + 4, py + 4, TILE - 8, TILE - 8);
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#e0fff0';
      ctx.fillRect(px + TILE / 2 - 2, py + 4, 4, TILE - 8);
      ctx.fillRect(px + 4, py + TILE / 2 - 2, TILE - 8, 4);
    }
  }

  // Marsh flame tiles. On = orange/red flicker; off = dark sooty stain.
  if (game.mode === 'marsh' && game.flameTiles) {
    const sim = game.marshElapsedMs;
    const t = performance.now();
    for (const k of game.flameTiles) {
      const [x, y] = k.split(',').map(Number);
      const px = x * TILE, py = y * TILE;
      // Dark scorched base.
      ctx.fillStyle = '#0a0806';
      ctx.fillRect(px, py, TILE, TILE);
      ctx.fillStyle = '#181410';
      ctx.fillRect(px + 3, py + 3, TILE - 6, TILE - 6);
      if (flameLitAt(k, sim)) {
        const flick1 = (Math.sin(t / 80 + x) + 1) * 2;
        const flick2 = (Math.sin(t / 60 + y * 1.3) + 1) * 2;
        ctx.fillStyle = '#5a1408';
        ctx.fillRect(px + 6, py + 6, TILE - 12, TILE - 12);
        ctx.fillStyle = '#f08020';
        ctx.fillRect(px + 9 + flick1, py + 8, TILE - 18 - flick1 * 2, TILE - 12);
        ctx.fillStyle = '#ffd060';
        ctx.fillRect(px + 12 + flick2, py + 11, TILE - 24, TILE - 16);
      }
    }
  }

  // Bridge tiles — pale gray-white stone.
  if (game.bridgeTiles) {
    for (const key of game.bridgeTiles) {
      const [x, y] = key.split(',').map(Number);
      ctx.fillStyle = '#9a9a9a';
      ctx.fillRect(x * TILE, y * TILE, TILE, TILE);
      ctx.fillStyle = '#d8d8d8';
      ctx.fillRect(x * TILE + 2, y * TILE + 2, TILE - 4, TILE - 4);
      ctx.fillStyle = '#7a7a7a';
      ctx.fillRect(x * TILE + 4, y * TILE + TILE / 2 - 1, TILE - 8, 2);
    }

    // Gandalf's hat at the dead-centre vertex of the bridge — straddles the
    // four middle tiles (36,6)(37,6)(36,7)(37,7). Sprite origin is offset by
    // half a tile so the hat is centred on the shared corner, not a tile.
    if (SPRITES.wizardHat && game.bridgeTiles.has('36,6')) {
      ctx.drawImage(SPRITES.wizardHat, 37 * TILE - TILE / 2, 7 * TILE - TILE / 2);
    }
  }

  // Lembas (pulses so the goal is easy to spot).
  const lembasPulse = 0.7 + 0.3 * Math.sin(performance.now() / 250);
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      if (game.pellets[y][x] === 1) {
        ctx.globalAlpha = lembasPulse;
        ctx.drawImage(SPRITES.lembas, x * TILE, y * TILE);
        ctx.globalAlpha = 1;
      }
    }
  }

  // Ring.
  if (game.ringTile) {
    const pulse = 0.7 + 0.3 * Math.sin(performance.now() / 200);
    ctx.globalAlpha = pulse;
    ctx.drawImage(SPRITES.ring, game.ringTile.x * TILE, game.ringTile.y * TILE);
    ctx.globalAlpha = 1;
  }

  // Pending pillar-spawn warnings (L2). Red pulse on the pillar tile plus a
  // faint goblin silhouette telegraphs the imminent emerge.
  if (game.state !== 'replay' && game.pendingGoblinSpawns.length > 0) {
    const sprite = SPRITES[game.enemyType] || SPRITES.goblin;
    const now = performance.now();
    for (const p of game.pendingGoblinSpawns) {
      const pulse = 0.4 + 0.45 * Math.sin(now / 80);
      ctx.fillStyle = `rgba(220, 60, 30, ${pulse * 0.75})`;
      ctx.fillRect(p.pillarTileX * TILE + 2, p.pillarTileY * TILE + 2, TILE - 4, TILE - 4);
      ctx.globalAlpha = 0.65 + 0.25 * Math.sin(now / 110);
      ctx.drawImage(sprite, p.pillarTileX * TILE, p.pillarTileY * TILE);
      ctx.globalAlpha = 1;
    }
  }

  // L1 chaos-spike floor visuals — drum-hazard telegraphs/crushes, settled
  // rubble walls, Gandalf aura ring, Boromir frontal cone — all drawn
  // before entities so heroes and goblins render on top.
  if (game.state !== 'replay') {
    // Permanent rubble — landed boulders that now block movement. Drawn
    // first so active-drum visuals on the same tile (rare race) sit on top.
    if (game.rubbleTiles && game.rubbleTiles.size > 0) {
      for (const key of game.rubbleTiles) {
        const [x, y] = key.split(',').map(Number);
        ctx.fillStyle = '#1a1410';
        ctx.fillRect(x * TILE, y * TILE, TILE, TILE);
        ctx.fillStyle = '#3a2820';
        ctx.fillRect(x * TILE + 2, y * TILE + 2, TILE - 4, TILE - 4);
        ctx.fillStyle = '#5a4030';
        ctx.fillRect(x * TILE + 6, y * TILE + 6, TILE - 12, TILE - 12);
        // Cracked-stone speckle so the rubble reads as broken rock, not floor.
        ctx.fillStyle = '#1a1410';
        ctx.fillRect(x * TILE + 8, y * TILE + 10, 3, 2);
        ctx.fillRect(x * TILE + TILE - 12, y * TILE + 14, 3, 2);
        ctx.fillRect(x * TILE + 14, y * TILE + TILE - 10, 4, 2);
      }
    }
    if (game.drums.length > 0) {
      const t = game.surviveElapsedMs;
      for (const d of game.drums) {
        if (t < d.telegraphUntilMs) {
          // Telegraph — red pulsing X.
          const remain = d.telegraphUntilMs - t;
          const pulse = 0.4 + 0.4 * Math.sin(performance.now() / 70);
          ctx.fillStyle = `rgba(220, 40, 30, ${pulse})`;
          ctx.fillRect(d.tx * TILE + 4, d.ty * TILE + 4, TILE - 8, TILE - 8);
          ctx.strokeStyle = `rgba(255, 200, 60, ${0.6 + pulse * 0.4})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(d.tx * TILE + 6, d.ty * TILE + 6);
          ctx.lineTo(d.tx * TILE + TILE - 6, d.ty * TILE + TILE - 6);
          ctx.moveTo(d.tx * TILE + TILE - 6, d.ty * TILE + 6);
          ctx.lineTo(d.tx * TILE + 6, d.ty * TILE + TILE - 6);
          ctx.stroke();
          ctx.lineWidth = 1;
        } else if (t < d.killUntilMs) {
          // Crush — heavy stone covers the tile.
          ctx.fillStyle = '#1a1410';
          ctx.fillRect(d.tx * TILE, d.ty * TILE, TILE, TILE);
          ctx.fillStyle = '#3a2820';
          ctx.fillRect(d.tx * TILE + 2, d.ty * TILE + 2, TILE - 4, TILE - 4);
          ctx.fillStyle = '#5a4030';
          ctx.fillRect(d.tx * TILE + 6, d.ty * TILE + 6, TILE - 12, TILE - 12);
        }
      }
    }
    // Gandalf aura — soft glow ring on the 8 neighbouring tiles around him.
    for (const f of game.fellowship) {
      if (f.who !== 'gandalf') continue;
      const pulse = 0.18 + 0.12 * Math.sin(performance.now() / 200);
      ctx.fillStyle = `rgba(232, 220, 160, ${pulse})`;
      ctx.beginPath();
      ctx.arc(f.x, f.y, TILE * 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Aragorn Andúril sweep — silver-blue plus-shape on the 4 cardinal tiles
    // around him. Distinct from Gandalf's 3×3 light aura.
    for (const f of game.fellowship) {
      if (f.who !== 'aragorn') continue;
      const pulse = 0.22 + 0.13 * Math.sin(performance.now() / 220);
      ctx.fillStyle = `rgba(180, 200, 230, ${pulse})`;
      const plus = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (const [dx, dy] of plus) {
        ctx.fillRect((f.tx + dx) * TILE + 4, (f.ty + dy) * TILE + 4, TILE - 8, TILE - 8);
      }
    }
    // Boromir cone — soft red overlay widening 1→3 tiles in his facing
    // direction. Same tile set as the kill check (see boromirConeTiles).
    for (const f of game.fellowship) {
      if (f.who !== 'boromir') continue;
      const pulse = 0.25 + 0.15 * Math.sin(performance.now() / 180);
      ctx.fillStyle = `rgba(200, 40, 30, ${pulse})`;
      const cone = boromirConeTiles(f.tx, f.ty, f.facing.x, f.facing.y);
      for (const c of cone) {
        ctx.fillRect(c.x * TILE + 4, c.y * TILE + 4, TILE - 8, TILE - 8);
      }
    }
    // L3 chaser Boromir — same red cone, kills Frodo on contact instead of
    // enemies. Only drawn while he's actively hunting (not after he's stopped,
    // and not while the Ring veils Frodo from him).
    if (game.boromir && !game.boromirStopped &&
        performance.now() >= game.ringActiveUntil &&
        game.boromir.facing) {
      const pulse = 0.25 + 0.15 * Math.sin(performance.now() / 180);
      ctx.fillStyle = `rgba(200, 40, 30, ${pulse})`;
      const cone = boromirConeTiles(
        game.boromir.tx, game.boromir.ty,
        game.boromir.facing.x, game.boromir.facing.y,
      );
      for (const c of cone) {
        ctx.fillRect(c.x * TILE + 4, c.y * TILE + 4, TILE - 8, TILE - 8);
      }
    }
  }

  // Entities.
  const ringActive = performance.now() < game.ringActiveUntil;
  // Highlight the win boat in Sam phase so the player knows where to head.
  if (game.samWinTiles) {
    const pulse = 0.4 + 0.25 * Math.sin(performance.now() / 320);
    ctx.fillStyle = `rgba(255, 240, 200, ${pulse})`;
    for (const key of game.samWinTiles) {
      const [x, y] = key.split(',').map(Number);
      ctx.fillRect(x * TILE, y * TILE, TILE, TILE);
    }
  }
  // Stationary Frodo (when Sam takes over) sits on his boat under Sam phase.
  if (game.frodoStatue) game.frodoStatue.draw(ctx);
  if (game.state === 'replay') {
    drawReplayGhosts();
  } else {
    // Mithril save — silver halo on Frodo while the invuln window is open.
    if (performance.now() < game.mithrilFlashUntilMs) {
      const pulse = 0.4 + 0.3 * Math.sin(performance.now() / 80);
      ctx.fillStyle = `rgba(220, 230, 255, ${pulse})`;
      ctx.beginPath();
      ctx.arc(game.player.x, game.player.y, TILE * 0.85, 0, Math.PI * 2);
      ctx.fill();
    }
    // L5 / L6 — draw Sam (and L5's Sméagol) under Frodo so the player sprite
    // always reads on top when they overlap (Sam catches up on the trail-walk;
    // same for Sméagol on the gate return leg). Dim them during the death
    // freeze.
    const dying = game.state === 'dying';
    if ((game.mode === 'gate' || game.mode === 'forest') && game.sam) {
      if (dying) ctx.globalAlpha = 0.3;
      // L6 bush-hide tint for Sam — full green when dwelled long enough to
      // hide, light green the moment he steps onto any bush (even mid-walk),
      // so he stays visually camouflaged crossing consecutive bushes.
      const samOnBush = game.mode === 'forest' && game.sam &&
        game.forestBushTiles && game.forestBushTiles.has(`${game.sam.tx},${game.sam.ty}`);
      const samHidden = samOnBush && samIsForestHidden();
      const origSamSprite = game.sam.sprite;
      if (samHidden && SPRITES.samGreen) game.sam.sprite = SPRITES.samGreen;
      else if (samOnBush && SPRITES.samLightGreen) game.sam.sprite = SPRITES.samLightGreen;
      game.sam.draw(ctx);
      game.sam.sprite = origSamSprite;
      if (dying) ctx.globalAlpha = 1;
    }
    if (game.mode === 'gate' && game.smeagol) {
      game.smeagol.sprite = SPRITES.smeagol;
      game.smeagol.draw(ctx);
    }
    // L5 pebbles — small skittering speck on path tiles, jitters while
    // moving so the "still moving" window reads visually.
    if (game.mode === 'gate' && game.pebbles.length > 0) {
      const nowMs = performance.now();
      for (const peb of game.pebbles) {
        const px2 = peb.tx * TILE + TILE / 2;
        const py2 = peb.ty * TILE + TILE / 2;
        const moving = nowMs < peb.moveUntil;
        // Skitter offset while moving (sub-pixel jitter).
        const jx = moving ? Math.round(Math.sin(nowMs / 30 + peb.tx) * 3) : 0;
        const jy = moving ? Math.round(Math.cos(nowMs / 35 + peb.ty) * 3) : 0;
        ctx.fillStyle = moving ? '#d8d4c0' : '#8a7a60';
        ctx.fillRect(px2 - 2 + jx, py2 - 2 + jy, 4, 4);
      }
    }
    // Frodo — sprite swap when in cover. L5 elven-cloak: rock-tinted sprite
    // on a 'q' hill. L6 bush-hide: full green when dwelled on a bush, light
    // green the moment he steps onto any bush so chained-bush traversal
    // stays visibly camouflaged. Dimmer during the death freeze.
    const wasHidden = game.mode === 'gate' && frodoIsHidden();
    const frodoOnBush = game.mode === 'forest' &&
      game.forestBushTiles && game.forestBushTiles.has(`${game.player.tx},${game.player.ty}`);
    const wasForestHidden = frodoOnBush && frodoIsForestHidden();
    const origFrodoSprite = game.player.sprite;
    if (wasHidden && SPRITES.frodoHidden) game.player.sprite = SPRITES.frodoHidden;
    else if (wasForestHidden && SPRITES.frodoGreen) game.player.sprite = SPRITES.frodoGreen;
    else if (frodoOnBush && SPRITES.frodoLightGreen) game.player.sprite = SPRITES.frodoLightGreen;
    if (dying) ctx.globalAlpha = 0.3;
    game.player.draw(ctx, ringActive);
    if (dying) ctx.globalAlpha = 1;
    game.player.sprite = origFrodoSprite;

    // L9 — once the Phial of Galadriel is invoked, Frodo holds it aloft in
    // one hand. Soft layered blue-white glow with a tiny twinkle so it reads
    // as a held star, even through the surrounding fog of the cavern.
    if (game.mode === 'shelob' && game.shelobPhialInvoked && !dying) {
      const now = performance.now();
      const twinkle = 0.75 + 0.25 * Math.sin(now / 230);
      // Hand position — slightly forward of Frodo's torso, offset by the
      // facing dir so the Phial reads as "held out in front." If he's not
      // moving, default to a right-hand position.
      const fx = game.player.dir.x || 0;
      const fy = game.player.dir.y || 0;
      const hx = Math.round(game.player.x + (fx ? fx * 8 : 7));
      const hy = Math.round(game.player.y + (fy ? fy * 6 : -4));
      ctx.save();
      ctx.globalAlpha = twinkle * 0.45;
      ctx.fillStyle = '#80b4ff';
      ctx.beginPath();
      ctx.arc(hx, hy, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = twinkle * 0.7;
      ctx.fillStyle = '#c8e0ff';
      ctx.beginPath();
      ctx.arc(hx, hy, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = twinkle;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(hx, hy, 3, 0, Math.PI * 2);
      ctx.fill();
      // Sharp cross-glint so it reads as a star, not just a dot.
      ctx.globalAlpha = twinkle * 0.9;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(hx - 1, hy - 6, 2, 12);
      ctx.fillRect(hx - 6, hy - 1, 12, 2);
      ctx.restore();
    }
    for (const orc of game.orcs) orc.draw(ctx);
    for (const h of game.haradrim) h.draw(ctx);
    for (const inv of game.haradrimInvestigators) inv.draw(ctx);
    if (game.wildHaradrim) for (const wh of game.wildHaradrim) wh.draw(ctx);
    if (game.oliphaunts) for (const oli of game.oliphaunts) oli.draw(ctx);
    // L6 ending cinematic.
    if (game.faramirCinematic && SPRITES.faramir) {
      const c = game.faramirCinematic;
      // Blinking red arrow over every targeted Haradrim during the walking
      // phase. ~5 Hz blink via sin(now/100). The arrow is a short
      // downward-pointing chevron sitting one tile above the target so it
      // reads as "incoming from above" rather than overlapping the sprite.
      if (c.phase === 'walking' && c.haradrimTargets) {
        const blinkOn = Math.sin(performance.now() / 100) > 0;
        if (blinkOn) {
          ctx.fillStyle = '#e84020';
          ctx.strokeStyle = '#3a0a04';
          ctx.lineWidth = 1;
          for (const t of c.haradrimTargets) {
            const cx = t.tx * TILE + TILE / 2;
            const topY = t.ty * TILE - 14;
            // Shaft.
            ctx.fillRect(cx - 1, topY, 2, 10);
            // Arrowhead — small downward triangle pointing at the target.
            ctx.beginPath();
            ctx.moveTo(cx - 5, topY + 8);
            ctx.lineTo(cx + 5, topY + 8);
            ctx.lineTo(cx,     topY + 14);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          }
        }
      }
      // Ranger flanks — Faramir sprite at each follower tile with a brown
      // hood painted over the head (rangers wear the camouflage hood of
      // Ithilien; Faramir himself goes bare-headed so the player can pick
      // him out as the captain).
      if (c.rangers && c.rangers.length > 0) {
        const sw = SPRITES.faramir.width, sh = SPRITES.faramir.height;
        for (const r of c.rangers) {
          const rx = Math.round(r.tx * TILE + TILE / 2 - sw / 2);
          const ry = Math.round(r.ty * TILE + TILE / 2 - sh / 2);
          ctx.drawImage(SPRITES.faramir, rx, ry);
          // Brown hood — wide arc covering hair + ears + drape over the
          // shoulders. Drawn as three stacked shapes: dark hood base,
          // mid-tone front, lighter hood-edge highlight.
          const hoodW = Math.round(sw * 0.75);
          const hoodH = Math.round(sh * 0.42);
          const hx = rx + Math.round((sw - hoodW) / 2);
          const hy = ry + 2;
          ctx.fillStyle = '#2c1c0c';
          ctx.beginPath();
          ctx.ellipse(hx + hoodW / 2, hy + hoodH * 0.6, hoodW / 2, hoodH * 0.6, 0, Math.PI, 0, true);
          ctx.fill();
          ctx.fillStyle = '#4a2c14';
          ctx.beginPath();
          ctx.ellipse(hx + hoodW / 2, hy + hoodH * 0.65, hoodW / 2 - 2, hoodH * 0.55, 0, Math.PI, 0, true);
          ctx.fill();
          ctx.fillStyle = '#6e421e';
          ctx.fillRect(hx + 2, hy + Math.round(hoodH * 0.55), hoodW - 4, 2);
        }
      }
      // Faramir himself — drawn last so he sits visually on top of his
      // flanks if any tile overlap occurs at sub-pixel boundaries.
      const sx = c.tx * TILE + TILE / 2 - SPRITES.faramir.width / 2;
      const sy = c.ty * TILE + TILE / 2 - SPRITES.faramir.height / 2;
      ctx.drawImage(SPRITES.faramir, Math.round(sx), Math.round(sy));
    }
    // L6 — arrow telegraphs (red dashed lane during the 600ms warning) and
    // arrow-in-flight (bright streak from src to tipDist). Drawn after the
    // entity pass so they read clearly even over Haradrim/Oliphaunts.
    if (game.mode === 'forest' && game.forestArrows && game.forestArrows.length > 0) {
      const now = performance.now();
      for (const ar of game.forestArrows) {
        const sx = ar.srcX * TILE + TILE / 2;
        const sy = ar.srcY * TILE + TILE / 2;
        const ex = (ar.srcX + ar.dirX * ar.len) * TILE + TILE / 2;
        const ey = (ar.srcY + ar.dirY * ar.len) * TILE + TILE / 2;
        if (now < ar.flightStart) {
          // Telegraph — dashed red lane that pulses through the 600ms window.
          const t = (now - ar.createdAt) / (ar.flightStart - ar.createdAt);
          const pulse = 0.45 + 0.45 * Math.sin(t * Math.PI * 4);
          ctx.strokeStyle = `rgba(220, 50, 30, ${pulse})`;
          ctx.lineWidth = 3;
          ctx.setLineDash([6, 4]);
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(ex, ey);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.lineWidth = 1;
        } else {
          // In-flight — bright streak from src to current tip; trail fades.
          const flightMs = (ar.expireAt - ar.flightStart);
          const progress = Math.min(1, (now - ar.flightStart) / flightMs);
          const tipX = sx + (ex - sx) * progress;
          const tipY = sy + (ey - sy) * progress;
          // Trail.
          ctx.strokeStyle = 'rgba(240, 220, 150, 0.55)';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(tipX, tipY);
          ctx.stroke();
          // Bright head.
          ctx.fillStyle = '#fff0a8';
          ctx.beginPath();
          ctx.arc(tipX, tipY, 3, 0, Math.PI * 2);
          ctx.fill();
          ctx.lineWidth = 1;
        }
      }
    }
    for (const f of game.fellowship) f.draw(ctx);
    for (const a of game.arrows) a.draw(ctx);
    if (game.troll) game.troll.draw(ctx);
    for (const et of game.endTrolls) et.draw(ctx);
    if (game.gollum) game.gollum.draw(ctx);

    // L9 Shelob — 3-tile-wide dark body + 8 long legs + two glowing green
    // eyes. Always visible through fog (she's a force of nature, not an
    // ambush). Drawn at the entity-pixel coordinates the patrol logic uses.
    if (game.shelob) {
      const sx = game.shelob.x, sy = game.shelob.y;
      const facing = game.shelob.dir.x || game.shelobBigLastPatrolDir || 1;
      // Soft halo so her bulk reads even in fog.
      ctx.save();
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = '#16060c';
      ctx.beginPath();
      ctx.ellipse(sx, sy, TILE * 2.0, TILE * 1.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      // Legs — four pairs, fanned forward / backward of the body.
      ctx.save();
      ctx.strokeStyle = '#0a0408';
      ctx.lineWidth = 3;
      const legSpreadX = TILE * 1.8;
      const legSpreadY = TILE * 1.2;
      const wobble = Math.sin(performance.now() / 140) * 3;
      for (const side of [-1, 1]) {
        for (let i = 0; i < 4; i++) {
          const t = (i - 1.5) / 1.5;     // -1..+1 along the body
          const lx0 = sx + t * TILE * 0.8;
          const ly0 = sy;
          const lx1 = sx + t * TILE * 0.8 + side * legSpreadX * (0.6 + 0.15 * i);
          const ly1 = sy + (side > 0 ? legSpreadY : -legSpreadY) + (i % 2 ? wobble : -wobble);
          const lxm = (lx0 + lx1) / 2 + side * 4;
          const lym = (ly0 + ly1) / 2 - 6;
          ctx.beginPath();
          ctx.moveTo(lx0, ly0);
          ctx.quadraticCurveTo(lxm, lym, lx1, ly1);
          ctx.stroke();
        }
      }
      ctx.restore();
      // Body — dark abdomen + smaller head segment.
      ctx.fillStyle = '#1a0814';
      ctx.beginPath();
      ctx.ellipse(sx - facing * 6, sy, TILE * 1.05, TILE * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#28101e';
      ctx.beginPath();
      ctx.ellipse(sx + facing * TILE * 0.75, sy, TILE * 0.55, TILE * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();
      // Patterning highlight on the abdomen.
      ctx.fillStyle = '#4a1830';
      ctx.beginPath();
      ctx.ellipse(sx - facing * 8, sy - 4, TILE * 0.45, TILE * 0.22, 0, 0, Math.PI * 2);
      ctx.fill();
      // Two glowing green eyes — these pierce the fog. Pulsing.
      const eyePulse = 0.7 + 0.3 * Math.sin(performance.now() / 220);
      const ex = sx + facing * TILE * 0.95;
      const eyeOffY = 6;
      ctx.save();
      ctx.globalAlpha = eyePulse;
      ctx.fillStyle = '#80ff80';
      ctx.beginPath(); ctx.arc(ex, sy - eyeOffY, 5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(ex, sy + eyeOffY, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(ex, sy - eyeOffY, 2, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(ex, sy + eyeOffY, 2, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    // L9 final burst — Shelob rears out of the rock below the goal approach,
    // far bigger than her corridor form. She rises into place over ~400 ms
    // (ease-out), then holds, rearing: a low bulbous abdomen, a raised head
    // segment, eight legs braced wide, and four glowing green eyes. Lethal
    // zone (col ≥ 53, row ≥ 9) is enforced in update(); this is the visual.
    if (game.shelobBurst && game.mode === 'shelob') {
      const now = performance.now();
      const cx = 54 * TILE;                 // straddles cols 52–55
      const baseY = 10.5 * TILE;            // body sits across rows 9–11
      const rise = Math.min(1, (now - game.shelobBurst.spawnedMs) / 400);
      const eased = 1 - (1 - rise) * (1 - rise);
      const cy = baseY + (1 - eased) * TILE * 3;   // climbs up from below
      ctx.save();
      ctx.translate(cx, cy);
      // Soft dread halo.
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = '#16060c';
      ctx.beginPath();
      ctx.ellipse(0, 0, TILE * 3.0, TILE * 2.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      // Eight braced legs, fanned wide and high (rearing posture).
      ctx.strokeStyle = '#0a0408';
      ctx.lineWidth = 5;
      const wob = Math.sin(now / 120) * 4;
      for (const side of [-1, 1]) {
        for (let i = 0; i < 4; i++) {
          const spread = TILE * (1.6 + 0.5 * i);
          const lift = -TILE * (1.4 - 0.5 * i) + (i % 2 ? wob : -wob);
          ctx.beginPath();
          ctx.moveTo(0, -TILE * 0.3);
          ctx.quadraticCurveTo(side * spread * 0.6, lift - TILE * 0.6,
                               side * spread, lift);
          ctx.stroke();
        }
      }
      // Low abdomen.
      ctx.fillStyle = '#1a0814';
      ctx.beginPath();
      ctx.ellipse(0, TILE * 0.6, TILE * 1.7, TILE * 1.3, 0, 0, Math.PI * 2);
      ctx.fill();
      // Patterning highlight.
      ctx.fillStyle = '#4a1830';
      ctx.beginPath();
      ctx.ellipse(0, TILE * 0.3, TILE * 0.7, TILE * 0.4, 0, 0, Math.PI * 2);
      ctx.fill();
      // Raised head segment.
      ctx.fillStyle = '#28101e';
      ctx.beginPath();
      ctx.ellipse(0, -TILE * 0.9, TILE * 0.95, TILE * 0.8, 0, 0, Math.PI * 2);
      ctx.fill();
      // Four glowing green eyes (two pairs) on the raised head, pulsing.
      const pulse = 0.65 + 0.35 * Math.sin(now / 180);
      ctx.globalAlpha = pulse;
      ctx.fillStyle = '#80ff80';
      const eyeY = -TILE * 1.05;
      for (const [ox, oy, r] of [[-12, 0, 6], [12, 0, 6], [-22, 8, 4], [22, 8, 4]]) {
        ctx.beginPath(); ctx.arc(ox, eyeY + oy, r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#ffffff';
      for (const [ox, oy, r] of [[-12, 0, 2.5], [12, 0, 2.5], [-22, 8, 1.6], [22, 8, 1.6]]) {
        ctx.beginPath(); ctx.arc(ox, eyeY + oy, r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }

    // L9 small spiders. Telegraph = darkened tile + 8 silhouette legs hanging
    // from a silk thread overhead (only visible if Frodo's light covers the
    // tile — outside the lit ring they're invisible until they land). Chase =
    // small black body with eight legs. Retreat = brief upward ascent.
    if (game.shelobSpiders && game.shelobSpiders.length > 0) {
      const torchActive = performance.now() < game.shelobTorchUntil;
      const radius =
        (game.shelobVisibilityRadius || 3) +
        (torchActive ? 2 : 0) +
        (game.shelobPhialInvoked ? 3 : 0);
      const fx = game.player.tx, fy = game.player.ty;
      for (const sp of game.shelobSpiders) {
        const dT = Math.sqrt((sp.tx - fx) ** 2 + (sp.ty - fy) ** 2);
        // Spiders hide in fog — only render when within the lit ring + a tile.
        if (dT > radius + 1) continue;
        const cx = sp.x, cy = sp.y;
        const now = performance.now();
        if (sp.state === 'telegraph') {
          const t = Math.min(1, (now - sp.spawnMs) / 1000);  // 0..1 telegraph progress
          // Silk thread from the ceiling above the tile.
          ctx.save();
          ctx.strokeStyle = '#d8d8e8';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(cx, sp.ty * TILE);
          ctx.lineTo(cx, cy - TILE * 0.2);
          ctx.stroke();
          // Darkened tile (warning halo) — fades darker as t increases.
          ctx.globalAlpha = 0.25 + 0.45 * t;
          ctx.fillStyle = '#000';
          ctx.fillRect(sp.tx * TILE + 2, sp.ty * TILE + 2, TILE - 4, TILE - 4);
          // Eight unfurling legs silhouette — radius grows with t.
          ctx.globalAlpha = 0.7 + 0.3 * t;
          ctx.strokeStyle = '#000';
          ctx.lineWidth = 2;
          const legR = 4 + 9 * t;
          for (let i = 0; i < 8; i++) {
            const ang = (i / 8) * Math.PI * 2 + Math.PI / 8;
            const lx1 = cx - TILE * 0.18 + Math.cos(ang) * legR;
            const ly1 = cy - TILE * 0.15 + Math.sin(ang) * legR;
            ctx.beginPath();
            ctx.moveTo(cx - TILE * 0.18, cy - TILE * 0.15);
            ctx.lineTo(lx1, ly1);
            ctx.stroke();
          }
          // Hint of body.
          ctx.globalAlpha = 0.85;
          ctx.fillStyle = '#000';
          ctx.beginPath();
          ctx.arc(cx - TILE * 0.18, cy - TILE * 0.15, 3 + 2 * t, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (sp.state === 'chasing') {
          // Small black body + eight legs.
          ctx.save();
          ctx.strokeStyle = '#000';
          ctx.lineWidth = 2;
          const tickT = Math.sin(now / 80);
          for (let i = 0; i < 8; i++) {
            const ang = (i / 8) * Math.PI * 2 + (i % 2 ? tickT * 0.2 : -tickT * 0.2);
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.lineTo(cx + Math.cos(ang) * 12, cy + Math.sin(ang) * 12);
            ctx.stroke();
          }
          ctx.fillStyle = '#0a0a14';
          ctx.beginPath(); ctx.arc(cx, cy, 6, 0, Math.PI * 2); ctx.fill();
          // Two tiny red eyes.
          ctx.fillStyle = '#c02018';
          ctx.fillRect(cx - 2, cy - 2, 2, 2);
          ctx.fillRect(cx + 1, cy - 2, 2, 2);
          ctx.restore();
        } else if (sp.state === 'retreat') {
          // Ascend toward the ceiling with a fade.
          const t = Math.min(1, (now - sp.retreatStartMs) / 300);
          ctx.save();
          ctx.globalAlpha = 1 - t;
          ctx.strokeStyle = '#d8d8e8';
          ctx.lineWidth = 1;
          const ascY = cy - TILE * 0.6 * t;
          ctx.beginPath();
          ctx.moveTo(cx, sp.ty * TILE);
          ctx.lineTo(cx, ascY);
          ctx.stroke();
          ctx.fillStyle = '#0a0a14';
          ctx.beginPath(); ctx.arc(cx, ascY, 5, 0, Math.PI * 2); ctx.fill();
          for (let i = 0; i < 8; i++) {
            const ang = (i / 8) * Math.PI * 2;
            ctx.strokeStyle = '#000';
            ctx.beginPath();
            ctx.moveTo(cx, ascY);
            ctx.lineTo(cx + Math.cos(ang) * 8, ascY + Math.sin(ang) * 8);
            ctx.stroke();
          }
          ctx.restore();
        }
      }
    }
    if (game.boromir) {
      // Sprint flash — pulsing red tile under Boromir while his lunge is
      // active, so the player gets a clear "he's faster now" tell.
      if (performance.now() < game.boromirSprintUntilMs && !game.boromirStopped) {
        const pulse = 0.45 + 0.25 * Math.sin(performance.now() / 90);
        ctx.fillStyle = `rgba(220, 30, 20, ${pulse})`;
        ctx.beginPath();
        ctx.arc(game.boromir.x, game.boromir.y, TILE * 0.7, 0, Math.PI * 2);
        ctx.fill();
      }
      game.boromir.draw(ctx);
    }
  }
  // Marsh-wights — drawn after Frodo so a ghost overlapping Frodo reads as
  // about to engulf him (visual feedback on the contact frame).
  if (game.state !== 'replay') for (const ghost of game.ghosts) ghost.draw(ctx);
  // Marsh companions — Sam (always passive follower) and Sméagol (sprite
  // flips between peaceful and lurking based on game.gollumMode).
  if (game.state !== 'replay' && game.sam &&
      game.mode !== 'gate' && game.mode !== 'forest') {
    game.sam.draw(ctx);
  }
  if (game.state !== 'replay' && game.smeagol) {
    game.smeagol.sprite = game.gollumMode === 'gollum' ? SPRITES.gollum : SPRITES.smeagol;
    // In gate mode he's already been drawn earlier (under Frodo) — skip the
    // late draw so we don't render two Sméagols stacked. Decorations below
    // (red glint, safe-path hint) are L4-only and stay no-ops in gate mode.
    if (game.mode !== 'gate') game.smeagol.draw(ctx);
    // Hostile-mode telltale: red glint above his head.
    if (game.gollumMode === 'gollum') {
      const t = performance.now();
      const phase = (Math.sin(t / 90) + 1) / 2;
      ctx.fillStyle = `rgba(220, 30, 20, ${0.5 + phase * 0.4})`;
      ctx.fillRect(Math.round(game.smeagol.x - 3), Math.round(game.smeagol.y - TILE / 2 - 6), 6, 4);
    }
    // Sméagol-mode safe-path hint: highlight upcoming guide-path waypoints.
    if (game.gollumMode === 'smeagol' && game.gollumGuidePath) {
      const idx = game.gollumWaypointIndex;
      const t = performance.now();
      const phase = 0.25 + 0.15 * Math.sin(t / 320);
      for (let i = idx; i < Math.min(idx + 3, game.gollumGuidePath.length); i++) {
        const wp = game.gollumGuidePath[i];
        ctx.fillStyle = `rgba(160, 220, 140, ${phase})`;
        ctx.fillRect(wp.x * TILE + 8, wp.y * TILE + 8, TILE - 16, TILE - 16);
      }
    }
  }
  // Big Lurtz duelling Boromir — drawn at 1.4x to read as the "big uruk-hai"
  // captain. Stationary; no AI; no collision damage to Sam.
  if (game.state !== 'replay' && game.fightingLurtz) {
    const scale = 1.4;
    const sz = TILE * scale;
    ctx.drawImage(
      game.fightingLurtz.sprite,
      Math.round(game.fightingLurtz.x - sz / 2),
      Math.round(game.fightingLurtz.y - sz / 2),
      sz, sz,
    );
    // Pulsing clash diamond between the two combatants.
    if (game.boromir) {
      const mx = (game.boromir.x + game.fightingLurtz.x) / 2;
      const my = (game.boromir.y + game.fightingLurtz.y) / 2;
      const t = performance.now() / 80;
      const phase = (Math.sin(t) + 1) / 2;
      const rad = 7 + phase * 4;
      ctx.fillStyle = `rgba(255, 80, 20, ${0.35 + phase * 0.4})`;
      ctx.beginPath();
      ctx.moveTo(mx, my - rad);
      ctx.lineTo(mx + rad, my);
      ctx.lineTo(mx, my + rad);
      ctx.lineTo(mx - rad, my);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = `rgba(255, 220, 120, ${0.55 + phase * 0.3})`;
      const r2 = rad * 0.5;
      ctx.beginPath();
      ctx.moveTo(mx, my - r2);
      ctx.lineTo(mx + r2, my);
      ctx.lineTo(mx, my + r2);
      ctx.lineTo(mx - r2, my);
      ctx.closePath();
      ctx.fill();
    }
  }

  // L4 hide-bushes — taller marsh shrubs (~60% tile height) with a stippled
  // foliage canopy. Drawn AFTER all entities so anyone standing on one is
  // partially concealed: the solid base hides their feet, the stippled
  // upper portion has see-through gaps so Frodo's torso shows through, and
  // his head sticks out above the bush. Same mechanic will gate Nazgûl
  // detection on L4 ring grab (and later when the Nazgûl returns).
  if (game.hideBushTiles) {
    const baseH = 8;     // solid mossy mound — fully opaque, hides feet
    const totalH = 22;   // total bush height including stippled canopy
    for (const key of game.hideBushTiles) {
      const [x, y] = key.split(',').map(Number);
      const px = x * TILE, py = y * TILE;
      const baseY = py + TILE - baseH;
      const foliageTop = py + TILE - totalH;
      // Solid base — dark mossy mound at the foot of the bush.
      ctx.fillStyle = '#1a2a12';
      ctx.fillRect(px + 2, baseY, TILE - 4, baseH);
      ctx.fillStyle = '#2a4220';
      ctx.fillRect(px + 4, baseY + 1, TILE - 8, baseH - 2);
      // Foliage puffs — deterministic clumps with deliberate gaps between
      // them. Gaps are the "see-through pixels" the player can spot Frodo
      // through. Puff shades: d=dark, m=mid, l=light.
      const puffs = [
        [3,  18, 5, 6, 'd'], [9,  14, 6, 8, 'm'], [16, 17, 5, 5, 'd'],
        [22, 13, 6, 9, 'l'], [29, 16, 5, 6, 'd'], [13, 10, 5, 6, 'l'],
        [25, 9,  4, 5, 'm'], [7,  10, 4, 5, 'm'],
      ];
      for (const [dx, dy, w, h, shade] of puffs) {
        ctx.fillStyle = shade === 'd' ? '#243d18' : (shade === 'l' ? '#4a7430' : '#36592a');
        ctx.fillRect(px + dx, py + dy, w, h);
      }
      // Pinpoint highlights — catchlights for life.
      ctx.fillStyle = '#5e8c3a';
      ctx.fillRect(px + 11, py + 12, 1, 1);
      ctx.fillRect(px + 24, py + 11, 1, 1);
      ctx.fillRect(px + 6,  py + 16, 1, 1);
      ctx.fillRect(px + 19, py + 15, 1, 1);
      // Reed spikes poking above the canopy.
      ctx.fillStyle = '#1a2a12';
      ctx.fillRect(px + 9,  foliageTop - 3, 1, 4);
      ctx.fillRect(px + 18, foliageTop - 4, 1, 5);
      ctx.fillRect(px + 26, foliageTop - 2, 1, 3);
    }
  }

  // Finale light — Gandalf's radiance expanding outward over the world.
  // Bright golden ring at the leading edge with a softer fill inside. World-
  // space so the camera transform applies; covers up to the chamber diagonal.
  if (game.state === 'finale' && game.finaleLightCenter && game.finaleLightRadius > 0) {
    const cx = game.finaleLightCenter.x;
    const cy = game.finaleLightCenter.y;
    const r = game.finaleLightRadius;
    // Soft inner fill — gold glow over already-swept area.
    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    grad.addColorStop(0, 'rgba(255, 244, 200, 0.55)');
    grad.addColorStop(0.7, 'rgba(255, 224, 140, 0.35)');
    grad.addColorStop(1, 'rgba(255, 200, 90, 0.05)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    // Bright pulsing ring at the leading edge.
    const pulse = 0.7 + 0.3 * Math.sin(performance.now() / 70);
    ctx.strokeStyle = `rgba(255, 250, 220, ${pulse})`;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = `rgba(255, 220, 140, ${pulse * 0.8})`;
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(0, r - 6), 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 1;
  }

  // Speech bubble — small white rounded box above the speaking fellow with
  // their line. Tail points down at the source.
  if (game.state !== 'replay' && game.bubble && game.bubble.source) {
    const src = game.bubble.source;
    const text = game.bubble.text;
    ctx.font = 'bold 11px monospace';
    const metrics = ctx.measureText(text);
    const padX = 6, padY = 4;
    const w = Math.ceil(metrics.width) + padX * 2;
    const h = 16;
    const bx = Math.round(src.x - w / 2);
    const by = Math.round(src.y - TILE / 2) - h - 8;
    ctx.fillStyle = 'rgba(248, 240, 215, 0.95)';
    ctx.fillRect(bx, by, w, h);
    ctx.strokeStyle = '#3a2a14';
    ctx.lineWidth = 1;
    ctx.strokeRect(bx + 0.5, by + 0.5, w - 1, h - 1);
    // Tail.
    ctx.beginPath();
    ctx.moveTo(src.x - 3, by + h);
    ctx.lineTo(src.x + 3, by + h);
    ctx.lineTo(src.x, by + h + 4);
    ctx.closePath();
    ctx.fillStyle = 'rgba(248, 240, 215, 0.95)';
    ctx.fill();
    ctx.strokeStyle = '#3a2a14';
    ctx.stroke();
    ctx.fillStyle = '#1a1408';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText(text, bx + padX, by + h / 2);
    ctx.textBaseline = 'alphabetic';
  }

  // Race mode: the Balrog's dark fire — a vertical curtain sweeping right.
  // Everything to its left is "consumed" by the flames. Rendered after entities
  // so Frodo is visibly engulfed when caught.
  if (game.mode === 'race') {
    const fx = game.fireX;
    if (fx > -TILE) {
      // Consumed area behind the fire — dim, smoky.
      ctx.fillStyle = 'rgba(20, 6, 4, 0.85)';
      ctx.fillRect(0, 0, fx, HEIGHT);
      // The fire wall itself — animated layered flame.
      const t = performance.now() / 120;
      ctx.fillStyle = '#1a0604';
      ctx.fillRect(fx, 0, TILE, HEIGHT);
      ctx.fillStyle = '#5a1408';
      ctx.fillRect(fx + 4, 0, TILE - 8, HEIGHT);
      const flicker1 = (Math.sin(t) + 1) * 4;
      const flicker2 = (Math.sin(t * 1.7 + 1.3) + 1) * 4;
      ctx.fillStyle = '#c83820';
      ctx.fillRect(fx + 8 + flicker1, 0, TILE - 18 - flicker1, HEIGHT);
      ctx.fillStyle = '#f06a28';
      ctx.fillRect(fx + 12 + flicker2, 0, 6, HEIGHT);
    }
  }

  // End of camera-translated world rendering — flash/HUD draw in screen space.
  ctx.restore();

  // Finale hint — "Press any key to continue" banner once Gandalf's line is
  // up and the keypress dismiss is armed.
  if (game.state === 'finale' && game.finaleSpoken &&
      performance.now() >= game.finaleAcceptInputAt) {
    const pulse = 0.55 + 0.35 * Math.sin(performance.now() / 360);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
    ctx.fillRect(0, vh - 38, vw, 38);
    ctx.fillStyle = `rgba(232, 196, 107, ${pulse})`;
    ctx.font = 'bold 16px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Press any key to continue…', vw / 2, vh - 19);
    ctx.textAlign = 'start';
    ctx.textBaseline = 'alphabetic';
  }

  // Replay banner — screen-space so it stays put even on scrolling levels.
  if (game.state === 'replay') {
    const cleared = LEVELS[game.level - 1];
    const failed = Math.max(0, game.attempts.length - (game.winnerIdx >= 0 ? 1 : 0));
    ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
    ctx.fillRect(0, 0, vw, 44);
    ctx.fillStyle = '#e8c46b';
    ctx.font = 'bold 18px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const title = cleared ? `Level ${game.level} cleared — ${cleared.name}` : `Level ${game.level} cleared`;
    ctx.fillText(title, vw / 2, 14);
    ctx.fillStyle = '#e6d9b8';
    ctx.font = '12px monospace';
    ctx.fillText(`Replaying ${failed} failed attempt${failed === 1 ? '' : 's'} + 1 successful run`, vw / 2, 32);
    ctx.textAlign = 'start';
    ctx.textBaseline = 'alphabetic';
  }

  // L9 Shelob's Lair — screen-space HUD: SPACE prompt while the Phial is
  // armed, torch burn bar, Phial star icon once invoked.
  if (game.mode === 'shelob' && game.state !== 'replay') {
    const now = performance.now();
    // Phial SPACE prompt — top-center banner, persistent until invoked.
    if (game.shelobPhialCollected && !game.shelobPhialInvoked) {
      const pulse = 0.7 + 0.3 * Math.sin(now / 380);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
      ctx.fillRect(vw / 2 - 200, 8, 400, 30);
      ctx.fillStyle = `rgba(220, 220, 255, ${pulse})`;
      ctx.font = 'bold 14px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Press SPACE to invoke the Phial of Galadriel.', vw / 2, 23);
      ctx.textAlign = 'start';
      ctx.textBaseline = 'alphabetic';
    }
    // Torch burn bar + Phial star — bottom-left HUD slot.
    {
      const torchActive = now < game.shelobTorchUntil;
      const x0 = 12, y0 = vh - 30;
      let cursorX = x0;
      if (torchActive) {
        const remaining = Math.max(0, (game.shelobTorchUntil - now) / 10000);
        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        ctx.fillRect(cursorX - 2, y0 - 2, 124, 14);
        ctx.fillStyle = '#3a2410';
        ctx.fillRect(cursorX, y0, 120, 10);
        ctx.fillStyle = '#f08020';
        ctx.fillRect(cursorX, y0, Math.round(120 * remaining), 10);
        ctx.fillStyle = '#ffd060';
        ctx.fillRect(cursorX, y0, Math.round(120 * remaining), 3);
        cursorX += 130;
      }
      if (game.shelobPhialInvoked) {
        const twinkle = 0.7 + 0.3 * Math.sin(now / 280);
        ctx.save();
        ctx.globalAlpha = twinkle;
        ctx.fillStyle = '#ffffff';
        // Simple four-point star.
        ctx.fillRect(cursorX + 6, y0 - 4, 4, 16);
        ctx.fillRect(cursorX, y0 + 2, 16, 4);
        ctx.fillStyle = '#a0c4ff';
        ctx.fillRect(cursorX + 7, y0 - 2, 2, 12);
        ctx.fillRect(cursorX + 2, y0 + 3, 12, 2);
        ctx.restore();
      }
    }

    // "Spider-sense" — during the Gollum telegraph (and as long as he's
    // active), a pulsing red arrow on the screen edge points toward the
    // marker. Telegraph also draws a quick "*skitter*" text near Frodo as a
    // sensory cue paired with the skitter sound that just played.
    const gst = game.shelobGollumState;
    const showSense =
      gst === 'telegraph' || gst === 'chasing' || gst === 'fleeing';
    if (showSense) {
      let target = null;
      if (gst === 'telegraph') {
        target = game.shelobGollumZone === 'A'
          ? game.shelobGollumZoneA : game.shelobGollumZoneB;
      } else if (game.gollum) {
        target = { x: game.gollum.tx, y: game.gollum.ty };
      }
      if (target) {
        // Vector from Frodo to target in world space, then projected to the
        // viewport edge. dx/dy in screen-pixel space relative to viewport center.
        const fcx = game.player.x - game.cameraX;
        const fcy = game.player.y - game.cameraY;
        const tcx = target.x * TILE + TILE / 2 - game.cameraX;
        const tcy = target.y * TILE + TILE / 2 - game.cameraY;
        let dx = tcx - fcx, dy = tcy - fcy;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist > 1) {
          dx /= dist; dy /= dist;
          // Place arrow ~30 px from viewport edge along the ray.
          const margin = 30;
          const maxX = vw / 2 - margin, maxY = vh / 2 - margin;
          const tEdge = Math.min(
            Math.abs(maxX / (dx || 0.0001)),
            Math.abs(maxY / (dy || 0.0001)),
          );
          const ax = vw / 2 + dx * tEdge;
          const ay = vh / 2 + dy * tEdge;
          const pulse =
            gst === 'telegraph' ? 0.6 + 0.4 * Math.sin(now / 90)
                                 : 0.5 + 0.3 * Math.sin(now / 200);
          ctx.save();
          ctx.translate(ax, ay);
          ctx.rotate(Math.atan2(dy, dx));
          ctx.globalAlpha = pulse;
          // Arrow body — small chevron pointing toward the threat.
          ctx.fillStyle = '#b02018';
          ctx.beginPath();
          ctx.moveTo(14, 0);
          ctx.lineTo(-8, -10);
          ctx.lineTo(-3, 0);
          ctx.lineTo(-8, 10);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#ffd0c0';
          ctx.fillRect(-2, -2, 12, 4);
          ctx.restore();
          // Telegraph beat — also flash a "*skitter*" tag near Frodo so the
          // sound + sense pair lands clearly.
          if (gst === 'telegraph') {
            const elapsed = now - game.shelobGollumTelegraphStart;
            const tFade = Math.max(0, 1 - elapsed / 1500);
            ctx.save();
            ctx.globalAlpha = tFade;
            ctx.font = 'italic bold 14px monospace';
            ctx.textAlign = 'center';
            ctx.fillStyle = '#000';
            ctx.fillText('*skitter*', fcx + 1, fcy - 32 + 1);
            ctx.fillStyle = '#ffb070';
            ctx.fillText('*skitter*', fcx, fcy - 32);
            ctx.restore();
          }
        }
      }
    }

    // Sting — the blade glows blue toward the nearest crawling threat
    // (spiders + Shelob) within 6 tiles, brighter the closer it is. This is
    // the player's compass in the dark: he can't see a spider outside his lit
    // ring, but Sting points at it and burns hotter as it nears. (Gollum keeps
    // his own red spider-sense arrow above.)
    {
      const fx = game.player.tx, fy = game.player.ty;
      let nearest = null, nearestD = Infinity;
      const consider = (tx, ty) => {
        const d = Math.sqrt((tx - fx) ** 2 + (ty - fy) ** 2);
        if (d < nearestD) { nearestD = d; nearest = { tx, ty }; }
      };
      if (game.shelobSpiders) for (const sp of game.shelobSpiders) consider(sp.tx, sp.ty);
      if (game.shelob) consider(game.shelob.tx, game.shelob.ty);
      if (game.shelobBurst) consider(game.shelobBurst.x, game.shelobBurst.y);

      if (nearest && nearestD <= 6) {
        // Proximity → brightness. 6 tiles ≈ faint, ≤2 tiles ≈ full + pulsing.
        const prox = Math.max(0.15, Math.min(1, (6 - nearestD) / 4));
        const pulse = nearestD <= 2.5 ? 0.75 + 0.25 * Math.sin(now / 110) : 1;
        const glow = prox * pulse;
        const fcx = game.player.x - game.cameraX;
        const fcy = game.player.y - game.cameraY;
        const tcx = nearest.tx * TILE + TILE / 2 - game.cameraX;
        const tcy = nearest.ty * TILE + TILE / 2 - game.cameraY;
        let dx = tcx - fcx, dy = tcy - fcy;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist > 1) {
          dx /= dist; dy /= dist;
          const margin = 26;
          const maxX = vw / 2 - margin, maxY = vh / 2 - margin;
          const tEdge = Math.min(
            Math.abs(maxX / (dx || 0.0001)),
            Math.abs(maxY / (dy || 0.0001)),
          );
          const ax = vw / 2 + dx * tEdge;
          const ay = vh / 2 + dy * tEdge;
          ctx.save();
          ctx.translate(ax, ay);
          ctx.rotate(Math.atan2(dy, dx));
          // Soft blue halo, intensity = glow.
          ctx.globalAlpha = glow * 0.5;
          ctx.fillStyle = '#5ea0ff';
          ctx.beginPath();
          ctx.arc(0, 0, 16, 0, Math.PI * 2);
          ctx.fill();
          // Sting's blade — slim elven leaf-blade pointing at the threat.
          ctx.globalAlpha = glow;
          ctx.fillStyle = '#bfe0ff';
          ctx.beginPath();
          ctx.moveTo(18, 0);          // tip
          ctx.lineTo(2, -4);
          ctx.lineTo(-10, -3);        // hilt
          ctx.lineTo(-10, 3);
          ctx.lineTo(2, 4);
          ctx.closePath();
          ctx.fill();
          // Bright core highlight along the blade.
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(-6, -1, 22, 2);
          ctx.restore();
        }
      }
    }
  }

  if (game.mode === 'marsh' && game.state !== 'replay') {
    const lvl = LEVELS[game.level - 1];

    // Nazgûl sweep — phase-driven. During 'warning' a big banner shouts at
    // the player to hide; during 'sweep' the fell beast streaks across the
    // viewport. Both phases are drawn in screen space (no camera translate)
    // so they always read as something happening over the world.
    if (game.nazgulPhase === 'warning') {
      const elapsed = game.marshElapsedMs - game.nazgulPhaseStartMs;
      const remain = Math.max(0, NAZGUL_WARNING_MS - elapsed);
      const flash = 0.55 + 0.35 * Math.sin(performance.now() / 80);
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      // Black band behind the text for legibility against the marsh.
      const bandH = 90;
      const bandY = vh * 0.35;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
      ctx.fillRect(0, bandY - bandH / 2, vw, bandH);
      ctx.fillStyle = `rgba(220, 30, 20, ${flash})`;
      ctx.font = 'bold 32px monospace';
      ctx.fillText('The Witch-King is watching!', vw / 2, bandY - 14);
      ctx.fillStyle = '#ffe6a0';
      ctx.font = 'bold 26px monospace';
      ctx.fillText('Hide in the bushes!', vw / 2, bandY + 22);
      // Tiny countdown so the player can feel the grace closing.
      ctx.fillStyle = '#e6d9b8';
      ctx.font = '12px monospace';
      ctx.fillText(`${(remain / 1000).toFixed(1)}s`, vw / 2, bandY + 46);
      ctx.restore();
    } else if (game.nazgulPhase === 'sweep') {
      const elapsed = game.marshElapsedMs - game.nazgulPhaseStartMs;
      const t = Math.max(0, Math.min(1, elapsed / NAZGUL_SWEEP_MS));
      drawNazgulShadow(ctx, vw, vh, t, performance.now());
      // Screech overlay — a wobbling blood-red shriek riding alongside the
      // shadow as it streaks across. Fades in fast then trails off so the
      // screech reads as the moment of the pass.
      const screechAlpha = Math.sin(t * Math.PI);  // 0 → 1 → 0 over the sweep
      const cx = (vw + 520) * t - 260;             // matches shadow centre
      const wobble = Math.sin(performance.now() / 30) * 4;
      ctx.save();
      ctx.globalAlpha = Math.max(0, screechAlpha);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold italic 40px monospace';
      ctx.fillStyle = '#000';
      ctx.fillText('EEEEEEEEE!!', cx + 2, vh * 0.28 + wobble + 2);
      ctx.fillStyle = '#d62018';
      ctx.fillText('EEEEEEEEE!!', cx, vh * 0.28 + wobble);
      ctx.restore();
    }

    // Sam-leash warning — red border + countdown when Sam is falling behind.
    if (game.samLeashStartedAt > 0) {
      const elapsedSec = (game.marshElapsedMs - game.samLeashStartedAt) / 1000;
      const limitSec = lvl.samLeashCountdownSec || 5;
      const remaining = Math.max(0, limitSec - elapsedSec);
      const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 140);
      ctx.fillStyle = `rgba(220, 40, 30, ${0.25 + pulse * 0.35})`;
      // Thick red frame around the viewport.
      const bw = 6;
      ctx.fillRect(0, 0, vw, bw);
      ctx.fillRect(0, vh - bw, vw, bw);
      ctx.fillRect(0, 0, bw, vh);
      ctx.fillRect(vw - bw, 0, bw, vh);
      // Countdown text top-center.
      ctx.fillStyle = '#ffe0e0';
      ctx.font = 'bold 18px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(`Sam is sinking! ${remaining.toFixed(1)}s`, vw / 2, 12);
      ctx.textAlign = 'start';
      ctx.textBaseline = 'alphabetic';
    }

    // Sméagol-mode HUD chip — bottom-left corner. Green = passive guide,
    // red = hostile. When the level locks Sméagol to passive, the chip just
    // shows his name (no countdown).
    {
      const inHostile = game.gollumMode === 'gollum';
      const lockedPassive = !!lvl.smeagolNeverHostile || (lvl.smeagolHostileMs || 0) <= 0;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(10, vh - 38, 180, 28);
      ctx.fillStyle = inHostile ? '#d83020' : '#6abc60';
      ctx.fillRect(14, vh - 34, 8, 20);
      ctx.fillStyle = '#e8e8d8';
      ctx.font = 'bold 14px monospace';
      ctx.textBaseline = 'middle';
      let label;
      if (lockedPassive) {
        label = 'Sméagol (guide)';
      } else {
        const cycleMs = (lvl.smeagolPassiveMs || 8000) + (lvl.smeagolHostileMs || 4000);
        const cyclePos = game.marshElapsedMs % cycleMs;
        const remainingMs = inHostile
          ? cycleMs - cyclePos
          : (lvl.smeagolPassiveMs || 8000) - cyclePos;
        const remainingSec = Math.max(0, remainingMs / 1000);
        label = inHostile ? `Gollum! ${remainingSec.toFixed(1)}s` : `Sméagol  ${remainingSec.toFixed(1)}s`;
      }
      ctx.fillText(label, 28, vh - 24);
      ctx.textBaseline = 'alphabetic';
    }
  }

  // L7 Osgiliath — Nazgûl sweep overlay (same visual language as marsh).
  if (game.mode === 'osgiliath' && game.state !== 'replay') {
    const lvlO = LEVELS[game.level - 1];
    if (game.nazgulPhase === 'warning') {
      const elapsed = performance.now() - game.osgNazgulSweepStartMs;
      const remain  = Math.max(0, (lvlO.nazgulWarningMs || 1800) - elapsed);
      const flash   = 0.55 + 0.35 * Math.sin(performance.now() / 80);
      ctx.save();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(0,0,0,0.70)';
      ctx.fillRect(0, vh * 0.35 - 45, vw, 90);
      ctx.fillStyle = `rgba(220, 30, 20, ${flash})`;
      ctx.font = 'bold 30px monospace';
      ctx.fillText('Nazgûl overhead — HIDE!', vw / 2, vh * 0.35 - 14);
      const rubblePending = game.osgRubbleWarnings && game.osgRubbleWarnings.length > 0;
      ctx.fillStyle = '#ffe6a0';
      ctx.font = 'bold 22px monospace';
      ctx.fillText(rubblePending ? 'Building is falling!' : 'Get in cover!', vw / 2, vh * 0.35 + 18);
      ctx.fillStyle = '#e6d9b8'; ctx.font = '12px monospace';
      ctx.fillText(`${(remain / 1000).toFixed(1)}s`, vw / 2, vh * 0.35 + 42);
      ctx.restore();
    } else if (game.nazgulPhase === 'sweep') {
      const elapsed = performance.now() - game.osgNazgulSweepStartMs;
      const t = Math.max(0, Math.min(1, elapsed / (lvlO.nazgulSweepMs || 700)));
      const isBuildingStrike = game.osgSweepsFired % 2 === 1;

      // Alternating entry: even sweep top→bottom, odd sweep bottom→top.
      const fromTop = game.osgSweepsFired % 2 === 0;
      const entryY  = fromTop ? -120 : vh + 120;
      const exitYv  = fromTop ? vh + 120 : -120;

      // Target position (where the impact happens at t=0.5).
      let targetX, targetY;
      if (isBuildingStrike && game.osgNazgulDiveTargetTile) {
        targetX = game.osgNazgulDiveTargetTile.x * TILE - game.cameraX + TILE / 2;
        targetY = game.osgNazgulDiveTargetTile.y * TILE - game.cameraY + TILE / 2;
      } else if (game.osgNazgulSoldierTarget) {
        targetX = game.osgNazgulSoldierTarget.px - game.cameraX;
        targetY = game.osgNazgulSoldierTarget.py - game.cameraY;
      } else {
        targetX = vw / 2; targetY = vh / 2;
      }

      // Ease-out approach (decelerates near target), ease-in exit (accelerates away) — simulates swoop.
      const nazY = t < 0.5
        ? entryY  + (1 - (1 - t * 2) ** 2)  * (targetY - entryY)
        : targetY + ((t - 0.5) * 2) ** 2     * (exitYv  - targetY);
      const nazX = targetX + Math.sin(t * Math.PI) * 36;

      // Proximity scale: 1× at the screen edge, 2× when directly over Frodo.
      const frodoSX = game.player.x - game.cameraX;
      const frodoSY = game.player.y - game.cameraY;
      const distToFrodo = Math.hypot(nazX - frodoSX, nazY - frodoSY);
      const maxProxDist = Math.hypot(vw, vh) * 0.55;
      const ps = 1 + Math.max(0, 1 - distToFrodo / maxProxDist); // 1.0 → 2.0

      // Tilt: tilts forward on descent, back on ascent.
      const tiltDir = fromTop ? 1 : -1;
      const tilt = tiltDir * (t < 0.5 ? -0.4 + t * 0.8 : 0.4 - (t - 0.5) * 0.8);

      // Draw body + wings, all dimensions scaled by ps.
      const diveT = t < 0.5 ? t * 2 : (1 - t) * 2; // 0→1→0 (peak at impact)
      ctx.save();
      ctx.globalAlpha = 0.90;
      ctx.fillStyle = '#060306';
      ctx.beginPath();
      ctx.ellipse(nazX, nazY, 44 * ps, 28 * ps, tilt, 0, Math.PI * 2);
      ctx.fill();
      const wSpan = (96 + diveT * 32) * ps;
      const wLift = tiltDir * (-24 + diveT * 44) * ps;
      ctx.beginPath();
      ctx.moveTo(nazX, nazY);
      ctx.lineTo(nazX - wSpan, nazY + wLift);
      ctx.lineTo(nazX - wSpan * 0.45, nazY + 28 * ps * tiltDir);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(nazX, nazY);
      ctx.lineTo(nazX + wSpan, nazY + wLift);
      ctx.lineTo(nazX + wSpan * 0.45, nazY + 28 * ps * tiltDir);
      ctx.closePath();
      ctx.fill();
      // Tattered shroud trailing in the direction of travel.
      ctx.globalAlpha = 0.42;
      const shroudBase = nazY - tiltDir * 28 * ps;
      const shroudTip  = shroudBase - tiltDir * 60 * ps;
      ctx.beginPath();
      ctx.moveTo(nazX, shroudBase);
      ctx.lineTo(nazX - 22 * ps, shroudTip);
      ctx.lineTo(nazX + 22 * ps, shroudTip);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Impact flash at t ≈ 0.5.
      if (t > 0.44 && t < 0.56) {
        const flashA = 1 - Math.abs(t - 0.5) / 0.06;
        ctx.fillStyle = isBuildingStrike
          ? `rgba(255, 100, 20, ${flashA * 0.60})`
          : `rgba(180,  30, 10, ${flashA * 0.40})`;
        ctx.fillRect(0, 0, vw, vh);
      }

      // Screech text follows the Nazgûl's X position.
      const screechAlpha = Math.sin(t * Math.PI);
      const wobble = Math.sin(performance.now() / 30) * 4;
      ctx.save();
      ctx.globalAlpha = Math.max(0, screechAlpha);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = 'bold italic 40px monospace';
      ctx.fillStyle = '#000';
      ctx.fillText('EEEEEEEEE!!', nazX + 2, vh * 0.28 + wobble + 2);
      ctx.fillStyle = '#d62018';
      ctx.fillText('EEEEEEEEE!!', nazX, vh * 0.28 + wobble);
      ctx.restore();
    }
  }

  // Damage flash.
  if (game.flash > 0) {
    ctx.fillStyle = `rgba(200, 30, 30, ${game.flash / 40})`;
    ctx.fillRect(0, 0, vw, vh);
    game.flash--;
  }

  // HUD updates.
  document.getElementById('score').textContent = game.score;
  document.getElementById('lives').textContent = '∞';
  // Level — plus the live faction-fighter count on the tower (design readout).
  let levelText = `${game.level}`;
  if (game.mode === 'tower' && game.towerMarchers) {
    const live = game.towerMarchers.reduce((n, m) => n + (m.state !== 'dying' && m.state !== 'gone' ? 1 : 0), 0);
    levelText += `  ·  ${live} fighting`;
  }
  document.getElementById('level').textContent = levelText;
  // Player tile coords — handy for design iteration ("change row 47" etc).
  const coordsEl = document.getElementById('coords');
  if (coordsEl) {
    coordsEl.textContent = game.player ? `c${game.player.tx} r${game.player.ty}` : '–';
  }
  const ringEl = document.getElementById('ring-status');
  const parts = [];
  if (ringActive) {
    const sec = ((game.ringActiveUntil - performance.now()) / 1000).toFixed(1);
    parts.push(`INVISIBLE ${sec}s`);
  }
  if (game.mithrilCharges > 0) {
    parts.push('✦ MITHRIL VEST');
  } else if (performance.now() < game.mithrilFlashUntilMs) {
    parts.push('✦ MITHRIL!');
  }
  // L3 lembas gate — show progress toward the boat-board threshold so the
  // player isn't guessing how many crumbs are still needed.
  if (game.mode === 'chase' && game.chasePhase === 1) {
    const lvl = LEVELS[game.level - 1];
    const gate = (lvl && lvl.boatUnlockLembasCount) || 0;
    if (gate > 0) {
      const done = game.lembasCollected >= gate;
      const mark = done ? '✓' : '';
      parts.push(`LEMBAS ${Math.min(game.lembasCollected, gate)}/${gate}${mark}`);
    }
  }
  ringEl.textContent = parts.join('   ');
  const timerWrap = document.getElementById('timer-wrap');
  if (game.mode === 'survival') {
    const remaining = Math.max(0, game.surviveDurationMs - game.surviveElapsedMs);
    document.getElementById('timer').textContent = (remaining / 1000).toFixed(1);
    timerWrap.classList.remove('hidden');
  } else {
    timerWrap.classList.add('hidden');
  }
}

// ---------- Overlay / state transitions ----------
const overlay = document.getElementById('overlay');
const overlayText = document.getElementById('overlay-text');
const overlayBtn = document.getElementById('overlay-btn');
const levelSelectEl = document.getElementById('level-select');
const replayControls = document.getElementById('replay-controls');
const nextLevelBtn = document.getElementById('next-level-btn');

function showReplayControls() {
  // Final level (Mount Doom) has no "next" — the button returns to menu.
  nextLevelBtn.textContent = game.level >= LEVELS.length
    ? 'Back to Menu'
    : 'Next Level →';
  replayControls.classList.remove('hidden');
}

function hideReplayControls() {
  replayControls.classList.add('hidden');
}

nextLevelBtn.addEventListener('click', () => {
  hideReplayControls();
  if (game.level >= LEVELS.length) {
    returnToMenu();
    return;
  }
  game.level += 1;
  startLevel();
});

function showMessage(text, btnLabel) {
  overlayText.textContent = text;
  overlayBtn.classList.remove('hidden');
  overlayBtn.textContent = btnLabel;
  levelSelectEl.classList.add('hidden');
  hideAlliesPanel();
  overlay.classList.remove('hidden');
}

function hideOverlay() {
  overlay.classList.add('hidden');
}

function showOverlay(text, btnLabel) { showMessage(text, btnLabel); }

function startLevelByIndex(idx) {
  game.score = 0;
  game.lives = 3;
  game.level = idx + 1;
  hideOverlay();
  startLevel();
}

function buildLevelSelect() {
  levelSelectEl.innerHTML = '';
  LEVELS.forEach((lvl, i) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'level-btn';
    btn.innerHTML =
      `<span class="level-num">LEVEL ${i + 1}</span>` +
      `<span class="level-name">${lvl.name}</span>` +
      `<span class="level-sub">${lvl.subtitle || ''}</span>`;
    btn.addEventListener('click', () => startLevelByIndex(i));
    levelSelectEl.appendChild(btn);
  });
}

// Main-menu allies row — each fellowship sprite next to their name. Drawn
// onto small canvases (the sprite canvases are reused as drawImage sources
// elsewhere, so we render into fresh canvases for the DOM to avoid stealing
// them from the live game).
const ALLIES_FOR_MENU = [
  { sprite: 'sam',      name: 'Sam' },
  { sprite: 'smeagol',  name: 'Sméagol' },
  { sprite: 'gandalf',  name: 'Gandalf' },
  { sprite: 'aragorn',  name: 'Aragorn' },
  { sprite: 'boromir',  name: 'Boromir' },
  { sprite: 'legolas',  name: 'Legolas' },
  { sprite: 'gimli',    name: 'Gimli' },
];
function buildAlliesPanel() {
  const panel = document.createElement('div');
  panel.id = 'allies-panel';
  const youAre = document.createElement('div');
  youAre.className = 'allies-heading';
  youAre.textContent = 'Look for this figure — this is you!';
  panel.appendChild(youAre);
  const frodoRow = document.createElement('div');
  frodoRow.className = 'allies-row frodo-solo';
  const frodoSrc = SPRITES['frodo'];
  if (frodoSrc) {
    const cell = document.createElement('div');
    cell.className = 'ally-cell';
    const c = document.createElement('canvas');
    c.width = frodoSrc.width;
    c.height = frodoSrc.height;
    c.getContext('2d').drawImage(frodoSrc, 0, 0);
    cell.appendChild(c);
    const label = document.createElement('span');
    label.textContent = 'Frodo';
    cell.appendChild(label);
    frodoRow.appendChild(cell);
  }
  panel.appendChild(frodoRow);
  const heading = document.createElement('div');
  heading.className = 'allies-heading';
  heading.textContent = 'These are your allies. Move with arrow keys. Complete each level’s task to win the game, ringbearer. Good luck!';
  panel.appendChild(heading);
  const row = document.createElement('div');
  row.className = 'allies-row';
  for (const a of ALLIES_FOR_MENU) {
    const src = SPRITES[a.sprite];
    if (!src) continue;
    const cell = document.createElement('div');
    cell.className = 'ally-cell';
    const c = document.createElement('canvas');
    c.width = src.width;
    c.height = src.height;
    c.getContext('2d').drawImage(src, 0, 0);
    cell.appendChild(c);
    const label = document.createElement('span');
    label.textContent = a.name;
    cell.appendChild(label);
    row.appendChild(cell);
  }
  panel.appendChild(row);
  return panel;
}

function returnToMenu() {
  game.state = 'menu';
  hideReplayControls();
  overlayText.textContent = 'LoTR-Man — Choose a Level';
  overlayBtn.classList.add('hidden');
  // Refresh the allies panel each time the menu opens (sprite canvases get
  // a fresh redraw — cheap, and survives sprite re-creation on level swap).
  let existing = document.getElementById('allies-panel');
  if (existing) existing.remove();
  const panel = buildAlliesPanel();
  overlay.insertBefore(panel, levelSelectEl);
  levelSelectEl.classList.remove('hidden');
  overlay.classList.remove('hidden');
}

// Hide the allies panel whenever the main-menu overlay isn't being shown
// (otherwise it lingers behind the per-level intro overlay).
function hideAlliesPanel() {
  const existing = document.getElementById('allies-panel');
  if (existing) existing.remove();
}

document.getElementById('menu-btn').addEventListener('click', returnToMenu);

overlayBtn.addEventListener('click', () => {
  if (game.state === 'died') {
    hideOverlay();
    resetPositions();
    game.state = 'playing';
  } else if (game.state === 'sam-coming') {
    hideOverlay();
    game.state = 'playing';
  } else if (game.state === 'level-intro') {
    hideOverlay();
    game.state = 'playing';
  } else if (game.state === 'won' ||
             game.state === 'gameover' ||
             game.state === 'completed') {
    returnToMenu();
  }
});

// ---------- Main loop ----------
let lastTime = 0;
function loop(t) {
  const dt = (t - lastTime) / 1000;
  lastTime = t;
  update(dt);
  render();
  requestAnimationFrame(loop);
}

function init() {
  buildSprites();
  buildLevelSelect();
  returnToMenu();
  requestAnimationFrame(loop);
}

init();
