'use client';
import { paperSea } from './paper';
import { useCallback, useEffect, useRef, useState } from 'react';

/* Oil Run: snake at sea. A Trogon-teal tugboat collects floating oil barrels; each one adds a barge on the towline.
   Edges wrap around. Islands, your own barges and the sea's hazards end the run.
   Mediterranean (easy, islands only) · Red Sea (medium, drone strikes with fair warning) · Strait of Hormuz (hard, mines and fast boats).
   Paper cut-out style, like the other Trogon games. Logical canvas 480x720. */

type Sea = 'med' | 'red' | 'hormuz';
type Mode = 'menu' | 'play' | 'paused' | 'over';
type Dir = 0 | 1 | 2 | 3; // up, right, down, left
const W = 480, H = 720, CELL = 24, COLS = 20, ROWS = 27, BY = 64;
const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];
const SEAS: Record<Sea, { name: string; level: string; step: number; min: number; islands: number }> = {
  med: { name: 'Mediterranean Sea', level: 'Easy', step: 165, min: 85, islands: 5 },
  red: { name: 'Red Sea', level: 'Medium', step: 140, min: 75, islands: 4 },
  hormuz: { name: 'Strait of Hormuz', level: 'Hard', step: 118, min: 62, islands: 5 },
};
const PAL = {
  med: { top: ['#5cc3e0', '#0f2a52'], bot: ['#2f9fc8', '#0b1f40'], sand: ['#f2dcae', '#5a5070'], green: ['#7fb069', '#2a4434'], rock: ['#d9c49a', '#4b4462'] },
  red: { top: ['#2f8fbf', '#0c2148'], bot: ['#1f6fa3', '#081a38'], sand: ['#e8b77c', '#5a4662'], green: ['#c99a62', '#4a3a52'], rock: ['#c98a5a', '#4e3c56'] },
  hormuz: { top: ['#3f8a9e', '#0c2236'], bot: ['#2b6f82', '#08182a'], sand: ['#cbb48e', '#4a4458'], green: ['#9c8a6c', '#3a3446'], rock: ['#8f7e68', '#36303f'] },
} as const;

