// Tidehollow — the player: movement, facing, gathering and fighting.
// One job: what Tama does. Movement is WASD / arrows (D moves right, A
// moves left — verified by the screenshot driver); the core action is one
// left mouse click, and the click's target is whatever it lands nearest.

import {
  PLAYER_SPEED, PLAYER_RADIUS, ACTION_RANGE, CLICK_SNAP, SWING_RANGE,
  SWING_COOLDOWN, PLAYER_DAMAGE, TREE_HITS, TREE_WOOD, ROCK_HITS,
  ROCK_STONE, BERRY_YIELD, FIBER_YIELD, WOLF_FIBER_DROP, BERRY_FOOD,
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
// or null when nothing was in reach.
export function clickAction(state, wx, wy, sfx) {
  const p = state.player;
  const w = state.world;
  if (p.swingCd > 0) return null;
  if (dist(wx, wy, p.x, p.y) > ACTION_RANGE + CLICK_SNAP) return 'Terlalu jauh — dekati dulu';
  p.facing = wx >= p.x ? 1 : -1;

  // A wolf near the click is fought first: danger answers before chores.
  const wolf = nearest(w.wolves.filter((v) => v.hp > 0), wx, wy, CLICK_SNAP);
  if (wolf && dist(wolf.x, wolf.y, p.x, p.y) <= SWING_RANGE + 30) {
    p.swingT = 0.25;
    p.swingCd = SWING_COOLDOWN;
    wolf.hp -= PLAYER_DAMAGE;
    wolf.flash = 0.2;
    wolf.x += (wolf.x - p.x) / Math.max(1, dist(wolf.x, wolf.y, p.x, p.y)) * 26;
    wolf.y += (wolf.y - p.y) / Math.max(1, dist(wolf.x, wolf.y, p.x, p.y)) * 26;
    addParticles(w, wolf.x, wolf.y, '#ffd34d', 8, 120);
    sfx('hit');
    if (wolf.hp <= 0) {
      p.inv.fiber += WOLF_FIBER_DROP;
      state.stats.kills += 1;
      addParticles(w, wolf.x, wolf.y, '#9aa3ad', 14, 140);
      return `Serigala dikalahkan! +${WOLF_FIBER_DROP} serat`;
    }
    return 'Serang serigala!';
  }

  const tree = nearest(w.trees, wx, wy, CLICK_SNAP);
  if (tree) {
    p.swingT = 0.25;
    p.swingCd = SWING_COOLDOWN;
    tree.hp -= 1;
    addParticles(w, tree.x, tree.y - 20, '#7ec850', 7, 110);
    sfx('chop');
    if (tree.hp <= 0) {
      tree.alive = false;
      p.inv.wood += TREE_WOOD;
      state.stats.gathered += TREE_WOOD;
      return `+${TREE_WOOD} kayu`;
    }
    return `Menebang… (${TREE_HITS - tree.hp}/${TREE_HITS})`;
  }

  const rock = nearest(w.rocks, wx, wy, CLICK_SNAP);
  if (rock) {
    p.swingT = 0.25;
    p.swingCd = SWING_COOLDOWN;
    rock.hp -= 1;
    addParticles(w, rock.x, rock.y - 8, '#b8bec4', 7, 110);
    sfx('chop');
    if (rock.hp <= 0) {
      rock.alive = false;
      p.inv.stone += ROCK_STONE;
      state.stats.gathered += ROCK_STONE;
      return `+${ROCK_STONE} batu`;
    }
    return `Menambang… (${ROCK_HITS - rock.hp}/${ROCK_HITS})`;
  }

  const bush = nearest(w.bushes, wx, wy, CLICK_SNAP);
  if (bush) {
    p.swingT = 0.25;
    p.swingCd = SWING_COOLDOWN;
    if (bush.kind === 'berry') {
      bush.alive = false;
      p.inv.berry += BERRY_YIELD;
      state.stats.gathered += BERRY_YIELD;
      addParticles(w, bush.x, bush.y - 10, '#e5484d', 8, 100);
      sfx('pickup');
      return `+${BERRY_YIELD} berry — makan dengan tombol Makan / E`;
    }
    bush.alive = false;
    p.inv.fiber += FIBER_YIELD;
    state.stats.gathered += FIBER_YIELD;
    addParticles(w, bush.x, bush.y - 10, '#d9c27a', 8, 100);
    sfx('pickup');
    return `+${FIBER_YIELD} serat — 3 serat jadi 1 tali`;
  }

  // Clicking empty ground swings at nothing: the game says so, plainly.
  p.swingT = 0.2;
  p.swingCd = SWING_COOLDOWN;
  return 'Tidak ada yang bisa dilakukan di sini';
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
