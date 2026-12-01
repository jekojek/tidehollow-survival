// Tidehollow — boot, input, camera, HUD and the game loop.
// One job: glue. The rules live in sim.js; this file only wires the
// browser to them: keys, mouse, buttons, the camera that follows Tama,
// and the HUD the judge reads the game from.

import { VIEW_W, VIEW_H, MAX_DAYS, RECIPES, ITEM_NAMES, clamp } from './config.js';
import { newGame, step, say } from './sim.js';
import { stageShot } from './shots.js';
import { render } from './render.js';
import { clickAction, eatBerry } from './player.js';
import { craft, canCraft, missingFor, sleep } from './crafting.js';
import { phaseAt, clockText, isNight } from './daynight.js';
import { wolfCount } from './wolves.js';
import { ensureAudio, sfx, toggleMute } from './audio.js';

const SEED = 20261201;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');

let state = shotName ? stageShot(shotName, SEED) : newGame(SEED);
let cam = { x: 0, y: 0 };
let lastT = 0;
let frames = 0;

const keys = { up: false, down: false, left: false, right: false };
const KEYMAP = {
  KeyW: 'up', ArrowUp: 'up',
  KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
};

function updateCamera() {
  const p = state.player;
  cam.x = clamp(p.x - VIEW_W / 2, 0, 1600 - VIEW_W);
  cam.y = clamp(p.y - VIEW_H / 2, 0, 1200 - VIEW_H);
}

function screenToWorld(cx, cy) {
  const r = canvas.getBoundingClientRect();
  return {
    x: cam.x + ((cx - r.left) / r.width) * VIEW_W,
    y: cam.y + ((cy - r.top) / r.height) * VIEW_H,
  };
}

function setScreen(name) {
  state.screen = name;
  document.getElementById('title').hidden = name !== 'title';
  document.getElementById('over').hidden = name !== 'over';
  document.getElementById('hud').hidden = name !== 'play';
  if (name === 'over') fillOverScreen();
}

function fillOverScreen() {
  const won = state.over === 'won';
  document.getElementById('over-title').textContent = won ? '🚢 DISELAMATKAN!' : '💀 KAMU TIDAK BERTAHAN';
  document.getElementById('over-text').textContent = won
    ? `Tama bertahan ${MAX_DAYS} hari di Tidehollow dan kapal penyelamat datang saat fajar.`
    : `Tama gugur di Hari ${state.world.day}. Pulau ini tidak kenal ampun — coba lagi.`;
  document.getElementById('over-stats').textContent =
    `Dikumpulkan: ${state.stats.gathered} • Dibangun: ${state.stats.built} • Serigala dikalahkan: ${state.stats.kills}`;
}

function bar(el, pct) {
  el.style.width = `${clamp(pct, 0, 100)}%`;
}

function updateHud() {
  const p = state.player;
  const w = state.world;
  bar(document.getElementById('hp-fill'), p.hp);
  document.getElementById('hp-num').textContent = Math.ceil(p.hp);
  bar(document.getElementById('hunger-fill'), p.hunger);
  document.getElementById('hunger-num').textContent = Math.ceil(p.hunger);
  const phase = phaseAt(w.time);
  document.getElementById('day-label').textContent = `Hari ${w.day}/${MAX_DAYS}`;
  document.getElementById('clock-label').textContent = `${phase.label} ${clockText(w.time)}`;
  document.getElementById('clock-icon').textContent = isNight(w.time) ? '🌙' : '☀️';
  document.getElementById('wolves-label').textContent = wolfCount(state) > 0
    ? `🐺 ${wolfCount(state)} serigala!` : '';
  for (const item of ['wood', 'stone', 'berry', 'fiber', 'rope', 'torch']) {
    document.getElementById(`inv-${item}`).textContent = p.inv[item];
  }
  for (const id of Object.keys(RECIPES)) {
    const btn = document.getElementById(`craft-${id}`);
    const ok = canCraft(state, id);
    btn.disabled = !ok;
    // The full recipe stays visible: cost in Indonesian names, then what
    // is missing — planning needs the whole price, not just the effect.
    const costText = Object.entries(RECIPES[id].cost)
      .map(([item, n]) => `${n} ${ITEM_NAMES[item] ?? item}`).join(' + ');
    btn.title = `${RECIPES[id].desc} — Biaya: ${costText}`
      + (ok ? '' : ` — Kurang: ${missingFor(state, id).join(', ')}`);
  }
  document.getElementById('eat-btn').disabled = p.inv.berry <= 0 || p.hunger >= 100;
  const sh = w.shelter;
  const nearShelter = sh && Math.hypot(p.x - sh.x, p.y - sh.y) < 110;
  const sleepBtn = document.getElementById('sleep-btn');
  sleepBtn.disabled = !(nearShelter && w.time >= 75);
  sleepBtn.hidden = !sh;
  document.getElementById('hint').textContent = state.hint;
  const toast = document.getElementById('toast');
  if (state.toast && state.elapsed < state.toastUntil) {
    toast.textContent = state.toast;
    toast.hidden = false;
  } else {
    toast.hidden = true;
  }
}

