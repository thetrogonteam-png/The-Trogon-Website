'use client';
import { useCallback, useEffect, useRef, useState } from 'react';

/* Siege & Stack. Build the fort wall (falling blocks) before the horde arrives.
   Full rows clear as usual; a row all in one colour draws a rocket from the horde that blows it up (bonus points).
   When the countdown ends, the wall must reach the hold line or the fort falls.
   Paper cut-out style to match Flapping Trogon. Drawn on a 480x760 logical canvas. */

type Level = 'easy' | 'medium' | 'hard';
type Mode = 'menu' | 'ready' | 'play' | 'paused' | 'breach' | 'over';
const W = 480, H = 760;
const COLS = 10, ROWS = 20, HIDDEN = 2, CELL = 28;
const BX = 20, BY = 172; // board top-left (visible area)
const PX = 318, PW = 146; // side panel
const LEVELS: Record<Level, { name: string; tag: string; colors: number; goal: number; gravity: number }> = {
  easy: { name: 'Easy', tag: '3 colours', colors: 3, goal: 6, gravity: 900 },
  medium: { name: 'Medium', tag: '5 colours', colors: 5, goal: 8, gravity: 700 },
  hard: { name: 'Hard', tag: '7 colours', colors: 7, goal: 10, gravity: 520 },
};
const waveSeconds = (wave: number) => Math.max(40, 90 - 10 * (wave - 1));
// Paper block colours; each also carries a small mark so colours can be told apart without colour vision.
const COLORS = ['#d2553b', '#e9b44c', '#1f8a84', '#4a8fd6', '#7aa649', '#8a5aa8', '#e47a9a'];
const MARKS = ['dot', 'diamond', 'bar', 'tri', 'cross', 'square', 'ring'] as const;

/* ---------- pieces ---------- */
type Key = 'I' | 'O' | 'T' | 'S' | 'Z' | 'J' | 'L';
const SHAPES: Record<Key, { n: number; cells: [number, number][] }> = {
  I: { n: 4, cells: [[0, 1], [1, 1], [2, 1], [3, 1]] },
  O: { n: 2, cells: [[0, 0], [1, 0], [0, 1], [1, 1]] },
  T: { n: 3, cells: [[1, 0], [0, 1], [1, 1], [2, 1]] },
  S: { n: 3, cells: [[1, 0], [2, 0], [0, 1], [1, 1]] },
  Z: { n: 3, cells: [[0, 0], [1, 0], [1, 1], [2, 1]] },
  J: { n: 3, cells: [[0, 0], [0, 1], [1, 1], [2, 1]] },
  L: { n: 3, cells: [[2, 0], [0, 1], [1, 1], [2, 1]] },
};
function cellsOf(k: Key, r: number): [number, number][] {
  const { n, cells } = SHAPES[k]; let out = cells;
  for (let i = 0; i < ((r % 4) + 4) % 4; i++) out = out.map(([x, y]) => [n - 1 - y, x] as [number, number]);
  return out;
}
type Piece = { k: Key; r: number; x: number; y: number; c: number };
type Next = { k: Key; c: number };
const KICKS: [number, number][] = [[0, 0], [-1, 0], [1, 0], [0, -1], [-2, 0], [2, 0], [-1, -1], [1, -1]];

