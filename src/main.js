// 모찌의 털실 숲 탈출 — Agent D (Game Developer)
import { submitScore, topScores, isOnline } from "./ranking.js";
import { sfx, unlock as unlockAudio, isMuted, setMuted } from "./sound.js";
import * as music from "./music.js";

/* ------------------------------------------------------------------ *
 * Config (game-design.md v1.0)
 * ------------------------------------------------------------------ */
const STAGES = [
  { size: 9, time: 25, enemies: 2, chasers: 0, spikes: 0, holes: 0, dark: null, keyInDark: false },
  // stage 2: one big shade zone, far from the start
  { size: 13, time: 40, enemies: 5, chasers: 0, spikes: 3, holes: 0, dark: { mode: "single", size: 7 }, keyInDark: true },
  // stage 3: four small shade zones, one in each quarter of the maze
  { size: 17, time: 60, enemies: 8, chasers: 0, spikes: 5, holes: 2, dark: { mode: "quadrants", size: 4 }, keyInDark: true },
  { size: 19, time: 70, enemies: 9, chasers: 1, spikes: 6, holes: 3, dark: { mode: "single", size: 8 }, keyInDark: true },
  { size: 21, time: 80, enemies: 10, chasers: 2, spikes: 8, holes: 4, dark: { mode: "quadrants", size: 5 }, keyInDark: true },
];
const MAX_HEARTS = 5; // one set of hearts for the whole run — clearing a stage does not refill them
const COOKIES_PER_STAGE = 10; // same food, same count, same points on every stage
const STAGE_TEMPO = [1, 1.05, 1.1, 1.15, 1.2]; // play music speeds up a little each stage
// spike plate: down -> warning -> up (hurts); trap door: closed -> warning -> open (instant death)
const SPIKE_CYCLE = { down: 1.8, warn: 0.4, up: 0.8 };
const HOLE_CYCLE = { closed: 2.5, warn: 0.6, open: 1.2 };
const CHASER_SPEED = 3.6;  // tiles per second (Mochi: 6.5)
const CHASER_DELAY = 3;    // seconds after the stage starts before chasers appear
const CHASER_STUN = 2;     // seconds a chaser stops after hitting Mochi
// 황금 털실 공: 5 s of invincibility (not against trap doors); touching an enemy then stuns it for 3 s (+200)
const POWER = { from: 1, time: 5, stun: 3, points: 200, warn: 1 }; // "from" = first stage index that has one
const LIGHT_RADIUS = 2.5; // tiles visible around Mochi inside a dark zone
const DARK_FADE = 0.3; // seconds to fade in / out
const SCORE = { cookie: 100, clear: 500, perSecond: 10, perHeart: 300, allClear: 1000 };
const TILE = 16;
const PLAYER_SPEED = 6.5; // tiles per second
const ENEMY_SPEED = 2.6;
const INVULN = 1.5;
const WALL = 1, FLOOR = 0;
const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const SHEET_ROW = { down: 0, left: 1, right: 2, up: 3 };

/* ------------------------------------------------------------------ *
 * DOM
 * ------------------------------------------------------------------ */
const $ = (id) => document.getElementById(id);
const canvas = $("game");
const ctx = canvas.getContext("2d");
const screens = ["title", "card", "pause", "result", "rank"].reduce((o, k) => ((o[k] = $(`screen-${k}`)), o), {});
const hud = $("hud"), dpad = $("dpad");
const isTouch = matchMedia("(pointer: coarse)").matches || "ontouchstart" in window;

function show(name) {
  for (const [k, el] of Object.entries(screens)) el.classList.toggle("hidden", k !== name);
}
function hideScreens() { for (const el of Object.values(screens)) el.classList.add("hidden"); }

let toastTimer = 0;
function toast(msg, ms = 1400) {
  const t = $("toast");
  t.textContent = msg;
  t.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add("hidden"), ms);
}

/* ------------------------------------------------------------------ *
 * Assets
 * ------------------------------------------------------------------ */
const IMG = {};
function loadImages(names) {
  return Promise.all(names.map((n) => new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => { IMG[n] = im; res(); };
    im.onerror = () => rej(new Error(`이미지를 못 불러왔어요: ${n}`));
    im.src = `assets/${n}.png`;
  })));
}

/* ------------------------------------------------------------------ *
 * Maze generation
 * ------------------------------------------------------------------ */
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function makeMaze(n) {
  const g = Array.from({ length: n }, () => Array(n).fill(WALL));
  const stack = [[1, 1]];
  g[1][1] = FLOOR;
  while (stack.length) {
    const [x, y] = stack[stack.length - 1];
    const opts = shuffle([[2, 0], [-2, 0], [0, 2], [0, -2]])
      .map(([dx, dy]) => [x + dx, y + dy, x + dx / 2, y + dy / 2])
      .filter(([nx, ny]) => nx > 0 && ny > 0 && nx < n - 1 && ny < n - 1 && g[ny][nx] === WALL);
    if (!opts.length) { stack.pop(); continue; }
    const [nx, ny, wx, wy] = opts[0];
    g[wy][wx] = FLOOR;
    g[ny][nx] = FLOOR;
    stack.push([nx, ny]);
  }
  // open a few extra walls so there are loops (less dead-end frustration, room to dodge)
  const candidates = [];
  for (let y = 1; y < n - 1; y++) for (let x = 1; x < n - 1; x++) {
    if (g[y][x] !== WALL) continue;
    const h = g[y][x - 1] === FLOOR && g[y][x + 1] === FLOOR && g[y - 1][x] === WALL && g[y + 1][x] === WALL;
    const v = g[y - 1][x] === FLOOR && g[y + 1][x] === FLOOR && g[y][x - 1] === WALL && g[y][x + 1] === WALL;
    if (h || v) candidates.push([x, y]);
  }
  shuffle(candidates).slice(0, Math.floor(n / 3)).forEach(([x, y]) => (g[y][x] = FLOOR));
  return g;
}

