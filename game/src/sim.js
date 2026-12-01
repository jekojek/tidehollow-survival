// Tidehollow — one simulation step: the rules ticking forward.
// One job: advance the clock, drain hunger, move the player and the
// wolves, roll the weather, and decide won / lost. The live loop and the
// screenshot autopilot both step through here, so a staged screenshot is
// a real game played forward, never a posed picture.

import {
  DAY_LENGTH, DAY_END, DUSK_END, MAX_DAYS, HUNGER_DRAIN, STARVE_DPS, clamp,
} from './config.js';
import { createWorld, updateParticles } from './world.js';
import { createPlayer, updatePlayer, clickAction } from './player.js';
import { spawnWolves, updateWolves } from './wolves.js';
import { mulberry32 } from './random.js';

export function newGame(seed) {
  const world = createWorld(seed);
  const player = createPlayer(world.spawn.x, world.spawn.y);
  return {
    seed,
    world,
    player,
    stats: { gathered: 0, built: 0, kills: 0 },
    screen: 'title',
    over: null,
    hint: 'WASD bergerak — klik pohon, batu, atau semak untuk mengumpulkan',
    toast: null,
    toastUntil: 0,
    rng: mulberry32(seed + 7),
    elapsed: 0,
  };
}

export function say(state, text) {
  state.toast = text;
  state.toastUntil = state.elapsed + 3.5;
}

function rollWeather(state) {
  const w = state.world;
  if (w.day < 2) {
    w.weather.rain = 0;
    w.weather.storm = false;
    return;
  }
  const r = state.rng();
  if (r < 0.35) {
    w.weather.rain = 0.8;
    w.weather.storm = state.rng() < 0.4;
  } else if (r < 0.55) {
    w.weather.rain = 0.4;
    w.weather.storm = false;
  } else {
    w.weather.rain = 0;
    w.weather.storm = false;
  }
}

// input: { keys: {up,down,left,right}, clicks: [{x, y}] } — clicks are
// world coordinates, consumed in order, one per step at most.
export function step(state, input, dt, sfx) {
  const w = state.world;
  const p = state.player;
  if (state.over) return;
  state.elapsed += dt;

  // The clock.
  const prevTime = w.time;
  w.time += dt;
  if (w.time >= DAY_LENGTH) {
    // Dawn breaks: a new day, the wolves retreat, the weather re-rolls.
    w.time -= DAY_LENGTH;
    w.day += 1;
    w.wolves = [];
    w.wolvesSpawnedNight = 0;
    rollWeather(state);
    if (w.day > MAX_DAYS) {
      state.over = 'won';
      state.screen = 'over';
      sfx('win');
      return;
    }
    say(state, `Hari ${w.day} — kapal penyelamat datang saat fajar Hari ${MAX_DAYS + 1}`);
  }
  // Dusk falls: the night's wolves arrive.
  if (prevTime < DUSK_END && w.time >= DUSK_END && w.wolvesSpawnedNight < w.day) {
    w.wolvesSpawnedNight = w.day;
    spawnWolves(state, w.day, state.rng);
    say(state, w.day === 1 ? 'Malam tiba — serigala keluar! Dekati api unggun' : `Malam ${w.day} — ${w.day} serigala mengintai!`);
    sfx('howl');
  }
  // Lightning.
  if (w.weather.storm && state.rng() < dt * 0.12) w.weather.flash = 0.5;
  if (w.weather.flash > 0) w.weather.flash -= dt;
  if (w.campfire) w.campfire.flame += dt;

  // Hunger, then starvation.
  p.hunger = clamp(p.hunger - HUNGER_DRAIN * dt, 0, 100);
  if (p.hunger <= 0) {
    p.hp = clamp(p.hp - STARVE_DPS * dt, 0, 100);
    if (Math.floor(state.elapsed) !== Math.floor(state.elapsed - dt)) {
      state.hint = 'Kamu kelaparan! Makan berry (E) sebelum HP habis';
    }
  }

  updatePlayer(state, input.keys, dt);
  if (input.clicks) {
    for (const c of input.clicks) {
      const msg = clickAction(state, c.x, c.y, sfx);
      if (msg) state.hint = msg;
    }
  }
  updateWolves(state, dt, sfx);
  updateParticles(w, dt);

  if (p.hp <= 0) {
    state.over = 'lost';
    state.screen = 'over';
    sfx('lose');
  }
}