/* ---------- small helpers ---------- */
function rng(seed: number) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function mix(a: string, b: string, t: number) {
  const p = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const A = p(a), B = p(b); return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(',')})`;
}
const SHADOW = 'rgba(45,30,15,.38)';
function shadow(ctx: CanvasRenderingContext2D, blur = 10, dx = 3, dy = 6, color = SHADOW) { ctx.shadowColor = color; ctx.shadowBlur = blur; ctx.shadowOffsetX = dx; ctx.shadowOffsetY = dy; }
function noShadow(ctx: CanvasRenderingContext2D) { ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0; }
function makeCanvas(w: number, h: number) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function sheet(target: CanvasRenderingContext2D, draw: (c: CanvasRenderingContext2D) => void, blur = 12, dy = 6) {
  const tmp = makeCanvas(W, H), t = tmp.getContext('2d')!; draw(t);
  target.save(); shadow(target, blur, 3, dy); target.drawImage(tmp, 0, 0); target.restore();
}

/* ---------- pre-rendered paper art ---------- */
/** One sprite per colour (day + night): a paper brick with its shadow baked in. */
function buildBlocks(): HTMLCanvasElement[][] {
  return [0, 1].map(night => COLORS.map((c, i) => {
    const s = makeCanvas(CELL + 10, CELL + 10), x = s.getContext('2d')!;
    const base = night ? mix(c, '#1c1830', 0.28) : c;
    shadow(x, 4, 1.5, 3, 'rgba(30,20,10,.45)'); x.fillStyle = base; rr(x, 4, 3, CELL - 2, CELL - 2, 4); x.fill(); noShadow(x);
    x.fillStyle = mix(c, '#ffffff', night ? 0.12 : 0.32); rr(x, 6, 5, CELL - 6, 5, 2); x.fill(); // light top edge
    x.fillStyle = mix(c, '#000000', 0.22); x.fillRect(6, CELL - 3, CELL - 6, 2); // darker bottom edge
    x.fillStyle = mix(c, '#000000', 0.38); x.strokeStyle = x.fillStyle; x.lineWidth = 2.2;
    const cx = 4 + (CELL - 2) / 2, cy = 3 + (CELL - 2) / 2 + 1, m = MARKS[i];
    x.beginPath();
    if (m === 'dot') x.arc(cx, cy, 3.4, 0, Math.PI * 2), x.fill();
    else if (m === 'diamond') { x.moveTo(cx, cy - 5); x.lineTo(cx + 5, cy); x.lineTo(cx, cy + 5); x.lineTo(cx - 5, cy); x.fill(); }
    else if (m === 'bar') x.fillRect(cx - 6, cy - 1.6, 12, 3.2);
    else if (m === 'tri') { x.moveTo(cx, cy - 5); x.lineTo(cx + 5, cy + 4); x.lineTo(cx - 5, cy + 4); x.fill(); }
    else if (m === 'cross') { x.moveTo(cx - 4, cy - 4); x.lineTo(cx + 4, cy + 4); x.moveTo(cx + 4, cy - 4); x.lineTo(cx - 4, cy + 4); x.stroke(); }
    else if (m === 'square') x.fillRect(cx - 3.5, cy - 3.5, 7, 7);
    else { x.arc(cx, cy, 4.2, 0, Math.PI * 2); x.stroke(); }
    return s;
  }));
}

/** Desert, the fort and the side cards (day + night). */
function buildScene(night: boolean) {
  const c = makeCanvas(W, H), x = c.getContext('2d')!, r = rng(night ? 9 : 5);
  const N = night ? 1 : 0, P = (d: string, n: string) => mix(d, n, N);
  const sky = x.createLinearGradient(0, 0, 0, 120); sky.addColorStop(0, P('#86cdee', '#121838')); sky.addColorStop(1, P('#fde4b8', '#3b3460'));
  x.fillStyle = sky; x.fillRect(0, 0, W, 130);
  if (night) { for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(255,246,216,${0.5 + r() * 0.5})`; const sx = r() * W, sy = r() * 70, z = 1 + r() * 1.6; x.beginPath(); x.moveTo(sx, sy - z * 2); x.lineTo(sx + z * .6, sy); x.lineTo(sx, sy + z * 2); x.lineTo(sx - z * .6, sy); x.fill(); } }
  // paper sun or crescent moon
  x.save(); shadow(x, 10, 3, 5);
  if (!night) { x.fillStyle = '#ffd166'; x.beginPath(); x.arc(400, 38, 22, 0, Math.PI * 2); x.fill(); }
  else { const m = makeCanvas(60, 60), mx = m.getContext('2d')!; mx.fillStyle = '#f6f0dc'; mx.beginPath(); mx.arc(28, 28, 20, 0, Math.PI * 2); mx.fill(); mx.globalCompositeOperation = 'destination-out'; mx.beginPath(); mx.arc(38, 22, 17, 0, Math.PI * 2); mx.fill(); x.drawImage(m, 372, 10); }
  x.restore();
  // far mesas
  sheet(x, t => { t.fillStyle = P('#dc9d66', '#4b3a55'); t.beginPath(); t.moveTo(0, 80);
    const pts: [number, number][] = [[0, 70], [40, 70], [52, 52], [118, 50], [130, 68], [200, 72], [214, 58], [250, 56], [262, 70], [330, 72], [344, 46], [420, 44], [436, 66], [480, 68]];
    pts.forEach(([px, py]) => t.lineTo(px, py)); t.lineTo(W, 130); t.lineTo(0, 130); t.fill(); }, 8, 3);
  // dunes
  sheet(x, t => { t.fillStyle = P('#f0c588', '#5a4968'); t.beginPath(); t.moveTo(0, 96); for (let px = 0; px <= W; px += 20) t.lineTo(px, 90 + Math.sin(px * 0.018) * 8); t.lineTo(W, H); t.lineTo(0, H); t.fill(); }, 10, 4);
  // road to the fort
  x.fillStyle = P('#f7deb0', '#6a5878'); x.beginPath(); x.moveTo(228, 92); x.lineTo(252, 92); x.lineTo(330, 168); x.lineTo(150, 168); x.fill();
  sheet(x, t => { t.fillStyle = P('#e6b273', '#4c3e5c'); t.beginPath(); t.moveTo(0, 128); for (let px = 0; px <= W; px += 20) t.lineTo(px, 124 + Math.sin(px * 0.03 + 1) * 6); t.lineTo(W, H); t.lineTo(0, H); t.fill(); }, 10, 4);
  // little paper scrub
  for (let i = 0; i < 9; i++) { const sx = 20 + r() * 440, sy = 104 + r() * 40; x.fillStyle = P('#7a9a4a', '#2c3a32'); x.beginPath(); x.ellipse(sx, sy, 6, 3, 0, 0, Math.PI * 2); x.ellipse(sx + 5, sy - 2, 4, 3, 0, 0, Math.PI * 2); x.fill(); }
  // the fort: sandbag and concrete frame around the board
  sheet(x, t => {
    t.fillStyle = P('#b99766', '#4a3f52'); t.fillRect(BX - 14, BY - 12, COLS * CELL + 28, ROWS * CELL + 26);
    // sandbag rows on the parapet and sides
    for (let px = BX - 14; px < BX + COLS * CELL + 14; px += 22) for (const yy of [BY - 18, BY - 8]) { t.fillStyle = P('#d8b47c', '#5d5068'); rr(t, px + (yy === BY - 8 ? 11 : 0) - 2, yy, 24, 12, 6); t.fill(); }
    for (let yy = BY; yy < BY + ROWS * CELL + 8; yy += 14) for (const xx of [BX - 16, BX + COLS * CELL + 4]) { t.fillStyle = P('#d1ad74', '#574b62'); rr(t, xx, yy, 14, 12, 5); t.fill(); }
    t.fillStyle = P('#a9a39a', '#3c3846'); t.fillRect(BX - 20, BY - 26, 22, 30); t.fillRect(BX + COLS * CELL - 2, BY - 26, 22, 30); // concrete posts
    t.fillStyle = P('#8f897f', '#2f2c38'); t.fillRect(BX - 20, BY - 26, 22, 5); t.fillRect(BX + COLS * CELL - 2, BY - 26, 22, 5);
  }, 12, 6);
  // recessed board
  x.fillStyle = P('#5c5048', '#1d1a26'); x.fillRect(BX, BY, COLS * CELL, ROWS * CELL);
  const inner = x.createLinearGradient(0, BY, 0, BY + 40); inner.addColorStop(0, 'rgba(0,0,0,.35)'); inner.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = inner; x.fillRect(BX, BY, COLS * CELL, 40);
  x.strokeStyle = 'rgba(255,255,255,.05)'; x.lineWidth = 1;
  for (let i = 1; i < COLS; i++) { x.beginPath(); x.moveTo(BX + i * CELL + .5, BY); x.lineTo(BX + i * CELL + .5, BY + ROWS * CELL); x.stroke(); }
  for (let j = 1; j < ROWS; j++) { x.beginPath(); x.moveTo(BX, BY + j * CELL + .5); x.lineTo(BX + COLS * CELL, BY + j * CELL + .5); x.stroke(); }
  // side cards
  for (const [y, h] of CARDS) { x.save(); shadow(x, 10, 3, 5); x.fillStyle = P('#fffaf0', '#2b2740'); rr(x, PX, y, PW, h, 6); x.fill(); x.restore(); }
  return c;
}
const CARDS: [number, number][] = [[164, 128], [304, 152], [468, 92], [572, 166]];

function makeGrain() {
  const g = makeCanvas(W, H), x = g.getContext('2d')!, r = rng(42);
  for (let i = 0; i < 9000; i++) { x.fillStyle = `rgba(90,70,50,${r() * 0.07})`; x.fillRect(r() * W, r() * H, 1 + r(), 1 + r()); }
  for (let i = 0; i < 160; i++) { x.strokeStyle = `rgba(120,100,80,${0.03 + r() * 0.04})`; x.lineWidth = 0.6; x.beginPath(); const sx = r() * W, sy = r() * H; x.moveTo(sx, sy); x.lineTo(sx + (r() - 0.5) * 24, sy + (r() - 0.5) * 24); x.stroke(); }
  return g;
}