function bfs(g, sx, sy) {
  const n = g.length;
  const dist = Array.from({ length: n }, () => Array(n).fill(-1));
  const prev = Array.from({ length: n }, () => Array(n).fill(null));
  const q = [[sx, sy]];
  dist[sy][sx] = 0;
  for (let i = 0; i < q.length; i++) {
    const [x, y] = q[i];
    for (const [dx, dy] of Object.values(DIRS)) {
      const nx = x + dx, ny = y + dy;
      if (g[ny]?.[nx] === FLOOR && dist[ny][nx] < 0) {
        dist[ny][nx] = dist[y][x] + 1;
        prev[ny][nx] = [x, y];
        q.push([nx, ny]);
      }
    }
  }
  return { dist, prev };
}

function floorCells(g) {
  const cells = [];
  g.forEach((row, y) => row.forEach((v, x) => v === FLOOR && cells.push([x, y])));
  return cells;
}

/* ------------------------------------------------------------------ *
 * Game state
 * ------------------------------------------------------------------ */
let state = "title"; // title | card | play | pause | over
let stageIdx = 0;
let level = null;
let run = null; // totals over a whole run

function newRun() {
  run = { hearts: MAX_HEARTS, cookies: 0, clears: 0, timeBonus: 0, score: 0 };
}

