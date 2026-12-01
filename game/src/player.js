// Tidehollow — the player: movement, facing, gathering and fighting.
// One job: what Tama does. Movement is WASD / arrows (D moves right, A
// moves left — verified by the screenshot driver); the core action is one
// left mouse click, and the click's target is whatever it lands nearest.

import {
  PLAYER_SPEED, PLAYER_RADIUS, ACTION_RANGE, CLICK_SNAP,
  SWING_COOLDOWN, PLAYER_DAMAGE, TREE_HITS, TREE_WOOD, ROCK_HITS,
  ROCK_STONE, BERRY_YIELD, FIBER_YIELD, WOLF_FIBER_DROP, BERRY_FOOD,
  CAMPFIRE_FUEL_MAX, CAMPFIRE_FUEL_PER_WOOD,
  clamp, dist,
} from './config.js';
import { isWalkable, addParticles } from './world.js';

export function createPlayer(x, y) {
  return {
    x, y,
    facing: 1, // 1 = looking right, -1 = looking left
    hp: 100,
    hunger: 100,
    inv: { wood: 0, stone: 0, berry: 2, fiber: 0, rope: 0, torch: 0 },
    torchLit: false,
    swingT: 0,
    swingCd: 0,
    hurtT: 0,
    moving: false,
  };
}

// Keys held this frame: {up, down, left, right} from WASD or arrows.
export function updatePlayer(state, keys, dt) {
  const p = state.player;
  let dx = 0;
  let dy = 0;
  if (keys.left) dx -= 1;
  if (keys.right) dx += 1;
  if (keys.up) dy -= 1;
  if (keys.down) dy += 1;
  p.moving = dx !== 0 || dy !== 0;
  if (p.moving) {
    const len = Math.sqrt(dx * dx + dy * dy);
    dx /= len;
    dy /= len;
    if (dx !== 0) p.facing = dx > 0 ? 1 : -1;
    const nx = p.x + dx * PLAYER_SPEED * dt;
    const ny = p.y + dy * PLAYER_SPEED * dt;
    // Slide along walls: try x and y separately so water never traps you.
    if (isWalkable(state.world, nx, p.y)) p.x = nx;
    if (isWalkable(state.world, p.x, ny)) p.y = ny;
    p.x = clamp(p.x, PLAYER_RADIUS, 1600 - PLAYER_RADIUS);
    p.y = clamp(p.y, PLAYER_RADIUS, 1200 - PLAYER_RADIUS);
  }
  if (p.swingT > 0) p.swingT -= dt;
  if (p.swingCd > 0) p.swingCd -= dt;
  if (p.hurtT > 0) p.hurtT -= dt;
}

function nearest(list, wx, wy, maxD) {
  let best = null;
  let bestD = maxD;
  for (const e of list) {
    if (!e.alive) continue;
    const d = dist(wx, wy, e.x, e.y);
    if (d < bestD) {
      bestD = d;
      best = e;
    }
  }
  return best;
}

