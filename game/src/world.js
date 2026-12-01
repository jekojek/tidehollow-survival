// Tidehollow — the island itself: terrain, trees, rocks, bushes.
// One job: build a fixed-seed island and answer "what is at this tile".
// Water blocks movement; everything else is walkable ground.

import { TILE, WORLD_W, WORLD_H } from './config.js';
import { mulberry32, range, int } from './random.js';

export const T_WATER = 0;
export const T_SAND = 1;
export const T_GRASS = 2;
export const T_FOREST = 3;

const COLS = Math.floor(WORLD_W / TILE);
const ROWS = Math.floor(WORLD_H / TILE);

function hashNoise(x, y, seed) {
  let h = (x * 374761393 + y * 668265263 + seed * 974634211) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function smoothNoise(x, y, seed) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const a = hashNoise(xi, yi, seed);
  const b = hashNoise(xi + 1, yi, seed);
  const c = hashNoise(xi, yi + 1, seed);
  const d = hashNoise(xi + 1, yi + 1, seed);
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export function createWorld(seed) {
  const rng = mulberry32(seed);
  const tiles = new Uint8Array(COLS * ROWS);
  const cx = WORLD_W / 2;
  const cy = WORLD_H / 2;
  for (let ty = 0; ty < ROWS; ty += 1) {
    for (let tx = 0; tx < COLS; tx += 1) {
      const px = tx * TILE + TILE / 2;
      const py = ty * TILE + TILE / 2;
      const d = Math.sqrt((px - cx) * (px - cx) + (py - cy) * (py - cy)) / 560;
      const n = smoothNoise(tx * 0.22, ty * 0.22, seed);
      let t = T_GRASS;
      if (d > 0.96) t = T_WATER;
      else if (d > 0.82) t = T_SAND;
      else if (n > 0.6) t = T_FOREST;
      tiles[ty * COLS + tx] = t;
    }
  }

  const spawn = { x: cx, y: cy + 40 };
  const trees = [];
  const rocks = [];
  const bushes = [];
  const farFromSpawn = (x, y, r) => {
    const dx = x - spawn.x;
    const dy = y - spawn.y;
    return dx * dx + dy * dy > r * r;
  };
  const scatter = (list, count, okTile, minR) => {
    let guard = 0;
    while (list.length < count && guard < 4000) {
      guard += 1;
      const x = range(rng, 90, WORLD_W - 90);
      const y = range(rng, 90, WORLD_H - 90);
      const t = tiles[Math.floor(y / TILE) * COLS + Math.floor(x / TILE)];
      if (!okTile(t) || !farFromSpawn(x, y, minR)) continue;
      if (list.some((e) => (e.x - x) * (e.x - x) + (e.y - y) * (e.y - y) < 52 * 52)) continue;
      list.push({ x, y, hp: 3, alive: true, sway: rng() * Math.PI * 2 });
    }
  };
  scatter(trees, 30, (t) => t === T_FOREST || t === T_GRASS, 130);
  scatter(rocks, 11, (t) => t === T_GRASS || t === T_SAND, 130);
  // Berry bushes feed you; fiber tufts become rope, rope becomes shelter.
  // Both kinds scatter into the SAME list, so the spacing rule in
  // scatter() keeps bushes apart from each other, not just from themselves.
  scatter(bushes, 8, (t) => t === T_GRASS || t === T_FOREST, 110);
  const berryCount = bushes.length;
  scatter(bushes, berryCount + 10, (t) => t === T_GRASS || t === T_SAND, 100);
  bushes.forEach((b, i) => { b.kind = i < berryCount ? 'berry' : 'fiber'; });

  return {
    seed,
    tiles,
    cols: COLS,
    rows: ROWS,
    spawn,
    trees,
    rocks,
    bushes,
    campfire: null,
    shelter: null,
    wolves: [],
    particles: [],
    weather: { rain: 0, storm: false, flash: 0 },
    wolvesSpawnedNight: 0,
    time: 30, // mid-morning of day 1
    day: 1,
    elapsed: 0,
  };
}

export function tileAt(world, x, y) {
  const tx = Math.floor(x / TILE);
  const ty = Math.floor(y / TILE);
  if (tx < 0 || ty < 0 || tx >= world.cols || ty >= world.rows) return T_WATER;
  return world.tiles[ty * world.cols + tx];
}

export function isWalkable(world, x, y) {
  return tileAt(world, x, y) !== T_WATER;
}

export function addParticles(world, rng, x, y, color, n, speed) {
  const rnd = rng ?? Math.random;
  for (let i = 0; i < n; i += 1) {
    const a = rnd() * Math.PI * 2;
    const s = speed * (0.4 + rnd() * 0.8);
    world.particles.push({
      x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 20,
      life: 0.5 + rnd() * 0.4, max: 0.9, color, size: 2 + rnd() * 3,
    });
  }
}

export function updateParticles(world, dt) {
  for (let i = world.particles.length - 1; i >= 0; i -= 1) {
    const p = world.particles[i];
    p.life -= dt;
    if (p.life <= 0) {
      world.particles.splice(i, 1);
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 60 * dt;
  }
}

export { int, range };