function buildLevel(idx, attempt = 0) {
  const cfg = STAGES[idx];
  const n = cfg.size;
  const g = makeMaze(n);
  const start = [1, 1];
  const fromStart = bfs(g, ...start).dist;
  const cells = floorCells(g);

  // exit = farthest cell from start
  let exit = start;
  for (const c of cells) if (fromStart[c[1]][c[0]] > fromStart[exit[1]][exit[0]]) exit = c;
  const fromExit = bfs(g, ...exit).dist;

  // dark zones ("그늘 숲"): square areas that never cover the start or the exit (1-tile margin)
  const dark = Array.from({ length: n }, () => Array(n).fill(false));
  const zones = [];
  const clearOf = (x0, y0, sz) => [start, exit].every(([x, y]) => !(x >= x0 - 1 && x <= x0 + sz && y >= y0 - 1 && y <= y0 + sz));
  if (cfg.dark?.mode === "single") {
    // every valid spot, sorted by distance of the zone centre from the start; pick one of the farthest
    const sz = cfg.dark.size, spots = [];
    for (let y0 = 1; y0 + sz <= n - 1; y0++) for (let x0 = 1; x0 + sz <= n - 1; x0++) {
      if (clearOf(x0, y0, sz)) spots.push({ x0, y0, sz, d: Math.hypot(x0 + sz / 2 - start[0], y0 + sz / 2 - start[1]) });
    }
    spots.sort((a, b) => b.d - a.d);
    if (spots.length) zones.push(spots[Math.floor(Math.random() * Math.min(3, spots.length))]);
  } else if (cfg.dark?.mode === "quadrants") {
    const sz = cfg.dark.size, mid = Math.floor(n / 2);
    const ranges = [[1, mid - 1], [mid + 1, n - 2]]; // inner cells of each half, column/row "mid" stays a gap
    for (const [ya, yb] of ranges) for (const [xa, xb] of ranges) {
      const spots = [];
      for (let y0 = ya; y0 + sz - 1 <= yb; y0++) for (let x0 = xa; x0 + sz - 1 <= xb; x0++) {
        if (clearOf(x0, y0, sz)) spots.push({ x0, y0, sz });
      }
      if (spots.length) zones.push(spots[Math.floor(Math.random() * spots.length)]);
    }
  }
  for (const { x0, y0, sz } of zones) for (let y = y0; y < y0 + sz; y++) for (let x = x0; x < x0 + sz; x++) dark[y][x] = true;
  // the key must sit in the shade: if this maze left no room for the zones, make a new maze
  const wantZones = cfg.dark?.mode === "single" ? 1 : cfg.dark?.mode === "quadrants" ? 4 : 0;
  if (zones.length < wantZones) return buildLevel(idx, attempt);

  // key = cell that is far from both start and exit (forces a detour);
  // on stages with keyInDark the key is always inside a dark zone
  const keyPool = cfg.keyInDark && zones.length ? cells.filter(([x, y]) => dark[y][x]) : cells;
  let key = null, best = -1;
  for (const [x, y] of keyPool) {
    if ((x === exit[0] && y === exit[1]) || (x === start[0] && y === start[1])) continue;
    const s = Math.min(fromStart[y][x], fromExit[y][x]) + Math.random() * 0.5;
    if (s > best) { best = s; key = [x, y]; }
  }

  const used = new Set([start, exit, key].map(([x, y]) => `${x},${y}`));
  const free = shuffle(cells.filter(([x, y]) => !used.has(`${x},${y}`) && fromStart[y][x] > 1));
  const cookies = free.slice(0, COOKIES_PER_STAGE).map(([x, y]) => ({ x, y, got: false }));

  // enemies: ping-pong along short paths, placed so that there is ALWAYS a route
  // start -> key -> exit that never touches a cell any enemy walks on.
  const enemies = [];
  const patrol = new Set(); // cells some enemy walks on
  const k = (x, y) => `${x},${y}`;
  const reaches = (from, to) => {
    const seen = new Set([k(...from)]);
    const q = [from];
    for (let i = 0; i < q.length; i++) {
      const [x, y] = q[i];
      if (x === to[0] && y === to[1]) return true;
      for (const [dx, dy] of Object.values(DIRS)) {
        const nx = x + dx, ny = y + dy, key2 = k(nx, ny);
        if (g[ny]?.[nx] === FLOOR && !seen.has(key2) && !patrol.has(key2)) { seen.add(key2); q.push([nx, ny]); }
      }
    }
    return false;
  };
  const safeRouteExists = () => reaches(start, key) && reaches(key, exit);
  const forbidden = new Set([k(...start), k(...key), k(...exit)]);
  const spawnable = shuffle(cells.filter(([x, y]) => fromStart[y][x] >= 5 && !forbidden.has(k(x, y))));
  for (const c of spawnable) {
    if (enemies.length >= cfg.enemies) break;
    if (patrol.has(k(...c))) continue;
    const { dist, prev } = bfs(g, ...c);
    const targets = shuffle(cells.filter(([x, y]) => dist[y][x] >= 3 && dist[y][x] <= 7));
    for (const t of targets.slice(0, 6)) {
      const path = [];
      for (let cur = t; cur; cur = prev[cur[1]][cur[0]]) path.unshift(cur);
      // keep enemies away from the start, off the start/key/exit cells, and off each other's paths
      if (path.some(([x, y]) => fromStart[y][x] < 3 || forbidden.has(k(x, y)) || patrol.has(k(x, y)))) continue;
      path.forEach(([x, y]) => patrol.add(k(x, y)));
      if (!safeRouteExists()) { path.forEach(([x, y]) => patrol.delete(k(x, y))); continue; }
      enemies.push({ path, i: 0, dir: 1, t: 0, px: path[0][0], py: path[0][1], stun: 0 });
      break;
    }
  }
  // not enough room for every enemy in this maze: try a new maze (give up after 60 tries)
  if (enemies.length < cfg.enemies && attempt < 60) return buildLevel(idx, attempt + 1);

  // traps: never on start/key/exit/cookies, never right next to the start, one per cell.
  // They are timed (safe part of every cycle), so they never make a stage impossible.
  const cookieCells = new Set(cookies.map((c) => k(c.x, c.y)));
  const trapCells = shuffle(cells.filter(([x, y]) => fromStart[y][x] >= 3 && !forbidden.has(k(x, y)) && !cookieCells.has(k(x, y))));
  const traps = [];
  const want = [...Array(cfg.spikes).fill("spike"), ...Array(cfg.holes).fill("hole")];
  for (const type of want) {
    const c = trapCells.find(([x, y]) => !traps.some((t) => Math.abs(t.x - x) + Math.abs(t.y - y) < 2));
    if (!c) break;
    trapCells.splice(trapCells.indexOf(c), 1);
    const cycle = type === "spike" ? SPIKE_CYCLE.down + SPIKE_CYCLE.warn + SPIKE_CYCLE.up : HOLE_CYCLE.closed + HOLE_CYCLE.warn + HOLE_CYCLE.open;
    traps.push({ type, x: c[0], y: c[1], offset: Math.random() * cycle, last: null });
  }

  // 황금 털실 공: one per stage from stage 2, placed where it is risky to fetch
  let power = null;
  if (idx >= POWER.from) {
    const trapSet = new Set(traps.map((t) => k(t.x, t.y)));
    const near = (x, y, set) => Object.values(DIRS).some(([dx, dy]) => set.has(k(x + dx, y + dy)));
    const spots = cells
      .filter(([x, y]) => fromStart[y][x] >= 5 && !forbidden.has(k(x, y)) && !cookieCells.has(k(x, y)) && !trapSet.has(k(x, y)))
      .map(([x, y]) => ({ x, y, risk: (patrol.has(k(x, y)) ? 2 : 0) + (near(x, y, patrol) ? 1 : 0) + (dark[y][x] ? 2 : 0) + (near(x, y, trapSet) ? 1 : 0) + Math.random() }));
    spots.sort((a, b) => b.risk - a.risk);
    if (spots.length) power = { x: spots[0].x, y: spots[0].y, got: false };
  }

  // chasers appear far from the start
  const far = cells.filter(([x, y]) => !(x === exit[0] && y === exit[1])).sort((a, b) => fromStart[b[1]][b[0]] - fromStart[a[1]][a[0]]);
  const chasers = [];
  for (let i = 0; i < cfg.chasers; i++) {
    const c = far[Math.floor(Math.random() * Math.min(6, far.length))];
    chasers.push({ x: c[0], y: c[1], px: c[0], py: c[1], from: null, to: null, t: 0, moving: false, stun: 0, active: false });
  }

  // tile variants, fixed per level so they do not flicker
  const variant = g.map((row) => row.map((v) => (v === WALL ? (Math.random() < 0.1 ? 4 : 2 + (Math.random() < 0.5 ? 1 : 0)) : (Math.random() < 0.5 ? 0 : 1))));

  return {
    cfg, n, g, exit, key, cookies, enemies, variant, dark, zones, traps, chasers, power,
    powerLeft: 0,
    darkness: 0,
    hasKey: false,
    timeLeft: cfg.time,
    player: { x: start[0], y: start[1], px: start[0], py: start[1], moving: false, from: null, to: null, t: 0, dir: "down", anim: 0 },
    invuln: 0,
    shake: 0,
    floats: [],
    bubble: 0,
    elapsed: 0,
  };
}

/* ------------------------------------------------------------------ *
 * Input
 * ------------------------------------------------------------------ */
const held = []; // stack of held directions, last = newest
let queued = null;

function press(dir) {
  if (!held.includes(dir)) held.push(dir);
  queued = dir;
}
function release(dir) {
  const i = held.indexOf(dir);
  if (i >= 0) held.splice(i, 1);
}
function clearInput() { held.length = 0; queued = null; }

const KEYMAP = {
  ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right",
  KeyW: "up", KeyS: "down", KeyA: "left", KeyD: "right",
};

