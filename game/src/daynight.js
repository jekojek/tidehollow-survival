// Tidehollow — the day-night clock, sky tint and weather.
// One job: turn "seconds into the day" into a phase, a sky colour and a
// darkness level. Night changes what is safe: that is the game's rhythm.

import { DAY_LENGTH, DAWN_END, DAY_END, DUSK_END } from './config.js';

export function phaseAt(time) {
  if (time < DAWN_END) return { phase: 'dawn', label: 'Fajar', t: time / DAWN_END };
  if (time < DAY_END) return { phase: 'day', label: 'Siang', t: (time - DAWN_END) / (DAY_END - DAWN_END) };
  if (time < DUSK_END) return { phase: 'dusk', label: 'Senja', t: (time - DAY_END) / (DUSK_END - DAY_END) };
  return { phase: 'night', label: 'Malam', t: (time - DUSK_END) / (DAY_LENGTH - DUSK_END) };
}

export function isNight(time) {
  return time >= DUSK_END;
}

// Sky tint the renderer lays over the world: warm gold at dawn and dusk,
// clear at noon, deep blue dark at night.
export function skyTint(time) {
  const p = phaseAt(time);
  if (p.phase === 'dawn') return { r: 255, g: 176, b: 102, a: 0.10 + 0.08 * (1 - p.t) };
  if (p.phase === 'day') return { r: 255, g: 244, b: 214, a: 0.05 };
  if (p.phase === 'dusk') return { r: 255, g: 122, b: 48, a: 0.10 + 0.22 * p.t };
  return { r: 8, g: 16, b: 52, a: 0.34 + 0.22 * Math.min(1, p.t * 2) };
}

export function darkness(time) {
  const p = phaseAt(time);
  if (p.phase === 'night') return 0.55 + 0.2 * Math.min(1, p.t * 2);
  if (p.phase === 'dusk') return 0.30 * p.t;
  if (p.phase === 'dawn') return 0.18 * (1 - p.t);
  return 0;
}

// Clock text for the HUD: 06:00 at dawn, 12:00 at noon, 18:00 at dusk,
// 00:00 deep in the night.
export function clockText(time) {
  const hours = 6 + (time / DAY_LENGTH) * 18;
  const h = Math.floor(hours) % 24;
  const m = Math.floor((hours - Math.floor(hours)) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
