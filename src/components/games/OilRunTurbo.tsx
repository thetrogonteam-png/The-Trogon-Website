'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { paperSea, popFill } from './paper';
import { rng, mix, shadow, noShadow, makeCanvas, drawBarge, drawBarrel, drawMine, drawPatrol, drawDrone, drawBurst, makeSound, type Burst } from './OilRun';

/* Oil Run Turbo: a hidden, everything-adjustable Oil Run (like Google Snake's options).
   Pick the prize, how many float at once, speed, sea size, look, tug colour, and any mix of modes.
   Same paper cut-out look as Oil Run. Logical canvas 480x720; the grid's cell size changes with the sea size. */

type Mode = 'menu' | 'play' | 'paused' | 'over';
type Dir = 0 | 1 | 2 | 3; // up, right, down, left
const W = 480, H = 720, TOP = 60;
const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];

const PRIZES = { barrel: 'Oil barrel', gold: 'Gold barrel', can: 'Fuel can', pearl: 'Gulf pearl', mixed: 'Mixed' } as const;
const COUNTS = [1, 3, 5, 12] as const;
const SPEEDS = { slow: { name: 'Slow', ms: 190 }, normal: { name: 'Normal', ms: 135 }, fast: { name: 'Fast', ms: 88 } } as const;
const SIZES = { small: { name: 'Small', cell: 32 }, normal: { name: 'Normal', cell: 24 }, large: { name: 'Large', cell: 16 } } as const;
const THEMES = {
  day: { name: 'Day', sea: ['#5cc3e0', '#47b4d6', '#3aa7cc', '#2f9fc8'], n: 0 },
  night: { name: 'Night', sea: ['#14305a', '#102a50', '#0e2448', '#0b1f40'], n: 1 },
  storm: { name: 'Storm', sea: ['#5d7f8c', '#527380', '#486874', '#3e5d69'], n: 0.45 },
  slick: { name: 'Oil slick', sea: ['#2c2c38', '#262632', '#20202b', '#1b1b25'], n: 0.6 },
} as const;
const COLOURS = { teal: '#0e6462', red: '#b8372a', gold: '#c99416', navy: '#26407a' } as const;
const MODES = {
  edges: ['No edges', 'Sail off one side, come back on the other'],
  walls: ['Buoys', 'Every prize drops a buoy you must avoid'],
  portals: ['Canals', 'Two pairs of canals take you across the sea'],
  islands: ['Islands', 'Paper islands to steer around'],
  poison: ['Leaking barrels', 'Some prizes are poison: don’t touch them'],
  key: ['Key & lock', 'Prizes are locked until you pick up the key'],
  crates: ['Push crates', 'Floating crates you shove out of the way; jam one and you crash'],
  minesweeper: ['Minesweeper sea', 'Hidden mines; the water you cross shows how many are near'],
  twin: ['Twin', 'Every prize swaps your bow and stern'],
  mirror: ['Mirror', 'A second tug copies you, left and right swapped'],
  magnet: ['Magnet', 'Prizes drift toward your tug'],
  wrecks: ['Wrecks', 'Every prize leaves a wreck where your stern was'],
  fog: ['Fog', 'You only see the water near your tug'],
  shield: ['Shield', 'Every 5th prize gives a shield that saves you once'],
  drones: ['Drone strikes', 'Red Sea strikes with a 2-second warning'],
  boats: ['Fast boats', 'Patrol boats race across your path'],
  mines: ['Mines', 'Floating mines appear over time'],
  peaceful: ['Peaceful', 'Nothing can sink you. Just sail.'],
} as const;
type ModeKey = keyof typeof MODES;
type Cfg = { prize: keyof typeof PRIZES; count: number; speed: keyof typeof SPEEDS; size: keyof typeof SIZES; theme: keyof typeof THEMES; colour: keyof typeof COLOURS; modes: ModeKey[] };
const DEFAULT: Cfg = { prize: 'barrel', count: 1, speed: 'normal', size: 'normal', theme: 'day', colour: 'teal', modes: [] };

type Seg = { x: number; y: number; px: number; py: number; d: Dir };
type Prize = { x: number; y: number; kind: 'barrel' | 'gold' | 'can' | 'pearl'; poison: boolean };
type Strike = { x: number; y: number; t: number; hit: boolean };
type Boat = { x: number; y: number; d: Dir; warn: number; acc: number };

const pick = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)];

