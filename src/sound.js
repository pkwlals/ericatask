// 효과음 — Web Audio로 직접 합성 (음원 파일 없음)
const MUTE_KEY = "mochi-maze-muted";
let ctx = null;
let master = null;   // everything (🔊)
let sfxBus = null;   // effects
let musicBus = null; // background music (🎵), feeds master through music.js filters
const unlockCallbacks = [];
let muted = false;
try { muted = localStorage.getItem(MUTE_KEY) === "1"; } catch { /* storage unavailable */ }

/** Browsers only allow audio after a user gesture: call this from a click/key handler. */
export function unlock() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.35;
    master.connect(ctx.destination);
    sfxBus = ctx.createGain();
    sfxBus.connect(master);
    musicBus = ctx.createGain();
    musicBus.connect(master);
    unlockCallbacks.splice(0).forEach((cb) => cb());
  }
  if (ctx.state === "suspended") ctx.resume();
}

/** Run cb once audio is available (immediately if it already is). */
export function onUnlock(cb) { if (ctx) cb(); else unlockCallbacks.push(cb); }
export const audio = () => ({ ctx, musicBus });

// stop all sound while the tab is in the background
document.addEventListener("visibilitychange", () => {
  if (!ctx) return;
  if (document.hidden) ctx.suspend(); else ctx.resume();
});

export const isMuted = () => muted;

export function setMuted(v) {
  muted = v;
  try { localStorage.setItem(MUTE_KEY, v ? "1" : "0"); } catch { /* ignore */ }
  if (master) master.gain.setTargetAtTime(v ? 0 : 0.35, ctx.currentTime, 0.02);
}

/** One note: freq in Hz (or [from, to] for a slide), start offset & length in seconds. */
function tone(freq, { type = "square", at = 0, len = 0.1, vol = 0.5, slideTo = null } = {}) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + at;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + len);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + len);
  osc.connect(g).connect(sfxBus);
  osc.start(t0);
  osc.stop(t0 + len + 0.02);
}

function noise({ at = 0, len = 0.15, vol = 0.5, cutoff = 900 } = {}) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + at;
  const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * len), ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = "lowpass";
  f.frequency.value = cutoff;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + len);
  src.connect(f).connect(g).connect(sfxBus);
  src.start(t0);
}

// note helpers (C5 = 523.25)
const N = { C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880, B5: 987.77, C6: 1046.5, E6: 1318.5, G6: 1568, C4: 261.63, E4: 329.63, G4: 392, A4: 440, B3: 246.94 };

export const sfx = {
  click: () => tone(880, { type: "square", len: 0.05, vol: 0.25 }),
  cookie: () => { tone(N.E6, { len: 0.06, vol: 0.3 }); tone(N.G6, { at: 0.05, len: 0.09, vol: 0.3 }); },
  key: () => [N.C5, N.E5, N.G5, N.C6].forEach((f, i) => tone(f, { type: "triangle", at: i * 0.07, len: 0.12, vol: 0.45 })),
  locked: () => tone(180, { type: "square", len: 0.18, vol: 0.3, slideTo: 140 }),
  hit: () => { noise({ len: 0.2, vol: 0.6, cutoff: 700 }); tone(200, { type: "sawtooth", len: 0.15, vol: 0.25, slideTo: 90 }); },
  darkIn: () => tone(300, { type: "sine", len: 0.45, vol: 0.4, slideTo: 110 }),
  tick: () => tone(1200, { type: "square", len: 0.03, vol: 0.18 }),
  clear: () => [N.C5, N.E5, N.G5, N.C6, N.G5, N.C6].forEach((f, i) => tone(f, { type: "square", at: i * 0.09, len: i === 5 ? 0.3 : 0.1, vol: 0.3 })),
  ending: () => [N.C5, N.C5, N.G5, N.G5, N.A5, N.A5, N.G5, N.E5, N.G5, N.C6].forEach((f, i) => tone(f, { type: "triangle", at: i * 0.13, len: i === 9 ? 0.5 : 0.12, vol: 0.4 })),
  growl: () => { tone(140, { type: "sawtooth", len: 0.35, vol: 0.3, slideTo: 90 }); tone(150, { type: "square", at: 0.02, len: 0.3, vol: 0.15, slideTo: 100 }); },
  trapWarn: () => { tone(320, { type: "square", len: 0.05, vol: 0.18 }); tone(320, { type: "square", at: 0.12, len: 0.05, vol: 0.18 }); },
  spike: () => { noise({ len: 0.08, vol: 0.35, cutoff: 5000 }); tone(1800, { type: "square", len: 0.06, vol: 0.15, slideTo: 2400 }); },
  fall: () => tone(700, { type: "triangle", len: 0.9, vol: 0.45, slideTo: 60 }),
  power: () => [N.C5, N.E5, N.G5, N.C6, N.E6, N.G6].forEach((f, i) => tone(f, { type: "square", at: i * 0.05, len: 0.08, vol: 0.3 })),
  bonk: () => { tone(900, { type: "square", len: 0.08, vol: 0.35, slideTo: 1600 }); tone(1600, { type: "triangle", at: 0.06, len: 0.1, vol: 0.25 }); },
  gameOver: () => [N.G4, N.E4, N.C4, N.B3].forEach((f, i) => tone(f, { type: "triangle", at: i * 0.18, len: i === 3 ? 0.5 : 0.17, vol: 0.45 })),
};
