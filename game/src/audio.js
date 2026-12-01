// Tidehollow — sound, synthesized, no audio files.
// One job: tiny WebAudio bleeps. Silent until the first click (browsers
// demand a gesture), and never a network request.

let ctx = null;
let muted = false;

export function ensureAudio() {
  if (!ctx) {
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch {
      ctx = null;
    }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
}

function tone(freq, dur, type, gain, slideTo) {
  if (!ctx || muted) return;
  try {
    const t0 = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g);
    g.connect(ctx.destination);
    o.start(t0);
    o.stop(t0 + dur + 0.02);
  } catch {
    // Sound is garnish: a failure here must never break the game.
  }
}

export function sfx(name) {
  if (name === 'chop') tone(180, 0.09, 'square', 0.08, 90);
  else if (name === 'pickup') { tone(660, 0.08, 'sine', 0.09); setTimeout(() => tone(880, 0.1, 'sine', 0.09), 70); }
  else if (name === 'eat') tone(420, 0.12, 'sine', 0.1, 640);
  else if (name === 'hit') tone(240, 0.08, 'sawtooth', 0.1, 120);
  else if (name === 'hurt') tone(140, 0.25, 'sawtooth', 0.12, 70);
  else if (name === 'howl') tone(520, 0.7, 'sine', 0.05, 760);
  else if (name === 'build') { tone(300, 0.1, 'triangle', 0.1); setTimeout(() => tone(450, 0.12, 'triangle', 0.1), 90); }
  else if (name === 'sleep') { tone(392, 0.3, 'sine', 0.08); setTimeout(() => tone(523, 0.35, 'sine', 0.08), 220); }
  else if (name === 'win') { [523, 659, 784].forEach((f, i) => setTimeout(() => tone(f, 0.25, 'triangle', 0.1), i * 140)); }
  else if (name === 'lose') tone(220, 0.8, 'sawtooth', 0.08, 110);
}

export function toggleMute() {
  muted = !muted;
  return muted;
}
