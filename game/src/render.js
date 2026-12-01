// Tidehollow — drawing the island, its creatures and the night.
// One job: everything the eye sees. Terrain is pre-rendered once to an
// offscreen canvas; the night is a dark overlay with light cut out around
// the player, the torch and the campfire.

import { TILE, VIEW_W, VIEW_H, LIGHT_PLAYER, LIGHT_TORCH, LIGHT_CAMPFIRE, CAMPFIRE_FUEL_MAX, clamp } from './config.js';
import { T_WATER, T_SAND, T_GRASS, T_FOREST, tileAt } from './world.js';
import { skyTint, darkness, isNight } from './daynight.js';

const TERRAIN_COLORS = {
  [T_WATER]: ['#2e6f8e', '#2a6583'],
  [T_SAND]: ['#e0c98f', '#dcc389'],
  [T_GRASS]: ['#7fae5a', '#77a654'],
  [T_FOREST]: ['#5d8f47', '#578743'],
};

let terrainCanvas = null;
let terrainSeed = -1;
let lightCanvas = null; // reused every night frame: never allocate in the loop

function buildTerrain(world) {
  terrainCanvas = document.createElement('canvas');
  terrainCanvas.width = 1600;
  terrainCanvas.height = 1200;
  const c = terrainCanvas.getContext('2d');
  // Water first: 1200 is not a multiple of the 32px tile, so the last
  // 16px strip of the world is water (tileAt agrees) — paint it as such.
  c.fillStyle = TERRAIN_COLORS[T_WATER][0];
  c.fillRect(0, 0, 1600, 1200);
  for (let ty = 0; ty < world.rows; ty += 1) {
    for (let tx = 0; tx < world.cols; tx += 1) {
      const t = world.tiles[ty * world.cols + tx];
      const [a, b] = TERRAIN_COLORS[t];
      c.fillStyle = (tx + ty) % 2 === 0 ? a : b;
      c.fillRect(tx * TILE, ty * TILE, TILE, TILE);
      // Speckles so the ground reads as ground, not flat colour.
      c.fillStyle = 'rgba(0,0,0,0.05)';
      c.fillRect(tx * TILE + ((tx * 7 + ty * 13) % 24), ty * TILE + ((tx * 11 + ty * 5) % 24), 3, 2);
    }
  }
  // Soft shoreline where sand meets water.
  c.strokeStyle = 'rgba(255,255,255,0.35)';
  c.lineWidth = 3;
  for (let ty = 0; ty < world.rows; ty += 1) {
    for (let tx = 0; tx < world.cols; tx += 1) {
      const t = world.tiles[ty * world.cols + tx];
      if (t !== T_SAND) continue;
      const nearWater = tileAt(world, tx * TILE + TILE / 2, ty * TILE - 4) === T_WATER
        || tileAt(world, tx * TILE + TILE / 2, ty * TILE + TILE + 4) === T_WATER
        || tileAt(world, tx * TILE - 4, ty * TILE + TILE / 2) === T_WATER
        || tileAt(world, tx * TILE + TILE + 4, ty * TILE + TILE / 2) === T_WATER;
      if (nearWater) {
        c.strokeRect(tx * TILE + 1, ty * TILE + 1, TILE - 2, TILE - 2);
      }
    }
  }
  terrainSeed = world.seed;
}

function drawTree(c, x, y, sway, hp) {
  const lean = Math.sin(sway) * 2;
  c.fillStyle = '#6b4a2b';
  c.fillRect(x - 3, y - 6, 6, 16);
  c.fillStyle = hp >= 3 ? '#2f6b2f' : hp === 2 ? '#3a7d33' : '#4c8f3c';
  c.beginPath();
  c.moveTo(x + lean - 20, y - 4);
  c.lineTo(x + lean, y - 42);
  c.lineTo(x + lean + 20, y - 4);
  c.closePath();
  c.fill();
  c.fillStyle = '#357a30';
  c.beginPath();
  c.moveTo(x + lean - 14, y - 20);
  c.lineTo(x + lean, y - 52);
  c.lineTo(x + lean + 14, y - 20);
  c.closePath();
  c.fill();
}