// One left click in the world. Returns a short message for the HUD hint,
// or null when nothing was in reach. One reach governs every action: the
// target must be within ACTION_RANGE of the player, and the click must land
// within CLICK_SNAP of the target — no gathering across the island.
export function clickAction(state, wx, wy, sfx) {
  const p = state.player;
  const w = state.world;
  if (p.swingCd > 0) return null;
  if (dist(wx, wy, p.x, p.y) > ACTION_RANGE + CLICK_SNAP) return 'Terlalu jauh — dekati dulu';
  p.facing = wx >= p.x ? 1 : -1;

  // Feeding the fire: a click on the campfire itself spends 1 wood for fuel.
  // Like every action, it needs the player standing within ACTION_RANGE.
  const f = w.campfire;
  if (f && dist(wx, wy, f.x, f.y) <= 45 && dist(f.x, f.y, p.x, p.y) <= ACTION_RANGE) {
    if (f.lit && f.fuel >= CAMPFIRE_FUEL_MAX) return 'Api sudah penuh';
    if (p.inv.wood <= 0) return 'Butuh kayu untuk api unggun';
    p.swingCd = SWING_COOLDOWN;
    p.inv.wood -= 1;
    f.fuel = Math.min(CAMPFIRE_FUEL_MAX, (f.fuel || 0) + CAMPFIRE_FUEL_PER_WOOD);
    f.lit = true;
    sfx('build');
    return `Api menyala (+${CAMPFIRE_FUEL_PER_WOOD} dtk)`;
  }

  // A wolf near the click is fought first: danger answers before chores.
  const wolf = nearest(w.wolves, wx, wy, CLICK_SNAP);
  if (wolf && dist(wolf.x, wolf.y, p.x, p.y) <= ACTION_RANGE) {
    p.swingT = 0.25;
    p.swingCd = SWING_COOLDOWN;
    wolf.hp -= PLAYER_DAMAGE;
    wolf.flash = 0.2;
    wolf.x += (wolf.x - p.x) / Math.max(1, dist(wolf.x, wolf.y, p.x, p.y)) * 26;
    wolf.y += (wolf.y - p.y) / Math.max(1, dist(wolf.x, wolf.y, p.x, p.y)) * 26;
    addParticles(w, state.vrng, wolf.x, wolf.y, '#ffd34d', 8, 120);
    sfx('hit');
    if (wolf.hp <= 0) {
      wolf.alive = false;
      p.inv.fiber += WOLF_FIBER_DROP;
      state.stats.kills += 1;
      addParticles(w, state.vrng, wolf.x, wolf.y, '#9aa3ad', 14, 140);
      return `Serigala dikalahkan! +${WOLF_FIBER_DROP} serat`;
    }
    return 'Serang serigala!';
  }

  // Whatever resource the click lands nearest — tree, rock or bush — is
  // the one that gets hit. No type wins over the thing actually clicked.
  const target = closestResource(state, wx, wy);
  if (target && dist(target.e.x, target.e.y, p.x, p.y) <= ACTION_RANGE) {
    const e = target.e;
    p.swingT = 0.25;
    p.swingCd = SWING_COOLDOWN;
    if (target.kind === 'tree') {
      e.hp -= 1;
      addParticles(w, state.vrng, e.x, e.y - 20, '#7ec850', 7, 110);
      sfx('chop');
      if (e.hp <= 0) {
        e.alive = false;
        p.inv.wood += TREE_WOOD;
        state.stats.gathered += TREE_WOOD;
        return `+${TREE_WOOD} kayu`;
      }
      return `Menebang… (${TREE_HITS - e.hp}/${TREE_HITS})`;
    }
    if (target.kind === 'rock') {
      e.hp -= 1;
      addParticles(w, state.vrng, e.x, e.y - 8, '#b8bec4', 7, 110);
      sfx('chop');
      if (e.hp <= 0) {
        e.alive = false;
        p.inv.stone += ROCK_STONE;
        state.stats.gathered += ROCK_STONE;
        return `+${ROCK_STONE} batu`;
      }
      return `Menambang… (${ROCK_HITS - e.hp}/${ROCK_HITS})`;
    }
    // Bush: one click picks it whole.
    e.alive = false;
    if (e.kind === 'berry') {
      p.inv.berry += BERRY_YIELD;
      state.stats.gathered += BERRY_YIELD;
      addParticles(w, state.vrng, e.x, e.y - 10, '#e5484d', 8, 100);
      sfx('pickup');
      return `+${BERRY_YIELD} berry — makan dengan tombol Makan / E`;
    }
    p.inv.fiber += FIBER_YIELD;
    state.stats.gathered += FIBER_YIELD;
    addParticles(w, state.vrng, e.x, e.y - 10, '#d9c27a', 8, 100);
    sfx('pickup');
    return `+${FIBER_YIELD} serat — 3 serat jadi 1 tali`;
  }

  // Clicking empty ground swings at nothing: the game says so, plainly.
  p.swingT = 0.2;
  p.swingCd = SWING_COOLDOWN;
  return 'Tidak ada yang bisa dilakukan di sini';
}

// The closest living resource of any kind near the click, or null.
function closestResource(state, wx, wy) {
  const w = state.world;
  let best = null;
  let bestD = CLICK_SNAP;
  for (const e of w.trees) {
    if (!e.alive) continue;
    const d = dist(wx, wy, e.x, e.y);
    if (d < bestD) { bestD = d; best = { kind: 'tree', e }; }
  }
  for (const e of w.rocks) {
    if (!e.alive) continue;
    const d = dist(wx, wy, e.x, e.y);
    if (d < bestD) { bestD = d; best = { kind: 'rock', e }; }
  }
  for (const e of w.bushes) {
    if (!e.alive) continue;
    const d = dist(wx, wy, e.x, e.y);
    if (d < bestD) { bestD = d; best = { kind: 'bush', e }; }
  }
  return best;
}

export function eatBerry(state, sfx) {
  const p = state.player;
  if (p.inv.berry <= 0) return 'Tidak ada berry — petik dari semak merah';
  if (p.hunger >= 100) return 'Sudah kenyang';
  p.inv.berry -= 1;
  p.hunger = clamp(p.hunger + BERRY_FOOD, 0, 100);
  sfx('eat');
  return `Makan berry (+${BERRY_FOOD} lapar)`;
}

export function hurtPlayer(state, dmg) {
  const p = state.player;
  p.hp = clamp(p.hp - dmg, 0, 100);
  p.hurtT = 0.4;
}