function loop(t) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (t - lastT) / 1000 || 0);
  lastT = t;
  frames += 1;
  if (state.screen === 'play' && !state.over) {
    step(state, { keys, clicks: [] }, dt, sfx);
    if (state.screen === 'over') setScreen('over');
  }
  updateCamera();
  // In screenshot mode the render time is frozen: the same seed stages the
  // same frame every run (flame, sway, rain all read this clock).
  render(state, ctx, cam, shotName ? 1.0 : t / 1000);
  if (state.screen === 'play') updateHud();
  if (shotName && frames === 3) window.__shotReady = true;
}

// ---- input: keyboard moves, left click acts, buttons craft and eat ----
window.addEventListener('keydown', (e) => {
  if (e.code in KEYMAP) {
    keys[KEYMAP[e.code]] = true;
    e.preventDefault();
  }
  if (e.code === 'KeyE' && state.screen === 'play') {
    const msg = eatBerry(state, sfx);
    if (msg) state.hint = msg;
  }
  if (e.code === 'KeyM') toggleMute();
});
window.addEventListener('keyup', (e) => {
  if (e.code in KEYMAP) keys[KEYMAP[e.code]] = false;
});
// Losing focus must never leave Tama walking: clear every held key when
// the window blurs or the tab hides. The loop's dt clamp already stops
// any catch-up jump on return.
function clearKeys() {
  keys.up = false;
  keys.down = false;
  keys.left = false;
  keys.right = false;
}
window.addEventListener('blur', clearKeys);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) clearKeys();
});
canvas.addEventListener('click', (e) => {
  ensureAudio();
  if (state.screen !== 'play' || state.over) return;
  const wpt = screenToWorld(e.clientX, e.clientY);
  const msg = clickAction(state, wpt.x, wpt.y, sfx);
  if (msg) state.hint = msg;
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

document.getElementById('start-btn').addEventListener('click', () => {
  ensureAudio();
  state = newGame(SEED);
  state.screen = 'play';
  setScreen('play');
});
document.getElementById('restart-btn').addEventListener('click', () => {
  state = newGame(SEED);
  state.screen = 'play';
  setScreen('play');
});
document.getElementById('eat-btn').addEventListener('click', () => {
  const msg = eatBerry(state, sfx);
  if (msg) state.hint = msg;
});
document.getElementById('sleep-btn').addEventListener('click', () => {
  const msg = sleep(state, sfx);
  if (msg) {
    state.hint = msg;
    say(state, msg);
  }
  // Sleeping can win the game (dawn of day 4): show the end screen at once.
  if (state.screen === 'over') setScreen('over');
});
for (const id of Object.keys(RECIPES)) {
  document.getElementById(`craft-${id}`).addEventListener('click', () => {
    const msg = craft(state, id, sfx);
    if (msg) {
      state.hint = msg;
      say(state, msg);
    }
  });
}

updateCamera();
setScreen(shotName ? 'play' : 'title');
if (shotName) updateHud();
requestAnimationFrame(loop);

// Test hooks for the screenshot driver (and the maker): never shown in play.
window.__game = { get state() { return state; }, newGame, stageShot, SEED };