addEventListener("keydown", (e) => {
  if (document.activeElement?.id === "nickname") return;
  unlockAudio();
  if (e.code === "KeyM") { toggleMute(); return; }
  if (e.code === "KeyB") { toggleMusic(); return; }
  const dir = KEYMAP[e.code];
  if (dir) {
    e.preventDefault();
    if (state === "play") press(dir);
    return;
  }
  if (e.code === "Escape" || e.code === "KeyP") {
    if (state === "play") pause();
    else if (state === "pause") resume();
  }
  if (e.code === "Enter" || e.code === "Space") {
    const visible = Object.values(screens).find((s) => !s.classList.contains("hidden"));
    const primary = visible?.querySelector(".btn.primary");
    if (primary && state !== "play") { e.preventDefault(); primary.click(); }
  }
});
addEventListener("keyup", (e) => { const dir = KEYMAP[e.code]; if (dir) release(dir); });
addEventListener("blur", () => { clearInput(); if (state === "play") pause(); });
document.addEventListener("visibilitychange", () => { if (document.hidden && state === "play") pause(); });

// D-pad (hold to keep walking)
dpad.querySelectorAll(".dp").forEach((b) => {
  const dir = b.dataset.dir;
  const down = (e) => { e.preventDefault(); b.classList.add("active"); if (state === "play") press(dir); };
  const up = (e) => { e.preventDefault(); b.classList.remove("active"); release(dir); };
  b.addEventListener("pointerdown", down);
  b.addEventListener("pointerup", up);
  b.addEventListener("pointercancel", up);
  b.addEventListener("pointerleave", up);
});

// Swipe on the maze: one swipe = keep walking that way until the finger lifts
let swipe = null;
canvas.addEventListener("pointerdown", (e) => { swipe = { x: e.clientX, y: e.clientY, dir: null }; });
canvas.addEventListener("pointermove", (e) => {
  if (!swipe || state !== "play") return;
  const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y;
  if (Math.hypot(dx, dy) < 18) return;
  const dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : (dy > 0 ? "down" : "up");
  if (dir !== swipe.dir) {
    if (swipe.dir) release(swipe.dir);
    press(dir);
    swipe.dir = dir;
  }
  swipe.x = e.clientX; swipe.y = e.clientY;
});
const endSwipe = () => { if (swipe?.dir) release(swipe.dir); swipe = null; };
canvas.addEventListener("pointerup", endSwipe);
canvas.addEventListener("pointercancel", endSwipe);

/* ------------------------------------------------------------------ *
 * Update
 * ------------------------------------------------------------------ */
const walkable = (x, y) => level.g[y]?.[x] === FLOOR;

function tryStartMove(p) {
  const dir = queued || held[held.length - 1];
  queued = null;
  if (!dir) return false;
  p.dir = dir;
  const [dx, dy] = DIRS[dir];
  if (!walkable(p.x + dx, p.y + dy)) return false;
  p.moving = true;
  p.from = [p.x, p.y];
  p.to = [p.x + dx, p.y + dy];
  p.t = 0;
  return true;
}

function onArrive(p) {
  for (const c of level.cookies) {
    if (!c.got && c.x === p.x && c.y === p.y) {
      c.got = true;
      run.cookies++;
      addScore(SCORE.cookie, p.x, p.y);
      sfx.cookie();
    }
  }
  const pw = level.power;
  if (pw && !pw.got && pw.x === p.x && pw.y === p.y) {
    pw.got = true;
    level.powerLeft = POWER.time;
    toast(`✨ 무적 ${POWER.time}초!`);
    sfx.power();
  }
  if (!level.hasKey && p.x === level.key[0] && p.y === level.key[1]) {
    level.hasKey = true;
    $("key-icon").src = "assets/key.png";
    $("hud-key").classList.add("got");
    toast("🔑 문이 열렸어!");
    sfx.key();
  }
  if (p.x === level.exit[0] && p.y === level.exit[1]) {
    if (level.hasKey) stageClear();
    else if (level.bubble <= 0) { level.bubble = 1.2; sfx.locked(); }
  }
}

function addScore(v, x, y) {
  run.score += v;
  level.floats.push({ text: `+${v}`, x: x + 0.5, y: y + 0.2, t: 0 });
  updateHud();
}

/** Current phase of a trap: spike "down" | "warn" | "up", hole "closed" | "warn" | "open". */
function trapState(trap, time) {
  if (trap.type === "spike") {
    const c = SPIKE_CYCLE, p = (time + trap.offset) % (c.down + c.warn + c.up);
    return p < c.down ? "down" : p < c.down + c.warn ? "warn" : "up";
  }
  const c = HOLE_CYCLE, p = (time + trap.offset) % (c.closed + c.warn + c.open);
  return p < c.closed ? "closed" : p < c.closed + c.warn ? "warn" : "open";
}

/** Next step from (x,y) toward (tx,ty) along the maze (BFS). */
function stepToward(x, y, tx, ty) {
  if (x === tx && y === ty) return null;
  const n = level.n, prev = new Map(), q = [[tx, ty]];
  prev.set(`${tx},${ty}`, null);
  for (let i = 0; i < q.length; i++) {
    const [cx, cy] = q[i];
    if (cx === x && cy === y) break;
    for (const [dx, dy] of Object.values(DIRS)) {
      const nx = cx + dx, ny = cy + dy, kk = `${nx},${ny}`;
      if (nx >= 0 && ny >= 0 && nx < n && ny < n && level.g[ny][nx] === FLOOR && !prev.has(kk)) { prev.set(kk, [cx, cy]); q.push([nx, ny]); }
    }
  }
  return prev.get(`${x},${y}`) || null; // searched from the target, so the stored parent is the next step
}

