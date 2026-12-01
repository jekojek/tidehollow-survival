// Tidehollow — crafting: turning what you gathered into what keeps you alive.
// One job: the four recipes and the rules for paying for them. A campfire
// and a shelter are placed beside the player, facing the way they look.

import { RECIPES, clamp } from './config.js';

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
    if (have < n) missing.push(`${n - have} ${item}`);
  }
  return missing;
}

export function craft(state, id, sfx) {
  if (!canCraft(state, id)) {
    if (id === 'campfire' && state.world.campfire) return 'Api unggun sudah ada';
    if (id === 'shelter' && state.world.shelter) return 'Shelter sudah ada';
    return `Kurang bahan: ${missingFor(state, id).join(', ')}`;
  }
  const recipe = RECIPES[id];
  const inv = state.player.inv;
  for (const [item, n] of Object.entries(recipe.cost)) inv[item] -= n;
  const p = state.player;
  // The campfire goes in front of the player, the shelter behind them,
  // so the two never stack on one spot.
  const px = clamp(p.x + (id === 'shelter' ? -60 : 52) * p.facing, 50, 1550);
  const py = clamp(p.y + 30, 50, 1150);
  if (id === 'campfire') {
    state.world.campfire = { x: px, y: py, lit: true, flame: 0 };
    state.stats.built += 1;
    sfx('build');
    return 'Api unggun menyala! Serigala menjauh dari cahaya';
  }
  if (id === 'shelter') {
    state.world.shelter = { x: px, y: py };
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
export function sleep(state, sfx) {
  const sh = state.world.shelter;
  if (!sh) return 'Belum ada shelter — bangun dulu (4 kayu + 2 tali)';
  const p = state.player;
  const d = Math.sqrt((p.x - sh.x) * (p.x - sh.x) + (p.y - sh.y) * (p.y - sh.y));
  if (d > 110) return 'Dekati shelter dulu untuk tidur';
  if (state.world.time < 75) return 'Tidur hanya saat senja / malam';
  p.hp = clamp(p.hp + 30, 0, 100);
  p.hunger = clamp(p.hunger - 15, 0, 100);
  state.world.day += 1;
  state.world.time = 0;
  state.world.wolvesSpawnedNight = 0;
  state.world.wolves = state.world.wolves.filter((v) => v.hp > 0);
  sfx('sleep');
  return `Hari ${state.world.day} — fajar baru. Bertahan sampai Hari ${3} untuk diselamatkan`;
}