/* ---------- the horde (generic, no flags or insignia) ---------- */
type Fighter = { fx: number; yj: number; kind: 'man' | 'rifle' | 'truck'; phase: number };
function makeHorde(wave: number, seed: number): Fighter[] {
  const r = rng(seed), n = Math.min(44, 14 + wave * 4), out: Fighter[] = [];
  const trucks = Math.min(3, 1 + Math.floor(wave / 2));
  for (let i = 0; i < n; i++) out.push({ fx: r(), yj: r(), kind: r() < 0.55 ? 'rifle' : 'man', phase: r() * 6 });
  for (let i = 0; i < trucks; i++) out.push({ fx: 0.2 + r() * 0.6, yj: r() * 0.4, kind: 'truck', phase: 0 });
  return out.sort((a, b) => a.yj - b.yj);
}
/** Where a fighter stands when the horde is `d` of the way out (1 = horizon, 0 = at the fort). */
function placeFighter(f: Fighter, d: number) {
  const near = 1 - d, y = 74 + Math.pow(near, 1.2) * 66 + f.yj * (6 + near * 14), sc = 0.32 + near * 0.78;
  return { x: 240 + (f.fx - 0.5) * (150 + 300 * near), y, sc };
}
function drawFighter(ctx: CanvasRenderingContext2D, f: Fighter, x: number, y: number, sc: number, t: number, night: number, alpha: number) {
  const ink = mix('#3c302a', '#120e10', night), step = Math.sin(t * 0.25 + f.phase);
  ctx.save(); ctx.globalAlpha = alpha; ctx.translate(x, y); ctx.scale(sc, sc);
  for (const pass of [0, 1]) { // offset dark copy = paper shadow, then the figure
    ctx.save(); if (!pass) { ctx.translate(1.6, 2.4); ctx.globalAlpha = alpha * 0.28; }
    const col = pass ? ink : '#000';
    ctx.fillStyle = col; ctx.strokeStyle = col;
    if (f.kind === 'truck') {
      ctx.fillRect(-22, -14, 30, 9); ctx.fillRect(8, -20, 12, 15); ctx.fillStyle = pass ? mix('#9fc6d8', '#3a4a66', night) : col; ctx.fillRect(10, -18, 7, 6); ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(-14, -4, 5, 0, Math.PI * 2); ctx.arc(12, -4, 5, 0, Math.PI * 2); ctx.fill();
      ctx.save(); ctx.translate(-10, -15); ctx.rotate(-0.5); ctx.fillRect(-2, -12, 5, 14); ctx.restore(); // launcher tube
    } else {
      ctx.lineWidth = 2.6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(-3 + step * 3, 0); ctx.moveTo(0, -10); ctx.lineTo(3 - step * 3, 0); ctx.stroke(); // legs
      ctx.fillRect(-3.5, -21, 7, 12); // body
      ctx.beginPath(); ctx.arc(0, -24.5, 3.6, 0, Math.PI * 2); ctx.fill(); // head
      if (f.kind === 'rifle') { ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(-4, -18); ctx.lineTo(9, -24); ctx.stroke(); }
    }
    ctx.restore();
  }
  ctx.restore();
}

/* ---------- effects ---------- */
type Rocket = { sx: number; sy: number; tx: number; ty: number; t: number; dur: number; row: number; hit: boolean; breach?: boolean };
type Burst = { x: number; y: number; t: number; max: number; size: number };
type Bit = { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; color: string; smoke?: boolean };
function drawBurst(ctx: CanvasRenderingContext2D, b: Burst) {
  const k = b.t / b.max, R = (18 + 40 * b.size) * Math.min(1, k * 4) * (1 - k * 0.25);
  ctx.save(); ctx.globalAlpha = Math.min(1, (1 - k) * 1.6); shadow(ctx, 8, 2, 4, 'rgba(90,20,0,.35)');
  for (const [cc, s] of [['#d8342a', 1], ['#f7892a', 0.74], ['#ffd34d', 0.48], ['#fff6d0', 0.22]] as [string, number][]) {
    ctx.fillStyle = cc; ctx.beginPath(); const spikes = 11, r0 = R * s;
    for (let i = 0; i <= spikes * 2; i++) { const a = (i / (spikes * 2)) * Math.PI * 2 + b.x, rad = i % 2 ? r0 * 0.62 : r0; ctx.lineTo(b.x + Math.cos(a) * rad, b.y + Math.sin(a) * rad); }
    ctx.closePath(); ctx.fill(); noShadow(ctx);
  }
  ctx.restore();
}
function rocketPos(r: Rocket, k: number) {
  const cx = (r.sx + r.tx) / 2 + 70, cy = Math.min(r.sy, r.ty) - 70, u = 1 - k;
  return { x: u * u * r.sx + 2 * u * k * cx + k * k * r.tx, y: u * u * r.sy + 2 * u * k * cy + k * k * r.ty,
    dx: 2 * u * (cx - r.sx) + 2 * k * (r.tx - cx), dy: 2 * u * (cy - r.sy) + 2 * k * (r.ty - cy) };
}
function drawRocket(ctx: CanvasRenderingContext2D, x: number, y: number, ang: number, t: number) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.scale(1.5, 1.5); shadow(ctx, 5, 2, 3);
  const fl = 1 + Math.sin(t * 1.3) * 0.25;
  ctx.fillStyle = '#f7892a'; ctx.beginPath(); ctx.moveTo(-12, -4); ctx.lineTo(-12 - 12 * fl, 0); ctx.lineTo(-12, 4); ctx.fill();
  ctx.fillStyle = '#ffd34d'; ctx.beginPath(); ctx.moveTo(-12, -2.4); ctx.lineTo(-12 - 6 * fl, 0); ctx.lineTo(-12, 2.4); ctx.fill();
  ctx.fillStyle = '#e8e2d4'; ctx.fillRect(-12, -3.5, 20, 7);
  ctx.fillStyle = '#6a6460'; ctx.beginPath(); ctx.moveTo(8, -3.5); ctx.lineTo(15, 0); ctx.lineTo(8, 3.5); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-12, -3.5); ctx.lineTo(-16, -8); ctx.lineTo(-8, -3.5); ctx.moveTo(-12, 3.5); ctx.lineTo(-16, 8); ctx.lineTo(-8, 3.5); ctx.fill();
  ctx.restore();
}

/* ---------- sound (Web Audio, off by default) ---------- */
function makeSound() {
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
    move: () => tone(420, 0.03, 'triangle', 0.04),
    rotate: () => tone(620, 0.05, 'triangle', 0.05, 120),
    lock: () => tone(140, 0.08, 'sine', 0.12, -40),
    clear: () => { tone(660, 0.09, 'square', 0.05); setTimeout(() => tone(990, 0.14, 'square', 0.05), 80); },
    whoosh: () => noise(0.45, 0.12, 1800),
    boom: () => { noise(0.7, 0.32, 420); tone(90, 0.4, 'sine', 0.18, -40); },
    held: () => { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.18, 'triangle', 0.07), i * 110)); },
    fall: () => { tone(200, 0.8, 'sawtooth', 0.08, -150); noise(1, 0.3, 300); },
  };
}