function update(dt) {
  const L = level;
  L.elapsed += dt;
  L.timeLeft -= dt;
  if (L.timeLeft <= 0) { L.timeLeft = 0; updateHud(); return gameOver("시간 초과!"); }

  // player
  const p = L.player;
  let budget = dt * PLAYER_SPEED;
  if (!p.moving) tryStartMove(p);
  while (p.moving && budget > 0) {
    const step = Math.min(budget, 1 - p.t);
    p.t += step;
    budget -= step;
    p.anim += step;
    if (p.t >= 1) {
      [p.x, p.y] = p.to;
      p.moving = false;
      onArrive(p);
      if (state !== "play") return;
      if (!tryStartMove(p)) break;
    }
  }
  if (p.moving) {
    p.px = p.from[0] + (p.to[0] - p.from[0]) * p.t;
    p.py = p.from[1] + (p.to[1] - p.from[1]) * p.t;
  } else { p.px = p.x; p.py = p.y; p.anim = 0; }

  // enemies
  for (const e of L.enemies) {
    if (e.stun > 0) { e.stun -= dt; continue; }
    e.t += dt * ENEMY_SPEED;
    while (e.t >= 1) {
      e.t -= 1;
      e.i += e.dir;
      if (e.i <= 0 || e.i >= e.path.length - 1) { e.i = Math.max(0, Math.min(e.path.length - 1, e.i)); e.dir *= -1; }
    }
    const a = e.path[e.i], b = e.path[Math.max(0, Math.min(e.path.length - 1, e.i + e.dir))];
    e.px = a[0] + (b[0] - a[0]) * e.t;
    e.py = a[1] + (b[1] - a[1]) * e.t;
    if (Math.hypot(e.px - p.px, e.py - p.py) < 0.7) {
      if (L.powerLeft > 0) bonk(e);
      else if (L.invuln <= 0) hit("enemy");
    }
    if (state !== "play") return;
  }

  // chasers (화난 콜록이): appear after a delay, then walk toward Mochi one tile at a time
  for (const c of L.chasers) {
    if (!c.active) { if (L.elapsed >= CHASER_DELAY) { c.active = true; sfx.growl(); } else continue; }
    if (c.stun > 0) { c.stun -= dt; continue; }
    let budget = dt * CHASER_SPEED;
    while (budget > 0) {
      if (!c.moving) {
        const nxt = stepToward(c.x, c.y, p.x, p.y);
        if (!nxt) break;
        c.from = [c.x, c.y]; c.to = nxt; c.t = 0; c.moving = true;
      }
      const step = Math.min(budget, 1 - c.t);
      c.t += step; budget -= step;
      if (c.t >= 1) { [c.x, c.y] = c.to; c.moving = false; }
    }
    c.px = c.moving ? c.from[0] + (c.to[0] - c.from[0]) * c.t : c.x;
    c.py = c.moving ? c.from[1] + (c.to[1] - c.from[1]) * c.t : c.y;
    if (Math.hypot(c.px - p.px, c.py - p.py) < 0.7) {
      if (L.powerLeft > 0) bonk(c);
      else if (L.invuln <= 0) { c.stun = CHASER_STUN; hit("chaser"); }
    }
    if (state !== "play") return;
  }

  // traps
  const pcx = Math.round(p.px), pcy = Math.round(p.py);
  for (const tr of L.traps) {
    const st = trapState(tr, L.elapsed);
    if (st !== tr.last) {
      const near = Math.abs(tr.x - pcx) + Math.abs(tr.y - pcy) <= 4;
      if (near && st === "warn") sfx.trapWarn();
      if (near && st === "up") sfx.spike();
      tr.last = st;
    }
    if (tr.x !== pcx || tr.y !== pcy) continue;
    if (st === "open") { sfx.fall(); return gameOver("구멍에 빠졌어!"); }
    if (st === "up" && L.invuln <= 0 && L.powerLeft <= 0) hit("spike");
    if (state !== "play") return;
  }

  const inDark = L.dark[Math.round(p.py)][Math.round(p.px)];
  if (inDark && !L.wasInDark) sfx.darkIn();
  L.wasInDark = inDark;
  music.setMuffled(inDark);
  L.darkness = Math.max(0, Math.min(1, L.darkness + (inDark ? dt : -dt) / DARK_FADE));

  if (L.powerLeft > 0) {
    L.powerLeft = Math.max(0, L.powerLeft - dt);
    if (L.powerLeft === 0) toast("무적 끝!", 900);
  }
  music.setPower(L.powerLeft > 0);
  L.invuln = Math.max(0, L.invuln - dt);
  L.shake = Math.max(0, L.shake - dt);
  L.bubble = Math.max(0, L.bubble - dt);
  L.floats = L.floats.filter((f) => (f.t += dt) < 0.9);
  updateHud();
}

/** While invincible: knock an enemy out for a few seconds and score points. */
function bonk(e) {
  if (e.stun > 0) return;
  e.stun = POWER.stun;
  e.moving = false;
  sfx.bonk();
  addScore(POWER.points, e.px, e.py);
  run.bonks = (run.bonks || 0) + 1;
}

const HIT_MSG = { enemy: "콜록! 먼지 뭉치에 부딪혔어", chaser: "화난 콜록이한테 잡혔어!", spike: "앗, 가시!" };
function hit(source = "enemy") {
  run.hearts--;
  level.invuln = INVULN;
  level.shake = 0.3;
  if (navigator.vibrate) navigator.vibrate(80);
  if (run.hearts > 0) sfx.hit();
  updateHud();
  if (run.hearts <= 0) gameOver("하트를 모두 잃었어…");
  else toast(HIT_MSG[source]);
}

/* ------------------------------------------------------------------ *
 * Render
 * ------------------------------------------------------------------ */
let scale = 1;
let darkCanvas = null;