function drawRock(c, x, y, hp) {
  c.fillStyle = hp >= 3 ? '#8d949c' : hp === 2 ? '#a2a9b1' : '#c2c8cf';
  c.beginPath();
  c.moveTo(x - 16, y + 8);
  c.lineTo(x - 10, y - 12);
  c.lineTo(x + 8, y - 14);
  c.lineTo(x + 16, y + 6);
  c.closePath();
  c.fill();
  c.fillStyle = 'rgba(255,255,255,0.25)';
  c.beginPath();
  c.moveTo(x - 10, y - 12);
  c.lineTo(x + 8, y - 14);
  c.lineTo(x + 2, y - 4);
  c.closePath();
  c.fill();
}

function drawBush(c, x, y, kind) {
  c.fillStyle = kind === 'berry' ? '#3f7a35' : '#8a9a4b';
  c.beginPath();
  c.arc(x - 8, y, 10, 0, Math.PI * 2);
  c.arc(x + 8, y, 10, 0, Math.PI * 2);
  c.arc(x, y - 8, 11, 0, Math.PI * 2);
  c.fill();
  if (kind === 'berry') {
    c.fillStyle = '#e5484d';
    for (const [dx, dy] of [[-8, -4], [6, -8], [2, 2], [-2, -10]]) {
      c.beginPath();
      c.arc(x + dx, y + dy, 3, 0, Math.PI * 2);
      c.fill();
    }
  } else {
    c.strokeStyle = '#d9c27a';
    c.lineWidth = 2;
    for (const dx of [-10, -3, 4, 10]) {
      c.beginPath();
      c.moveTo(x + dx, y + 4);
      c.lineTo(x + dx + 2, y - 12);
      c.stroke();
    }
  }
}

function drawWolf(c, x, y, flash, state, facing) {
  const f = facing >= 0 ? 1 : -1; // the head, ears and eyes mirror with travel
  c.fillStyle = flash > 0 ? '#e8e8e8' : '#6e7680';
  c.beginPath();
  c.ellipse(x, y, 20, 11, 0, 0, Math.PI * 2);
  c.fill();
  c.beginPath();
  c.moveTo(x + 14 * f, y - 6);
  c.lineTo(x + 24 * f, y - 12);
  c.lineTo(x + 26 * f, y - 2);
  c.closePath();
  c.fill();
  // Ears.
  c.beginPath();
  c.moveTo(x + 12 * f, y - 8);
  c.lineTo(x + 16 * f, y - 18);
  c.lineTo(x + 20 * f, y - 8);
  c.closePath();
  c.fill();
  // Eyes: red dots the player can spot in the dark.
  c.fillStyle = '#ff3b30';
  c.beginPath();
  c.arc(x + 18 * f, y - 4, 2.2, 0, Math.PI * 2);
  c.fill();
  if (state === 'attack') {
    c.strokeStyle = 'rgba(255,59,48,0.8)';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(x + 18 * f, y - 4, 6, 0, Math.PI * 2);
    c.stroke();
  }
}

