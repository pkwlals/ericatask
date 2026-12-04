// 배경음악 — Web Audio로 직접 연주하는 8비트 곡 2개 (이 게임을 위해 새로 작곡)
import { audio, onUnlock, isMuted } from "./sound.js";

const MUSIC_KEY = "mochi-maze-music-off";
let enabled = true;
try { enabled = localStorage.getItem(MUSIC_KEY) !== "1"; } catch { /* ignore */ }

/* ---------- score ----------
 * Each track = 8 bars of 8 eighth-notes (64 steps).
 * Tokens: note name (C5, Bb4, F#3 …) starts a note, "-" holds the previous note, "." is a rest.
 */
const SONGS = {
  // 타이틀·결과·랭킹: "모찌의 낮잠" — 느긋한 자장가 (F장조)
  title: {
    bpm: 84,
    melody: {
      type: "triangle", vol: 0.32,
      bars: [
        "A4 - C5 - F5 - - -", "D5 - C5 - A4 - - -", "Bb4 - D5 - F5 - E5 -", "C5 - - - - - . .",
        "A4 - C5 - F5 - G5 -", "A5 - G5 - F5 - D5 -", "D5 - F5 - E5 - G5 -", "F5 - - - - - . .",
      ],
    },
    bass: {
      type: "sine", vol: 0.38,
      bars: [
        "F3 - - - C3 - - -", "D3 - - - A2 - - -", "Bb2 - - - F2 - - -", "C3 - - - G2 - - -",
        "F3 - - - C3 - - -", "D3 - - - A2 - - -", "Bb2 - - - C3 - - -", "F3 - - - - - . .",
      ],
    },
    drums: null,
  },
  // 플레이: "털실 숲 산책" — 통통 튀는 산책 곡 (C장조)
  stage: {
    bpm: 132,
    melody: {
      type: "square", vol: 0.16,
      bars: [
        "E5 G5 C6 G5 E5 - G5 .", "A5 G5 E5 C5 E5 - . .", "F5 A5 C6 A5 F5 - A5 .", "G5 B5 D6 B5 G5 - . .",
        "E5 G5 C6 G5 E5 - G5 A5", "C6 B5 A5 E5 A5 - . .", "F5 A5 G5 B5 D6 - B5 .", "C6 - G5 - C6 - . .",
      ],
    },
    bass: {
      type: "triangle", vol: 0.34,
      bars: [
        "C3 C4 C3 C4 C3 C4 C3 C4", "A2 A3 A2 A3 A2 A3 A2 A3", "F2 F3 F2 F3 F2 F3 F2 F3", "G2 G3 G2 G3 G2 G3 G2 G3",
        "C3 C4 C3 C4 C3 C4 C3 C4", "A2 A3 A2 A3 A2 A3 A2 A3", "F2 F3 F2 F3 G2 G3 G2 G3", "C3 C4 G2 G3 C3 - . .",
      ],
    },
    // k = kick, s = snare, h = hi-hat, . = nothing (one character per eighth note)
    drums: "khshkhsh",
  },
};

const STEPS = 64;
const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
function freq(name) {
  const m = /^([A-G])(b|#)?(\d)$/.exec(name);
  if (!m) throw new Error(`bad note ${name}`);
  const midi = 12 * (Number(m[3]) + 1) + NOTE[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0);
  return 440 * 2 ** ((midi - 69) / 12);
}

/** Turn bar strings into [{step, len, f}] note events. */
function parse(part) {
  const tokens = part.bars.join(" ").trim().split(/\s+/);
  if (tokens.length !== STEPS) throw new Error(`track needs ${STEPS} steps, got ${tokens.length}`);
  const events = [];
  tokens.forEach((t, i) => {
    if (t === "-" || t === ".") return;
    let len = 1;
    while (tokens[i + len] === "-") len++;
    events[i] = { len, f: freq(t) };
  });
  return events;
}
for (const song of Object.values(SONGS)) {
  song.melodyEv = parse(song.melody);
  song.bassEv = parse(song.bass);
}

/* ---------- playback ---------- */
let out = null;      // gain (on/off + volume)
let filter = null;   // lowpass for the "muffled in the shade" effect
let current = null;  // { song, bpmMul, step, nextTime }
let wanted = null;   // { name, bpmMul } — what should be playing
let timer = null;
let boost = 1;       // tempo boost (last 10 seconds)
let paused = false;
let startTimer = 0;

function ensureGraph() {
  const { ctx, musicBus } = audio();
  if (!ctx || out) return ctx;
  filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 18000;
  out = ctx.createGain();
  out.gain.value = enabled ? 0.55 : 0;
  filter.connect(out).connect(musicBus);
  return ctx;
}

function voice(ctx, type, f, t, dur, vol) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.value = f;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.setValueAtTime(vol, t + Math.max(0.02, dur * 0.7));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(filter);
  o.start(t);
  o.stop(t + dur + 0.02);
}

