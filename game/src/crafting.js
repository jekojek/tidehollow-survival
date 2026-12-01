// Tidehollow — crafting: turning what you gathered into what keeps you alive.
// One job: the four recipes and the rules for paying for them. A campfire
// and a shelter are placed beside the player, facing the way they look.

import { RECIPES, ITEM_NAMES, SLEEP_HEAL, SLEEP_HUNGER, CAMPFIRE_FUEL_START, clamp, dist } from './config.js';
import { isWalkable } from './world.js';
import { dawn } from './sim.js';

export function canCraft(state, id) {
  const recipe = RECIPES[id];
  if (!recipe) return false;
  const inv = state.player.inv;
  for (const [item, n] of Object.entries(recipe.cost)) {
    if ((inv[item] ?? 0) < n) return false;
  }
  if (id === 'campfire' && state.world.campfire) return false;
  if (id === 'shelter' && state.world.shelter) return false;
  return true;
}

export function missingFor(state, id) {
  const recipe = RECIPES[id];
  const inv = state.player.inv;
  const missing = [];
  for (const [item, n] of Object.entries(recipe.cost)) {
    const have = inv[item] ?? 0;
    if (have < n) missing.push(`${n - have} ${ITEM_NAMES[item] ?? item}`);
  }
  return missing;
}

// A build spot must be dry land and clear of the other structure. Try the
// wanted spot, then nearby offsets; nothing is paid for a spot that fails.
function findBuildSpot(state, x, y, other) {
  const offsets = [[0, 0], [40, 0], [-40, 0], [0, 40], [0, -40], [80, 0], [-80, 0], [40, 40], [-40, 40], [40, -40], [-40, -40], [120, 0], [-120, 0]];
  for (const [dx, dy] of offsets) {
    const sx = clamp(x + dx, 50, 1550);
    const sy = clamp(y + dy, 50, 1150);
    if (!isWalkable(state.world, sx, sy)) continue;
    if (other && dist(sx, sy, other.x, other.y) < 70) continue;
    return { x: sx, y: sy };
  }
  return null;
}

export function craft(state, id, sfx) {
  if (!canCraft(state, id)) {
    if (id === 'campfire' && state.world.campfire) return 'Api unggun sudah ada';
    if (id === 'shelter' && state.world.shelter) return 'Shelter sudah ada';
    return `Kurang bahan: ${missingFor(state, id).join(', ')}`;
  }
  const p = state.player;
  // The campfire goes in front of the player, the shelter behind them,
  // so the two never stack on one spot.
  const px = clamp(p.x + (id === 'shelter' ? -60 : 52) * p.facing, 50, 1550);
  const py = clamp(p.y + 30, 50, 1150);
  let spot = null;
  if (id === 'campfire' || id === 'shelter') {
    spot = findBuildSpot(state, px, py, id === 'campfire' ? state.world.shelter : state.world.campfire);
    if (!spot) return 'Tidak ada tempat membangun di sini — pindah ke daratan';
  }
  const recipe = RECIPES[id];
  const inv = state.player.inv;
  for (const [item, n] of Object.entries(recipe.cost)) inv[item] -= n;
  if (id === 'campfire') {
    state.world.campfire = { x: spot.x, y: spot.y, lit: true, flame: 0, fuel: CAMPFIRE_FUEL_START };
    state.stats.built += 1;
    sfx('build');
    return 'Api unggun menyala! Isi kayu (klik api) sebelum padam — serigala menjauh dari cahaya';
  }
  if (id === 'shelter') {
    state.world.shelter = { x: spot.x, y: spot.y };
    state.stats.built += 1;
    sfx('build');
    return 'Shelter selesai! Tidur di sini untuk lanjut ke hari berikutnya';
  }
  if (id === 'torch') {
    inv.torch += 1;
    p.torchLit = true;
    sfx('build');
    return 'Obor menyala — cahaya lebih jauh di malam hari';
  }
  inv.rope += 1;
  sfx('build');
  return 'Tali dibuat — kumpulkan 2 tali untuk shelter';
}

// Sleeping is the day's payoff: heal, spend hunger, wake at dawn.
// Only beside the shelter you built, and only at dusk or night.
// Waking up runs the same dawn transition as the clock rolling past
// midnight, so sleeping through the final night still counts as surviving.
export function sleep(state, sfx) {
  const sh = state.world.shelter;
  if (!sh) return 'Belum ada shelter — bangun dulu (4 kayu + 2 tali)';
  const p = state.player;
  const d = Math.sqrt((p.x - sh.x) * (p.x - sh.x) + (p.y - sh.y) * (p.y - sh.y));
  if (d > 110) return 'Dekati shelter dulu untuk tidur';
  if (state.world.time < 75) return 'Tidur hanya saat senja / malam';
  p.hp = clamp(p.hp + SLEEP_HEAL, 0, 100);
  p.hunger = clamp(p.hunger - SLEEP_HUNGER, 0, 100);
  sfx('sleep');
  const won = dawn(state, sfx);
  if (won) return 'Diselamatkan! Kamu bertahan 3 hari di Tidehollow';
  return `Hari ${state.world.day} — fajar baru. Bertahan sampai Hari 3 untuk diselamatkan`;
}