function resize() {
  if (!level) return;
  const px = level.n * TILE;
  const hudH = hud.classList.contains("hidden") ? 0 : hud.offsetHeight;
  const padH = dpad.classList.contains("hidden") ? 0 : dpad.offsetHeight;
  const availW = innerWidth - 24;
  const availH = innerHeight - hudH - padH - 24;
  let k = Math.min(availW, availH) / px;
  if (k >= 2) k = Math.floor(k); // integer scale keeps pixels crisp
  k = Math.max(k, 0.5);
  scale = k;
  const dpr = window.devicePixelRatio || 1;
  canvas.style.width = `${Math.round(px * k)}px`;
  canvas.style.height = `${Math.round(px * k)}px`;
  canvas.width = Math.round(px * k * dpr);
  canvas.height = Math.round(px * k * dpr);
}
addEventListener("resize", resize);

function sprite(img, sx, sy, x, y) {
  ctx.drawImage(img, sx, sy, 16, 16, Math.round(x * TILE), Math.round(y * TILE), 16, 16);
}

function render() {
  if (!level) return;
  const L = level;
  const dpr = window.devicePixelRatio || 1;
  const k = (canvas.width / (L.n * TILE));
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  let ox = 0, oy = 0;
  if (L.shake > 0) { ox = (Math.random() - 0.5) * 3; oy = (Math.random() - 0.5) * 3; }
  ctx.setTransform(k, 0, 0, k, ox * k, oy * k);
  ctx.imageSmoothingEnabled = false;

  const t = performance.now() / 1000;
  for (let y = 0; y < L.n; y++) for (let x = 0; x < L.n; x++) {
    const v = L.dark[y][x] && L.g[y][x] === FLOOR ? 5 : L.variant[y][x];
    sprite(IMG.tiles, v * 16, 0, x, y);
    if (L.dark[y][x] && L.g[y][x] === WALL) {
      ctx.fillStyle = "rgba(60, 40, 95, 0.45)";
      ctx.fillRect(x * TILE, y * TILE, TILE, TILE);
    }
  }
  // traps
  const SPR = { down: 0, warn: 1, up: 2, closed: 3, open: 5 };
  for (const tr of L.traps) {
    const st = trapState(tr, L.elapsed);
    const frame = tr.type === "hole" && st === "warn" ? 4 : SPR[st];
    const jig = st === "warn" ? (Math.random() - 0.5) * 0.08 : 0;
    sprite(IMG.traps, frame * 16, 0, tr.x + jig, tr.y);
  }
  // door
  sprite(IMG.door, L.hasKey ? 16 : 0, 0, L.exit[0], L.exit[1]);
  // key (bobbing + sparkle)
  if (!L.hasKey) sprite(IMG.key, 0, 0, L.key[0], L.key[1] + Math.sin(t * 4) * 0.06);
  // cookies
  for (const c of L.cookies) if (!c.got) sprite(IMG.cookie, 0, 0, c.x, c.y + Math.sin(t * 3 + c.x) * 0.05);
  // enemies
  const ef = Math.floor(t * 4) % 2;
  if (L.power && !L.power.got) sprite(IMG.yarn, (Math.floor(t * 3) % 2) * 16, 0, L.power.x, L.power.y - Math.abs(Math.sin(t * 5)) * 0.15);
  for (const e of L.enemies) {
    ctx.globalAlpha = e.stun > 0 ? 0.45 : 1;
    sprite(IMG.kollok, (e.stun > 0 ? 0 : ef) * 16, 0, e.px, e.py);
    ctx.globalAlpha = 1;
  }
  for (const c of L.chasers) {
    if (!c.active) continue;
    ctx.globalAlpha = c.stun > 0 ? 0.45 : 1;
    sprite(IMG.angry, (c.stun > 0 ? 0 : Math.floor(t * 6) % 2) * 16, 0, c.px, c.py);
    ctx.globalAlpha = 1;
  }
  // player
  const p = L.player;
  if (L.powerLeft > 0 && (L.powerLeft > POWER.warn || Math.floor(L.powerLeft * 8) % 2 === 0)) {
    const cx = (p.px + 0.5) * TILE, cy = (p.py + 0.5) * TILE, r = TILE * 1.25, hue = (t * 360) % 360;
    const g = ctx.createRadialGradient(cx, cy, 3, cx, cy, r);
    g.addColorStop(0, `hsla(${hue}, 100%, 75%, 1)`);
    g.addColorStop(0.55, `hsla(${(hue + 60) % 360}, 100%, 65%, 0.75)`);
    g.addColorStop(1, `hsla(${(hue + 120) % 360}, 100%, 60%, 0)`);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = `hsl(${(hue + 180) % 360}, 100%, 65%)`;
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(cx, cy, TILE * 0.8, 0, Math.PI * 2); ctx.stroke();
  }
  const visible = L.invuln <= 0 || Math.floor(L.invuln * 10) % 2 === 0;
  if (visible) {
    const frame = p.moving || p.anim > 0 ? Math.floor(p.anim * 2) % 4 : 0;
    sprite(IMG.mochi, frame * 16, SHEET_ROW[p.dir] * 16, p.px, p.py);
  }

  // darkness: everything except a soft circle around Mochi goes black
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (L.darkness > 0) {
    if (!darkCanvas || darkCanvas.width !== canvas.width || darkCanvas.height !== canvas.height) {
      darkCanvas = document.createElement("canvas");
      darkCanvas.width = canvas.width;
      darkCanvas.height = canvas.height;
    }
    const d = darkCanvas.getContext("2d");
    d.globalCompositeOperation = "source-over";
    d.clearRect(0, 0, darkCanvas.width, darkCanvas.height);
    d.fillStyle = `rgba(10, 6, 20, ${L.darkness})`;
    d.fillRect(0, 0, darkCanvas.width, darkCanvas.height);
    const cx = (p.px + 0.5) * TILE * k + ox * k, cy = (p.py + 0.5) * TILE * k + oy * k;
    const r = LIGHT_RADIUS * TILE * k;
    const grad = d.createRadialGradient(cx, cy, r * 0.55, cx, cy, r);
    grad.addColorStop(0, "rgba(0,0,0,1)");
    grad.addColorStop(1, "rgba(0,0,0,0)");
    d.globalCompositeOperation = "destination-out";
    d.fillStyle = grad;
    d.beginPath(); d.arc(cx, cy, r, 0, Math.PI * 2); d.fill();
    ctx.drawImage(darkCanvas, 0, 0);
  }

  // text (drawn at device resolution so it stays sharp)
  ctx.setTransform(1, 0, 0, 1, ox * k, oy * k);
  const fs = Math.max(11 * dpr, Math.round(TILE * k * 0.55));
  ctx.font = `700 ${fs}px Galmuri11, sans-serif`;
  ctx.textAlign = "center";
  ctx.lineJoin = "round";
  for (const f of L.floats) {
    const a = 1 - f.t / 0.9;
    ctx.globalAlpha = a;
    const X = f.x * TILE * k, Y = (f.y - f.t * 0.9) * TILE * k;
    ctx.lineWidth = Math.max(3, fs / 4);
    ctx.strokeStyle = "#4a3550"; ctx.strokeText(f.text, X, Y);
    ctx.fillStyle = "#ffd45c"; ctx.fillText(f.text, X, Y);
  }
  ctx.globalAlpha = 1;
  if (L.bubble > 0) {
    const msg = "열쇠가 필요해!";
    const X = (p.px + 0.5) * TILE * k, Y = (p.py - 0.25) * TILE * k;
    const w = ctx.measureText(msg).width + fs;
    ctx.fillStyle = "#fff8f0"; ctx.strokeStyle = "#4a3550"; ctx.lineWidth = Math.max(2, fs / 6);
    const bx = Math.min(Math.max(X - w / 2, 2), canvas.width - w - 2);
    ctx.beginPath(); ctx.roundRect(bx, Y - fs * 1.4, w, fs * 1.6, fs * 0.4); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#4a3550"; ctx.fillText(msg, bx + w / 2, Y - fs * 0.15);
  }
}

