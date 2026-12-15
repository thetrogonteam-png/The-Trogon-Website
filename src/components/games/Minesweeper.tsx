'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { makeScene, drawGround, drawLive, makeBoardArt, digNumColor, numColor, type Scene } from './msScenes';

/* Minesweeper in paper cut-out scenery that changes every game. Iraq (easy: desert and highway, roadside bombs) ·
   Strait of Hormuz (medium: open sea and rocky coast, sea mines) · Syria (hard: ruined town and farmland, landmines).
   Classic rules: the first tap is safe, numbers count nearby hazards, flags and question marks, tap a number to clear around it.
   Computers get the classic board sizes; phones get boards that fit the screen. */

type Lvl = 'iraq' | 'hormuz' | 'syria';
type Mode = 'menu' | 'play' | 'paused' | 'won' | 'lost';
type Cfg = { cols: number; rows: number; mines: number };
const LEVELS: Record<Lvl, { name: string; level: string; mult: number; hazard: string; desk: Cfg; phone: Cfg; par: [number, number] }> = {
  iraq: { name: 'Iraq', level: 'Easy', mult: 1, hazard: 'roadside bomb', desk: { cols: 9, rows: 9, mines: 10 }, phone: { cols: 9, rows: 9, mines: 10 }, par: [120, 120] },
  hormuz: { name: 'Strait of Hormuz', level: 'Medium', mult: 2, hazard: 'sea mine', desk: { cols: 16, rows: 16, mines: 40 }, phone: { cols: 12, rows: 16, mines: 30 }, par: [360, 300] },
  syria: { name: 'Syria', level: 'Hard', mult: 3, hazard: 'landmine', desk: { cols: 30, rows: 16, mines: 99 }, phone: { cols: 14, rows: 20, mines: 55 }, par: [900, 600] },
};
const TOP = 58, PAD = 14, MENU_W = 520, MENU_H = 580;
/** The menu shows a sample board in the middle of the scene. */
const MENU_BOARD = { cols: 9, rows: 10, cell: 40 };