function drawPlayer(c, p, time) {
  const bob = p.moving ? Math.sin(time * 10) * 2 : 0;
  const hurt = p.hurtT > 0 && Math.floor(time * 12) % 2 === 0;
  // Shadow.
  c.fillStyle = 'rgba(0,0,0,0.25)';
  c.beginPath();
  c.ellipse(p.x, p.y + 12, 13, 5, 0, 0, Math.PI * 2);
  c.fill();
  // Body: teal shirt, easy to tell apart from the grey wolves.
  c.fillStyle = hurt ? '#e5484d' : '#1f8a70';
  c.beginPath();
  c.arc(p.x, p.y + bob, 12, 0, Math.PI * 2);
  c.fill();
  // Head.
  c.fillStyle = '#f2c89b';
  c.beginPath();
  c.arc(p.x, p.y - 14 + bob, 9, 0, Math.PI * 2);
  c.fill();
  // Straw hat.
  c.fillStyle = '#d9b96a';
  c.beginPath();
  c.ellipse(p.x, p.y - 19 + bob, 12, 4, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#b98f3e';
  c.beginPath();
  c.arc(p.x, p.y - 20 + bob, 6, Math.PI, 0);
  c.fill();
  // Facing: the nose points the way Tama looks.
  c.fillStyle = '#f2c89b';
  c.beginPath();
  c.arc(p.x + p.facing * 9, p.y - 14 + bob, 2.5, 0, Math.PI * 2);
  c.fill();
  // Swing arc.
  if (p.swingT > 0) {
    c.strokeStyle = 'rgba(255,255,255,0.85)';
    c.lineWidth = 4;
    c.beginPath();
    const a0 = p.facing === 1 ? -1.1 : Math.PI - 1.1;
    c.arc(p.x, p.y, 30, a0, a0 + 1.6);
    c.stroke();
  }
}

function drawCampfire(c, f, time) {
  // Fuel bar above the fire: the player can see how long safety lasts.
  const fuelPct = clamp((f.fuel ?? 0) / CAMPFIRE_FUEL_MAX, 0, 1);
  c.fillStyle = 'rgba(0,0,0,0.6)';
  c.fillRect(f.x - 22, f.y - 44, 44, 6);
  c.fillStyle = fuelPct > 0.5 ? '#7ec850' : fuelPct > 0.2 ? '#ffb347' : '#e5484d';
  c.fillRect(f.x - 21, f.y - 43, 42 * fuelPct, 4);
  if (!f.lit) {
    // Cold fire: a wisp of smoke, no flame.
    c.fillStyle = 'rgba(160,160,170,0.5)';
    c.beginPath();
    c.arc(f.x - 4, f.y - 18 - Math.sin(time * 2) * 3, 5, 0, Math.PI * 2);
    c.arc(f.x + 4, f.y - 26 - Math.sin(time * 2 + 1) * 3, 4, 0, Math.PI * 2);
    c.fill();
  }
  // Stone ring.
  c.fillStyle = '#8d949c';
  for (let i = 0; i < 7; i += 1) {
    const a = (i / 7) * Math.PI * 2;
    c.beginPath();
    c.arc(f.x + Math.cos(a) * 20, f.y + Math.sin(a) * 12, 5, 0, Math.PI * 2);
    c.fill();
  }
  // Logs.
  c.strokeStyle = '#6b4a2b';
  c.lineWidth = 5;
  c.beginPath();
  c.moveTo(f.x - 12, f.y + 6);
  c.lineTo(f.x + 12, f.y - 4);
  c.moveTo(f.x + 12, f.y + 6);
  c.lineTo(f.x - 12, f.y - 4);
  c.stroke();
  if (!f.lit) return;
  // Flame, flickering.
  const fl = 1 + Math.sin(time * 9 + f.flame) * 0.18 + Math.sin(time * 23) * 0.08;
  c.fillStyle = '#ff8c1a';
  c.beginPath();
  c.moveTo(f.x - 10 * fl, f.y + 4);
  c.quadraticCurveTo(f.x - 12 * fl, f.y - 18 * fl, f.x, f.y - 26 * fl);
  c.quadraticCurveTo(f.x + 12 * fl, f.y - 18 * fl, f.x + 10 * fl, f.y + 4);
  c.closePath();
  c.fill();
  c.fillStyle = '#ffd34d';
  c.beginPath();
  c.moveTo(f.x - 5 * fl, f.y + 4);
  c.quadraticCurveTo(f.x - 6 * fl, f.y - 10 * fl, f.x, f.y - 16 * fl);
  c.quadraticCurveTo(f.x + 6 * fl, f.y - 10 * fl, f.x + 5 * fl, f.y + 4);
  c.closePath();
  c.fill();
}

function drawShelter(c, s) {
  c.fillStyle = '#8a6b42';
  c.beginPath();
  c.moveTo(s.x - 34, s.y + 16);
  c.lineTo(s.x, s.y - 30);
  c.lineTo(s.x + 34, s.y + 16);
  c.closePath();
  c.fill();
  c.fillStyle = '#6b4a2b';
  c.beginPath();
  c.moveTo(s.x - 12, s.y + 16);
  c.lineTo(s.x, s.y - 8);
  c.lineTo(s.x + 12, s.y + 16);
  c.closePath();
  c.fill();
  c.strokeStyle = '#5d3f22';
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(s.x - 34, s.y + 16);
  c.lineTo(s.x, s.y - 30);
  c.lineTo(s.x + 34, s.y + 16);
  c.stroke();
}

export function render(state, ctx, cam, time) {
  const w = state.world;
  if (!terrainCanvas || terrainSeed !== w.seed) buildTerrain(w);
  const vw = VIEW_W;
  const vh = VIEW_H;
  ctx.clearRect(0, 0, vw, vh);
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  ctx.drawImage(terrainCanvas, 0, 0);

  // Draw in y-order so nearer things overlap farther ones.
  const drawables = [];
  for (const t of w.trees) if (t.alive) drawables.push({ y: t.y, f: (c) => drawTree(c, t.x, t.y, t.sway + time * 0.5, t.hp) });
  for (const r of w.rocks) if (r.alive) drawables.push({ y: r.y, f: (c) => drawRock(c, r.x, r.y, r.hp) });
  for (const b of w.bushes) if (b.alive) drawables.push({ y: b.y, f: (c) => drawBush(c, b.x, b.y, b.kind) });
  if (w.shelter) drawables.push({ y: w.shelter.y, f: (c) => drawShelter(c, w.shelter) });
  if (w.campfire) drawables.push({ y: w.campfire.y, f: (c) => drawCampfire(c, w.campfire, time) });
  for (const v of w.wolves) if (v.hp > 0) drawables.push({ y: v.y, f: (c) => drawWolf(c, v.x, v.y, v.flash, v.state, v.facing ?? 1) });
  drawables.push({ y: state.player.y, f: (c) => drawPlayer(c, state.player, time) });
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.f(ctx);

  // Particles.
  for (const p of w.particles) {
    ctx.globalAlpha = clamp(p.life / p.max, 0, 1);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
  }
  ctx.globalAlpha = 1;

  // Sky tint over the world.
  const tint = skyTint(w.time);
  ctx.fillStyle = `rgba(${tint.r},${tint.g},${tint.b},${tint.a})`;
  ctx.fillRect(cam.x, cam.y, vw, vh);

  // Night: darkness, with light cut around the player, torch, fire.
  const dark = darkness(w.time);
  if (dark > 0.02) {
    if (!lightCanvas) {
      lightCanvas = document.createElement('canvas');
      lightCanvas.width = vw;
      lightCanvas.height = vh;
    }
    const light = lightCanvas;
    const lc = light.getContext('2d');
    lc.globalCompositeOperation = 'source-over';
    lc.clearRect(0, 0, vw, vh);
    lc.fillStyle = `rgba(4,8,28,${dark})`;
    lc.fillRect(0, 0, vw, vh);
    lc.globalCompositeOperation = 'destination-out';
    const holes = [];
    const p = state.player;
    holes.push([p.x - cam.x, p.y - cam.y, p.torchLit && p.inv.torch > 0 ? LIGHT_TORCH : LIGHT_PLAYER]);
    if (w.campfire && w.campfire.lit) holes.push([w.campfire.x - cam.x, w.campfire.y - cam.y, LIGHT_CAMPFIRE]);
    for (const [hx, hy, hr] of holes) {
      const g = lc.createRadialGradient(hx, hy, hr * 0.15, hx, hy, hr);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(0.7, 'rgba(0,0,0,0.85)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lc.fillStyle = g;
      lc.beginPath();
      lc.arc(hx, hy, hr, 0, Math.PI * 2);
      lc.fill();
    }
    ctx.drawImage(light, cam.x, cam.y);
  }

  // Rain.
  if (w.weather.rain > 0) {
    ctx.strokeStyle = `rgba(190,210,240,${0.5 * w.weather.rain})`;
    ctx.lineWidth = 2;
    const off = (time * 320) % 40;
    for (let i = 0; i < 110; i += 1) {
      const rx = cam.x + ((i * 173) % vw);
      const ry = cam.y + ((i * 97 + off) % vh);
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 5, ry + 18);
      ctx.stroke();
    }
    if (w.weather.flash > 0) {
      ctx.fillStyle = `rgba(255,255,240,${w.weather.flash * 0.25})`;
      ctx.fillRect(cam.x, cam.y, vw, vh);
    }
  }
  ctx.restore();

  // Moon and sun in the corner of the sky, so day and night read at a glance.
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.font = '20px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(isNight(w.time) ? '🌙' : '☀️', 12, 30);
}