let noiseBuf = null;
function drum(ctx, kind, t) {
  if (kind === "k") {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    g.gain.setValueAtTime(0.5, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    o.connect(g).connect(filter);
    o.start(t); o.stop(t + 0.16);
    return;
  }
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = noiseBuf;
  f.type = kind === "h" ? "highpass" : "bandpass";
  f.frequency.value = kind === "h" ? 7000 : 1800;
  const len = kind === "h" ? 0.04 : 0.12;
  g.gain.setValueAtTime(kind === "h" ? 0.08 : 0.22, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  src.connect(f).connect(g).connect(filter);
  src.start(t); src.stop(t + len + 0.01);
}

function tick() {
  const { ctx } = audio();
  if (!ctx || !current || paused) return;
  const { song } = current;
  const stepDur = 60 / (song.bpm * current.bpmMul * boost) / 2; // eighth note
  while (current.nextTime < ctx.currentTime + 0.12) {
    const i = current.step, t = current.nextTime;
    const silent = !enabled || isMuted(); // keep time, but don't build notes nobody hears
    const m = song.melodyEv[i], b = song.bassEv[i];
    if (m && !silent) voice(ctx, song.melody.type, m.f, t, m.len * stepDur * 0.95, song.melody.vol);
    if (b && !silent) voice(ctx, song.bass.type, b.f, t, b.len * stepDur * 0.9, song.bass.vol);
    if (song.drums && !silent) {
      const k = song.drums[i % song.drums.length];
      if (k !== ".") drum(ctx, k, t);
    }
    current.step = (i + 1) % STEPS;
    current.nextTime += stepDur;
  }
}

function startWanted() {
  const ctx = ensureGraph();
  if (!ctx || !wanted) return;
  current = { song: SONGS[wanted.name], name: wanted.name, bpmMul: wanted.bpmMul, step: 0, nextTime: ctx.currentTime + 0.05 };
  paused = false;
  if (!timer) timer = setInterval(tick, 25);
  tick();
}

/** Play a track ("title" | "stage") from the start; bpmMul speeds it up; delay in seconds. */
export function play(name, { bpmMul = 1, delay = 0 } = {}) {
  clearTimeout(startTimer);
  wanted = { name, bpmMul };
  lowTime = false; powered = false; boost = 1;
  setMuffled(false);
  current = null;
  startTimer = 0;
  const go = () => { startTimer = 0; onUnlock(startWanted); };
  if (delay > 0) startTimer = setTimeout(go, delay * 1000); else go();
}

/** Keep playing if this track is already on, otherwise start it. */
export function ensure(name) {
  if (wanted?.name === name && (current || startTimer)) return;
  play(name);
}

export function stop() {
  clearTimeout(startTimer);
  startTimer = 0;
  wanted = null;
  current = null;
}

export function pause() { paused = true; }
export function resume() {
  const { ctx } = audio();
  if (current && ctx) current.nextTime = ctx.currentTime + 0.05;
  paused = false;
}

/** Last-10-seconds tempo boost, and a bigger one while invincible. */
let lowTime = false, powered = false;
const applyBoost = () => { boost = powered ? 1.3 : lowTime ? 1.15 : 1; };
export function setBoost(on) { lowTime = on; applyBoost(); }
export function setPower(on) { if (on !== powered) { powered = on; applyBoost(); } }

/** Inside a shade zone the music sounds muffled, as if behind a wall. */
let muffled = false;
export function setMuffled(on) {
  if (on === muffled) return;
  muffled = on;
  const { ctx } = audio();
  if (!ctx || !filter) return;
  filter.frequency.setTargetAtTime(on ? 550 : 18000, ctx.currentTime, 0.12);
  out.gain.setTargetAtTime(enabled ? (on ? 0.35 : 0.55) : 0, ctx.currentTime, 0.12);
}

export const isEnabled = () => enabled;
export function setEnabled(v) {
  enabled = v;
  try { localStorage.setItem(MUSIC_KEY, v ? "0" : "1"); } catch { /* ignore */ }
  const { ctx } = audio();
  if (ctx && out) out.gain.setTargetAtTime(v ? (muffled ? 0.35 : 0.55) : 0, ctx.currentTime, 0.05);
}