/* ---------- helpers ---------- */
function mix(a: string, b: string, t: number) {
  const p = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const A = p(a), B = p(b); return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(',')})`;
}
function rng(seed: number) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function makeCanvas(w: number, h: number) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
function shadow(ctx: CanvasRenderingContext2D, blur = 8, dx = 2, dy = 4, color = 'rgba(20,25,40,.35)') { ctx.shadowColor = color; ctx.shadowBlur = blur; ctx.shadowOffsetX = dx; ctx.shadowOffsetY = dy; }
function noShadow(ctx: CanvasRenderingContext2D) { ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0; }
const fmtTime = (ms: number) => { const s = ms / 1000; return s < 100 ? s.toFixed(1) : Math.floor(s).toString(); };

/* ---------- hazards, flags and explosions ---------- */
function drawHazard(ctx: CanvasRenderingContext2D, lvl: Lvl, x: number, y: number, s: number, n: number, t: number) {
  ctx.save(); ctx.translate(x, y); shadow(ctx, 3, 1, 2);
  if (lvl === 'hormuz') { // sea mine: spiked ball on the water
    ctx.strokeStyle = n > 0.5 ? 'rgba(160,190,230,.5)' : 'rgba(255,255,255,.7)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(0, s * 0.42, s * 0.42, s * 0.12, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = mix('#2b2f2c', '#121514', n); ctx.beginPath(); ctx.arc(0, 0, s * 0.27, 0, Math.PI * 2); ctx.fill(); noShadow(ctx);
    ctx.strokeStyle = mix('#2b2f2c', '#121514', n); ctx.lineWidth = Math.max(1.5, s * 0.07); ctx.lineCap = 'round';
    for (let a = 0; a < 8; a++) { const an = a * Math.PI / 4; ctx.beginPath(); ctx.moveTo(Math.cos(an) * s * 0.24, Math.sin(an) * s * 0.24); ctx.lineTo(Math.cos(an) * s * 0.38, Math.sin(an) * s * 0.38); ctx.stroke(); }
    ctx.fillStyle = (Math.floor(t / 20) % 2) ? '#ff4d3a' : '#7a2a22'; ctx.beginPath(); ctx.arc(0, 0, s * 0.07, 0, Math.PI * 2); ctx.fill();
  } else if (lvl === 'syria') { // landmine: flat disc with a pressure plate
    ctx.fillStyle = mix('#5d6b4a', '#2a3324', n); ctx.beginPath(); ctx.ellipse(0, s * 0.05, s * 0.36, s * 0.24, 0, 0, Math.PI * 2); ctx.fill(); noShadow(ctx);
    ctx.fillStyle = mix('#4a563a', '#1e261a', n); ctx.fillRect(-s * 0.36, -s * 0.06, s * 0.72, s * 0.12);
    ctx.fillStyle = mix('#8a8f7a', '#454a3c', n); ctx.beginPath(); ctx.ellipse(0, -s * 0.06, s * 0.15, s * 0.09, 0, 0, Math.PI * 2); ctx.fill();
  } else { // roadside bomb: shell with wires
    ctx.rotate(-0.5); ctx.fillStyle = mix('#7a6a3c', '#3a3326', n); ctx.beginPath(); ctx.roundRect(-s * 0.32, -s * 0.13, s * 0.5, s * 0.26, s * 0.05); ctx.fill();
    ctx.beginPath(); ctx.moveTo(s * 0.18, -s * 0.13); ctx.quadraticCurveTo(s * 0.42, 0, s * 0.18, s * 0.13); ctx.fill(); noShadow(ctx);
    ctx.fillStyle = mix('#c0392b', '#7a2a24', n); ctx.fillRect(-s * 0.2, -s * 0.13, s * 0.06, s * 0.26);
    ctx.rotate(0.5); ctx.strokeStyle = '#c0392b'; ctx.lineWidth = Math.max(1, s * 0.04); ctx.beginPath(); ctx.moveTo(-s * 0.2, s * 0.05); ctx.quadraticCurveTo(-s * 0.1, s * 0.4, s * 0.3, s * 0.3); ctx.stroke();
    ctx.strokeStyle = '#2b62b8'; ctx.beginPath(); ctx.moveTo(-s * 0.15, s * 0.1); ctx.quadraticCurveTo(0, s * 0.45, s * 0.35, s * 0.22); ctx.stroke();
  }
  ctx.restore();
}
function drawFlag(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, n: number) {
  ctx.save(); ctx.translate(x, y); shadow(ctx, 2, 1, 1.5);
  ctx.fillStyle = mix('#3b2f25', '#c9c6d8', n); ctx.fillRect(-s * 0.16, -s * 0.32, s * 0.06, s * 0.62); ctx.fillRect(-s * 0.3, s * 0.26, s * 0.34, s * 0.06);
  ctx.fillStyle = '#d63a2c'; ctx.beginPath(); ctx.moveTo(-s * 0.1, -s * 0.32); ctx.lineTo(s * 0.3, -s * 0.18); ctx.lineTo(-s * 0.1, -s * 0.03); ctx.closePath(); ctx.fill();
  ctx.restore();
}
type Burst = { x: number; y: number; t: number; max: number; size: number };
function drawBurst(ctx: CanvasRenderingContext2D, b: Burst) {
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
function makeGrain(w: number, h: number) {
  const g = makeCanvas(w, h), x = g.getContext('2d')!, r = rng(42);
  for (let i = 0; i < (w * h) / 26; i++) { x.fillStyle = `rgba(60,70,90,${r() * 0.06})`; x.fillRect(r() * w, r() * h, 1 + r(), 1 + r()); }
  return g;
}

/* ---------- sound ---------- */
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
    open: () => noise(0.06, 0.12, 1800),
    flood: () => { noise(0.18, 0.12, 1200); tone(420, 0.12, 'triangle', 0.04, 200); },
    flag: () => tone(660, 0.07, 'triangle', 0.07, 120),
    unflag: () => tone(440, 0.06, 'triangle', 0.05, -100),
    boom: () => { noise(0.7, 0.32, 420); tone(85, 0.4, 'sine', 0.16, -35); },
    win: () => { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.18, 'triangle', 0.07), i * 110)); },
  };
}

/* ============================================================ */
type Best = Record<string, number>;
export function Minesweeper({ initialBest, shareUrl }: { initialBest: Best; shareUrl: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const wrapEl = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<Mode>('menu');
  const [lvl, setLvl] = useState<Lvl>('iraq');
  const [phone, setPhone] = useState(false);
  const [dims, setDims] = useState({ W: MENU_W, H: MENU_H });
  const [best, setBest] = useState<Best>(initialBest);
  const bestRef = useRef(best); bestRef.current = best;
  const [result, setResult] = useState({ points: 0, ms: 0, cleared: 0, why: '' });
  const [newBest, setNewBest] = useState<'' | 'points' | 'time'>('');
  const [peek, setPeek] = useState(false);
  const [flagMode, setFlagMode] = useState(false);
  const flagModeRef = useRef(false); flagModeRef.current = flagMode;
  const [muted, setMuted] = useState(true);
  const mutedRef = useRef(true);
  const [copied, setCopied] = useState(false);
  const sound = useRef<ReturnType<typeof makeSound> | null>(null);
  const grain = useRef<HTMLCanvasElement | null>(null);
  const groundArt = useRef<Record<string, HTMLCanvasElement>>({});
  const tileArt = useRef<Record<string, ReturnType<typeof makeBoardArt>>>({});
  const menuScenes = useRef<Partial<Record<Lvl, Scene>>>({});
  const reduced = useRef(false);
  const g = useRef({
    mode: 'menu' as Mode, lvl: 'iraq' as Lvl, phone: false, cfg: LEVELS.iraq.desk, cell: 40, W: MENU_W, H: MENU_H, bx: PAD, by: TOP,
    mine: new Uint8Array(0), open: new Uint8Array(0), mark: new Uint8Array(0), adj: new Uint8Array(0), openAt: new Float32Array(0), boomAt: new Float32Array(0),
    placed: false, started: 0, pausedAt: 0, elapsed: 0, opened: 0, points: 0, flags: 0, hit: -1, t: 0, night: 0, hover: -1, press: -1,
    bursts: [] as Burst[], shake: 0, endAt: 0, scene: null as Scene | null,
  });

  /* ---------- setup ---------- */
  useEffect(() => {
    try { if (localStorage.getItem('games-muted') === '0') { setMuted(false); mutedRef.current = false; } } catch {}
    reduced.current = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const ph = () => window.innerWidth < 700;
    setPhone(ph()); g.current.phone = ph();
    try { if (localStorage.getItem('ms-test') === '1') (window as any).__ms = { g, open: (i: number) => openCell(i), flag: (i: number) => cycleMark(i) }; } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const play = (k: keyof ReturnType<typeof makeSound>) => { if (mutedRef.current) return; try { sound.current ??= makeSound(); sound.current[k](); } catch {} };
  const boardKey = (l: Lvl, ph: boolean) => l === 'iraq' || !ph ? l : `${l}-m`;

  /** Board size and cell size for a level, fitted to the space available. */
  const layout = (l: Lvl) => {
    const ph = window.innerWidth < 700; g.current.phone = ph; setPhone(ph);
    const cfg = ph ? LEVELS[l].phone : LEVELS[l].desk;
    const avail = Math.min(wrapEl.current?.parentElement?.clientWidth || window.innerWidth, 960) - (ph ? 0 : 8);
    // the scenic border is slim on phones (about one square) and wide on computers (about three)
    const pref = ph ? 40 : l === 'iraq' ? 48 : 34, ratio = ph ? 1 : 3;
    const cell = Math.max(ph ? 20 : 22, Math.min(pref, Math.floor(avail / (cfg.cols + ratio * 2))));
    const B = ph ? Math.max(16, Math.round(cell * 0.9)) : Math.max(56, Math.min(120, Math.round(cell * ratio)));
    return { cfg, cell, B, W: cfg.cols * cell + B * 2, H: TOP + cfg.rows * cell + B * 2, ph };
  };

  /* ---------- rules ---------- */
  const N = () => g.current.cfg.cols * g.current.cfg.rows;
  const neighbors = (i: number) => {
    const { cols, rows } = g.current.cfg, x = i % cols, y = Math.floor(i / cols), out: number[] = [];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dy) continue; const nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < cols && ny < rows) out.push(ny * cols + nx); }
    return out;
  };
  const placeMines = (safe: number) => {
    const s = g.current, n = N(), keep = new Set([safe, ...neighbors(safe)]);
    const spots: number[] = []; for (let i = 0; i < n; i++) if (!keep.has(i)) spots.push(i);
    for (let i = spots.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [spots[i], spots[j]] = [spots[j], spots[i]]; }
    for (let k = 0; k < s.cfg.mines; k++) s.mine[spots[k]] = 1;
    for (let i = 0; i < n; i++) s.adj[i] = neighbors(i).reduce((a, j) => a + s.mine[j], 0);
    s.placed = true; s.started = performance.now();
  };
  const finish = useCallback((won: boolean, why: string) => {
    const s = g.current; if (s.mode !== 'play') return;
    s.mode = won ? 'won' : 'lost'; s.endAt = performance.now(); s.elapsed = s.endAt - s.started;
    const L = LEVELS[s.lvl], key = boardKey(s.lvl, s.phone);
    if (won) {
      const par = L.par[s.phone ? 1 : 0], secs = s.elapsed / 1000;
      s.points += Math.round(Math.max(0, par - secs) * L.mult * 5);
      for (let i = 0; i < N(); i++) if (s.mine[i]) s.mark[i] = 1; // flag whatever is left
      s.flags = s.cfg.mines; play('win');
    } else {
      play('boom'); s.shake = reduced.current ? 0 : 12;
      const hx = s.bx + (s.hit % s.cfg.cols) * s.cell + s.cell / 2, hy = s.by + Math.floor(s.hit / s.cfg.cols) * s.cell + s.cell / 2;
      s.bursts.push({ x: hx, y: hy, t: 0, max: 44, size: Math.max(0.8, s.cell / 30) });
      // the other hazards appear one after another, nearest first
      for (let i = 0; i < N(); i++) if (s.mine[i] && i !== s.hit) { const d = Math.hypot((i % s.cfg.cols) - (s.hit % s.cfg.cols), Math.floor(i / s.cfg.cols) - Math.floor(s.hit / s.cfg.cols)); s.boomAt[i] = s.endAt + 250 + d * 70; }
      s.boomAt[s.hit] = s.endAt;
    }
    const ms = Math.round(s.elapsed);
    setResult({ points: s.points, ms, cleared: s.opened, why }); setPeek(false);
    const prevP = bestRef.current[key] ?? 0, prevT = bestRef.current[`${key}-time`];
    const nb: '' | 'points' | 'time' = won && (prevT == null || Math.round(ms / 100) < prevT) ? 'time' : s.points > prevP ? 'points' : '';
    setNewBest(nb);
    setBest(b => ({ ...b, [key]: Math.max(b[key] ?? 0, s.points), ...(won ? { [`${key}-time`]: Math.min(b[`${key}-time`] ?? Infinity, Math.round(ms / 100)) } : {}) }));
    const post = (level: string, score: number) => fetch('/api/games/score', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ game: 'minesweeper', level, score }) }).catch(() => {});
    post(key, s.points); if (won) post(`${key}-time`, Math.max(1, Math.round(ms / 100)));
    setTimeout(() => setMode(s.mode), won ? 900 : 1600);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const reveal = (start: number) => { // opens a square, and spreads through empty ones
    const s = g.current, L = LEVELS[s.lvl], now = performance.now(), sx = start % s.cfg.cols, sy = Math.floor(start / s.cfg.cols);
    const stack = [start]; let count = 0;
    while (stack.length) {
      const i = stack.pop()!; if (s.open[i] || s.mark[i] === 1) continue;
      s.open[i] = 1; s.mark[i] = 0; count++; s.opened++; s.points += 10 * L.mult;
      s.openAt[i] = now + Math.hypot((i % s.cfg.cols) - sx, Math.floor(i / s.cfg.cols) - sy) * 22;
      if (!s.adj[i]) for (const j of neighbors(i)) if (!s.open[j] && !s.mine[j]) stack.push(j);
    }
    return count;
  };
  const checkWin = () => { const s = g.current; if (s.opened === N() - s.cfg.mines) finish(true, `You cleared every ${LEVELS[s.lvl].hazard} in ${LEVELS[s.lvl].name}.`); };
  const openCell = (i: number) => {
    const s = g.current; if (s.mode !== 'play' || i < 0 || i >= N()) return;
    if (s.open[i]) return chord(i);
    if (s.mark[i] === 1) return;
    if (!s.placed) placeMines(i);
    if (s.mine[i]) { s.hit = i; s.open[i] = 1; finish(false, `You hit a ${LEVELS[s.lvl].hazard}.`); return; }
    const c = reveal(i); play(c > 1 ? 'flood' : 'open'); checkWin();
  };
  /** Tapping an opened number with the right number of flags around it opens the rest. */
  const chord = (i: number) => {
    const s = g.current; if (!s.adj[i]) return;
    const ns = neighbors(i), flagged = ns.filter(j => s.mark[j] === 1).length; if (flagged !== s.adj[i]) return;
    const bad = ns.find(j => s.mine[j] && s.mark[j] !== 1 && !s.open[j]);
    if (bad != null) { s.hit = bad; s.open[bad] = 1; finish(false, `You hit a ${LEVELS[s.lvl].hazard}: one of your flags was in the wrong place.`); return; }
    let c = 0; for (const j of ns) if (!s.open[j] && s.mark[j] !== 1) c += reveal(j);
    if (c) { play(c > 1 ? 'flood' : 'open'); checkWin(); }
  };
  const cycleMark = (i: number) => {
    const s = g.current; if (s.mode !== 'play' || i < 0 || i >= N() || s.open[i]) return;
    s.mark[i] = (s.mark[i] + 1) % 3; s.flags += s.mark[i] === 1 ? 1 : s.mark[i] === 2 ? -1 : 0;
    play(s.mark[i] === 1 ? 'flag' : 'unflag');
    try { if (s.mark[i] === 1) navigator.vibrate?.(18); } catch {}
  };

  const start = useCallback((l: Lvl) => {
    const s = g.current, L = layout(l), n = L.cfg.cols * L.cfg.rows;
    Object.assign(s, { mode: 'play' as Mode, lvl: l, cfg: L.cfg, cell: L.cell, W: L.W, H: L.H, bx: L.B, by: TOP + L.B,
      mine: new Uint8Array(n), open: new Uint8Array(n), mark: new Uint8Array(n), adj: new Uint8Array(n), openAt: new Float32Array(n), boomAt: new Float32Array(n).fill(-1),
      placed: false, started: 0, elapsed: 0, opened: 0, points: 0, flags: 0, hit: -1, bursts: [], shake: 0, hover: -1 });
    s.scene = makeScene(l, L.W, L.H, { bx: L.B, by: TOP + L.B, bw: L.cfg.cols * L.cell, bh: L.cfg.rows * L.cell, cell: L.cell, top: TOP }); groundArt.current = {};
    grain.current = makeGrain(L.W, L.H);
    setLvl(l); setDims({ W: L.W, H: L.H }); setMode('play'); setFlagMode(false); setPeek(false);
    if (L.ph) setTimeout(() => wrapEl.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // pausing stops the clock and covers the board, so it can't be studied for free
  const pause = useCallback((on: boolean) => {
    const s = g.current;
    if (on && s.mode === 'play') { s.mode = 'paused'; s.pausedAt = performance.now(); s.hover = -1; s.press = -1; setMode('paused'); }
    else if (!on && s.mode === 'paused') { if (s.placed) s.started += performance.now() - s.pausedAt; s.mode = 'play'; setMode('play'); canvas.current?.focus(); }
  }, []);
  const toMenu = () => { const s = g.current; s.mode = 'menu'; s.W = MENU_W; s.H = MENU_H; grain.current = makeGrain(MENU_W, MENU_H); setDims({ W: MENU_W, H: MENU_H }); setMode('menu'); };
  /** Hovering a level in the menu shows its map behind. */
  const preview = (l: Lvl) => { if (g.current.mode === 'menu') g.current.lvl = l; };

  /* ---------- main loop ---------- */
  useEffect(() => {
    const cv = canvas.current!; const ctx = cv.getContext('2d')!;
    let raf = 0, last = performance.now(), cw = 0, ch = 0, dpr = 1;
    if (!grain.current) grain.current = makeGrain(MENU_W, MENU_H);
    const loop = (now: number) => {
      const s = g.current, f = Math.min(4, (now - last) / 16.667); last = now; s.t += f;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      if (cw !== s.W || ch !== s.H || cv.width !== Math.round(s.W * dpr)) { cw = s.W; ch = s.H; cv.width = Math.round(s.W * dpr); cv.height = Math.round(s.H * dpr); }
      s.night += ((document.documentElement.dataset.theme === 'dark' ? 1 : 0) - s.night) * Math.min(1, 0.05 * f);
      const n = s.night, nightKey = n > 0.5 ? 1 : 0, lv = s.lvl;
      for (const b of s.bursts) b.t += f; s.bursts = s.bursts.filter(b => b.t < b.max); s.shake *= Math.pow(0.85, f);
      if (s.mode === 'lost') for (let i = 0; i < s.boomAt.length; i++) if (s.boomAt[i] > 0 && now >= s.boomAt[i] && !s.open[i]) { s.open[i] = 1; if (s.mark[i] !== 1 && Math.random() < 0.18 && s.bursts.length < 8) s.bursts.push({ x: s.bx + (i % s.cfg.cols) * s.cell + s.cell / 2, y: s.by + Math.floor(i / s.cfg.cols) * s.cell + s.cell / 2, t: 0, max: 26, size: 0.4 }); }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.save();
      if (s.shake > 0.3) ctx.translate((Math.random() - .5) * s.shake, (Math.random() - .5) * s.shake);
      // the scenery: border picture and the board's ground (drawn once per game and per day/night), then what moves in the border
      const menu = s.mode === 'menu';
      let sc = menu ? menuScenes.current[lv] : s.scene;
      if (!sc || sc.W !== s.W) {
        const mb = { bx: s.W / 2, by: (s.H + TOP) / 2, bw: 0, bh: 0, cell: 40, top: TOP }; // the menu shows the scene alone
        sc = makeScene(lv, s.W, s.H, menu ? mb : { bx: s.bx, by: s.by, bw: s.cfg.cols * s.cell, bh: s.cfg.rows * s.cell, cell: s.cell, top: TOP }, menu ? { iraq: 11, hormuz: 22, syria: 37 }[lv] : undefined);
        if (menu) menuScenes.current[lv] = sc; else s.scene = sc;
      }
      const gk = `${sc.lvl}-${sc.seed}-${s.W}x${s.H}-${nightKey}`;
      if (!groundArt.current[gk]) { const c = makeCanvas(s.W * dpr, s.H * dpr), x = c.getContext('2d')!; x.scale(dpr, dpr); drawGround(x, sc, nightKey ? 0.85 : 0); groundArt.current[gk] = c; }
      ctx.drawImage(groundArt.current[gk], 0, 0, s.W, s.H);
      drawLive(ctx, sc, n, s.t, f);

      if (!menu) {
        const cols = menu ? MENU_BOARD.cols : s.cfg.cols, rows = menu ? MENU_BOARD.rows : s.cfg.rows, C = menu ? MENU_BOARD.cell : s.cell;
        const bx = sc.bx, by = sc.by, total = cols * rows;
        // squares are pieces of the ground: copied square by square from the raised or dug-down picture
        const tk = `${gk}-${C}-${cols}x${rows}-${dpr}`;
        if (!tileArt.current[tk]) { tileArt.current = {}; tileArt.current[tk] = makeBoardArt(groundArt.current[gk], sc, nightKey ? 0.85 : 0, dpr, cols, rows); }
        const art = tileArt.current[tk];
        const cell = (src: HTMLCanvasElement, x: number, y: number) => ctx.drawImage(src, x * dpr, y * dpr, C * dpr, C * dpr, x, y, C, C);
        const face = (C - art.gap - art.d) / 2 + 1; // middle of a square's top face
        const rad = Math.max(2, C * 0.1);
        const setFont = (k: number) => { ctx.font = `900 ${Math.round(C * k)}px Merriweather, Georgia, serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; };
        for (let i = 0; i < total; i++) {
          const x = bx + (i % cols) * C, y = by + Math.floor(i / cols) * C;
          if (s.open[i] && now - s.openAt[i] >= 0) {
            cell(art.dug, x, y);
            if (s.mine[i] && (s.mode === 'lost' || s.mode === 'won')) {
              if (i === s.hit) { ctx.fillStyle = 'rgba(214,58,44,.55)'; ctx.fillRect(x, y, C, C); }
              if (s.mark[i] === 1) drawFlag(ctx, x + C / 2, y + C / 2, C, n); else drawHazard(ctx, lv, x + C / 2, y + C / 2, C, n, s.t);
            } else if (s.adj[i] && now - s.openAt[i] > 90) {
              setFont(0.6); const tx = x + C / 2, ty = y + C / 2 + C * 0.04, txt = String(s.adj[i]);
              ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillText(txt, tx + 0.5, ty + Math.max(1, C * 0.045)); // shadow, for contrast on the ground
              ctx.fillStyle = digNumColor(lv, s.adj[i]); ctx.fillText(txt, tx, ty);
            }
            continue;
          }
          cell(art.raised, x, y);
          const hov = i === s.hover && s.mode === 'play', pr = i === s.press && s.mode === 'play';
          if (hov || pr) { ctx.fillStyle = pr ? 'rgba(0,0,0,.18)' : 'rgba(255,255,255,.2)'; ctx.beginPath(); ctx.roundRect(x + 1, y + 1, C - art.gap, C - art.gap - art.d, rad); ctx.fill(); }
          if (s.mark[i] === 1) drawFlag(ctx, x + C / 2, y + face, C, n);
          else if (s.mark[i] === 2) { setFont(0.55); ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.fillText('?', x + C / 2 + 0.5, y + face + 2); ctx.fillStyle = '#ffffff'; ctx.fillText('?', x + C / 2, y + face + 1); }
          if (s.mode === 'lost' && s.mark[i] === 1 && !s.mine[i]) { ctx.strokeStyle = '#d63a2c'; ctx.lineWidth = Math.max(2, C * 0.08); ctx.beginPath(); ctx.moveTo(x + C * 0.2, y + C * 0.2); ctx.lineTo(x + C * 0.8, y + C * 0.8); ctx.moveTo(x + C * 0.8, y + C * 0.2); ctx.lineTo(x + C * 0.2, y + C * 0.8); ctx.stroke(); }
        }
        // squares just cleared: the piece of ground lifts out and tumbles away
        for (let i = 0; i < total; i++) {
          if (!s.open[i] || (s.mine[i] && s.mode !== 'play')) continue;
          const k = (now - s.openAt[i]) / 300; if (k < 0 || k >= 1) continue;
          const x = bx + (i % cols) * C, y = by + Math.floor(i / cols) * C, side = i % 2 ? 1 : -1, flip = Math.cos(k * Math.PI);
          ctx.save(); ctx.globalAlpha = 1 - k * k;
          ctx.translate(x + C / 2 + side * k * C * 0.35, y + C / 2 - k * C * 0.55 + k * k * C * 0.25); ctx.rotate(side * k * 0.9); ctx.scale(1 - k * 0.15, flip * (1 - k * 0.15));
          ctx.drawImage(art.raised, x * dpr, y * dpr, C * dpr, C * dpr, -C / 2, -C / 2, C, C);
          if (flip < 0) { ctx.fillStyle = 'rgba(40,25,10,.45)'; ctx.fillRect(-C / 2 + 1, -C / 2 + 1, C - art.gap, C - art.gap - art.d); } // the underside
          ctx.restore();
        }
        drawLive(ctx, sc, n, s.t, 0, 'board'); // ships, trucks and dust where they pass over the squares
      }
      for (const b of s.bursts) drawBurst(ctx, b);
      // top bar
      ctx.save(); shadow(ctx, 8, 0, 3); ctx.fillStyle = mix('#fffaf0', '#262238', n); ctx.fillRect(0, 0, s.W, TOP - 8); ctx.restore();
      ctx.fillStyle = mix('#0e6462', '#4fb3ae', n); ctx.fillRect(0, TOP - 10, s.W, 2);
      const ink = mix('#1f2a2a', '#ecebf4', n), mute = mix('#6b7676', '#9a96b0', n);
      ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left'; ctx.fillStyle = mute; ctx.font = '700 10.5px Merriweather, Georgia, serif';
      const hx = s.mode === 'menu' ? 14 : 58; // room for the pause button on the left
      ctx.fillText(`${(s.W < 440 && lv === 'hormuz' ? 'Hormuz' : LEVELS[lv].name).toUpperCase()} · ${LEVELS[lv].level.toUpperCase()}`, hx, 20);
      if (s.mode !== 'menu') {
        const left = s.cfg.mines - s.flags, secs = s.placed ? (s.mode === 'play' ? now - s.started : s.mode === 'paused' ? s.pausedAt - s.started : s.elapsed) : 0;
        ctx.fillStyle = ink; ctx.font = '900 20px Merriweather, Georgia, serif'; ctx.fillText(`${left}`, hx, 43);
        const lw = ctx.measureText(`${left}`).width; ctx.fillStyle = mute; ctx.font = '700 11px Merriweather, Georgia, serif'; ctx.fillText('left', hx + 6 + lw, 42);
        const midX = Math.min(s.W / 2, s.W - 150);
        ctx.textAlign = 'center'; ctx.fillStyle = ink; ctx.font = '900 20px Merriweather, Georgia, serif'; ctx.fillText(fmtTime(secs), midX, 43);
        ctx.fillStyle = mute; ctx.font = '700 10.5px Merriweather, Georgia, serif'; ctx.fillText('SECONDS', midX, 20);
        ctx.textAlign = 'right'; ctx.fillText('POINTS', s.W - 56, 20); ctx.fillStyle = ink; ctx.font = '900 20px Merriweather, Georgia, serif'; ctx.fillText(s.points.toLocaleString(), s.W - 56, 43);
      }
      if (grain.current) { ctx.globalCompositeOperation = 'multiply'; ctx.drawImage(grain.current, 0, 0, s.W, s.H); ctx.globalCompositeOperation = 'source-over'; }
      ctx.restore();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
  // P or Esc pauses; switching tabs or apps pauses too
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName; if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const m = g.current.mode;
      if ((e.key === 'p' || e.key === 'P' || e.key === 'Escape') && (m === 'play' || m === 'paused')) { e.preventDefault(); pause(m === 'play'); }
    };
    const vis = () => { if (document.hidden) pause(true); };
    window.addEventListener('keydown', key); document.addEventListener('visibilitychange', vis);
    return () => { window.removeEventListener('keydown', key); document.removeEventListener('visibilitychange', vis); };
  }, [pause]);

  /* ---------- pointer input ---------- */
  const cellAt = (e: { clientX: number; clientY: number }) => {
    const s = g.current, r = canvas.current!.getBoundingClientRect(), x = (e.clientX - r.left) * s.W / r.width, y = (e.clientY - r.top) * s.H / r.height;
    const cx = Math.floor((x - s.bx) / s.cell), cy = Math.floor((y - s.by) / s.cell);
    return cx >= 0 && cy >= 0 && cx < s.cfg.cols && cy < s.cfg.rows ? cy * s.cfg.cols + cx : -1;
  };
  const pressRef = useRef<{ i: number; x: number; y: number; timer: number; long: boolean; touch: boolean } | null>(null);
  const onDown = (e: React.PointerEvent) => {
    const s = g.current; if (s.mode !== 'play') return;
    const i = cellAt(e); if (i < 0) return;
    if (e.pointerType === 'mouse') {
      if (e.button === 2) { e.preventDefault(); cycleMark(i); return; }
      if (e.button === 1) { e.preventDefault(); if (s.open[i]) chord(i); return; }
      s.press = i; pressRef.current = { i, x: e.clientX, y: e.clientY, timer: 0, long: false, touch: false }; return;
    }
    s.press = i;
    const p = { i, x: e.clientX, y: e.clientY, timer: 0, long: false, touch: true };
    p.timer = window.setTimeout(() => { p.long = true; s.press = -1; if (!s.open[i]) cycleMark(i); else chord(i); }, 380);
    pressRef.current = p;
  };
  const onMove = (e: React.PointerEvent) => {
    const s = g.current; if (e.pointerType === 'mouse') s.hover = cellAt(e);
    const p = pressRef.current; if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 12) { clearTimeout(p.timer); pressRef.current = null; s.press = -1; }
  };
  const onUp = (e: React.PointerEvent) => {
    const s = g.current, p = pressRef.current; pressRef.current = null; s.press = -1; if (!p) return;
    clearTimeout(p.timer); if (p.long) return;
    const i = cellAt(e); if (i !== p.i) return;
    if (p.touch && flagModeRef.current && !s.open[i]) cycleMark(i); else openCell(i);
  };

  const L = LEVELS[lvl], key = boardKey(lvl, phone), bt = best[`${key}-time`];
  const shareText = mode === 'won'
    ? `I cleared ${L.name} in Minesweeper in ${fmtTime(result.ms)} seconds for ${result.points.toLocaleString()} points. Can you beat it?`
    : `I scored ${result.points.toLocaleString()} points clearing ${L.name} in Minesweeper. Can you beat it?`;
  const enc = encodeURIComponent;
  return (
    <div className="ms" ref={wrapEl}>
      <div className="ft-stage ms-stage" style={{ width: `min(${dims.W}px, 100%)`, aspectRatio: `${dims.W} / ${dims.H}` }}
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={() => { pressRef.current && clearTimeout(pressRef.current.timer); pressRef.current = null; g.current.press = -1; }}
        onPointerLeave={() => { g.current.hover = -1; }} onContextMenu={e => e.preventDefault()}>
        <canvas ref={canvas} className="ft-canvas" tabIndex={0} aria-label="Minesweeper board. Click to clear a square, right-click to flag it." />
        {(mode === 'play' || mode === 'paused') && <button className="ft-mute ms-pause" onClick={() => pause(mode === 'play')} aria-label={mode === 'play' ? 'Pause' : 'Resume'} title={mode === 'play' ? 'Pause (P)' : 'Resume (P)'}>{mode === 'play' ? <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><rect x="2.5" y="2" width="3.2" height="10" rx="1" fill="currentColor"/><rect x="8.3" y="2" width="3.2" height="10" rx="1" fill="currentColor"/></svg> : <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M4 2.2v9.6L11.6 7z" fill="currentColor"/></svg>}</button>}
        {mode === 'paused' && <div className="ft-overlay ft-over ms-pausecover"><h2>Paused</h2><p>The clock is stopped.</p><div className="ft-btns"><button className="btn" onClick={() => pause(false)}>Resume</button><button className="btn ghost" onClick={toMenu}>Quit</button></div></div>}
        <button className="ft-mute" onClick={() => { const m = !muted; setMuted(m); mutedRef.current = m; try { localStorage.setItem('games-muted', m ? '1' : '0'); } catch {} }} aria-label={muted ? 'Turn sound on' : 'Mute sound'} aria-pressed={!muted}>{muted ? '🔇' : '🔊'}</button>
        {mode === 'menu' && (
          <div className="ft-overlay">
            <h2>Minesweeper</h2>
            <p>Clear every safe square without setting anything off. Each number shows how many hazards touch that square.</p>
            <div className="ft-cities" onMouseLeave={() => preview(g.current.lvl)}>
              {(Object.keys(LEVELS) as Lvl[]).map(l => {
                const k = boardKey(l, phone), c = phone ? LEVELS[l].phone : LEVELS[l].desk, t = best[`${k}-time`];
                return (
                  <button key={l} className={`ft-city ms-${l}`} onClick={() => start(l)} onMouseEnter={() => preview(l)} onFocus={() => preview(l)}>
                    <strong>{LEVELS[l].name}</strong><span>{LEVELS[l].level}</span>
                    <small>{c.cols}×{c.rows} · {c.mines} {LEVELS[l].hazard}s · Best: {(best[k] ?? 0).toLocaleString()} pts{t ? ` · ${fmtTime(t * 100)}s` : ''}</small>
                  </button>);
              })}
            </div>
            <p className="ft-keys">{phone ? 'Tap to clear · hold to flag · tap a number to clear around it' : 'Click to clear · right-click to flag · click a number to clear around it'}</p>
          </div>
        )}
        {(mode === 'won' || mode === 'lost') && !peek && (
          <div className="ft-overlay ft-over">
            <h2>{newBest ? (newBest === 'time' ? 'New best time!' : 'New personal best!') : mode === 'won' ? 'Cleared!' : 'Boom!'}</h2>
            <p>{result.why}</p>
            <div className="ft-scores">
              <div><span>Points</span><strong>{result.points.toLocaleString()}</strong></div>
              <div><span>{mode === 'won' ? 'Time' : 'Squares cleared'}</span><strong>{mode === 'won' ? `${fmtTime(result.ms)}s` : result.cleared}</strong></div>
              <div><span>{mode === 'won' ? 'Best time' : 'Best points'}</span><strong>{mode === 'won' ? (bt ? `${fmtTime(bt * 100)}s` : '–') : (best[key] ?? 0).toLocaleString()}</strong></div>
            </div>
            <div className="ft-btns">
              <button className="btn" onClick={() => start(lvl)}>Play again</button>
              <button className="btn ghost" onClick={toMenu}>Change level</button>
              <button className="btn ghost" onClick={() => setPeek(true)}>See the board</button>
            </div>
            <div className="ft-share">
              <span>Share your score</span>
              <a href={`https://wa.me/?text=${enc(shareText + ' ' + shareUrl)}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>
              <a href={`https://twitter.com/intent/tweet?text=${enc(shareText)}&url=${enc(shareUrl)}`} target="_blank" rel="noopener noreferrer">X</a>
              <button onClick={async () => { if (navigator.share) { try { await navigator.share({ text: shareText, url: shareUrl }); return; } catch {} } await navigator.clipboard.writeText(`${shareText} ${shareUrl}`); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>{copied ? 'Copied' : 'Copy'}</button>
            </div>
          </div>
        )}
        {(mode === 'won' || mode === 'lost') && peek && <button className="ms-results" onClick={() => setPeek(false)}>Show results</button>}
      </div>
      {mode === 'play' && phone && (
        <div className="ms-tools" role="group" aria-label="What a tap does">
          <button className={!flagMode ? 'on' : ''} aria-pressed={!flagMode} onClick={() => setFlagMode(false)}>⛏️ Clear</button>
          <button className={flagMode ? 'on' : ''} aria-pressed={flagMode} onClick={() => setFlagMode(true)}>🚩 Flag</button>
        </div>
      )}
    </div>
  );
}
