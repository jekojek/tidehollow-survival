// Tidehollow — wolves: the night's threat.
// One job: spawn at dusk, stalk, chase, bite, and keep clear of a lit
// campfire. A wolf you kill drops pelt-fiber, so danger pays for rope.

import {
  WOLF_HP, WOLF_SPEED, WOLF_DAMAGE, WOLF_ATTACK_COOLDOWN, WOLF_AGGRO_RANGE,
  WOLF_ATTACK_RANGE, CAMPFIRE_WARD_RADIUS, clamp, dist,
} from './config.js';
import { mulberry32, range } from './random.js';
import { hurtPlayer } from './player.js';

export function spawnWolves(state, count, rng) {
  const w = state.world;
  const p = state.player;
  for (let i = 0; i < count; i += 1) {
    const a = rng() * Math.PI * 2;
    const r = range(rng, 300, 420);
    const x = clamp(p.x + Math.cos(a) * r, 60, 1540);
    const y = clamp(p.y + Math.sin(a) * r, 60, 1140);
    w.wolves.push({ x, y, hp: WOLF_HP, flash: 0, cooldown: 0, state: 'stalk', howled: false });
  }
}

function fireDistance(state, x, y) {
  const f = state.world.campfire;
  if (!f || !f.lit) return Infinity;
  return dist(x, y, f.x, f.y);
}

export function updateWolves(state, dt, sfx) {
  const w = state.world;
  const p = state.player;
  for (const wolf of w.wolves) {
    if (wolf.hp <= 0) continue;
    if (wolf.flash > 0) wolf.flash -= dt;
    if (wolf.cooldown > 0) wolf.cooldown -= dt;
    const d = dist(wolf.x, wolf.y, p.x, p.y);
    const fd = fireDistance(state, wolf.x, wolf.y);
    const nearFire = fd < CAMPFIRE_WARD_RADIUS;

    if (!wolf.howled && d < WOLF_AGGRO_RANGE) {
      wolf.howled = true;
      sfx('howl');
    }

    if (nearFire) {
      // A lit campfire holds the pack off: the wolf circles at the edge.
      wolf.state = 'stalk';
      const a = Math.atan2(wolf.y - state.world.campfire.y, wolf.x - state.world.campfire.x);
      const tx = state.world.campfire.x + Math.cos(a + dt * 0.5) * (CAMPFIRE_WARD_RADIUS + 18);
      const ty = state.world.campfire.y + Math.sin(a + dt * 0.5) * (CAMPFIRE_WARD_RADIUS + 18);
      wolf.x += (tx - wolf.x) * dt * 0.8;
      wolf.y += (ty - wolf.y) * dt * 0.8;
      continue;
    }

    if (d < WOLF_ATTACK_RANGE) {
      wolf.state = 'attack';
      if (wolf.cooldown <= 0) {
        wolf.cooldown = WOLF_ATTACK_COOLDOWN;
        hurtPlayer(state, WOLF_DAMAGE);
        sfx('hurt');
      }
    } else if (d < WOLF_AGGRO_RANGE) {
      wolf.state = 'chase';
      const dx = (p.x - wolf.x) / d;
      const dy = (p.y - wolf.y) / d;
      wolf.x += dx * WOLF_SPEED * dt;
      wolf.y += dy * WOLF_SPEED * dt;
    } else {
      wolf.state = 'stalk';
      // Drift slowly, circling the player at a distance.
      const a = Math.atan2(wolf.y - p.y, wolf.x - p.x) + dt * 0.25;
      const tx = p.x + Math.cos(a) * 230;
      const ty = p.y + Math.sin(a) * 230;
      wolf.x += (tx - wolf.x) * dt * 0.5;
      wolf.y += (ty - wolf.y) * dt * 0.5;
    }
    wolf.x = clamp(wolf.x, 30, 1570);
    wolf.y = clamp(wolf.y, 30, 1170);
  }
  // The dead are cleared by the renderer skipping hp <= 0.
}

export function wolfCount(state) {
  return state.world.wolves.filter((v) => v.hp > 0).length;
}

export { mulberry32 };