/* ------------------------------------------------------------------ *
 * HUD
 * ------------------------------------------------------------------ */
let lastTickSec = null;
function updateHud() {
  const hearts = $("hud-hearts");
  const want = Array.from({ length: MAX_HEARTS }, (_, i) => i).map((i) => (i < run.hearts ? "heart" : "heart_empty")).join();
  if (hearts.dataset.v !== want) {
    hearts.dataset.v = want;
    hearts.innerHTML = want.split(",").map((n) => `<img src="assets/${n}.png" alt="" />`).join("");
  }
  const secs = Math.ceil(level?.timeLeft ?? 0);
  if (state === "play" && secs <= 10 && secs > 0 && secs !== lastTickSec) sfx.tick();
  lastTickSec = secs;
  if (state === "play") music.setBoost(secs <= 10);
  $("time-val").textContent = secs;
  $("hud-time").classList.toggle("danger", secs <= 10);
  $("score-val").textContent = run.score;
}

/* ------------------------------------------------------------------ *
 * Flow
 * ------------------------------------------------------------------ */
function startRun() {
  newRun();
  stageIdx = 0;
  startStage();
}

function startStage() {
  level = buildLevel(stageIdx);
  clearInput();
  $("key-icon").src = "assets/key_grey.png";
  $("hud-key").classList.remove("got");
  hud.classList.remove("hidden");
  $("stage-wrap").classList.remove("hidden");
  dpad.classList.toggle("hidden", !isTouch);
  resize();
  updateHud();
  $("card-title").textContent = `STAGE ${stageIdx + 1}`;
  $("card-time").textContent = `제한 시간 ${level.cfg.time}초`;
  const NEW_THING = { 1: "⚠️ 가시 발판이 올라올 때 밟으면 하트 −1\n✨ 황금 털실 공을 먹으면 5초 무적", 2: "⚠️ 함정문이 열릴 때 빠지면 바로 끝!", 3: "⚠️ 화난 콜록이가 쫓아와! 멈추지 마" };
  $("card-new").textContent = NEW_THING[stageIdx] || "";
  state = "card";
  show("card");
  music.play("stage", { bpmMul: STAGE_TEMPO[stageIdx] });
  setTimeout(() => { if (state === "card") { state = "play"; hideScreens(); } }, 1500);
}

function stageClear() {
  run.clears++;
  const bonus = Math.floor(level.timeLeft) * SCORE.perSecond;
  run.timeBonus += bonus;
  run.score += SCORE.clear + bonus;
  updateHud();
  if (stageIdx < STAGES.length - 1) {
    toast(`STAGE ${stageIdx + 1} 클리어! +${SCORE.clear + bonus}`);
    music.stop();
    sfx.clear();
    stageIdx++;
    state = "card";
    setTimeout(startStage, 900);
  } else {
    run.score += run.hearts * SCORE.perHeart + SCORE.allClear;
    music.stop();
    sfx.ending();
    finish(true);
  }
}

function gameOver(reason) {
  toast(reason, 1800);
  music.stop();
  sfx.gameOver();
  finish(false);
}

function finish(won) {
  state = "over";
  clearInput();
  $("result-title").textContent = won ? "🏠 집에 도착!" : "게임 오버";
  const rows = [
    [`생선 쿠키 ${run.cookies}개`, run.cookies * SCORE.cookie],
    [`스테이지 클리어 ${run.clears}회`, run.clears * SCORE.clear],
    ["남은 시간 보너스", run.timeBonus],
  ];
  if (run.bonks) rows.push([`콜록이 기절 ${run.bonks}번`, run.bonks * POWER.points]);
  if (won) rows.push([`남은 하트 ${run.hearts}개`, run.hearts * SCORE.perHeart], ["완주 보너스", SCORE.allClear]);
  $("result-table").innerHTML = rows.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join("");
  $("result-total").textContent = run.score;
  $("submit-msg").textContent = "";
  $("btn-submit").disabled = false;
  $("nickname").value = localStorage.getItem("mochi-nick") || "";
  resultCatDir = won ? "down" : "up";
  music.play("title", { delay: won ? 1.9 : 1.2 });
  setTimeout(() => {
    hud.classList.add("hidden");
    dpad.classList.add("hidden");
    show("result");
  }, won ? 300 : 900);
}

