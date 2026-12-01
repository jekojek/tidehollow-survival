// Tidehollow — screenshot scenes (?shot=day|night|build|dusk).
// One job: play the real rules forward from a fresh world with a simple
// autopilot, so each screenshot is what the game really looks like. The
// day scene is uninterrupted normal play from a fresh inventory. The
// night, build and dusk scenes are LATE-GAME states: they set up
// inventory, time and weather first (a fresh game cannot reach them in a
// few seconds), then craft, simulate and render through the real rules.
// That setup is stated here, not hidden: the images are real renders of
// real game states, not mockups, but they are staged, not one long game.

import { step, newGame, say } from './sim.js';
import { craft, canCraft } from './crafting.js';
import { clickAction } from './player.js';
import { spawnWolves } from './wolves.js';
import { dist } from './config.js';

const STEP = 1 / 30;
const noop = () => {};

function keysToward(state, tx, ty) {
  const p = state.player;
  return {
    up: ty < p.y - 8,
    down: ty > p.y + 8,
    left: tx < p.x - 8,
    right: tx > p.x + 8,
  };
}

function nearestAlive(list, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const e of list) {
    if (!e.alive) continue;
    const d = dist(x, y, e.x, e.y);
    if (d < bestD) {
      bestD = d;
      best = e;
    }
  }
  return best;
}

// Walk to the target and use it until it is gone (or time runs out).
function harvest(state, target, seconds) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (!target.alive) return true;
    const p = state.player;
    const d = dist(p.x, p.y, target.x, target.y);
    const input = { keys: keysToward(state, target.x, target.y), clicks: [] };
    if (d < 70) input.clicks.push({ x: target.x, y: target.y });
    step(state, input, STEP, noop);
    if (state.over) return false;
  }
  return !target.alive;
}

function give(state, inv) {
  Object.assign(state.player.inv, inv);
}

export function stageShot(name, seed) {
  const state = newGame(seed);
  state.screen = 'play';
  const w = state.world;
  const p = state.player;

  if (name === 'night') {
    w.time = 95; // deep night
    p.hunger = 35;
    give(state, { wood: 6, stone: 4, berry: 2, fiber: 2, torch: 1 });
    p.torchLit = true;
    craft(state, 'campfire', noop);
    spawnWolves(state, 2, state.rng);
    // Stand by the fire while the pack closes in.
    for (let i = 0; i < 6 / STEP; i += 1) {
      step(state, { keys: keysToward(state, w.campfire.x, w.campfire.y), clicks: [] }, STEP, noop);
      if (state.over) break;
    }
    say(state, 'Serigala mengintai di gelap — api unggun menahan mereka!');
    state.hint = 'Serigala mengintai — tetap dekat api, klik serigala untuk menyerang';
    return state;
  }

  if (name === 'build') {
    w.time = 70; // late afternoon
    give(state, { wood: 8, stone: 4, fiber: 6, rope: 2, berry: 3 });
    craft(state, 'shelter', noop);
    craft(state, 'campfire', noop);
    for (let i = 0; i < 4 / STEP; i += 1) step(state, { keys: {}, clicks: [] }, STEP, noop);
    say(state, 'Shelter selesai! Tidur di sini saat senja untuk lanjut hari');
    state.hint = 'Shelter + api unggun siap — kumpulkan lagi sebelum malam';
    return state;
  }

  if (name === 'dusk') {
    w.day = 2;
    w.time = 82; // dusk
    w.weather.rain = 0.8;
    w.weather.storm = true;
    give(state, { wood: 8, stone: 2, berry: 4, fiber: 3, rope: 2 });
    craft(state, 'shelter', noop);
    craft(state, 'campfire', noop);
    spawnWolves(state, 1, state.rng);
    for (let i = 0; i < 3 / STEP; i += 1) {
      step(state, { keys: keysToward(state, w.shelter.x, w.shelter.y), clicks: [] }, STEP, noop);
      if (state.over) break;
    }
    say(state, 'Badai datang saat senja — serigala di kejauhan!');
    state.hint = 'Badai + senja — serigala datang, berlindung di dekat api';
    return state;
  }

  // 'day' (default): a morning of real gathering.
  w.time = 30;
  const tree = nearestAlive(w.trees, p.x, p.y);
  if (tree) harvest(state, tree, 14);
  const rock = nearestAlive(w.rocks, p.x, p.y);
  if (rock && !state.over) harvest(state, rock, 10);
  const bush = nearestAlive(w.bushes.filter((b) => b.kind === 'berry'), p.x, p.y);
  if (bush && !state.over) harvest(state, bush, 6);
  // End mid-swing at a second tree so the cover shows action, not idling.
  const tree2 = nearestAlive(w.trees, p.x, p.y);
  if (tree2 && !state.over) {
    for (let i = 0; i < 2 / STEP; i += 1) {
      const d = dist(p.x, p.y, tree2.x, tree2.y);
      const input = { keys: keysToward(state, tree2.x, tree2.y), clicks: [] };
      if (d < 70) input.clicks.push({ x: tree2.x, y: tree2.y });
      step(state, input, STEP, noop);
      if (state.over) break;
    }
  }
  say(state, 'Klik pohon untuk menebang — 3 kayu + 2 batu jadi api unggun');
  // The hint reports what was ACTUALLY gathered, not a fixed promise.
  const inv = state.player.inv;
  state.hint = `Kayu ${inv.wood}, batu ${inv.stone}, berry ${inv.berry} — `
    + (canCraft(state, 'campfire') ? 'cukup untuk api unggun' : 'belum cukup untuk api unggun');
  return state;
}