export function OilRunTurbo() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [mode, setMode] = useState<Mode>('menu');
  const [cfg, setCfg] = useState<Cfg>(DEFAULT);
  const [result, setResult] = useState({ score: 0, length: 0, why: '' });
  const [muted, setMuted] = useState(true);
  const mutedRef = useRef(true);
  const sound = useRef<ReturnType<typeof makeSound> | null>(null);
  const seaArt = useRef<Record<string, HTMLCanvasElement>>({});
  const makeFog = useRef<HTMLCanvasElement | null>(null);
  const g = useRef({
    mode: 'menu' as Mode, cfg: DEFAULT, cols: 20, rows: 27, cell: 24, on: new Set<ModeKey>(),
    snake: [] as Seg[], mirror: [] as Seg[], dir: 1 as Dir, queue: [] as Dir[], grow: 0,
    acc: 0, prog: 1, ticks: 0, score: 0, t: 0, shield: 0,
    prizes: [] as Prize[], walls: new Set<number>(), wrecks: new Set<number>(), land: new Set<number>(), crates: new Set<number>(),
    portals: [] as { a: number; b: number }[], hidden: new Set<number>(), seen: new Map<number, number>(),
    keyAt: -1, locked: false, pendingWreck: -1,
    strikes: [] as Strike[], nextStrike: 0, boats: [] as Boat[], nextBoat: 0, mines: [] as { k: number; t: number }[], nextMine: 0,
    bursts: [] as Burst[], shake: 0, overAt: 0,
  });

  useEffect(() => {
    try {
      if (localStorage.getItem('games-muted') === '0') { setMuted(false); mutedRef.current = false; }
      const saved = JSON.parse(localStorage.getItem('turbo-cfg') || 'null');
      if (saved && typeof saved === 'object') { const c = { ...DEFAULT, ...saved, modes: (saved.modes || []).filter((m: string) => m in MODES) }; setCfg(c); g.current.cfg = c; }
      if (localStorage.getItem('or-test') === '1') (window as any).__ort = g; // hook for automated tests only
    } catch {}
  }, []);
  const save = (c: Cfg) => { setCfg(c); g.current.cfg = c; try { localStorage.setItem('turbo-cfg', JSON.stringify(c)); } catch {} };
  const play = (k: keyof ReturnType<typeof makeSound>) => { if (mutedRef.current) return; try { sound.current ??= makeSound(); sound.current[k](); } catch {} };

  /* ---------- grid helpers ---------- */
  const K = (x: number, y: number) => y * g.current.cols + x;
  const XY = (k: number) => ({ x: k % g.current.cols, y: Math.floor(k / g.current.cols) });
  const wrapX = (v: number) => { const n = g.current.cols; return ((v % n) + n) % n; };
  const wrapY = (v: number) => { const n = g.current.rows; return ((v % n) + n) % n; };
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < g.current.cols && y < g.current.rows;
  const onSnake = (k: number, skipTails = false) => {
    const s = g.current;
    for (const body of [s.snake, s.mirror]) { const n = body.length - (skipTails ? 1 : 0); for (let i = 0; i < n; i++) if (K(body[i].x, body[i].y) === k) return true; }
    return false;
  };
  const blocked = (k: number) => {
    const s = g.current;
    return s.walls.has(k) || s.wrecks.has(k) || s.land.has(k) || s.crates.has(k) || s.portals.some(p => p.a === k || p.b === k) || s.mines.some(m => m.k === k) || k === s.keyAt || s.prizes.some(p => K(p.x, p.y) === k);
  };
  const freeCell = (avoid = 4) => {
    const s = g.current, h = s.snake[0];
    for (let tries = 0; tries < 600; tries++) {
      const x = Math.floor(Math.random() * s.cols), y = Math.floor(Math.random() * s.rows), k = K(x, y);
      if (blocked(k) || onSnake(k) || s.hidden.has(k)) continue;
      if (h && Math.abs(h.x - x) + Math.abs(h.y - y) < avoid) continue;
      return k;
    }
    return -1;
  };
  const prizeKind = (): Prize['kind'] => { const p = g.current.cfg.prize; return p === 'mixed' ? pick(['barrel', 'gold', 'can', 'pearl'] as const) : p; };
  const addPrize = (poison = false) => { const k = freeCell(3); if (k < 0) return; const { x, y } = XY(k); g.current.prizes.push({ x, y, kind: prizeKind(), poison }); };
  const fillPrizes = () => {
    const s = g.current;
    while (s.prizes.filter(p => !p.poison).length < s.cfg.count) { const before = s.prizes.length; addPrize(); if (s.prizes.length === before) break; }
    if (s.on.has('poison')) { const want = Math.max(1, Math.ceil(s.cfg.count / 2)); while (s.prizes.filter(p => p.poison).length < want) { const before = s.prizes.length; addPrize(true); if (s.prizes.length === before) break; } }
  };
  const spawnKey = () => { const s = g.current; s.keyAt = freeCell(5); s.locked = s.keyAt >= 0; };

  /* ---------- start ---------- */
  const start = useCallback((c: Cfg) => {
    const s = g.current, sz = SIZES[c.size];
    const cols = Math.floor(W / sz.cell), rows = Math.floor((H - TOP) / sz.cell);
    Object.assign(s, {
      mode: 'play' as Mode, cfg: c, cols, rows, cell: sz.cell, on: new Set(c.modes), dir: 0 as Dir, queue: [], grow: 0, acc: 0, prog: 1, ticks: 0, score: 0, t: 0, shield: 0,
      prizes: [], walls: new Set(), wrecks: new Set(), land: new Set(), crates: new Set(), portals: [], hidden: new Set(), seen: new Map(),
      keyAt: -1, locked: false, pendingWreck: -1, strikes: [], nextStrike: 3500, boats: [], nextBoat: 4000, mines: [], nextMine: 5000, bursts: [], shake: 0,
    });
    const hx = Math.floor(cols / 2), hy = Math.floor(rows * 0.62);
    s.snake = [0, 1, 2].map(i => ({ x: hx, y: hy + i, px: hx, py: hy + i, d: 0 as Dir }));
    s.mirror = s.on.has('mirror') ? s.snake.map(p => ({ ...p, x: cols - 1 - p.x, px: cols - 1 - p.px })) : [];
    if (s.on.has('mirror') && s.mirror[0].x === hx) s.mirror = s.mirror.map(p => ({ ...p, x: p.x - 2, px: p.px - 2 })); // odd widths: keep the twins apart
    const clear = (k: number) => { const { x, y } = XY(k); return Math.abs(x - hx) > 2 || y < hy - 6 || y > hy + 3; };
    if (s.on.has('islands')) {
      const r = rng(Date.now() & 0xffff);
      for (let i = 0; i < Math.round(cols * rows / 110); i++) {
        let x = Math.floor(r() * cols), y = Math.floor(r() * rows);
        for (let j = 0; j < 3 + Math.floor(r() * 4); j++) { const k = K(x, y); if (clear(k)) s.land.add(k); const d = Math.floor(r() * 4); x = Math.max(1, Math.min(cols - 2, x + DX[d])); y = Math.max(1, Math.min(rows - 2, y + DY[d])); }
      }
    }
    if (s.on.has('portals')) for (let i = 0; i < 2; i++) { const a = freeCell(6), b0 = a >= 0 ? (s.portals.push({ a, b: -1 }), freeCell(6)) : -1; if (a >= 0 && b0 >= 0 && Math.abs(XY(a).x - XY(b0).x) + Math.abs(XY(a).y - XY(b0).y) > 6) s.portals[s.portals.length - 1].b = b0; else s.portals.pop(); }
    if (s.on.has('crates')) for (let i = 0; i < Math.round(cols * rows / 60); i++) { const k = freeCell(4); if (k >= 0 && clear(k)) s.crates.add(k); }
    if (s.on.has('minesweeper')) for (let i = 0; i < Math.round(cols * rows * 0.06); i++) { const k = freeCell(5); if (k >= 0 && clear(k)) s.hidden.add(k); }
    fillPrizes();
    if (s.on.has('key')) spawnKey();
    setMode('play'); setTimeout(() => canvas.current?.focus({ preventScroll: true }), 0);
  }, []);

  const finish = useCallback((why: string, at?: { x: number; y: number } | null) => {
    const s = g.current; if (s.mode !== 'play') return;
    s.mode = 'over'; s.overAt = performance.now(); setMode('over'); if (at !== null) play('boom');
    const h = at === undefined ? s.snake[0] : at; if (h) s.bursts.push({ x: (h.x + 0.5) * s.cell, y: TOP + (h.y + 0.5) * s.cell, t: 0, max: 40, size: 1.2 * s.cell / 24 });
    s.shake = 10;
    setResult({ score: s.score, length: s.snake.length - 1, why });
  }, []);

  const turn = (d: Dir) => {
    const s = g.current; if (s.mode !== 'play') return;
    const last = s.queue.length ? s.queue[s.queue.length - 1] : s.dir;
    if (d === last || (d + 2) % 4 === last || s.queue.length >= 2) return;
    s.queue.push(d); play('turn');
  };
  const pause = useCallback((on: boolean) => { const s = g.current; if (on && s.mode === 'play') { s.mode = 'paused'; setMode('paused'); } else if (!on && s.mode === 'paused') { s.mode = 'play'; setMode('play'); canvas.current?.focus({ preventScroll: true }); } }, []);

  /* ---------- one move ---------- */
  // Works out where a tug's bow goes next. Returns null when it crashed (and calls finish), else the new cell.
  const advance = (body: Seg[], dir: Dir, who: string): { x: number; y: number; eat: Prize | null; key: boolean } | null => {
    const s = g.current, safe = s.on.has('peaceful');
    const h = body[0]; let nx = h.x + DX[dir], ny = h.y + DY[dir];
    const saved = () => { if (safe) return true; if (s.shield > 0) { s.shield--; play('gold'); return true; } return false; };
    if (!inside(nx, ny)) { if (s.on.has('edges') || saved()) { nx = wrapX(nx); ny = wrapY(ny); } else { finish(`${who} ran into the coast.`); return null; } }
    let k = K(nx, ny);
    const portal = s.portals.find(p => p.a === k || p.b === k);
    if (portal) { const out = XY(portal.a === k ? portal.b : portal.a); nx = out.x + DX[dir]; ny = out.y + DY[dir]; if (!inside(nx, ny)) { nx = wrapX(nx); ny = wrapY(ny); } k = K(nx, ny); }
    if (s.crates.has(k)) { // push the crate one cell on, if there's room
      let tx = nx + DX[dir], ty = ny + DY[dir]; if (!inside(tx, ty)) { tx = wrapX(tx); ty = wrapY(ty); }
      const tk = K(tx, ty);
      if (inside(nx + DX[dir], ny + DY[dir]) || s.on.has('edges')) {
        if (!blocked(tk) && !onSnake(tk) && !s.hidden.has(tk)) { s.crates.delete(k); s.crates.add(tk); }
        else if (!saved()) { finish(`${who} jammed a crate.`, { x: nx, y: ny }); return null; } else s.crates.delete(k);
      } else if (!saved()) { finish(`${who} jammed a crate against the coast.`, { x: nx, y: ny }); return null; } else s.crates.delete(k);
    }
    if (s.land.has(k)) { if (!saved()) { finish(`${who} ran aground on an island.`); return null; } s.land.delete(k); }
    if (s.walls.has(k)) { if (!saved()) { finish(`${who} hit a buoy.`); return null; } s.walls.delete(k); }
    if (s.wrecks.has(k)) { if (!saved()) { finish(`${who} hit a wreck.`); return null; } s.wrecks.delete(k); }
    if (s.mines.some(m => m.k === k && m.t > 300)) { if (!saved()) { finish(`${who} hit a mine.`); return null; } s.mines = s.mines.filter(m => m.k !== k); }
    if (s.hidden.has(k)) { if (!saved()) { s.hidden.delete(k); finish(`${who} found a hidden mine.`, { x: nx, y: ny }); return null; } s.hidden.delete(k); }
    const eat = s.prizes.find(p => p.x === nx && p.y === ny) || null;
    if (eat && s.locked && !eat.poison) { if (!saved()) { finish(`${who} hit a locked cargo box. Get the key first.`); return null; } }
    if (eat?.poison) { if (!saved()) { finish(`${who} picked up a leaking barrel.`); return null; } s.prizes = s.prizes.filter(p => p !== eat); return { x: nx, y: ny, eat: null, key: false }; }
    const growing = s.grow > 0 || (!!eat && !s.locked);
    if (onSnake(k, !growing)) { if (!saved()) { finish(`${who} rammed the barges.`); return null; } }
    return { x: nx, y: ny, eat: eat && !s.locked ? eat : null, key: k === s.keyAt };
  };
  const move = (body: Seg[], nx: number, ny: number, dir: Dir, grow: boolean) => {
    const prev = body.map(p => ({ ...p }));
    body[0] = { x: nx, y: ny, px: prev[0].x, py: prev[0].y, d: dir };
    for (let i = 1; i < body.length; i++) body[i] = { x: prev[i - 1].x, y: prev[i - 1].y, px: prev[i].x, py: prev[i].y, d: prev[i - 1].d };
    const tail = prev[prev.length - 1];
    if (grow) body.push({ x: tail.x, y: tail.y, px: tail.x, py: tail.y, d: tail.d });
    return K(tail.x, tail.y); // the cell the stern just left (if not growing)
  };
  const step = () => {
    const s = g.current;
    if (s.queue.length) s.dir = s.queue.shift()!;
    s.ticks++;
    const mdir = (s.dir === 1 ? 3 : s.dir === 3 ? 1 : s.dir) as Dir;
    const a = advance(s.snake, s.dir, 'Your tug'); if (!a) return;
    const b = s.mirror.length ? advance(s.mirror, mdir, 'Your mirror tug') : null; if (s.mirror.length && !b) return;
    if (b && a.x === b.x && a.y === b.y && !s.on.has('peaceful')) return finish('The two tugs collided.');
    const ate = [a.eat, b?.eat].filter(Boolean) as Prize[];
    const grow = s.grow > 0 || ate.length > 0;
    const left = move(s.snake, a.x, a.y, s.dir, grow);
    if (b) move(s.mirror, b.x, b.y, mdir, grow);
    if (s.grow > 0) s.grow--;
    if (!grow && s.pendingWreck >= 0 && left === s.pendingWreck) { s.wrecks.add(left); s.pendingWreck = -1; }
    // minesweeper: the water you cross shows how many hidden mines touch it
    if (s.on.has('minesweeper')) for (const h of [s.snake[0], s.mirror[0]]) if (h) {
      let n = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const x = h.x + dx, y = h.y + dy; if ((dx || dy) && inside(x, y) && s.hidden.has(K(x, y))) n++; }
      s.seen.set(K(h.x, h.y), n);
    }
    if (a.key || b?.key) { s.keyAt = -1; s.locked = false; play('gold'); }
    for (const p of ate) {
      s.prizes = s.prizes.filter(q => q !== p);
      s.score += p.kind === 'gold' ? 5 : 1; play(p.kind === 'gold' ? 'gold' : 'pick');
      s.bursts.push({ x: (p.x + 0.5) * s.cell, y: TOP + (p.y + 0.5) * s.cell, t: 0, max: 16, size: 0.35 * s.cell / 24 });
      if (s.on.has('walls')) { const k = freeCell(5); if (k >= 0) s.walls.add(k); }
      if (s.on.has('wrecks')) { const t = s.snake[s.snake.length - 1]; s.pendingWreck = K(t.x, t.y); }
      if (s.on.has('shield') && s.score % 5 === 0 && s.shield < 1) s.shield = 1;
      if (s.on.has('twin')) { // bow and stern swap
        s.snake.reverse(); s.snake.forEach(q => { q.px = q.x; q.py = q.y; });
        // each piece now faces the one ahead of it; the new bow faces away from the barge behind it
        const toward = (a: Seg, b: Seg): Dir => { const dx = b.x - a.x, dy = b.y - a.y; return (dx === 1 || dx < -1 ? 1 : dx === -1 || dx > 1 ? 3 : dy === 1 || dy < -1 ? 2 : 0) as Dir; };
        for (let i = 1; i < s.snake.length; i++) s.snake[i].d = toward(s.snake[i], s.snake[i - 1]);
        if (s.snake[1]) s.dir = toward(s.snake[1], s.snake[0]); s.snake[0].d = s.dir; s.queue = [];
      }
    }
    if (ate.length) { fillPrizes(); if (s.on.has('key')) spawnKey(); }
    // magnet: prizes drift one cell toward the tug every other move
    if (s.on.has('magnet') && s.ticks % 2 === 0) {
      const h = s.snake[0];
      for (const p of s.prizes) {
        if (p.poison) continue;
        const dx = Math.sign(h.x - p.x), dy = Math.sign(h.y - p.y);
        const opts = Math.abs(h.x - p.x) > Math.abs(h.y - p.y) ? [[dx, 0], [0, dy]] : [[0, dy], [dx, 0]];
        for (const [ox, oy] of opts) { if (!ox && !oy) continue; const x = p.x + ox, y = p.y + oy, k = K(x, y); if (inside(x, y) && !blocked(k) && !onSnake(k)) { p.x = x; p.y = y; break; } }
      }
    }
    for (const bt of s.boats) if (bt.warn <= 0 && onSnake(K(bt.x, bt.y)) && !s.on.has('peaceful')) { if (s.shield > 0) { s.shield--; bt.x = -99; } else return finish('Struck by a fast boat.', { x: bt.x, y: bt.y }); }
  };

  /* ---------- main loop ---------- */
  useEffect(() => {
    const cv = canvas.current!; const ctx = cv.getContext('2d')!;
    const dpr = Math.min(2, window.devicePixelRatio || 1); cv.width = W * dpr; cv.height = H * dpr;
    let raf = 0, last = performance.now();
    const loop = (now: number) => {
      const s = g.current, c = s.cfg, th = THEMES[c.theme], n = th.n, C = s.cell, sc = C / 24;
      const ms = s.mode === 'paused' ? 0 : Math.max(0, Math.min(60, now - last)); last = now;
      const f = ms / 16.667; s.t += f;
      if (s.mode === 'play') {
        const stepMs = Math.max(SPEEDS[c.speed].ms * 0.6, SPEEDS[c.speed].ms - s.score * 1.2);
        s.acc += ms; s.prog = Math.min(1, s.acc / stepMs);
        while (s.acc >= stepMs && s.mode === 'play') { s.acc -= stepMs; step(); s.prog = 0; }
        // hazards
        if (s.on.has('drones')) {
          s.nextStrike -= ms;
          if (s.nextStrike <= 0) { s.nextStrike = 3000 + Math.random() * 3500; const k = freeCell(3); if (k >= 0) { const p = XY(k); s.strikes.push({ x: Math.min(p.x, s.cols - 2), y: Math.min(p.y, s.rows - 2), t: 0, hit: false }); play('warn'); } }
          for (const st of s.strikes) { st.t += ms; if (!st.hit && st.t >= 2000) {
            st.hit = true; s.bursts.push({ x: (st.x + 1) * C, y: TOP + (st.y + 1) * C, t: 0, max: 34, size: 1.1 * sc }); play('boom'); s.shake = 6;
            const inB = (p: { x: number; y: number }) => (p.x === st.x || p.x === st.x + 1) && (p.y === st.y || p.y === st.y + 1);
            if ([...s.snake, ...s.mirror].some(inB) && !s.on.has('peaceful')) { if (s.shield > 0) s.shield--; else finish('Hit by a drone strike.', null); }
            s.prizes = s.prizes.filter(p => !inB(p)); fillPrizes();
          } }
          s.strikes = s.strikes.filter(st => st.t < 2700);
        }
        if (s.on.has('mines')) {
          s.nextMine -= ms; if (s.nextMine <= 0 && s.mines.length < 12) { s.nextMine = 6000 + Math.random() * 4000; const k = freeCell(5); if (k >= 0) s.mines.push({ k, t: 0 }); }
          for (const m of s.mines) m.t += ms;
        }
        if (s.on.has('boats')) {
          s.nextBoat -= ms;
          if (s.nextBoat <= 0) { s.nextBoat = 5000 + Math.random() * 4000; const d = Math.floor(Math.random() * 4) as Dir; const h = s.snake[0];
            const b: Boat = d % 2 ? { x: d === 1 ? 0 : s.cols - 1, y: Math.max(0, Math.min(s.rows - 1, h.y + Math.floor(Math.random() * 7) - 3)), d, warn: 1400, acc: 0 } : { x: Math.max(0, Math.min(s.cols - 1, h.x + Math.floor(Math.random() * 7) - 3)), y: d === 2 ? 0 : s.rows - 1, d, warn: 1400, acc: 0 };
            s.boats.push(b); play('horn'); }
          for (const b of s.boats) { if (b.warn > 0) { b.warn -= ms; continue; } b.acc += ms; while (b.acc > 70) { b.acc -= 70; b.x += DX[b.d]; b.y += DY[b.d];
            if (onSnake(K(b.x, b.y)) && inside(b.x, b.y) && !s.on.has('peaceful')) { if (s.shield > 0) { s.shield--; b.x = -99; } else { finish('Struck by a fast boat.', { x: b.x, y: b.y }); break; } } } }
          s.boats = s.boats.filter(b => b.x > -3 && b.y > -3 && b.x < s.cols + 3 && b.y < s.rows + 3);
        }
      }
      for (const b of s.bursts) b.t += f; s.bursts = s.bursts.filter(b => b.t < b.max);
      s.shake *= 0.85;

      /* ---------- draw ---------- */
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.save();
      if (s.shake > 0.3) ctx.translate((Math.random() - .5) * s.shake, (Math.random() - .5) * s.shake);
      const sk = `${c.theme}-${C}`;
      if (!seaArt.current[sk]) { const cc = makeCanvas(W, H), x = cc.getContext('2d')!; paperSea(x, { x: 0, y: 0, w: W, h: H, band: C * 3, start: TOP - C * 2, shades: [...th.sea], night: n > 0.5, seed: C }); seaArt.current[sk] = cc; }
      ctx.drawImage(seaArt.current[sk], 0, 0, W, H);
      const px = (x: number) => (x + 0.5) * C, py = (y: number) => TOP + (y + 0.5) * C;
      const at = (x: number, y: number, fn: () => void, scale = sc) => { ctx.save(); ctx.translate(px(x), py(y)); ctx.scale(scale, scale); fn(); ctx.restore(); };
      if (c.theme === 'slick') { // rainbow sheen on the oil
        for (let i = 0; i < 6; i++) { const x = (i * 97 + s.t * 0.15) % (W + 120) - 60, y = TOP + ((i * 151) % (H - TOP)); const gr = ctx.createRadialGradient(x, y, 0, x, y, 60); gr.addColorStop(0, 'rgba(180,120,255,.12)'); gr.addColorStop(0.5, 'rgba(90,220,200,.08)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = gr; ctx.fillRect(x - 60, y - 60, 120, 120); }
      }
      if (s.mode !== 'menu') {
        // minesweeper numbers on water you've crossed
        if (s.on.has('minesweeper')) { ctx.font = `900 ${Math.round(C * 0.5)}px Merriweather, Georgia, serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          for (const [k, v] of s.seen) { const { x, y } = XY(k); ctx.fillStyle = n > 0.5 ? 'rgba(255,255,255,.08)' : 'rgba(255,255,255,.28)'; ctx.fillRect(x * C + 1, TOP + y * C + 1, C - 2, C - 2); if (v) { ctx.fillStyle = ['', '#0e6462', '#3d7f2e', '#b8372a', '#26407a', '#7a2a6a', '#8a5a1a', '#222', '#555'][v]; ctx.fillText(String(v), px(x), py(y) + 1); } } }
        // islands
        if (s.land.size) { ctx.save(); shadow(ctx, 8, 1.5, 4, n > 0.5 ? 'rgba(0,0,10,.5)' : 'rgba(10,40,60,.32)'); ctx.fillStyle = mix('#e8cf9a', '#5a5070', n); ctx.beginPath(); for (const k of s.land) { const { x, y } = XY(k); ctx.moveTo(px(x) + C * 0.72, py(y)); ctx.arc(px(x), py(y), C * 0.72, 0, Math.PI * 2); } ctx.fill(); ctx.restore();
          ctx.fillStyle = mix('#7fb069', '#2a4434', n); ctx.beginPath(); for (const k of s.land) { const { x, y } = XY(k); ctx.moveTo(px(x) + C * 0.5, py(y)); ctx.arc(px(x), py(y), C * 0.5, 0, Math.PI * 2); } ctx.fill(); }
        // canals (portals): paired rings
        s.portals.forEach((p, i) => { for (const k of [p.a, p.b]) { const { x, y } = XY(k); const colr = i ? '#f0a43a' : '#4fd1c5'; ctx.save(); shadow(ctx, 6, 1, 3, 'rgba(0,0,0,.35)'); ctx.strokeStyle = colr; ctx.lineWidth = C * 0.16; ctx.beginPath(); ctx.arc(px(x), py(y), C * 0.36, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
          ctx.strokeStyle = colr; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(px(x), py(y), C * 0.18, s.t * 0.08, s.t * 0.08 + 4.5); ctx.stroke(); } });
        // buoys and wrecks
        for (const k of s.walls) { const { x, y } = XY(k); at(x, y, () => { popFill(ctx, () => ctx.arc(0, 0, 8, 0, Math.PI * 2), mix('#d23a2c', '#6a2228', n), 0.6, n > 0.5); ctx.fillStyle = mix('#ffffff', '#b8b4cc', n); ctx.fillRect(-8, -2.5, 16, 5); }); }
        for (const k of s.wrecks) { const { x, y } = XY(k); at(x, y, () => { popFill(ctx, () => { ctx.moveTo(-10, -6); ctx.lineTo(9, -8); ctx.lineTo(11, 5); ctx.lineTo(-9, 8); ctx.closePath(); }, mix('#4a3a30', '#221c24', n), 0.5, n > 0.5); ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-6, -5); ctx.lineTo(2, 6); ctx.moveTo(5, -6); ctx.lineTo(-2, 3); ctx.stroke(); }); }
        // crates
        for (const k of s.crates) { const { x, y } = XY(k); at(x, y, () => { popFill(ctx, () => ctx.rect(-9, -9, 18, 18), mix('#b98a4e', '#4a3a40', n), 0.7, n > 0.5); ctx.strokeStyle = mix('#8a6236', '#2a2228', n); ctx.lineWidth = 1.6; ctx.strokeRect(-7, -7, 14, 14); ctx.beginPath(); ctx.moveTo(-7, -7); ctx.lineTo(7, 7); ctx.stroke(); }); }
        // the key
        if (s.keyAt >= 0) { const { x, y } = XY(s.keyAt); at(x, y, () => { ctx.rotate(Math.sin(s.t * 0.05) * 0.2); popFill(ctx, () => { ctx.arc(-4, 0, 5, 0, Math.PI * 2); ctx.rect(0, -1.6, 11, 3.2); ctx.rect(7, 1, 2.5, 4); ctx.rect(10, 1, 2, 3); }, '#e8b931', 0.6, n > 0.5); ctx.fillStyle = mix('#1b5a6a', '#0b1f40', n); ctx.beginPath(); ctx.arc(-4, 0, 2, 0, Math.PI * 2); ctx.fill(); }); }
        // mines
        for (const m of s.mines) { const { x, y } = XY(m.k); at(x, y, () => drawMine(ctx, 0, 0, s.t, n, Math.min(1, m.t / 300))); }
        // prizes
        for (const p of s.prizes) at(p.x, p.y, () => {
          if (p.poison) { drawBarrel(ctx, 0, 0, s.t, false, n); ctx.fillStyle = '#7bd34a'; ctx.beginPath(); ctx.arc(0, -1, 3.4, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#1a1a1a'; ctx.fillRect(-1.8, -2, 1.2, 1.2); ctx.fillRect(0.6, -2, 1.2, 1.2); const drip = (s.t * 0.05) % 1; ctx.fillStyle = 'rgba(123,211,74,.8)'; ctx.beginPath(); ctx.arc(5, 8 + drip * 5, 1.6, 0, Math.PI * 2); ctx.fill(); }
          else if (p.kind === 'barrel' || p.kind === 'gold') drawBarrel(ctx, 0, 0, s.t, p.kind === 'gold', n);
          else if (p.kind === 'can') { ctx.translate(0, Math.sin(s.t * 0.08 + p.x) * 1.5); popFill(ctx, () => { ctx.moveTo(-6, -8); ctx.lineTo(4, -8); ctx.lineTo(7, -5); ctx.lineTo(7, 9); ctx.lineTo(-6, 9); ctx.closePath(); }, mix('#c0392b', '#6a2228', n), 0.6, n > 0.5); ctx.fillStyle = mix('#8a2a20', '#40161a', n); ctx.fillRect(-4, -11, 6, 3); ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(-4, -3); ctx.lineTo(5, 6); ctx.moveTo(5, -3); ctx.lineTo(-4, 6); ctx.stroke(); }
          else { ctx.translate(0, Math.sin(s.t * 0.08 + p.x) * 1.5); popFill(ctx, () => { ctx.moveTo(-10, 2); ctx.quadraticCurveTo(0, -12, 10, 2); ctx.quadraticCurveTo(0, 8, -10, 2); }, mix('#e9d6b8', '#6a5a70', n), 0.5, n > 0.5); const gr = ctx.createRadialGradient(-1.5, -2, 0.5, 0, 0, 5.5); gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, mix('#e7e3f2', '#9a96b0', n)); ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(0, -0.5, 5, 0, Math.PI * 2); ctx.fill(); }
          if (s.locked && !p.poison) { ctx.strokeStyle = mix('#5a5a62', '#2a2a34', n); ctx.lineWidth = 2; ctx.strokeRect(-9, -9, 18, 18); ctx.fillStyle = mix('#5a5a62', '#2a2a34', n); ctx.fillRect(-3.5, 1, 7, 6); ctx.beginPath(); ctx.arc(0, 1, 3, Math.PI, 0); ctx.lineWidth = 1.6; ctx.stroke(); }
        });
        // drone strike targets
        for (const st of s.strikes) if (!st.hit) { const k = st.t / 2000, blink = Math.floor(st.t / (k > 0.7 ? 90 : 200)) % 2; ctx.strokeStyle = blink ? '#ff4d3a' : 'rgba(255,77,58,.4)'; ctx.lineWidth = 2; ctx.setLineDash([5, 4]); ctx.strokeRect(st.x * C + 2, TOP + st.y * C + 2, C * 2 - 4, C * 2 - 4); ctx.setLineDash([]);
          if (k > 0.78) { const kk = (k - 0.78) / 0.22; ctx.save(); ctx.translate((st.x + 1) * C, TOP + (st.y + 1) * C - (1 - kk) * 150); ctx.scale(sc, sc); drawDrone(ctx, 0, 0, n); ctx.restore(); } }
        // fast boats and their warnings
        for (const b of s.boats) { if (b.warn > 0) { if (Math.floor(b.warn / 160) % 2) { ctx.fillStyle = 'rgba(255,77,58,.85)'; const x = b.d === 1 ? 4 : b.d === 3 ? W - 16 : px(b.x) - 6, y = b.d === 2 ? TOP + 4 : b.d === 0 ? H - 16 : py(b.y) - 6; ctx.fillRect(x, y, 12, 12); } continue; }
          at(b.x, b.y, () => drawPatrol(ctx, 0, 0, [-Math.PI / 2, 0, Math.PI / 2, Math.PI][b.d], n)); }
        // the tugs and their barges
        const lerp = (seg: Seg) => { const dx = seg.x - seg.px, dy = seg.y - seg.py; const k = s.mode === 'play' || s.mode === 'paused' ? s.prog : 1; return Math.abs(dx) + Math.abs(dy) === 1 ? { x: seg.px + dx * k, y: seg.py + dy * k } : { x: seg.x, y: seg.y }; };
        const ang = (d: Dir) => [-Math.PI / 2, 0, Math.PI / 2, Math.PI][d];
        const drawBody = (body: Seg[], hull: string) => {
          for (let i = body.length - 1; i >= 1; i--) { const p = lerp(body[i]); at(p.x, p.y, () => drawBarge(ctx, 0, 0, ang(body[i].d), n, i)); }
          const h = lerp(body[0]);
          at(h.x, h.y, () => {
            ctx.rotate(ang(body[0].d)); shadow(ctx, 5, 2, 3);
            ctx.fillStyle = hull; ctx.beginPath(); ctx.moveTo(-13, -9); ctx.lineTo(7, -9); ctx.quadraticCurveTo(16, -8, 17, 0); ctx.quadraticCurveTo(16, 8, 7, 9); ctx.lineTo(-13, 9); ctx.quadraticCurveTo(-15, 0, -13, -9); ctx.fill(); noShadow(ctx);
            ctx.fillStyle = mix('#1e2a2a', '#0d1515', n); ctx.fillRect(-14, -9.5, 26, 2); ctx.fillRect(-14, 7.5, 26, 2);
            ctx.fillStyle = mix('#ffffff', '#c9c6d8', n); ctx.fillRect(-7, -5.5, 11, 11);
            ctx.fillStyle = n > 0.5 ? '#ffd77a' : '#2c3e50'; ctx.fillRect(1, -4, 2.5, 8);
            ctx.fillStyle = mix('#d34a3a', '#a23a32', n); ctx.fillRect(-11, -2.5, 4, 5);
            if (s.shield > 0 && body === s.snake) { ctx.strokeStyle = `rgba(79,209,197,${0.5 + Math.sin(s.t * 0.15) * 0.3})`; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(1, 0, 19, 0, Math.PI * 2); ctx.stroke(); }
          });
        };
        if (s.snake.length) drawBody(s.snake, mix(COLOURS[c.colour], '#ffffff', n * 0.15));
        if (s.mirror.length) drawBody(s.mirror, mix('#8a8fa0', '#4a4f60', n));
        if (c.theme === 'storm') { ctx.strokeStyle = 'rgba(220,235,245,.35)'; ctx.lineWidth = 1; ctx.beginPath(); for (let i = 0; i < 60; i++) { const x = (i * 53 + s.t * 2.2) % (W + 40) - 20, y = (i * 89 + s.t * 7) % H; ctx.moveTo(x, y); ctx.lineTo(x - 4, y + 12); } ctx.stroke(); }
        // fog: only the water around your tug(s) shows
        if (s.on.has('fog') && s.snake.length) {
          const fog = makeFog.current ??= makeCanvas(W, H); const fx = fog.getContext('2d')!;
          fx.globalCompositeOperation = 'source-over'; fx.clearRect(0, 0, W, H); fx.fillStyle = n > 0.5 ? 'rgba(8,12,24,.97)' : 'rgba(205,214,220,.96)'; fx.fillRect(0, TOP, W, H - TOP);
          fx.globalCompositeOperation = 'destination-out';
          for (const body of [s.snake, s.mirror]) if (body.length) { const h = lerp(body[0]); const gr = fx.createRadialGradient(px(h.x), py(h.y), C * 1.5, px(h.x), py(h.y), C * 4.5); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); fx.fillStyle = gr; fx.fillRect(0, 0, W, H); }
          ctx.drawImage(fog, 0, 0, W, H);
        }
      }
      for (const b of s.bursts) drawBurst(ctx, b);
      // score bar
      ctx.fillStyle = n > 0.5 ? '#1c1a2e' : '#ffffff'; ctx.fillRect(0, 0, W, TOP - 4); ctx.fillStyle = '#0e6462'; ctx.fillRect(0, TOP - 6, W, 2);
      const ink = n > 0.5 ? '#ecebf4' : '#1f2a2a', mute = n > 0.5 ? '#9a96b0' : '#6b7676';
      const hx = s.mode === 'play' || s.mode === 'paused' ? 58 : 14;
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = mute; ctx.font = '700 10.5px Merriweather, Georgia, serif'; ctx.fillText('OIL RUN TURBO', hx, 20);
      ctx.fillStyle = ink; ctx.font = '900 22px Merriweather, Georgia, serif'; ctx.fillText(`${s.score}`, hx, 45);
      ctx.fillStyle = mute; ctx.font = '700 11px Merriweather, Georgia, serif'; ctx.fillText(s.score === 1 ? 'point' : 'points', hx + 6 + ctx.measureText(`${s.score}`).width * 2.1, 44);
      ctx.textAlign = 'right'; ctx.fillText(`${Math.max(0, s.snake.length - 1)} barges${s.shield ? ' · shield' : ''}`, W - 56, 20);
      ctx.fillText(s.on.size ? [...s.on].map(m => MODES[m][0]).slice(0, 3).join(' · ') + (s.on.size > 3 ? ` +${s.on.size - 3}` : '') : 'Classic', W - 56, 42);
      ctx.restore();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    const vis = () => { last = performance.now(); if (document.hidden) pause(true); };
    document.addEventListener('visibilitychange', vis);
    return () => { cancelAnimationFrame(raf); document.removeEventListener('visibilitychange', vis); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finish, pause]);

  /* ---------- keys and swipes ---------- */
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName; if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const s = g.current, k = e.key;
      const map: Record<string, Dir> = { ArrowUp: 0, w: 0, W: 0, ArrowRight: 1, d: 1, D: 1, ArrowDown: 2, s: 2, S: 2, ArrowLeft: 3, a: 3, A: 3 };
      if ((k === 'p' || k === 'P' || k === 'Escape') && (s.mode === 'play' || s.mode === 'paused')) { e.preventDefault(); pause(s.mode === 'play'); return; }
      if (s.mode === 'paused' && k === ' ') { e.preventDefault(); pause(false); return; }
      if (s.mode === 'over' && (k === ' ' || k === 'Enter') && tag !== 'BUTTON') { e.preventDefault(); if (performance.now() - s.overAt > 700) start(s.cfg); return; }
      if (k in map && s.mode === 'play') { e.preventDefault(); turn(map[k]); }
    };
    window.addEventListener('keydown', down); return () => window.removeEventListener('keydown', down);
  });
  const touch = useRef<{ x: number; y: number } | null>(null);
  const onDown = (e: React.PointerEvent) => { if ((e.target as HTMLElement).closest('button,a,.ort-menu') || e.pointerType === 'mouse') return; touch.current = { x: e.clientX, y: e.clientY }; };
  const onMove = (e: React.PointerEvent) => { const t = touch.current; if (!t) return; const dx = e.clientX - t.x, dy = e.clientY - t.y; if (Math.max(Math.abs(dx), Math.abs(dy)) < 22) return; turn(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0)); touch.current = { x: e.clientX, y: e.clientY }; };
  const onUp = () => { touch.current = null; };

  const shuffle = () => {
    const keys = Object.keys(MODES) as ModeKey[];
    const pool = keys.filter(k => k !== 'peaceful'), n = Math.floor(Math.random() * 4), modes: ModeKey[] = [];
    while (modes.length < n) { const m = pick(pool); if (!modes.includes(m)) modes.push(m); }
    save({ prize: pick(Object.keys(PRIZES) as Cfg['prize'][]), count: pick(COUNTS), speed: pick(Object.keys(SPEEDS) as Cfg['speed'][]), size: pick(Object.keys(SIZES) as Cfg['size'][]), theme: pick(Object.keys(THEMES) as Cfg['theme'][]), colour: pick(Object.keys(COLOURS) as Cfg['colour'][]), modes });
  };
  const chip = (label: string, on: boolean, onClick: () => void, extra?: React.ReactNode, title?: string) =>
    <button key={label} type="button" className={`ort-chip ${on ? 'on' : ''}`} aria-pressed={on} onClick={onClick} title={title}>{extra}{label}</button>;

  return (
    <div className="or">
      <div className="ft-stage or-stage" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
        <canvas ref={canvas} className="ft-canvas" tabIndex={0} aria-label="Oil Run Turbo. Steer with the arrow keys or WASD, P to pause." />
        {(mode === 'play' || mode === 'paused') && <button className="ft-mute ms-pause" onClick={() => pause(mode === 'play')} aria-label={mode === 'play' ? 'Pause' : 'Resume'} title={mode === 'play' ? 'Pause (P)' : 'Resume (P)'}>{mode === 'play' ? <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><rect x="2.5" y="2" width="3.2" height="10" rx="1" fill="currentColor"/><rect x="8.3" y="2" width="3.2" height="10" rx="1" fill="currentColor"/></svg> : <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M4 2.2v9.6L11.6 7z" fill="currentColor"/></svg>}</button>}
        {mode === 'paused' && <div className="ft-overlay ft-over"><h2>Paused</h2><div className="ft-btns"><button className="btn" onClick={() => pause(false)}>Resume</button><button className="btn ghost" onClick={() => { g.current.mode = 'menu'; setMode('menu'); }}>Change settings</button></div></div>}
        <button className="ft-mute" onClick={() => { const m = !muted; setMuted(m); mutedRef.current = m; try { localStorage.setItem('games-muted', m ? '1' : '0'); } catch {} }} aria-label={muted ? 'Turn sound on' : 'Mute sound'} aria-pressed={!muted}>{muted ? '🔇' : '🔊'}</button>
        {mode === 'menu' && (
          <div className="ft-overlay ort-menu">
            <h2>Oil Run Turbo</h2>
            <div className="ort-rows">
              <div className="ort-row"><span>Prize</span>{(Object.keys(PRIZES) as Cfg['prize'][]).map(p => chip(PRIZES[p], cfg.prize === p, () => save({ ...cfg, prize: p })))}</div>
              <div className="ort-row"><span>How many</span>{COUNTS.map(n => chip(String(n), cfg.count === n, () => save({ ...cfg, count: n })))}</div>
              <div className="ort-row"><span>Speed</span>{(Object.keys(SPEEDS) as Cfg['speed'][]).map(p => chip(SPEEDS[p].name, cfg.speed === p, () => save({ ...cfg, speed: p })))}</div>
              <div className="ort-row"><span>Sea size</span>{(Object.keys(SIZES) as Cfg['size'][]).map(p => chip(SIZES[p].name, cfg.size === p, () => save({ ...cfg, size: p })))}</div>
              <div className="ort-row"><span>Look</span>{(Object.keys(THEMES) as Cfg['theme'][]).map(p => chip(THEMES[p].name, cfg.theme === p, () => save({ ...cfg, theme: p }), <i className="ort-sw" style={{ background: THEMES[p].sea[0] }} />))}</div>
              <div className="ort-row"><span>Tug</span>{(Object.keys(COLOURS) as Cfg['colour'][]).map(p => chip(p[0].toUpperCase() + p.slice(1), cfg.colour === p, () => save({ ...cfg, colour: p }), <i className="ort-sw" style={{ background: COLOURS[p] }} />))}</div>
              <div className="ort-row ort-modes"><span>Modes <small>(mix any)</small></span>{(Object.keys(MODES) as ModeKey[]).map(m => chip(MODES[m][0], cfg.modes.includes(m), () => save({ ...cfg, modes: cfg.modes.includes(m) ? cfg.modes.filter(x => x !== m) : [...cfg.modes, m] }), undefined, MODES[m][1]))}</div>
            </div>
            <div className="ft-btns"><button className="btn" onClick={() => start(cfg)}>Play</button><button className="btn ghost" onClick={shuffle}>Shuffle</button>{cfg.modes.length > 0 && <button className="btn ghost" onClick={() => save({ ...cfg, modes: [] })}>Clear modes</button>}</div>
            <p className="ft-keys"><kbd>←</kbd> <kbd>↑</kbd> <kbd>→</kbd> <kbd>↓</kbd> or <kbd>WASD</kbd> · swipe on phones · <kbd>P</kbd> pause</p>
          </div>
        )}
        {mode === 'over' && (
          <div className="ft-overlay ft-over">
            <h2>Run over</h2>
            <p>{result.why}</p>
            <div className="ft-scores"><div><span>Points</span><strong>{result.score}</strong></div><div><span>Barges</span><strong>{result.length}</strong></div></div>
            <div className="ft-btns">
              <button className="btn" onClick={() => start(g.current.cfg)}>Play again</button>
              <button className="btn ghost" onClick={() => { g.current.mode = 'menu'; setMode('menu'); }}>Change settings</button>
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