/* ============================================================ */
type Best = Partial<Record<Level, number>>;
export function SiegeStack({ initialBest, shareUrl }: { initialBest: Best; shareUrl: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [mode, setMode] = useState<Mode>('menu');
  const [level, setLevel] = useState<Level>('easy');
  const [result, setResult] = useState({ score: 0, waves: 0, lines: 0, why: '' });
  const [best, setBest] = useState<Best>(initialBest);
  const bestRef = useRef(best); bestRef.current = best;
  const [newBest, setNewBest] = useState(false);
  const [muted, setMuted] = useState(true);
  const mutedRef = useRef(true);
  const [copied, setCopied] = useState(false);
  const sound = useRef<ReturnType<typeof makeSound> | null>(null);
  const art = useRef<{ scene: HTMLCanvasElement[]; blocks: HTMLCanvasElement[][]; grain: HTMLCanvasElement } | null>(null);
  const reduced = useRef(false);
  const g = useRef({
    mode: 'menu' as Mode, level: 'easy' as Level, board: [] as number[][], cur: null as Piece | null, queue: [] as Next[], bag: [] as Key[],
    hold: null as Next | null, canHold: true, drop: 0, lockT: 0, resets: 0, soft: false,
    wave: 1, waveT: 0, waveTotal: 1, score: 0, lines: 0, held: 0,
    clearing: null as null | { rows: number[]; rocket: boolean[]; t: number; dur: number },
    rockets: [] as Rocket[], bursts: [] as Burst[], bits: [] as Bit[], shake: 0, flash: 0,
    horde: [] as Fighter[], hordeSeed: 1, repel: -1, breach: -1, breachNext: 0, breachWall: 0, banner: { text: '', t: 0 }, t: 0, night: 0, overAt: 0,
    keys: {} as Record<string, number>,
  });

  useEffect(() => {
    try { if (localStorage.getItem('games-muted') === '0') { setMuted(false); mutedRef.current = false; } } catch {}
    reduced.current = matchMedia('(prefers-reduced-motion: reduce)').matches;
    try { if (localStorage.getItem('ss-test') === '1') (window as any).__ss = { g, lockPiece: () => hardDrop() }; } catch {} // hook for automated tests only
  }, []);
  const play = (k: keyof ReturnType<typeof makeSound>) => { if (mutedRef.current) return; try { sound.current ??= makeSound(); sound.current[k](); } catch {} };

  /* ---------- rules ---------- */
  const lv = () => LEVELS[g.current.level];
  const fits = (p: Piece, board = g.current.board) => cellsOf(p.k, p.r).every(([cx, cy]) => {
    const x = p.x + cx, y = p.y + cy; return x >= 0 && x < COLS && y < ROWS + HIDDEN && (y < 0 || !board[y][x]);
  });
  const draw7 = () => { const s = g.current; if (!s.bag.length) { s.bag = (Object.keys(SHAPES) as Key[]).sort(() => Math.random() - 0.5); } return s.bag.pop()!; };
  const nextPiece = (): Next => ({ k: draw7(), c: Math.floor(Math.random() * lv().colors) });
  /** Top of the stack (for topping out). */
  const stackHeight = () => { const b = g.current.board; for (let y = 0; y < ROWS + HIDDEN; y++) if (b[y].some(Boolean)) return ROWS + HIDDEN - y; return 0; };
  /** How tall the wall really is: rows counted up from the bottom while each is at least 6 of 10 blocks filled (a lone tower doesn't count). */
  const wallHeight = () => { const b = g.current.board; let h = 0; for (let y = ROWS + HIDDEN - 1; y >= 0; y--) { if (b[y].filter(Boolean).length >= 6) h++; else break; } return h; };
  const gravityMs = () => Math.max(70, lv().gravity * Math.pow(0.85, g.current.wave - 1));

  const finish = useCallback((why: string) => {
    const s = g.current; if (s.mode === 'over') return;
    s.mode = 'over'; s.overAt = performance.now(); setMode('over');
    setResult({ score: s.score, waves: s.held, lines: s.lines, why });
    const prev = bestRef.current[s.level] ?? 0;
    if (s.score > prev) { setBest(b => ({ ...b, [s.level]: s.score })); setNewBest(true); } else setNewBest(false);
    fetch('/api/games/score', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ game: 'siege-stack', level: s.level, score: s.score }) })
      .then(r => r.json()).then(j => { if (j.best != null) setBest(b => ({ ...b, [s.level]: Math.max(j.best, b[s.level] ?? 0) })); }).catch(() => {});
  }, []);

  const spawn = useCallback(() => {
    const s = g.current; const n = s.queue.shift()!; s.queue.push(nextPiece());
    const sz = SHAPES[n.k].n; const p: Piece = { k: n.k, r: 0, x: Math.floor((COLS - sz) / 2), y: n.k === 'I' ? 0 : 1, c: n.c };
    s.cur = p; s.canHold = true; s.drop = 0; s.lockT = 0; s.resets = 0;
    if (!fits(p)) { s.cur = null; s.shake = reduced.current ? 0 : 12; play('fall'); finish('The wall reached the top.'); }
  }, [finish]);

  const lockPiece = useCallback(() => {
    const s = g.current, p = s.cur!; let above = true;
    for (const [cx, cy] of cellsOf(p.k, p.r)) { const y = p.y + cy; if (y >= HIDDEN) above = false; s.board[y][p.x + cx] = p.c + 1; }
    s.cur = null; play('lock');
    if (above) { s.shake = reduced.current ? 0 : 12; finish('The wall reached the top.'); return; }
    const full: number[] = [];
    for (let y = 0; y < ROWS + HIDDEN; y++) if (s.board[y].every(Boolean)) full.push(y);
    if (!full.length) { spawn(); return; }
    const rocket = full.map(y => s.board[y].every(v => v === s.board[y][0]));
    s.clearing = { rows: full, rocket, t: 0, dur: rocket.some(Boolean) ? 1050 : 320 };
    const launch = s.horde.find(f => f.kind === 'truck') ?? s.horde[0];
    const d = Math.max(0, s.waveT / s.waveTotal);
    full.forEach((y, i) => { if (!rocket[i]) return;
      const at = launch ? placeFighter(launch, d) : { x: 240, y: 90, sc: 1 };
      s.rockets.push({ sx: at.x, sy: at.y - 14 * at.sc, tx: BX + COLS * CELL / 2 + (i - full.length / 2) * 40, ty: BY + (y - HIDDEN) * CELL + CELL / 2, t: -i * 140, dur: 620, row: y, hit: false });
      setTimeout(() => play('whoosh'), i * 140);
    });
    if (!rocket.some(Boolean)) play('clear');
  }, [spawn, finish]);

  const tryMove = (dx: number, dy: number) => {
    const s = g.current; if (!s.cur) return false;
    const p = { ...s.cur, x: s.cur.x + dx, y: s.cur.y + dy };
    if (!fits(p)) return false;
    s.cur = p; if (dx && s.resets < 15) { s.lockT = 0; s.resets++; } return true;
  };
  const rotate = (dir: 1 | -1) => {
    const s = g.current; if (!s.cur || s.cur.k === 'O') return;
    for (const [kx, ky] of KICKS) { const p = { ...s.cur, r: s.cur.r + dir, x: s.cur.x + kx, y: s.cur.y + ky }; if (fits(p)) { s.cur = p; if (s.resets < 15) { s.lockT = 0; s.resets++; } play('rotate'); return; } }
  };
  const hardDrop = () => { const s = g.current; if (!s.cur) return; let n = 0; while (tryMove(0, 1)) n++; s.score += n * 2; lockPiece(); };
  const holdPiece = () => {
    const s = g.current; if (!s.cur || !s.canHold) return;
    const was = s.hold; s.hold = { k: s.cur.k, c: s.cur.c };
    if (was) { const sz = SHAPES[was.k].n; s.cur = { k: was.k, r: 0, x: Math.floor((COLS - sz) / 2), y: was.k === 'I' ? 0 : 1, c: was.c }; s.drop = 0; s.lockT = 0; s.resets = 0; }
    else spawn();
    s.canHold = false;
  };

  const start = useCallback((l: Level) => {
    const s = g.current;
    Object.assign(s, { level: l, board: Array.from({ length: ROWS + HIDDEN }, () => Array(COLS).fill(0)), cur: null, bag: [], hold: null, canHold: true,
      wave: 1, waveTotal: waveSeconds(1) * 1000, waveT: waveSeconds(1) * 1000, score: 0, lines: 0, held: 0, clearing: null, rockets: [], bursts: [], bits: [],
      shake: 0, flash: 0, hordeSeed: Math.floor(Math.random() * 1e9), repel: -1, breach: -1, keys: {} });
    s.queue = [nextPiece(), nextPiece(), nextPiece()];
    s.horde = makeHorde(1, s.hordeSeed);
    s.banner = { text: 'Wave 1: build to the line', t: 2600 };
    setLevel(l); s.mode = 'ready'; setMode('ready'); canvas.current?.focus({ preventScroll: true });
    if (matchMedia('(pointer: coarse)').matches) canvas.current?.closest('.ss')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);
  const go = useCallback(() => { const s = g.current; if (s.mode !== 'ready') return; s.mode = 'play'; setMode('play'); spawn(); canvas.current?.focus(); }, [spawn]);
  const pause = useCallback((on: boolean) => { const s = g.current; if (on && s.mode === 'play') { s.mode = 'paused'; setMode('paused'); } else if (!on && s.mode === 'paused') { s.mode = 'play'; setMode('play'); canvas.current?.focus(); } }, []);

  /* ---------- main loop ---------- */
  useEffect(() => {
    const cv = canvas.current!; const ctx = cv.getContext('2d')!;
    const dpr = Math.min(2, window.devicePixelRatio || 1); cv.width = W * dpr; cv.height = H * dpr;
    art.current ??= { scene: [buildScene(false), buildScene(true)], blocks: buildBlocks(), grain: makeGrain() };
    let raf = 0, last = performance.now();
    const loop = (now: number) => {
      const ms = Math.max(0, Math.min(50, now - last)); last = now;
      const s = g.current, A = art.current!, f = ms / 16.667; s.t += f;
      s.night += ((document.documentElement.dataset.theme === 'dark' ? 1 : 0) - s.night) * Math.min(1, 0.04 * f);
      const active = s.mode === 'play' || s.mode === 'breach';

      /* --- game rules --- */
      if (s.mode === 'play') {
        // held keys repeat (auto-shift)
        for (const [k, dx] of [['ArrowLeft', -1], ['ArrowRight', 1]] as [string, number][]) {
          if (s.keys[k] == null) continue; s.keys[k] += ms;
          while (s.keys[k] > 170) { s.keys[k] -= 50; if (tryMove(dx, 0)) play('move'); }
        }
        if (s.repel < 0) s.waveT -= ms;
        if (!s.clearing && s.cur) {
          s.drop += ms;
          const interval = s.soft ? Math.min(45, gravityMs()) : gravityMs();
          while (s.drop >= interval && s.cur) { s.drop -= interval; if (tryMove(0, 1)) { if (s.soft) s.score += 1; } else break; }
          if (s.cur && !fits({ ...s.cur, y: s.cur.y + 1 })) { s.lockT += ms; if (s.lockT > 480) lockPiece(); } else s.lockT = 0;
        }
        // horde arrives
        if (s.waveT <= 0 && s.repel < 0 && !s.clearing) {
          if (wallHeight() >= lv().goal) {
            s.repel = 0; s.held++; s.score += 1000 * s.wave; play('held');
            s.banner = { text: `Wave ${s.wave} held! +${(1000 * s.wave).toLocaleString()}`, t: 2200 };
            const d = 0; for (let i = 0; i < 7; i++) { const fi = s.horde[Math.floor(Math.random() * s.horde.length)]; const at = placeFighter(fi, d); setTimeout(() => { s.bursts.push({ x: at.x + (Math.random() - .5) * 30, y: at.y - 10, t: 0, max: 40, size: 0.6 + Math.random() * 0.5 }); play('boom'); }, i * 140); }
          } else {
            s.mode = 'breach'; setMode('breach'); s.breach = 0; s.breachWall = wallHeight(); s.breachNext = 200; s.cur = null; play('fall');
            s.banner = { text: 'The horde broke through!', t: 3000 };
          }
        }
      }
      if (s.repel >= 0 && s.mode === 'play') {
        s.repel += ms;
        if (s.repel > 1500) {
          s.repel = -1; s.wave++; s.waveTotal = waveSeconds(s.wave) * 1000; s.waveT = s.waveTotal; s.hordeSeed++; s.horde = makeHorde(s.wave, s.hordeSeed);
          s.banner = { text: `Wave ${s.wave}: they’re faster now`, t: 2200 };
        }
      }
      if (s.mode === 'breach') {
        s.breach += ms; s.breachNext -= ms;
        const rows = []; for (let y = 0; y < ROWS + HIDDEN; y++) if (s.board[y].some(Boolean)) rows.push(y);
        if (s.breachNext <= 0 && rows.length && s.breach < 3600) {
          s.breachNext = 170 + Math.random() * 120;
          const y = rows[Math.floor(Math.random() * rows.length)], fi = s.horde[Math.floor(Math.random() * s.horde.length)], at = placeFighter(fi, 0);
          s.rockets.push({ sx: at.x, sy: at.y - 12, tx: BX + 20 + Math.random() * (COLS * CELL - 40), ty: BY + (y - HIDDEN) * CELL + CELL / 2, t: 0, dur: 380, row: y, hit: false, breach: true });
          play('whoosh');
        }
        if ((s.breach > 1200 && !rows.length && !s.rockets.length) || s.breach > 4600) finish(`Wave ${s.wave} broke through. The wall was ${s.breachWall} row${s.breachWall === 1 ? '' : 's'} high; the line was ${lv().goal}.`);
      }
      // line clears and rockets
      if (s.clearing && active) {
        const c = s.clearing; c.t += ms;
        if (c.t >= c.dur) {
          const n = c.rows.length, rockets = c.rocket.filter(Boolean).length;
          s.board = s.board.filter((_, y) => !c.rows.includes(y)); while (s.board.length < ROWS + HIDDEN) s.board.unshift(Array(COLS).fill(0));
          s.lines += n; s.score += [0, 100, 300, 500, 800][n] * s.wave + rockets * 500 * s.wave;
          if (rockets) s.banner = { text: `Same-colour row! +${(rockets * 500 * s.wave).toLocaleString()}`, t: 1500 };
          s.clearing = null; if (s.mode === 'play') spawn();
        }
      }
      if (active || s.mode === 'over') {
        for (const r of s.rockets) {
          r.t += ms;
          if (r.t > 0 && r.t < r.dur && Math.random() < 0.5) { const k = r.t / r.dur, p = rocketPos(r, k); s.bits.push({ x: p.x, y: p.y, vx: 0, vy: -0.2, life: 0, max: 40, size: 5 + Math.random() * 3, color: '', smoke: true }); }
          if (!r.hit && r.t >= r.dur) {
            r.hit = true; play('boom'); s.shake = reduced.current ? 0 : r.breach ? 10 : 8; s.flash = 0.25;
            s.bursts.push({ x: r.tx, y: r.ty, t: 0, max: 36, size: r.breach ? 1 : 1.3 });
            const row = s.board[r.row] ?? [];
            row.forEach((v, x) => { if (!v) return; for (let i = 0; i < 3; i++) s.bits.push({ x: BX + x * CELL + CELL / 2, y: r.ty, vx: (Math.random() - .5) * 7, vy: -2 - Math.random() * 5, life: 0, max: 50 + Math.random() * 30, size: 6 + Math.random() * 6, color: COLORS[v - 1] }); });
            if (r.breach && s.board[r.row]) s.board[r.row] = s.board[r.row].map(() => 0);
          }
        }
        s.rockets = s.rockets.filter(r => r.t < r.dur + 50);
      }
      for (const b of s.bursts) b.t += f; s.bursts = s.bursts.filter(b => b.t < b.max);
      for (const p of s.bits) { p.life += f; if (!p.smoke) { p.vy += 0.35 * f; p.x += p.vx * f; p.y += p.vy * f; } else { p.y += p.vy * f; p.size += 0.15 * f; } }
      s.bits = s.bits.filter(p => p.life < p.max && p.y < H + 20);
      s.shake *= Math.pow(0.86, f); s.flash *= Math.pow(0.85, f); if (s.banner.t > 0 && s.mode !== 'paused') s.banner.t -= ms;

      /* --- draw --- */
      const n = s.night, L = LEVELS[s.level];
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.save();
      if (s.shake > 0.3) ctx.translate((Math.random() - .5) * s.shake, (Math.random() - .5) * s.shake);
      if (n < 0.98) { ctx.globalAlpha = 1; ctx.drawImage(A.scene[0], 0, 0, W, H); }
      if (n > 0.02) { ctx.globalAlpha = n; ctx.drawImage(A.scene[1], 0, 0, W, H); }
      ctx.globalAlpha = 1;
      // the horde, with a paper dust cloud
      const d = s.mode === 'breach' ? 0 : s.mode === 'menu' ? 1 : Math.max(0, s.waveT / s.waveTotal);
      const fade = s.repel >= 0 ? Math.max(0, 1 - s.repel / 900) : 1;
      if (s.horde.length && fade > 0) {
        const near = 1 - d; ctx.fillStyle = mix('#f3d9a8', '#5d4e6c', n); ctx.globalAlpha = 0.85 * fade;
        for (let i = 0; i < 9; i++) { const x = 240 + (i - 4) * (22 + 40 * near), y = 72 + Math.pow(near, 1.2) * 62 - 4; ctx.beginPath(); ctx.arc(x + Math.sin(s.t * 0.05 + i) * 4, y, 8 + near * 10, 0, Math.PI * 2); ctx.fill(); }
        ctx.globalAlpha = 1;
        const marching = s.mode === 'play' || s.mode === 'breach' || s.mode === 'ready';
        for (const fi of s.horde) { const p = placeFighter(fi, d); drawFighter(ctx, fi, p.x, p.y, p.sc, marching ? s.t : 0, n, fade); }
      }
      // hold line
      const lineY = BY + (ROWS - L.goal) * CELL, wallH = s.board.length ? wallHeight() : 0, ok = wallH >= L.goal;
      ctx.save(); ctx.strokeStyle = ok ? '#6fcf6a' : '#ff6b5a'; ctx.lineWidth = 2.5; ctx.setLineDash([8, 6]); ctx.lineDashOffset = -s.t * 0.6;
      ctx.beginPath(); ctx.moveTo(BX, lineY); ctx.lineTo(BX + COLS * CELL, lineY); ctx.stroke(); ctx.restore();
      ctx.save(); shadow(ctx, 4, 1, 2); ctx.fillStyle = ok ? '#2f8a3a' : '#c0392b'; rr(ctx, BX + COLS * CELL - 74, lineY - 18, 72, 16, 3); ctx.fill(); noShadow(ctx);
      ctx.fillStyle = '#fff'; ctx.font = '700 9.5px Merriweather, Georgia, serif'; ctx.textAlign = 'center'; ctx.fillText(ok ? 'LINE REACHED' : 'HOLD LINE', BX + COLS * CELL - 38, lineY - 7); ctx.restore();
      // locked blocks
      ctx.save(); ctx.beginPath(); ctx.rect(BX - 6, BY - 4, COLS * CELL + 12, ROWS * CELL + 10); ctx.clip();
      const sprites = A.blocks[n > 0.5 ? 1 : 0];
      const clr = s.clearing;
      for (let y = HIDDEN; y < ROWS + HIDDEN; y++) {
        const idx = clr ? clr.rows.indexOf(y) : -1;
        if (idx >= 0) {
          const rocketRow = clr!.rocket[idx], rk = s.rockets.find(r => r.row === y && !r.breach);
          if (rocketRow && rk?.hit) continue; // blown away
          if (!rocketRow) { const k = clr!.t / clr!.dur; ctx.globalAlpha = 1 - k; }
        }
        for (let x = 0; x < COLS; x++) { const v = s.board[y]?.[x]; if (v) ctx.drawImage(sprites[v - 1], BX + x * CELL - 4, BY + (y - HIDDEN) * CELL - 3); }
        if (idx >= 0 && !clr!.rocket[idx]) { ctx.globalAlpha = 0.7 * (1 - clr!.t / clr!.dur); ctx.fillStyle = '#fffbe8'; ctx.fillRect(BX, BY + (y - HIDDEN) * CELL, COLS * CELL, CELL); }
        if (idx >= 0 && clr!.rocket[idx]) { ctx.globalAlpha = 0.3 + 0.3 * Math.sin(s.t * 0.9); ctx.fillStyle = '#ff3b2f'; ctx.fillRect(BX, BY + (y - HIDDEN) * CELL, COLS * CELL, CELL); } // target warning
        ctx.globalAlpha = 1;
      }
      // ghost + falling piece
      if (s.cur && s.mode === 'play') {
        let gy = s.cur.y; while (fits({ ...s.cur, y: gy + 1 })) gy++;
        ctx.strokeStyle = n > 0.5 ? 'rgba(255,255,255,.35)' : 'rgba(255,250,235,.55)'; ctx.lineWidth = 1.5; ctx.setLineDash([4, 3]);
        for (const [cx, cy] of cellsOf(s.cur.k, s.cur.r)) { const y = gy + cy; if (y >= HIDDEN) ctx.strokeRect(BX + (s.cur.x + cx) * CELL + 2.5, BY + (y - HIDDEN) * CELL + 2.5, CELL - 5, CELL - 5); }
        ctx.setLineDash([]);
        for (const [cx, cy] of cellsOf(s.cur.k, s.cur.r)) { const y = s.cur.y + cy; if (y >= HIDDEN) ctx.drawImage(sprites[s.cur.c], BX + (s.cur.x + cx) * CELL - 4, BY + (y - HIDDEN) * CELL - 3); }
      }
      ctx.restore();
      // side cards
      const ink = mix('#2a2420', '#f1ead8', n), mute = mix('#8a7c6c', '#a59cb8', n);
      const title = (t: string, y: number) => { ctx.fillStyle = mute; ctx.font = '700 10.5px Merriweather, Georgia, serif'; ctx.textAlign = 'left'; ctx.fillText(t, PX + 12, y + 19); };
      const [c1, c2, c3, c4] = CARDS;
      title(`WAVE ${s.wave} · HORDE`, c1[0]);
      const secs = Math.max(0, Math.ceil(s.waveT / 1000)), urgent = secs <= 15 && s.mode === 'play';
      ctx.fillStyle = urgent ? '#d8342a' : ink; ctx.font = '900 30px Merriweather, Georgia, serif'; ctx.fillText(s.mode === 'breach' ? 'Here!' : `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`, PX + 12, c1[0] + 56);
      ctx.fillStyle = mix('#ece2cf', '#3e3858', n); rr(ctx, PX + 12, c1[0] + 66, PW - 24, 8, 4); ctx.fill();
      ctx.fillStyle = urgent ? '#d8342a' : '#c97b2a'; rr(ctx, PX + 12, c1[0] + 66, Math.max(8, (PW - 24) * (1 - d)), 8, 4); ctx.fill();
      ctx.fillStyle = mute; ctx.font = '700 10.5px Merriweather, Georgia, serif'; ctx.fillText('Wall', PX + 12, c1[0] + 96);
      ctx.fillStyle = ok ? '#2f8a3a' : ink; ctx.font = '900 15px Merriweather, Georgia, serif'; ctx.fillText(`${wallH} / ${L.goal} rows`, PX + 12, c1[0] + 115);
      const mini = (p: Next, cx: number, cy: number, size: number) => {
        const cs = cellsOf(p.k, 0), xs = cs.map(c => c[0]), ys = cs.map(c => c[1]);
        const w = (Math.max(...xs) - Math.min(...xs) + 1) * size, h = (Math.max(...ys) - Math.min(...ys) + 1) * size;
        for (const [x, y] of cs) ctx.drawImage(sprites[p.c], cx - w / 2 + (x - Math.min(...xs)) * size - 4 * size / CELL, cy - h / 2 + (y - Math.min(...ys)) * size - 3 * size / CELL, (CELL + 10) * size / CELL, (CELL + 10) * size / CELL);
      };
      title('NEXT', c2[0]);
      s.queue.forEach((p, i) => mini(p, PX + PW / 2, c2[0] + 50 + i * 38, i === 0 ? 20 : 15));
      title('HOLD', c3[0]);
      if (s.hold) { ctx.globalAlpha = s.canHold ? 1 : 0.45; mini(s.hold, PX + PW / 2, c3[0] + 56, 18); ctx.globalAlpha = 1; }
      title('SCORE', c4[0]);
      ctx.fillStyle = ink; ctx.font = '900 26px Merriweather, Georgia, serif'; ctx.fillText(s.score.toLocaleString(), PX + 12, c4[0] + 52);
      ctx.font = '700 11.5px Merriweather, Georgia, serif'; ctx.fillStyle = mute;
      ctx.fillText(`Lines ${s.lines}`, PX + 12, c4[0] + 80); ctx.fillText(`Waves held ${s.held}`, PX + 12, c4[0] + 100);
      ctx.fillText(`Best ${(bestRef.current[s.level] ?? 0).toLocaleString()}`, PX + 12, c4[0] + 120);
      ctx.fillText(`${L.name} · ${L.tag}`, PX + 12, c4[0] + 146);
      // rockets, bursts, debris
      for (const p of s.bits) if (p.smoke) { ctx.globalAlpha = (1 - p.life / p.max) * 0.7; ctx.fillStyle = mix('#8a807a', '#3a3236', n); ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill(); }
      ctx.globalAlpha = 1;
      for (const r of s.rockets) if (r.t > 0 && !r.hit) { const k = Math.min(1, r.t / r.dur), p = rocketPos(r, k); drawRocket(ctx, p.x, p.y, Math.atan2(p.dy, p.dx), s.t); }
      for (const b of s.bursts) drawBurst(ctx, b);
      for (const p of s.bits) if (!p.smoke) { ctx.globalAlpha = 1 - p.life / p.max; ctx.fillStyle = p.color; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.life * 0.2); ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.7); ctx.restore(); }
      ctx.globalAlpha = 1;
      // banner (paper ribbon over the board)
      if (s.banner.t > 0 && (s.mode === 'play' || s.mode === 'breach' || s.mode === 'ready')) {
        const a = Math.min(1, s.banner.t / 300); ctx.globalAlpha = a; ctx.save(); shadow(ctx, 8, 2, 4);
        ctx.font = '900 14px Merriweather, Georgia, serif'; const tw = Math.min(COLS * CELL - 10, ctx.measureText(s.banner.text).width + 28);
        ctx.fillStyle = s.mode === 'breach' ? '#c0392b' : '#0e6462'; const bx = BX + COLS * CELL / 2 - tw / 2, by = BY + 40;
        ctx.fillRect(bx, by, tw, 30); noShadow(ctx);
        ctx.fillStyle = '#fffdf6'; ctx.textAlign = 'center'; ctx.fillText(s.banner.text, BX + COLS * CELL / 2, by + 20, COLS * CELL - 24); ctx.restore(); ctx.globalAlpha = 1;
      }
      ctx.globalCompositeOperation = 'multiply'; ctx.drawImage(A.grain, 0, 0); ctx.globalCompositeOperation = 'source-over';
      if (s.flash > 0.01) { ctx.fillStyle = `rgba(255,230,190,${s.flash})`; ctx.fillRect(-20, -20, W + 40, H + 40); }
      ctx.restore();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    const vis = () => { last = performance.now(); if (document.hidden) pause(true); };
    document.addEventListener('visibilitychange', vis);
    return () => { cancelAnimationFrame(raf); document.removeEventListener('visibilitychange', vis); };
  }, [lockPiece, spawn, finish, pause]);

  /* ---------- keyboard ---------- */
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName; if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const s = g.current, k = e.key;
      if (s.mode === 'ready' && (k === ' ' || k === 'Enter')) { if (tag === 'BUTTON') return; e.preventDefault(); go(); return; }
      if (s.mode === 'over' && (k === ' ' || k === 'Enter') && tag !== 'BUTTON') { e.preventDefault(); if (performance.now() - s.overAt > 700) start(s.level); return; }
      if ((k === 'p' || k === 'P' || k === 'Escape') && (s.mode === 'play' || s.mode === 'paused')) { e.preventDefault(); pause(s.mode === 'play'); return; }
      if (s.mode !== 'play' || !s.cur || s.clearing) { if (['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp', ' '].includes(k) && s.mode === 'play') e.preventDefault(); return; }
      if (['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp', ' '].includes(k)) e.preventDefault();
      if (e.repeat && (k === 'ArrowLeft' || k === 'ArrowRight')) return;
      if (k === 'ArrowLeft' || k === 'ArrowRight') { s.keys[k] = 0; if (tryMove(k === 'ArrowLeft' ? -1 : 1, 0)) play('move'); }
      else if (k === 'ArrowDown') s.soft = true;
      else if (k === 'ArrowUp' || k === 'x' || k === 'X') rotate(1);
      else if (k === 'z' || k === 'Z') rotate(-1);
      else if (k === ' ') hardDrop();
      else if (k === 'c' || k === 'C' || k === 'Shift') holdPiece();
    };
    const up = (e: KeyboardEvent) => { const s = g.current; if (e.key === 'ArrowDown') s.soft = false; if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') delete s.keys[e.key]; };
    window.addEventListener('keydown', down); window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); };
  });

  /* ---------- touch: swipes on the board, plus buttons ---------- */
  const touch = useRef<{ x: number; y: number; t: number; mx: number; my: number; moved: boolean } | null>(null);
  const scale = () => { const r = canvas.current!.getBoundingClientRect(); return W / r.width; };
  const onDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button,a') || e.pointerType === 'mouse') return;
    touch.current = { x: e.clientX, y: e.clientY, t: performance.now(), mx: 0, my: 0, moved: false };
  };
  const onMove = (e: React.PointerEvent) => {
    const t = touch.current, s = g.current; if (!t || s.mode !== 'play' || !s.cur || s.clearing) return;
    const k = scale(), dx = (e.clientX - t.x) * k, dy = (e.clientY - t.y) * k;
    while (dx - t.mx > CELL) { t.mx += CELL; t.moved = true; tryMove(1, 0); }
    while (t.mx - dx > CELL) { t.mx -= CELL; t.moved = true; tryMove(-1, 0); }
    while (dy - t.my > CELL) { t.my += CELL; t.moved = true; if (tryMove(0, 1)) s.score += 1; }
  };
  const onUp = (e: React.PointerEvent) => {
    const t = touch.current; touch.current = null; const s = g.current; if (!t) return;
    if (s.mode === 'ready') { go(); return; }
    if (s.mode !== 'play' || !s.cur || s.clearing) return;
    const dt = performance.now() - t.t, dy = (e.clientY - t.y) * scale();
    if (dy > 70 && dt < 260) hardDrop(); // quick flick down
    else if (!t.moved && dt < 300) rotate(1); // tap
  };
  const repeat = useRef<number | null>(null);
  const press = (fn: () => void, rep = false) => ({
    onPointerDown: (e: React.PointerEvent) => { e.preventDefault(); const s = g.current; if (s.mode !== 'play' || !s.cur || s.clearing) return; fn();
      if (rep) { let first = true; const tick = () => { fn(); repeat.current = window.setTimeout(tick, 55); }; repeat.current = window.setTimeout(() => { if (first) { first = false; tick(); } }, 180); } },
    onPointerUp: () => { if (repeat.current) clearTimeout(repeat.current); repeat.current = null; },
    onPointerLeave: () => { if (repeat.current) clearTimeout(repeat.current); repeat.current = null; },
  });

  const L = LEVELS[level];
  const shareText = `I scored ${result.score.toLocaleString()} in Siege & Stack (${L.name}) and held off ${result.waves} wave${result.waves === 1 ? '' : 's'}. Can you beat it?`;
  const enc = encodeURIComponent;
  return (
    <div className="ss">
      <div className="ft-stage ss-stage" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp}>
        <canvas ref={canvas} className="ft-canvas" tabIndex={0} aria-label="Siege & Stack game. Arrow keys move and rotate, Space drops, C holds, P pauses." />
        <button className="ft-mute" onClick={() => { const m = !muted; setMuted(m); mutedRef.current = m; try { localStorage.setItem('games-muted', m ? '1' : '0'); } catch {} }} aria-label={muted ? 'Turn sound on' : 'Mute sound'} aria-pressed={!muted}>{muted ? '🔇' : '🔊'}</button>
        {(mode === 'play' || mode === 'paused') && <button className="ft-back ss-pause" onClick={() => pause(mode === 'play')}>{mode === 'play' ? 'Pause' : 'Resume'}</button>}
        {mode === 'menu' && (
          <div className="ft-overlay">
            <h2>Siege &amp; Stack</h2>
            <p>Build the fort wall before the horde arrives: when the timer runs out, it must reach the hold line. Only solid rows count (6 or more blocks). A row in one colour draws a rocket that blows it up, for bonus points.</p>
            <div className="ft-cities">
              {(Object.keys(LEVELS) as Level[]).map(l => (
                <button key={l} className={`ft-city ss-${l}`} onClick={() => start(l)}>
                  <strong>{LEVELS[l].name}</strong><span>{LEVELS[l].tag}</span><small>Hold line {LEVELS[l].goal} rows · Your best: {(best[l] ?? 0).toLocaleString()}</small>
                </button>))}
            </div>
            <p className="ft-keys"><kbd>←</kbd> <kbd>→</kbd> move · <kbd>↑</kbd> rotate · <kbd>↓</kbd> faster · <kbd>Space</kbd> drop · <kbd>C</kbd> hold</p>
          </div>
        )}
        {mode === 'ready' && <div className="ft-overlay ss-ready"><p><strong>{L.name}</strong> · {L.tag} · hold line {L.goal} rows</p>
          <button className="btn" onClick={go}>Start</button><p className="ft-tap">or press <kbd>Space</kbd></p>
          <button className="ft-back" onClick={() => { g.current.mode = 'menu'; setMode('menu'); }}>← Change level</button></div>}
        {mode === 'paused' && <div className="ft-overlay ft-over"><h2>Paused</h2><div className="ft-btns"><button className="btn" onClick={() => pause(false)}>Resume</button><button className="btn ghost" onClick={() => { g.current.mode = 'menu'; setMode('menu'); }}>Quit</button></div></div>}
        {mode === 'over' && (
          <div className="ft-overlay ft-over">
            <h2>{newBest ? 'New personal best!' : 'The fort fell'}</h2>
            <p>{result.why}</p>
            <div className="ft-scores"><div><span>Score</span><strong>{result.score.toLocaleString()}</strong></div><div><span>Best · {L.name}</span><strong>{(best[level] ?? result.score).toLocaleString()}</strong></div><div><span>Waves held</span><strong>{result.waves}</strong></div></div>
            <div className="ft-btns">
              <button className="btn" onClick={() => start(level)}>Play again</button>
              <button className="btn ghost" onClick={() => { g.current.mode = 'menu'; setMode('menu'); }}>Change level</button>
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
      <div className="ss-pad" aria-label="Game controls">
        <button {...press(() => tryMove(-1, 0), true)} aria-label="Move left">◀</button>
        <button {...press(() => rotate(1))} aria-label="Rotate">⟳</button>
        <button {...press(() => tryMove(1, 0), true)} aria-label="Move right">▶</button>
        <button {...press(() => { if (tryMove(0, 1)) g.current.score += 1; }, true)} aria-label="Move down">▼</button>
        <button {...press(hardDrop)} aria-label="Drop">⤓</button>
        <button {...press(holdPiece)} aria-label="Hold piece">Hold</button>
      </div>
    </div>
  );
}