/* ---------- helpers ---------- */
export function rng(seed: number) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
export function mix(a: string, b: string, t: number) {
  const p = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const A = p(a), B = p(b); return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(',')})`;
}
const col = (s: Sea, k: keyof typeof PAL.med, n: number) => mix(PAL[s][k][0], PAL[s][k][1], n);
export function shadow(ctx: CanvasRenderingContext2D, blur = 8, dx = 2, dy = 4, color = 'rgba(20,25,40,.38)') { ctx.shadowColor = color; ctx.shadowBlur = blur; ctx.shadowOffsetX = dx; ctx.shadowOffsetY = dy; }
export function noShadow(ctx: CanvasRenderingContext2D) { ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0; }
export function makeCanvas(w: number, h: number) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
const key = (x: number, y: number) => y * COLS + x;
const cx = (x: number) => x * CELL + CELL / 2, cy = (y: number) => BY + y * CELL + CELL / 2;
const wrap = (v: number, n: number) => ((v % n) + n) % n;

/* ---------- islands (random paper islands, always leaving open water connected) ---------- */
function makeIslands(sea: Sea, seed: number): Set<number> {
  for (let attempt = 0; attempt < 30; attempt++) {
    const r = rng(seed + attempt * 7919), land = new Set<number>();
    for (let i = 0; i < SEAS[sea].islands; i++) {
      let x = Math.floor(r() * COLS), y = Math.floor(r() * ROWS);
      const size = 3 + Math.floor(r() * (sea === 'med' ? 6 : 5));
      for (let k = 0; k < size; k++) { land.add(key(x, y)); const d = Math.floor(r() * 4); x = Math.max(1, Math.min(COLS - 2, x + DX[d])); y = Math.max(1, Math.min(ROWS - 2, y + DY[d])); }
    }
    // keep the start area (centre, heading up) clear
    for (let y = 9; y <= 20; y++) for (let x = 7; x <= 12; x++) land.delete(key(x, y));
    // all water must be reachable
    const water = COLS * ROWS - land.size, seen = new Set<number>([key(10, 15)]), stack = [key(10, 15)];
    while (stack.length) { const k = stack.pop()!, x = k % COLS, y = Math.floor(k / COLS); for (let d = 0; d < 4; d++) { const nk = key(wrap(x + DX[d], COLS), wrap(y + DY[d], ROWS)); if (!land.has(nk) && !seen.has(nk)) { seen.add(nk); stack.push(nk); } } }
    if (seen.size === water) return land;
  }
  return new Set();
}
function islandLayer(sea: Sea, land: Set<number>, night: number) {
  const out = makeCanvas(W, H), o = out.getContext('2d')!, r = rng(land.size * 31 + 7);
  const disc = (ctx: CanvasRenderingContext2D, fill: string, rad: number) => {
    ctx.fillStyle = fill; ctx.beginPath();
    for (const k of land) { const gx = k % COLS, gy = Math.floor(k / COLS); ctx.moveTo(cx(gx) + rad, cy(gy)); ctx.arc(cx(gx), cy(gy), rad, 0, Math.PI * 2); }
    ctx.fill();
  };
  // pale shallow water around the land
  o.globalAlpha = 0.45; disc(o, mix('#bfe9ef', '#2b4a6a', night), CELL * 1.0); o.globalAlpha = 1;
  // the island itself is one paper sheet with its own shadow
  const sheet = makeCanvas(W, H), x = sheet.getContext('2d')!;
  disc(x, col(sea, 'sand', night), CELL * 0.8);
  // the green is its own smaller paper layer on top of the sand, with its own little shadow
  x.save(); shadow(x, 3, 0.8, 1.6, night > 0.5 ? 'rgba(0,0,10,.5)' : 'rgba(60,40,15,.32)'); disc(x, col(sea, 'green', night), CELL * 0.6); x.restore();
  for (const k of land) { // palms, rocks, small houses (lit at night)
    const gx = k % COLS, gy = Math.floor(k / COLS), v = r();
    if (v < 0.22) { x.fillStyle = sea === 'med' ? mix('#ffffff', '#9a96b0', night) : col(sea, 'rock', night); x.fillRect(cx(gx) - 5, cy(gy) - 4, 10, 8); x.fillStyle = sea === 'med' ? mix('#3f7fc0', '#2b3c6b', night) : mix('#a0623a', '#3a2c38', night); x.fillRect(cx(gx) - 6, cy(gy) - 7, 12, 3); if (night > 0.5) { x.fillStyle = '#ffd77a'; x.fillRect(cx(gx) - 2, cy(gy) - 1, 3, 3); } }
    else if (v < 0.42) { x.fillStyle = mix('#7a5a3a', '#2e2430', night); x.fillRect(cx(gx) - 1, cy(gy) - 6, 2, 9); x.fillStyle = mix('#4f8a4a', '#1f3328', night); for (let a = 0; a < 5; a++) { x.beginPath(); x.ellipse(cx(gx) + Math.cos(a * 1.26) * 5, cy(gy) - 7 + Math.sin(a * 1.26) * 2, 6, 2, a * 1.26, 0, Math.PI * 2); x.fill(); } }
    else if (v < 0.6) { x.fillStyle = col(sea, 'rock', night); x.beginPath(); x.ellipse(cx(gx) + 3, cy(gy) + 2, 5, 3.5, 0.3, 0, Math.PI * 2); x.fill(); }
  }
  // the island pops off the water: a wide soft shadow it floats on, then a tight one along the cut edge
  o.save(); shadow(o, 12, 2, 6, night > 0.5 ? 'rgba(0,0,10,.5)' : 'rgba(10,40,60,.3)'); o.drawImage(sheet, 0, 0); o.restore();
  o.save(); shadow(o, 1.5, 0.5, 1.4, night > 0.5 ? 'rgba(0,0,10,.6)' : 'rgba(10,40,60,.42)'); o.drawImage(sheet, 0, 0); o.restore();
  return out;
}

/* ---------- pieces drawn each frame ---------- */
function drawTug(ctx: CanvasRenderingContext2D, x: number, y: number, ang: number, n: number, bird: HTMLCanvasElement | null, t: number) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang); shadow(ctx, 5, 2, 3);
  // hull (pointing right before rotation)
  ctx.fillStyle = mix('#0e6462', '#1c8a86', n * 0.4); ctx.beginPath(); ctx.moveTo(-13, -9); ctx.lineTo(7, -9); ctx.quadraticCurveTo(16, -8, 17, 0); ctx.quadraticCurveTo(16, 8, 7, 9); ctx.lineTo(-13, 9); ctx.quadraticCurveTo(-15, 0, -13, -9); ctx.fill(); noShadow(ctx);
  ctx.fillStyle = mix('#1e2a2a', '#0d1515', n); ctx.fillRect(-14, -9.5, 26, 2); ctx.fillRect(-14, 7.5, 26, 2); // fenders
  ctx.fillStyle = mix('#fffdf6', '#c9c6d8', n); ctx.fillRect(-7, -5.5, 11, 11); // cabin
  ctx.fillStyle = mix('#2c3e50', '#ffd77a', n > 0.5 ? 0.9 : 0); ctx.fillRect(1, -4, 2.5, 8); // bridge windows (lit at night)
  ctx.fillStyle = mix('#d34a3a', '#a23a32', n); ctx.fillRect(-11, -2.5, 4, 5); // funnel
  if (bird) { ctx.save(); ctx.rotate(-Math.PI / 2); ctx.globalAlpha = 0.95; ctx.drawImage(bird, -6, 4.5, 12, 12 * bird.height / bird.width); ctx.restore(); }
  ctx.restore();
  // a puff of smoke from the funnel
  const k = (t * 0.02) % 1; ctx.globalAlpha = (1 - k) * 0.5; ctx.fillStyle = n > 0.5 ? '#6a6a80' : '#e8e4dc';
  ctx.beginPath(); ctx.arc(x - Math.cos(ang) * (9 + k * 10), y - Math.sin(ang) * (9 + k * 10) - k * 4, 2.5 + k * 3, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
}
export function drawBarge(ctx: CanvasRenderingContext2D, x: number, y: number, ang: number, n: number, i: number) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang); shadow(ctx, 4, 1.5, 3);
  ctx.fillStyle = mix(i % 2 ? '#7a4a32' : '#6a3e2c', '#2e2230', n * 0.8); ctx.beginPath(); ctx.roundRect(-10.5, -8.5, 21, 17, 3); ctx.fill(); noShadow(ctx);
  ctx.fillStyle = mix('#3a3a40', '#16161c', n); for (const dx of [-5, 4.5]) { ctx.beginPath(); ctx.ellipse(dx, 0, 4.2, 6, 0, 0, Math.PI * 2); ctx.fill(); } // oil tanks
  ctx.fillStyle = mix('#8a8a92', '#3a3a46', n); for (const dx of [-5, 4.5]) { ctx.beginPath(); ctx.ellipse(dx - 1, -1.5, 1.4, 2, 0, 0, Math.PI * 2); ctx.fill(); }
  ctx.restore();
}
export function drawBarrel(ctx: CanvasRenderingContext2D, x: number, y: number, t: number, gold: boolean, n: number, fade = 1) {
  const bob = Math.sin(t * 0.08 + x) * 1.5;
  ctx.save(); ctx.globalAlpha = fade; ctx.translate(x, y + bob);
  ctx.strokeStyle = n > 0.5 ? 'rgba(160,190,230,.35)' : 'rgba(255,255,255,.55)'; ctx.lineWidth = 1.2; const rip = (t * 0.03) % 1; // ripple
  ctx.beginPath(); ctx.ellipse(0, 7, 9 + rip * 6, 3 + rip * 2, 0, 0, Math.PI * 2); ctx.globalAlpha = fade * (1 - rip); ctx.stroke(); ctx.globalAlpha = fade;
  if (gold) { const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 18); g.addColorStop(0, 'rgba(255,220,120,.6)'); g.addColorStop(1, 'rgba(255,220,120,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 18, 0, Math.PI * 2); ctx.fill(); }
  shadow(ctx, 4, 1.5, 2.5);
  ctx.fillStyle = gold ? '#e8b931' : mix('#2a2a30', '#141418', n); ctx.beginPath(); ctx.roundRect(-6.5, -8, 13, 16, 2.5); ctx.fill(); noShadow(ctx);
  ctx.fillStyle = gold ? '#fff1b0' : mix('#c0392b', '#7a2a24', n); ctx.fillRect(-6.5, -4.5, 13, 2); ctx.fillRect(-6.5, 2.5, 13, 2);
  ctx.fillStyle = gold ? '#a7801c' : mix('#e8e4dc', '#9a96b0', n); ctx.beginPath(); ctx.moveTo(0, -2); ctx.quadraticCurveTo(2.2, 0.6, 0, 1.8); ctx.quadraticCurveTo(-2.2, 0.6, 0, -2); ctx.fill(); // oil drop
  ctx.restore();
}
export function drawMine(ctx: CanvasRenderingContext2D, x: number, y: number, t: number, n: number, scale: number) {
  ctx.save(); ctx.translate(x, y + Math.sin(t * 0.07 + x) * 1.2); ctx.scale(scale, scale); shadow(ctx, 4, 1.5, 2.5);
  ctx.fillStyle = mix('#2b2f2c', '#121514', n); ctx.beginPath(); ctx.arc(0, 0, 7, 0, Math.PI * 2); ctx.fill(); noShadow(ctx);
  ctx.strokeStyle = mix('#2b2f2c', '#121514', n); ctx.lineWidth = 2; ctx.lineCap = 'round';
  for (let a = 0; a < 8; a++) { const an = a * Math.PI / 4; ctx.beginPath(); ctx.moveTo(Math.cos(an) * 6, Math.sin(an) * 6); ctx.lineTo(Math.cos(an) * 10, Math.sin(an) * 10); ctx.stroke(); }
  ctx.fillStyle = (Math.floor(t / 20) % 2) ? '#ff4d3a' : '#7a2a22'; ctx.beginPath(); ctx.arc(0, 0, 2, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
export function drawPatrol(ctx: CanvasRenderingContext2D, x: number, y: number, ang: number, n: number) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
  ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.beginPath(); ctx.moveTo(-12, -6); ctx.lineTo(-40, -12); ctx.lineTo(-40, 12); ctx.lineTo(-12, 6); ctx.fill(); // wake
  shadow(ctx, 4, 1.5, 2.5); ctx.fillStyle = mix('#5d6b5a', '#263026', n); ctx.beginPath(); ctx.moveTo(-12, -6); ctx.lineTo(8, -6); ctx.lineTo(15, 0); ctx.lineTo(8, 6); ctx.lineTo(-12, 6); ctx.closePath(); ctx.fill(); noShadow(ctx);
  ctx.fillStyle = mix('#3a4438', '#161c16', n); ctx.fillRect(-4, -3.5, 7, 7); ctx.fillStyle = '#1a1a1a'; ctx.fillRect(4, -1, 9, 2); // cabin + gun
  ctx.restore();
}
export function drawDrone(ctx: CanvasRenderingContext2D, x: number, y: number, n: number) {
  ctx.save(); ctx.translate(x, y); shadow(ctx, 6, 3, 6, 'rgba(0,0,0,.35)'); ctx.fillStyle = mix('#cfcfc8', '#6a6a78', n);
  ctx.beginPath(); ctx.moveTo(0, 10); ctx.lineTo(-15, -6); ctx.lineTo(-3, -3); ctx.lineTo(0, -12); ctx.lineTo(3, -3); ctx.lineTo(15, -6); ctx.closePath(); ctx.fill();
  ctx.restore();
}
export type Burst = { x: number; y: number; t: number; max: number; size: number };
export function drawBurst(ctx: CanvasRenderingContext2D, b: Burst) {
  if (b.t < 0) return;
  const k = b.t / b.max, R = (12 + 30 * b.size) * Math.min(1, k * 4) * (1 - k * 0.25);
  ctx.save(); ctx.globalAlpha = Math.min(1, (1 - k) * 1.6); shadow(ctx, 8, 2, 4, 'rgba(90,20,0,.35)');
  for (const [cc, s] of [['#d8342a', 1], ['#f7892a', 0.74], ['#ffd34d', 0.48], ['#fff6d0', 0.22]] as [string, number][]) {
    ctx.fillStyle = cc; ctx.beginPath(); const spikes = 10, r0 = R * s;
    for (let i = 0; i <= spikes * 2; i++) { const a = (i / (spikes * 2)) * Math.PI * 2 + b.x, rad = i % 2 ? r0 * 0.62 : r0; ctx.lineTo(b.x + Math.cos(a) * rad, b.y + Math.sin(a) * rad); }
    ctx.closePath(); ctx.fill(); noShadow(ctx);
  }
  ctx.restore();
}
function makeGrain() {
  const g = makeCanvas(W, H), x = g.getContext('2d')!, r = rng(42);
  for (let i = 0; i < 9000; i++) { x.fillStyle = `rgba(60,70,90,${r() * 0.06})`; x.fillRect(r() * W, r() * H, 1 + r(), 1 + r()); }
  return g;
}

/* ---------- sound ---------- */
export function makeSound() {
  let ac: AudioContext | null = null;
  const ctx = () => (ac ??= new (window.AudioContext || (window as any).webkitAudioContext)());
  const tone = (f: number, d: number, type: OscillatorType = 'sine', vol = 0.1, slide = 0) => {
    const a = ctx(), o = a.createOscillator(), g = a.createGain(); o.type = type; o.frequency.setValueAtTime(f, a.currentTime);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, f + slide), a.currentTime + d);
    g.gain.setValueAtTime(vol, a.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + d); o.connect(g).connect(a.destination); o.start(); o.stop(a.currentTime + d);
  };
  const noise = (d: number, vol = 0.25, freq = 600) => {
    const a = ctx(), b = a.createBuffer(1, a.sampleRate * d, a.sampleRate), data = b.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(); f.type = 'lowpass'; f.frequency.value = freq; g.gain.value = vol;
    s.buffer = b; s.connect(f).connect(g).connect(a.destination); s.start();
  };
  return {
    pick: () => tone(520, 0.08, 'triangle', 0.08, 300),
    gold: () => { [660, 880, 1100].forEach((f, i) => setTimeout(() => tone(f, 0.12, 'triangle', 0.07), i * 70)); },
    turn: () => tone(300, 0.03, 'sine', 0.03),
    warn: () => tone(880, 0.12, 'square', 0.04),
    boom: () => { noise(0.6, 0.3, 450); tone(90, 0.35, 'sine', 0.16, -40); },
    horn: () => tone(150, 0.5, 'sawtooth', 0.06),
  };
}

/* ============================================================ */
type Best = Partial<Record<Sea, number>>;
type Seg = { x: number; y: number; px: number; py: number; d: Dir };
type Strike = { x: number; y: number; t: number; warn: number; hit: boolean };
type Boat = { x: number; y: number; d: Dir; px: number; py: number; warn: number };
type Mine = { x: number; y: number; t: number };

export function OilRun({ initialBest, shareUrl }: { initialBest: Best; shareUrl: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [mode, setMode] = useState<Mode>('menu');
  const [sea, setSea] = useState<Sea>('med');
  const [result, setResult] = useState({ score: 0, length: 0, why: '' });
  const [best, setBest] = useState<Best>(initialBest);
  const bestRef = useRef(best); bestRef.current = best;
  const [newBest, setNewBest] = useState(false);
  const [muted, setMuted] = useState(true);
  const mutedRef = useRef(true);
  const [copied, setCopied] = useState(false);
  const sound = useRef<ReturnType<typeof makeSound> | null>(null);
  const bird = useRef<HTMLCanvasElement | null>(null);
  const grain = useRef<HTMLCanvasElement | null>(null);
  const islandArt = useRef<Record<string, HTMLCanvasElement>>({});
  const seaArt = useRef<Record<string, HTMLCanvasElement>>({});
  const reduced = useRef(false);
  const g = useRef({
    mode: 'menu' as Mode, sea: 'med' as Sea, snake: [] as Seg[], dir: 1 as Dir, queue: [] as Dir[], grow: 0,
    acc: 0, stepMs: 160, prog: 1, land: new Set<number>(), landSeed: 1, barrel: null as null | { x: number; y: number },
    gold: null as null | { x: number; y: number; life: number }, score: 0, t: 0, night: 0,
    strikes: [] as Strike[], nextStrike: 0, mines: [] as Mine[], nextMine: 0, boats: [] as Boat[], nextBoat: 0,
    bursts: [] as Burst[], shake: 0, overAt: 0, why: '',
  });

  useEffect(() => {
    try { if (localStorage.getItem('games-muted') === '0') { setMuted(false); mutedRef.current = false; } } catch {}
    reduced.current = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const img = new Image(); img.src = '/games/trogon-bird.png';
    img.onload = () => { const c = makeCanvas(img.width, img.height), x = c.getContext('2d')!; x.drawImage(img, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#ffffff'; x.fillRect(0, 0, c.width, c.height); bird.current = c; };
    grain.current = makeGrain();
    const s = g.current; s.land = makeIslands('med', 11); s.landSeed = 11;
    try { if (localStorage.getItem('or-test') === '1') (window as any).__or = g; } catch {} // hook for automated tests only
  }, []);
  const play = (k: keyof ReturnType<typeof makeSound>) => { if (mutedRef.current) return; try { sound.current ??= makeSound(); sound.current[k](); } catch {} };

  /* ---------- rules ---------- */
  const occupied = (x: number, y: number, skipTail = false) => { const s = g.current; const n = s.snake.length - (skipTail ? 1 : 0); for (let i = 0; i < n; i++) if (s.snake[i].x === x && s.snake[i].y === y) return true; return false; };
  const freeCell = (avoidHead = 4) => {
    const s = g.current; const h = s.snake[0];
    for (let tries = 0; tries < 400; tries++) {
      const x = Math.floor(Math.random() * COLS), y = Math.floor(Math.random() * ROWS);
      if (s.land.has(key(x, y)) || occupied(x, y) || (s.barrel && s.barrel.x === x && s.barrel.y === y) || s.mines.some(m => m.x === x && m.y === y)) continue;
      if (h && Math.abs(h.x - x) + Math.abs(h.y - y) < avoidHead) continue;
      return { x, y };
    }
    return null;
  };
  // at: where the crash happened. Left out, it's the tug's bow (ran into something); null when the blast is already drawn (drone strike)
  const finish = useCallback((why: string, at?: { x: number; y: number } | null) => {
    const s = g.current; if (s.mode !== 'play') return;
    s.mode = 'over'; s.overAt = performance.now(); s.why = why; setMode('over'); if (at !== null) play('boom');
    const h = at === undefined ? s.snake[0] : at; if (h) s.bursts.push({ x: cx(h.x), y: cy(h.y), t: 0, max: 40, size: 1.2 });
    s.shake = reduced.current ? 0 : 12;
    setResult({ score: s.score, length: s.snake.length - 1, why });
    const prev = bestRef.current[s.sea] ?? 0;
    if (s.score > prev) { setBest(b => ({ ...b, [s.sea]: s.score })); setNewBest(true); } else setNewBest(false);
    fetch('/api/games/score', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ game: 'oil-run', level: s.sea, score: s.score }) })
      .then(r => r.json()).then(j => { if (j.best != null) setBest(b => ({ ...b, [s.sea]: Math.max(j.best, b[s.sea] ?? 0) })); }).catch(() => {});
  }, []);

  const start = useCallback((sv: Sea) => {
    const s = g.current;
    const seed = Math.floor(Math.random() * 1e9);
    s.land = makeIslands(sv, seed); s.landSeed = seed; islandArt.current = {};
    s.snake = [{ x: 10, y: 15, px: 10, py: 16, d: 0 }, { x: 10, y: 16, px: 10, py: 17, d: 0 }, { x: 10, y: 17, px: 10, py: 18, d: 0 }];
    Object.assign(s, { sea: sv, dir: 0 as Dir, queue: [], grow: 0, acc: 0, stepMs: SEAS[sv].step, prog: 1, score: 0, gold: null, strikes: [], mines: [], boats: [], bursts: [], shake: 0,
      nextStrike: 5000, nextMine: 2500, nextBoat: 6000, mode: 'play' as Mode });
    s.barrel = null; s.barrel = freeCell(3);
    setSea(sv); setMode('play'); canvas.current?.focus({ preventScroll: true });
    if (matchMedia('(pointer: coarse)').matches) canvas.current?.closest('.or')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);
  const turn = (d: Dir) => {
    const s = g.current; if (s.mode !== 'play') return;
    const last = s.queue.length ? s.queue[s.queue.length - 1] : s.dir;
    if (d === last || (d + 2) % 4 === last || s.queue.length >= 2) return;
    s.queue.push(d); play('turn');
  };
  /** Hovering a sea in the menu shows that sea behind it. */
  const pause = useCallback((on: boolean) => { const s = g.current; if (on && s.mode === 'play') { s.mode = 'paused'; setMode('paused'); } else if (!on && s.mode === 'paused') { s.mode = 'play'; setMode('play'); canvas.current?.focus({ preventScroll: true }); } }, []);
  const preview = (sv: Sea) => { const s = g.current; if (s.mode !== 'menu') return; s.sea = sv; s.land = makeIslands(sv, 11 + sv.length); s.landSeed = 11 + sv.length; islandArt.current = {}; };

  const step = () => {
    const s = g.current, cfg = SEAS[s.sea];
    if (s.queue.length) s.dir = s.queue.shift()!;
    const h = s.snake[0], nx = wrap(h.x + DX[s.dir], COLS), ny = wrap(h.y + DY[s.dir], ROWS);
    if (s.land.has(key(nx, ny))) return finish('Ran aground on an island.');
    const growing = s.grow > 0 || (s.barrel && s.barrel.x === nx && s.barrel.y === ny) || (s.gold && s.gold.x === nx && s.gold.y === ny);
    if (occupied(nx, ny, !growing)) return finish('Rammed your own barges.');
    if (s.mines.some(m => m.x === nx && m.y === ny && m.t > 200)) return finish('Hit a mine.');
    // move: every piece takes the place of the one ahead
    const prev = s.snake.map(p => ({ ...p }));
    s.snake[0] = { x: nx, y: ny, px: h.x, py: h.y, d: s.dir };
    for (let i = 1; i < s.snake.length; i++) s.snake[i] = { x: prev[i - 1].x, y: prev[i - 1].y, px: prev[i].x, py: prev[i].y, d: prev[i - 1].d };
    if (s.grow > 0) { const tail = prev[prev.length - 1]; s.snake.push({ x: tail.x, y: tail.y, px: tail.x, py: tail.y, d: tail.d }); s.grow--; }
    if (s.barrel && s.barrel.x === nx && s.barrel.y === ny) {
      s.score += 1; s.grow += 1; play('pick'); s.stepMs = Math.max(cfg.min, s.stepMs - 3);
      s.barrel = freeCell(3);
      if (!s.gold && Math.random() < 0.14) { const c2 = freeCell(5); if (c2) s.gold = { ...c2, life: 6000 }; }
    }
    if (s.gold && s.gold.x === nx && s.gold.y === ny) { s.score += 5; s.grow += 1; s.gold = null; play('gold'); }
    // fast boats ram anything they touch
    for (const b of s.boats) if (b.warn <= 0 && s.snake.some(p => p.x === b.x && p.y === b.y)) return finish('Struck by a fast boat.', { x: b.x, y: b.y });
  };

  /* ---------- main loop ---------- */
  useEffect(() => {
    const cv = canvas.current!; const ctx = cv.getContext('2d')!;
    const dpr = Math.min(2, window.devicePixelRatio || 1); cv.width = W * dpr; cv.height = H * dpr;
    let raf = 0, last = performance.now();
    const loop = (now: number) => {
      const s = g.current;
      const ms = s.mode === 'paused' ? 0 : Math.max(0, Math.min(60, now - last)); last = now; // paused: everything holds still
      const f = ms / 16.667; s.t += f;
      s.night += ((document.documentElement.dataset.theme === 'dark' ? 1 : 0) - s.night) * Math.min(1, 0.04 * f);
      const n = s.night, sv = s.sea;

      if (s.mode === 'play') {
        s.acc += ms;
        while (s.acc >= s.stepMs && s.mode === 'play') { s.acc -= s.stepMs; step(); }
        s.prog = Math.min(1, s.acc / s.stepMs);
        if (s.gold) { s.gold.life -= ms; if (s.gold.life <= 0) s.gold = null; }
        // Red Sea: drone strikes, with a clear 2-second warning
        if (sv === 'red') {
          s.nextStrike -= ms;
          if (s.nextStrike <= 0) {
            s.nextStrike = Math.max(2600, 6200 - s.score * 70) + Math.random() * 2000;
            const h = s.snake[0], ahead = 3 + Math.floor(Math.random() * 6);
            const tx = wrap(h.x + DX[s.dir] * ahead + Math.floor(Math.random() * 5) - 2, COLS), ty = wrap(h.y + DY[s.dir] * ahead + Math.floor(Math.random() * 5) - 2, ROWS);
            s.strikes.push({ x: tx, y: ty, t: 0, warn: 2000, hit: false }); play('warn');
          }
          for (const st of s.strikes) {
            st.t += ms;
            if (!st.hit && st.t >= st.warn) {
              st.hit = true; s.bursts.push({ x: cx(st.x) + CELL / 2, y: cy(st.y) + CELL / 2, t: 0, max: 34, size: 1.1 }); play('boom'); s.shake = reduced.current ? 0 : 6;
              const inBlast = (p: { x: number; y: number }) => (p.x === st.x || p.x === wrap(st.x + 1, COLS)) && (p.y === st.y || p.y === wrap(st.y + 1, ROWS));
              if (s.snake.some(inBlast)) finish('Hit by a drone strike.', null); // the strike's own blast is the explosion
              if (s.barrel && inBlast(s.barrel)) s.barrel = freeCell(3);
            }
          }
          s.strikes = s.strikes.filter(st => st.t < st.warn + 700);
        }
        // Strait of Hormuz: mines pop up fast; fast boats cut across
        if (sv === 'hormuz') {
          s.nextMine -= ms;
          if (s.nextMine <= 0 && s.mines.length < 4 + Math.floor(s.score / 3)) { s.nextMine = 1800 + Math.random() * 1800; const c2 = freeCell(3); if (c2) s.mines.push({ ...c2, t: 0 }); }
          for (const m of s.mines) m.t += ms;
          s.nextBoat -= ms;
          if (s.nextBoat <= 0) {
            s.nextBoat = Math.max(2200, 5200 - s.score * 60) + Math.random() * 1500;
            const d = Math.floor(Math.random() * 4) as Dir, horiz = d % 2 === 1;
            const lane = Math.floor(Math.random() * (horiz ? ROWS : COLS));
            const x = horiz ? (d === 1 ? -1 : COLS) : lane, y = horiz ? lane : (d === 2 ? -1 : ROWS);
            s.boats.push({ x, y, d, px: x, py: y, warn: 550 }); play('horn');
          }
          for (const b of s.boats) {
            if (b.warn > 0) { b.warn -= ms; continue; }
            (b as any).acc = ((b as any).acc || 0) + ms;
            while ((b as any).acc >= 70) { (b as any).acc -= 70; b.px = b.x; b.py = b.y; b.x += DX[b.d]; b.y += DY[b.d];
              if (s.snake.some(p => p.x === b.x && p.y === b.y)) { finish('Struck by a fast boat.', { x: b.x, y: b.y }); break; } }
          }
          s.boats = s.boats.filter(b => b.x > -3 && b.x < COLS + 3 && b.y > -3 && b.y < ROWS + 3);
        }
      }
      for (const b of s.bursts) b.t += f; s.bursts = s.bursts.filter(b => b.t < b.max);
      s.shake *= Math.pow(0.86, f);

      /* --- draw --- */
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.save();
      if (s.shake > 0.3) ctx.translate((Math.random() - .5) * s.shake, (Math.random() - .5) * s.shake);
      // water
      // water: layers of cut paper (drawn once per sea and per day/night)
      const wk = `${sv}-${n > 0.5 ? 'n' : 'd'}`;
      if (!seaArt.current[wk]) {
        const c = makeCanvas(W, H), x = c.getContext('2d')!, nn = n > 0.5 ? 1 : 0, t0 = col(sv, 'top', nn), b0 = col(sv, 'bot', nn);
        x.fillStyle = t0; x.fillRect(0, 0, W, H);
        paperSea(x, { x: 0, y: 0, w: W, h: H, band: CELL * 3, start: BY - CELL * 2, shades: [t0, mix(t0, b0, 0.45), mix(t0, b0, 0.2), b0], night: nn > 0, seed: sv.length * 13 });
        seaArt.current[wk] = c;
      }
      ctx.drawImage(seaArt.current[wk], 0, 0, W, H);
      // small paper wave crests drifting by
      const r = rng(5);
      for (let i = 0; i < 18; i++) {
        const wy = BY + r() * (H - BY), wx = ((r() * W + s.t * (0.2 + r() * 0.25)) % (W + 60)) - 30, ww = 6 + r() * 8, yy = wy + Math.sin(s.t * 0.03 + i) * 1.2;
        ctx.save(); shadow(ctx, 2, 0.5, 1, n > 0.5 ? 'rgba(0,0,10,.4)' : 'rgba(10,60,90,.25)'); ctx.fillStyle = n > 0.5 ? 'rgba(150,180,230,.35)' : 'rgba(255,255,255,.9)';
        ctx.beginPath(); ctx.moveTo(wx - ww, yy); ctx.quadraticCurveTo(wx - ww / 2, yy - 4, wx, yy - 1); ctx.quadraticCurveTo(wx + ww / 2, yy - 4, wx + ww, yy); ctx.quadraticCurveTo(wx, yy - 1.5, wx - ww, yy); ctx.fill(); ctx.restore();
      }
      // islands (drawn once per game and per day/night)
      const nk = n > 0.5 ? 'n' : 'd', ik = `${s.landSeed}-${sv}-${nk}`;
      islandArt.current[ik] ??= islandLayer(sv, s.land, n > 0.5 ? 1 : 0);
      ctx.drawImage(islandArt.current[ik], 0, 0, W, H);
      // hazards under the ships
      for (const st of s.strikes) if (!st.hit) { // flashing target
        const k = st.t / st.warn, pulse = 0.5 + 0.5 * Math.sin(st.t * 0.02), x0 = st.x * CELL, y0 = BY + st.y * CELL;
        ctx.fillStyle = `rgba(220,50,40,${0.15 + 0.2 * pulse})`; ctx.fillRect(x0, y0, CELL * 2, CELL * 2);
        ctx.strokeStyle = `rgba(220,50,40,${0.6 + 0.4 * pulse})`; ctx.lineWidth = 2; ctx.setLineDash([5, 4]); ctx.strokeRect(x0 + 1, y0 + 1, CELL * 2 - 2, CELL * 2 - 2); ctx.setLineDash([]);
        ctx.beginPath(); ctx.arc(x0 + CELL, y0 + CELL, 8 + 6 * (1 - k), 0, Math.PI * 2); ctx.stroke();
      }
      for (const m of s.mines) drawMine(ctx, cx(m.x), cy(m.y), s.t, n, Math.min(1, m.t / 200));
      // barrels
      if (s.barrel) drawBarrel(ctx, cx(s.barrel.x), cy(s.barrel.y), s.t, false, n);
      if (s.gold) drawBarrel(ctx, cx(s.gold.x), cy(s.gold.y), s.t, true, n, s.gold.life < 1500 ? (Math.floor(s.gold.life / 120) % 2 ? 0.35 : 1) : 1);
      // the convoy: towlines, barges, then the tug, gliding between cells
      const pos = s.snake.map(p => {
        const jump = Math.abs(p.x - p.px) > 1 || Math.abs(p.y - p.py) > 1; const k = s.mode === 'play' ? s.prog : 1;
        return { x: jump ? cx(p.x) : cx(p.px) + (cx(p.x) - cx(p.px)) * k, y: jump ? cy(p.y) : cy(p.py) + (cy(p.y) - cy(p.py)) * k, a: [-Math.PI / 2, 0, Math.PI / 2, Math.PI][p.d] };
      });
      ctx.strokeStyle = n > 0.5 ? '#8a8aa0' : '#3b2f25'; ctx.lineWidth = 1.4;
      for (let i = 1; i < pos.length; i++) { const a = pos[i - 1], b = pos[i]; if (Math.hypot(a.x - b.x, a.y - b.y) > CELL * 1.6) continue; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
      for (let i = pos.length - 1; i >= 1; i--) drawBarge(ctx, pos[i].x, pos[i].y, pos[i].a, n, i);
      if (pos[0]) {
        ctx.fillStyle = n > 0.5 ? 'rgba(170,200,240,.25)' : 'rgba(255,255,255,.5)'; ctx.beginPath(); ctx.ellipse(pos[0].x - Math.cos(pos[0].a) * 14, pos[0].y - Math.sin(pos[0].a) * 14, 6, 6, 0, 0, Math.PI * 2); ctx.fill(); // wake
        drawTug(ctx, pos[0].x, pos[0].y, pos[0].a, n, bird.current, s.t);
        if (n > 0.5) { const gl = ctx.createRadialGradient(pos[0].x + Math.cos(pos[0].a) * 30, pos[0].y + Math.sin(pos[0].a) * 30, 0, pos[0].x + Math.cos(pos[0].a) * 30, pos[0].y + Math.sin(pos[0].a) * 30, 30); gl.addColorStop(0, 'rgba(255,240,180,.25)'); gl.addColorStop(1, 'rgba(255,240,180,0)'); ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(pos[0].x + Math.cos(pos[0].a) * 30, pos[0].y + Math.sin(pos[0].a) * 30, 30, 0, Math.PI * 2); ctx.fill(); }
      }
      // fast boats (with a short warning arrow at the edge)
      for (const b of s.boats) {
        if (b.warn > 0) {
          const ex = Math.max(10, Math.min(W - 10, cx(Math.max(0, Math.min(COLS - 1, b.x))))), ey = Math.max(BY + 10, Math.min(H - 10, cy(Math.max(0, Math.min(ROWS - 1, b.y)))));
          ctx.save(); ctx.translate(ex, ey); ctx.rotate([-Math.PI / 2, 0, Math.PI / 2, Math.PI][b.d]); ctx.fillStyle = (Math.floor(b.warn / 90) % 2) ? '#ff4d3a' : '#ffd34d';
          ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(-6, -8); ctx.lineTo(-6, 8); ctx.closePath(); ctx.fill(); ctx.restore(); continue;
        }
        const k = Math.min(1, ((b as any).acc || 0) / 70);
        drawPatrol(ctx, cx(b.px) + (cx(b.x) - cx(b.px)) * k, cy(b.py) + (cy(b.y) - cy(b.py)) * k, [-Math.PI / 2, 0, Math.PI / 2, Math.PI][b.d], n);
      }
      // drones diving in during the last moment of the warning
      for (const st of s.strikes) if (!st.hit && st.warn - st.t < 450) { const k = 1 - (st.warn - st.t) / 450; drawDrone(ctx, st.x * CELL + CELL, BY + st.y * CELL + CELL - (1 - k) * 160, n); }
      for (const b of s.bursts) drawBurst(ctx, b);
      // top bar: a paper strip with the sea, score and best
      ctx.save(); shadow(ctx, 8, 0, 3); ctx.fillStyle = mix('#fffaf0', '#262238', n); ctx.fillRect(0, 0, W, BY - 6); ctx.restore();
      ctx.fillStyle = mix('#0e6462', '#4fb3ae', n); ctx.fillRect(0, BY - 8, W, 2);
      const ink = mix('#1f2a2a', '#ecebf4', n), mute = mix('#6b7676', '#9a96b0', n);
      const hx = s.mode === 'play' || s.mode === 'paused' ? 58 : 14; // room for the pause button
      ctx.textAlign = 'left'; ctx.fillStyle = mute; ctx.font = '700 10.5px Merriweather, Georgia, serif'; ctx.fillText(SEAS[sv].name.toUpperCase(), hx, 22);
      ctx.fillStyle = ink; ctx.font = '900 22px Merriweather, Georgia, serif'; ctx.fillText(`${s.score}`, hx, 47);
      ctx.fillStyle = mute; ctx.font = '700 11px Merriweather, Georgia, serif'; ctx.fillText(s.score === 1 ? 'barrel' : 'barrels', hx + 4 + ctx.measureText(`${s.score}`).width * 2.1, 46);
      ctx.textAlign = 'right'; ctx.fillStyle = mute; ctx.fillText(`Best ${(bestRef.current[sv] ?? 0).toLocaleString()}`, W - 56, 22);
      ctx.fillText(`${Math.max(0, s.snake.length - 1)} barges`, W - 56, 44);
      if (grain.current) { ctx.globalCompositeOperation = 'multiply'; ctx.drawImage(grain.current, 0, 0); ctx.globalCompositeOperation = 'source-over'; }
      ctx.restore();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    const vis = () => { last = performance.now(); if (document.hidden) pause(true); }; // switching tabs or apps pauses
    document.addEventListener('visibilitychange', vis);
    return () => { cancelAnimationFrame(raf); document.removeEventListener('visibilitychange', vis); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finish, pause]);

  /* ---------- keyboard ---------- */
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName; if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const s = g.current, k = e.key;
      const map: Record<string, Dir> = { ArrowUp: 0, w: 0, W: 0, ArrowRight: 1, d: 1, D: 1, ArrowDown: 2, s: 2, S: 2, ArrowLeft: 3, a: 3, A: 3 };
      if ((k === 'p' || k === 'P' || k === 'Escape') && (s.mode === 'play' || s.mode === 'paused')) { e.preventDefault(); pause(s.mode === 'play'); return; }
      if (s.mode === 'paused' && k === ' ') { e.preventDefault(); pause(false); return; }
      if (s.mode === 'over' && (k === ' ' || k === 'Enter') && tag !== 'BUTTON') { e.preventDefault(); if (performance.now() - s.overAt > 700) start(s.sea); return; }
      if (k in map && s.mode === 'play') { e.preventDefault(); turn(map[k]); }
    };
    window.addEventListener('keydown', down); return () => window.removeEventListener('keydown', down);
  });

  /* ---------- swipes ---------- */
  const touch = useRef<{ x: number; y: number } | null>(null);
  const onDown = (e: React.PointerEvent) => { if ((e.target as HTMLElement).closest('button,a') || e.pointerType === 'mouse') return; touch.current = { x: e.clientX, y: e.clientY }; };
  const onMove = (e: React.PointerEvent) => {
    const t = touch.current; if (!t) return; const dx = e.clientX - t.x, dy = e.clientY - t.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 22) return;
    turn(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0)); touch.current = { x: e.clientX, y: e.clientY };
  };
  const onUp = () => { touch.current = null; };

  const S = SEAS[sea];
  const shareText = `I hauled ${result.score} barrel${result.score === 1 ? '' : 's'} of oil through the ${S.name} in Oil Run. Can you beat it?`;
  const enc = encodeURIComponent;
  return (
    <div className="or">
      <div className="ft-stage or-stage" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
        <canvas ref={canvas} className="ft-canvas" tabIndex={0} aria-label="Oil Run game. Steer with the arrow keys or WASD, P to pause." />
        {(mode === 'play' || mode === 'paused') && <button className="ft-mute ms-pause" onClick={() => pause(mode === 'play')} aria-label={mode === 'play' ? 'Pause' : 'Resume'} title={mode === 'play' ? 'Pause (P)' : 'Resume (P)'}>{mode === 'play' ? <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><rect x="2.5" y="2" width="3.2" height="10" rx="1" fill="currentColor"/><rect x="8.3" y="2" width="3.2" height="10" rx="1" fill="currentColor"/></svg> : <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M4 2.2v9.6L11.6 7z" fill="currentColor"/></svg>}</button>}
        {mode === 'paused' && <div className="ft-overlay ft-over"><h2>Paused</h2><div className="ft-btns"><button className="btn" onClick={() => pause(false)}>Resume</button><button className="btn ghost" onClick={() => { g.current.mode = 'menu'; setMode('menu'); }}>Quit</button></div></div>}
        <button className="ft-mute" onClick={() => { const m = !muted; setMuted(m); mutedRef.current = m; try { localStorage.setItem('games-muted', m ? '1' : '0'); } catch {} }} aria-label={muted ? 'Turn sound on' : 'Mute sound'} aria-pressed={!muted}>{muted ? '🔇' : '🔊'}</button>
        {mode === 'menu' && (
          <div className="ft-overlay">
            <h2>Oil Run</h2>
            <p>Steer your tug to the oil barrels. Each one adds a barge to your towline. Gold barrels are worth 5. Don’t hit islands, hazards or your own barges.</p>
            <div className="ft-cities" onMouseLeave={() => preview(g.current.sea)}>
              {(Object.keys(SEAS) as Sea[]).map(sv => (
                <button key={sv} className={`ft-city or-${sv}`} onClick={() => start(sv)} onMouseEnter={() => preview(sv)} onFocus={() => preview(sv)}>
                  <strong>{SEAS[sv].name}</strong><span>{SEAS[sv].level}</span><small>Your best: {best[sv] ?? 0}</small>
                </button>))}
            </div>
            <p className="ft-keys"><kbd>←</kbd> <kbd>↑</kbd> <kbd>→</kbd> <kbd>↓</kbd> or <kbd>WASD</kbd> to steer · swipe on phones</p>
          </div>
        )}
        {mode === 'over' && (
          <div className="ft-overlay ft-over">
            <h2>{newBest ? 'New personal best!' : 'Run over'}</h2>
            <p>{result.why}</p>
            <div className="ft-scores"><div><span>Barrels</span><strong>{result.score}</strong></div><div><span>Best · {S.level}</span><strong>{best[sea] ?? result.score}</strong></div><div><span>Barges</span><strong>{result.length}</strong></div></div>
            <div className="ft-btns">
              <button className="btn" onClick={() => start(sea)}>Play again</button>
              <button className="btn ghost" onClick={() => { g.current.mode = 'menu'; setMode('menu'); }}>Change sea</button>
            </div>
            <div className="ft-share">
              <span>Share your score</span>
              <a href={`https://wa.me/?text=${enc(shareText + ' ' + shareUrl)}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>
              <a href={`https://twitter.com/intent/tweet?text=${enc(shareText)}&url=${enc(shareUrl)}`} target="_blank" rel="noopener noreferrer">X</a>
              <button onClick={async () => { if (navigator.share) { try { await navigator.share({ text: shareText, url: shareUrl }); return; } catch {} } await navigator.clipboard.writeText(`${shareText} ${shareUrl}`); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>{copied ? 'Copied' : 'Copy'}</button>
            </div>
          </div>
        )}
      </div>
      <div className="or-pad" aria-label="Steering">
        <span />
        <button onPointerDown={e => { e.preventDefault(); turn(0); }} aria-label="Up">▲</button>
        <span />
        <button onPointerDown={e => { e.preventDefault(); turn(3); }} aria-label="Left">◀</button>
        <button onPointerDown={e => { e.preventDefault(); turn(2); }} aria-label="Down">▼</button>
        <button onPointerDown={e => { e.preventDefault(); turn(1); }} aria-label="Right">▶</button>
      </div>
    </div>
  );
}