function pause() {
  state = "pause";
  clearInput();
  music.pause();
  show("pause");
}
function resume() {
  state = "play";
  hideScreens();
  music.resume();
  last = performance.now();
}

let lastSubmittedId = null;
async function showRanking() {
  show("rank");
  $("rank-mode").textContent = isOnline() ? "불러오는 중…" : "온라인 랭킹 연결 전이라 이 기기의 기록만 보여요.";
  const list = $("rank-list");
  list.innerHTML = "";
  try {
    const rows = await topScores();
    if (isOnline()) $("rank-mode").textContent = "전체 플레이어 랭킹";
    list.innerHTML = rows.length
      ? rows.map((r, i) => `<li class="${r.id === lastSubmittedId ? "me" : ""}"><span>${i + 1}. ${escapeHtml(r.nickname)}</span><b>${r.score}</b></li>`).join("")
      : `<li class="empty">아직 기록이 없어요. 첫 번째 주인공이 되어 보세요!</li>`;
  } catch (err) {
    console.error(err);
    $("rank-mode").textContent = "랭킹을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.";
  }
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

document.querySelectorAll("button").forEach((b) => b.addEventListener("pointerdown", () => {
  unlockAudio();
  if (!b.classList.contains("dp") && !b.classList.contains("sound-btn") && !b.classList.contains("music-btn")) sfx.click();
}));
canvas.addEventListener("pointerdown", unlockAudio);
document.addEventListener("pointerdown", unlockAudio); // any first tap starts the title music

function toggleMute() {
  unlockAudio();
  setMuted(!isMuted());
  syncMuteButtons();
  if (!isMuted()) sfx.click();
}
function syncMuteButtons() {
  document.querySelectorAll(".sound-btn").forEach((b) => {
    b.textContent = isMuted() ? "🔇" : "🔊";
    b.setAttribute("aria-label", isMuted() ? "소리 켜기" : "소리 끄기");
  });
}
document.querySelectorAll(".sound-btn").forEach((b) => (b.onclick = toggleMute));
syncMuteButtons();

function toggleMusic() {
  unlockAudio();
  music.setEnabled(!music.isEnabled());
  syncMusicButtons();
}
function syncMusicButtons() {
  document.querySelectorAll(".music-btn").forEach((b) => {
    b.classList.toggle("off", !music.isEnabled());
    b.setAttribute("aria-label", music.isEnabled() ? "배경음악 끄기" : "배경음악 켜기");
  });
}
document.querySelectorAll(".music-btn").forEach((b) => (b.onclick = toggleMusic));
syncMusicButtons();

$("btn-start").onclick = startRun;
$("btn-rank-title").onclick = () => { lastSubmittedId = null; showRanking(); };
$("btn-rank-title2").onclick = () => { state = "title"; music.ensure("title"); $("stage-wrap").classList.add("hidden"); show("title"); };
$("btn-rank-retry").onclick = startRun;
$("btn-retry").onclick = startRun;
$("btn-resume").onclick = resume;
$("btn-quit").onclick = () => { state = "title"; music.play("title"); $("stage-wrap").classList.add("hidden"); hud.classList.add("hidden"); dpad.classList.add("hidden"); show("title"); };
$("pause-btn").onclick = () => { if (state === "play") pause(); };
$("name-form").onsubmit = async (e) => {
  e.preventDefault();
  const nick = $("nickname").value.trim().slice(0, 10);
  if (!nick) return;
  $("btn-submit").disabled = true;
  $("submit-msg").textContent = "등록 중…";
  try {
    localStorage.setItem("mochi-nick", nick);
    const row = await submitScore(nick, run.score, run.clears + (run.clears < STAGES.length ? 1 : 0));
    lastSubmittedId = row.id;
    showRanking();
  } catch (err) {
    console.error(err);
    $("submit-msg").textContent = "등록에 실패했어요. 다시 눌러 주세요.";
    $("btn-submit").disabled = false;
  }
};

/* ------------------------------------------------------------------ *
 * Little cats on the title/result screens
 * ------------------------------------------------------------------ */
let resultCatDir = "down";
function drawMiniCat(id, dir, walking) {
  const c = $(id);
  if (c.closest(".screen").classList.contains("hidden")) return;
  const g = c.getContext("2d");
  g.imageSmoothingEnabled = false;
  g.clearRect(0, 0, c.width, c.height);
  const frame = walking ? Math.floor(performance.now() / 160) % 4 : 0;
  g.drawImage(IMG.mochi, frame * 16, SHEET_ROW[dir] * 16, 16, 16, 0, 0, c.width, c.height);
}

/* ------------------------------------------------------------------ *
 * Main loop
 * ------------------------------------------------------------------ */
let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (state === "play") update(dt);
  render();
  drawMiniCat("title-cat", "down", true);
  drawMiniCat("result-cat", resultCatDir, true);
  requestAnimationFrame(loop);
}

loadImages(["mochi", "kollok", "angry", "traps", "yarn", "tiles", "door", "key", "key_grey", "cookie", "heart", "heart_empty", "clock"])
  .then(() => { show("title"); music.play("title"); requestAnimationFrame(loop); })
  .catch((err) => { document.body.innerHTML = `<p style="padding:24px">${err.message}</p>`; });

// test hook (used by QA scripts only)
window.__mochi = { get state() { return state; }, get level() { return level; }, get run() { return run; }, STAGES, build: buildLevel, trapState, goStage: (i) => { newRun(); stageIdx = i; startStage(); } };
