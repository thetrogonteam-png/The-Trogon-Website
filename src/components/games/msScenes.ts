/* Minesweeper scenery: the ground under the squares, made fresh for every game.
   Iraq: open desert dunes and/or a desert highway with trucks · Hormuz: open sea, rocky islets or coast, ships and waves
   (a night shipping lane in dark mode) · Syria: a ruined town and/or farmland and olive groves, with drifting dust and smoke.
   Paper cut-out style: flat colour layers with soft shadows. */

export type Lvl = 'iraq' | 'hormuz' | 'syria';
type R = () => number;
export type Scene = {
  lvl: Lvl; seed: number; variant: string; W: number; H: number;
  // board rectangle (where the squares sit) and cell size
  bx: number; by: number; bw: number; bh: number; cell: number;
  roads: { y: number; h: number; dir: number }[];
  trucks: { road: number; x: number; speed: number; kind: number; lane: number }[];
  rocks: { x: number; y: number; r: number; pts: [number, number][] }[];
  coast: { top: boolean; bottom: boolean; topPts: [number, number][]; botPts: [number, number][] };
  ships: { x: number; y: number; speed: number; kind: number; dir: number }[];
  isCity: (x: number, y: number) => boolean;
  plumes: { x: number; y: number; phase: number }[];
  fires: { x: number; y: number; phase: number }[];
  dust: { x: number; y: number; r: number; v: number }[];
};

export function rng(seed: number): R { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
export function mix(a: string, b: string, t: number) {
  const p = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const A = p(a), B = p(b); return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(',')})`;
}
function shadow(ctx: CanvasRenderingContext2D, blur = 6, dx = 1.5, dy = 3, color = 'rgba(20,25,40,.32)') { ctx.shadowColor = color; ctx.shadowBlur = blur; ctx.shadowOffsetX = dx; ctx.shadowOffsetY = dy; }
function noShadow(ctx: CanvasRenderingContext2D) { ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0; }
const pick = <T,>(r: R, a: T[]) => a[Math.floor(r() * a.length)];
/** A rough blob outline around a centre. */
function blob(r: R, x: number, y: number, rad: number, n = 10, rough = 0.35): [number, number][] {
  return Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, k = rad * (1 - rough / 2 + r() * rough); return [x + Math.cos(a) * k, y + Math.sin(a) * k * 0.8] as [number, number]; });
}
function path(ctx: CanvasRenderingContext2D, pts: [number, number][], smooth = true) {
  ctx.beginPath();
  if (!smooth) { pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); return; }
  const n = pts.length, m = (i: number) => [(pts[i % n][0] + pts[(i + 1) % n][0]) / 2, (pts[i % n][1] + pts[(i + 1) % n][1]) / 2];
  const s = m(0); ctx.moveTo(s[0], s[1]);
  for (let i = 1; i <= n; i++) { const p = pts[i % n], e = m(i); ctx.quadraticCurveTo(p[0], p[1], e[0], e[1]); }
  ctx.closePath();
}

/* ---------- making a scene ---------- */
export function makeScene(lvl: Lvl, W: number, H: number, board: { bx: number; by: number; bw: number; bh: number; cell: number }, seed = Math.floor(Math.random() * 1e9)): Scene {
  const r = rng(seed), { bx, by, bw, bh, cell } = board;
  const s: Scene = { lvl, seed, variant: '', W, H, bx, by, bw, bh, cell, roads: [], trucks: [], rocks: [], coast: { top: false, bottom: false, topPts: [], botPts: [] }, ships: [], isCity: () => false, plumes: [], fires: [], dust: [] };
  if (lvl === 'iraq') {
    s.variant = pick(r, ['dunes', 'highway', 'both', 'both']);
    const roadH = Math.max(26, cell * 1.7);
    if (s.variant !== 'dunes') {
      s.roads.push({ y: by + bh * (0.3 + r() * 0.4), h: roadH, dir: r() < 0.5 ? 1 : -1 });
      if (s.variant === 'highway' && bh > 300 && r() < 0.6) { const y2 = s.roads[0].y > by + bh / 2 ? by + bh * (0.12 + r() * 0.12) : by + bh * (0.76 + r() * 0.12); s.roads.push({ y: y2, h: roadH * 0.75, dir: -s.roads[0].dir }); }
    } else s.roads.push({ y: by + bh * (0.25 + r() * 0.5), h: roadH * 0.55, dir: 1 }); // a dirt track through the dunes
    s.roads.forEach((rd, i) => { const n = s.variant === 'dunes' ? 1 : 3; for (let k = 0; k < n; k++) s.trucks.push({ road: i, x: r() * W, speed: (0.35 + r() * 0.5) * rd.dir, kind: s.variant === 'dunes' ? 2 : Math.floor(r() * 2), lane: k % 2 }); });
  } else if (lvl === 'hormuz') {
    s.variant = pick(r, ['open', 'coast', 'straits']);
    if (s.variant !== 'open') {
      s.coast.top = true; s.coast.bottom = s.variant === 'straits';
      const edge = (base: number, dir: number) => { const pts: [number, number][] = []; for (let x = -20; x <= W + 20; x += 18 + r() * 22) pts.push([x, base + dir * (r() * cell * 0.9)]); return pts; };
      s.coast.topPts = edge(by + bh * (s.variant === 'straits' ? 0.08 : 0.12), 1);
      if (s.coast.bottom) s.coast.botPts = edge(by + bh * 0.92, -1);
    }
    const nRocks = s.variant === 'open' ? 3 + Math.floor(r() * 3) : 1 + Math.floor(r() * 2);
    for (let i = 0; i < nRocks; i++) {
      const x = bx + bw * (0.1 + r() * 0.8), y = by + bh * (s.variant === 'open' ? 0.1 + r() * 0.8 : 0.35 + r() * 0.3), rad = cell * (0.9 + r() * 1.6);
      s.rocks.push({ x, y, r: rad, pts: blob(r, x, y, rad, 11, 0.45) });
    }
    const top = s.coast.top ? by + bh * 0.24 : by + bh * 0.08, bot = s.coast.bottom ? by + bh * 0.8 : by + bh * 0.92;
    for (let i = 0; i < 3; i++) s.ships.push({ x: r() * W, y: top + (bot - top) * ((i + 0.5) / 3) + (r() - 0.5) * cell, speed: 0.12 + r() * 0.22, kind: i === 1 && r() < 0.5 ? 1 : 0, dir: r() < 0.5 ? 1 : -1 });
  } else {
    s.variant = pick(r, ['city', 'farm', 'edge', 'patch']);
    if (s.variant === 'city') s.isCity = () => true;
    else if (s.variant === 'farm') s.isCity = () => false;
    else if (s.variant === 'edge') {
      const left = r() < 0.5, cut = bx + bw * (0.38 + r() * 0.24), wob = r() * 6;
      s.isCity = (x, y) => (left ? x < cut + Math.sin(y / 40 + wob) * 26 : x > cut + Math.sin(y / 40 + wob) * 26);
    } else {
      const blk = Math.max(cell * 4, 90), cols = Math.ceil(W / blk) + 1, rows = Math.ceil(H / blk) + 1, grid = Array.from({ length: cols * rows }, () => r() < 0.5);
      s.isCity = (x, y) => grid[Math.max(0, Math.floor(y / blk)) * cols + Math.max(0, Math.floor(x / blk))];
    }
    for (let i = 0; i < 40; i++) { const x = r() * W, y = by + r() * bh; if (s.isCity(x, y) && s.plumes.length < 3) s.plumes.push({ x, y, phase: r() * 100 }); }
    for (let i = 0; i < 40; i++) { const x = r() * W, y = by + r() * bh; if (s.isCity(x, y) && s.fires.length < 4) s.fires.push({ x, y, phase: r() * 10 }); }
    for (let i = 0; i < 26; i++) s.dust.push({ x: r() * W, y: r() * H, r: 10 + r() * 40, v: 0.15 + r() * 0.35 });
  }
  return s;
}

/* ---------- the still ground (drawn once per game and per day/night) ---------- */
export function drawGround(ctx: CanvasRenderingContext2D, s: Scene, n: number) {
  const r = rng(s.seed + 7), { W, H } = s;
  if (s.lvl === 'iraq') {
    const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, mix('#ecd39a', '#2e2c46', n)); g.addColorStop(1, mix('#dfbf80', '#24223a', n));
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const flat = s.variant === 'highway';
    // dunes: layered paper crescents with a shaded lee side
    const dunes = flat ? 5 : 16;
    for (let i = 0; i < dunes; i++) {
      const x = r() * W, y = r() * H, w = 70 + r() * 150, h = 18 + r() * 30;
      ctx.save(); shadow(ctx, 7, 2, 4, 'rgba(120,80,30,.25)');
      ctx.fillStyle = mix(flat ? '#e3c890' : '#f1d9a2', '#35334f', n); ctx.beginPath(); ctx.moveTo(x - w / 2, y); ctx.quadraticCurveTo(x - w * 0.1, y - h * 1.6, x + w / 2, y); ctx.quadraticCurveTo(x, y - h * 0.4, x - w / 2, y); ctx.fill(); ctx.restore();
      ctx.fillStyle = mix('#d4ae6c', '#1f1d33', n); ctx.beginPath(); ctx.moveTo(x - w * 0.05, y - h * 0.78); ctx.quadraticCurveTo(x + w * 0.2, y - h * 0.4, x + w / 2, y); ctx.quadraticCurveTo(x + w * 0.1, y - h * 0.35, x - w * 0.05, y - h * 0.78); ctx.fill();
    }
    // wind ripples
    ctx.strokeStyle = n > 0.5 ? 'rgba(150,150,200,.12)' : 'rgba(150,100,40,.18)'; ctx.lineWidth = 1.2;
    for (let i = 0; i < (flat ? 20 : 60); i++) { const x = r() * W, y = r() * H, w = 14 + r() * 26; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + w / 2, y - 3, x + w, y); ctx.stroke(); }
    // gravel and stones (more on the flat desert), camel thorn
    for (let i = 0; i < (flat ? 160 : 50); i++) { ctx.fillStyle = mix(pick(r, ['#b8935c', '#a07c4a', '#c9a874']), '#3a3650', n); ctx.beginPath(); ctx.ellipse(r() * W, r() * H, 1 + r() * 3, 0.8 + r() * 2, r() * 3, 0, Math.PI * 2); ctx.fill(); }
    for (let i = 0; i < 14; i++) {
      const x = r() * W, y = r() * H; ctx.fillStyle = mix('#7d7a3e', '#2c3a30', n);
      for (let k = 0; k < 6; k++) { ctx.beginPath(); ctx.arc(x + (r() - 0.5) * 12, y + (r() - 0.5) * 6, 2 + r() * 3, 0, Math.PI * 2); ctx.fill(); }
    }
    // roads
    for (const rd of s.roads) {
      const track = s.variant === 'dunes';
      ctx.save(); shadow(ctx, 5, 0, 2, 'rgba(60,40,10,.25)');
      ctx.fillStyle = mix(track ? '#c9a46a' : '#c4ab7e', '#2b293f', n); ctx.fillRect(-10, rd.y - rd.h / 2 - (track ? 0 : 5), W + 20, rd.h + (track ? 0 : 10)); ctx.restore();
      if (track) { ctx.strokeStyle = mix('#a98650', '#1d1b2c', n); ctx.lineWidth = 2; for (const o of [-0.22, 0.22]) { ctx.beginPath(); ctx.moveTo(0, rd.y + rd.h * o); ctx.lineTo(W, rd.y + rd.h * o); ctx.stroke(); } continue; }
      ctx.fillStyle = mix('#55555c', '#191922', n); ctx.fillRect(-10, rd.y - rd.h / 2, W + 20, rd.h);
      ctx.fillStyle = mix('#f0f0e8', '#9a9ab0', n); ctx.fillRect(-10, rd.y - rd.h / 2 + 2, W + 20, 1.5); ctx.fillRect(-10, rd.y + rd.h / 2 - 3.5, W + 20, 1.5);
      ctx.fillStyle = mix('#f2c230', '#b89a3a', n); for (let x = -10; x < W + 20; x += 30) ctx.fillRect(x, rd.y - 1.2, 16, 2.4);
      // potholes and a burnt-out car by the road
      for (let i = 0; i < 3; i++) { ctx.fillStyle = mix('#3e3e44', '#0e0e14', n); ctx.beginPath(); ctx.ellipse(r() * W, rd.y + (r() - 0.5) * rd.h * 0.6, 4 + r() * 4, 2 + r() * 2, 0, 0, Math.PI * 2); ctx.fill(); }
      const cx = r() * W, cy = rd.y + (r() < 0.5 ? -1 : 1) * (rd.h / 2 + 12);
      ctx.save(); ctx.translate(cx, cy); ctx.rotate((r() - 0.5) * 0.6); shadow(ctx, 3, 1, 2); ctx.fillStyle = mix('#5a4a40', '#1c1820', n); ctx.fillRect(-12, -5, 24, 10); noShadow(ctx); ctx.fillStyle = mix('#2a2420', '#0c0a10', n); ctx.fillRect(-6, -4, 12, 8); ctx.restore();
    }
  } else if (s.lvl === 'hormuz') {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, mix('#4fb0c6', '#0d1a33', n)); g.addColorStop(1, mix('#2a8aab', '#081227', n));
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // deeper channel stripe, sparkle flecks
    ctx.fillStyle = n > 0.5 ? 'rgba(0,0,0,.18)' : 'rgba(10,60,100,.14)'; ctx.fillRect(0, s.by + s.bh * 0.42, W, s.bh * 0.22);
    // coasts
    const coast = (pts: [number, number][], top: boolean) => {
      const poly: [number, number][] = top ? [[-20, -20], ...pts, [W + 20, -20]] : [[-20, H + 20], ...pts, [W + 20, H + 20]];
      ctx.save(); ctx.globalAlpha = 0.5; ctx.fillStyle = mix('#a8e0e0', '#1d3a5a', n); ctx.beginPath(); poly.forEach(([x, y], i) => (i ? ctx.lineTo(x, y + (top ? 10 : -10)) : ctx.moveTo(x, y))); ctx.closePath(); ctx.fill(); ctx.restore(); // shallows
      ctx.save(); shadow(ctx, 9, 2, 4); ctx.fillStyle = mix('#b08a63', '#2c2838', n); ctx.beginPath(); poly.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); ctx.fill(); ctx.restore();
      ctx.fillStyle = mix('#c99a6e', '#383246', n); ctx.beginPath(); poly.forEach(([x, y], i) => (i ? ctx.lineTo(x, y + (top ? -8 : 8)) : ctx.moveTo(x, y))); ctx.closePath(); ctx.fill();
      for (let i = 0; i < 10; i++) { const p = pick(r, pts); ctx.fillStyle = mix(r() < 0.4 ? '#b5503a' : '#8f7356', '#3a2a36', n); ctx.beginPath(); ctx.ellipse(p[0] + (r() - 0.5) * 30, p[1] + (top ? -1 : 1) * (8 + r() * 18), 6 + r() * 12, 3 + r() * 5, r(), 0, Math.PI * 2); ctx.fill(); }
      if (n > 0.5) for (let i = 0; i < 9; i++) { const p = pick(r, pts); const gl = ctx.createRadialGradient(p[0], p[1] + (top ? -12 : 12), 0, p[0], p[1] + (top ? -12 : 12), 10); gl.addColorStop(0, 'rgba(255,214,120,.7)'); gl.addColorStop(1, 'rgba(255,214,120,0)'); ctx.fillStyle = gl; ctx.fillRect(p[0] - 10, p[1] + (top ? -22 : 2), 20, 20); }
    };
    if (s.coast.top) coast(s.coast.topPts, true);
    if (s.coast.bottom) coast(s.coast.botPts, false);
    for (const k of s.rocks) {
      ctx.save(); ctx.globalAlpha = 0.45; ctx.fillStyle = mix('#a8e0e0', '#1d3a5a', n); path(ctx, k.pts.map(([x, y]) => [k.x + (x - k.x) * 1.35, k.y + (y - k.y) * 1.35] as [number, number])); ctx.fill(); ctx.restore();
      ctx.save(); shadow(ctx, 7, 2, 4); ctx.fillStyle = mix('#9c7a5a', '#2c2838', n); path(ctx, k.pts); ctx.fill(); ctx.restore();
      ctx.fillStyle = mix('#c08f62', '#3a3246', n); path(ctx, k.pts.map(([x, y]) => [k.x + (x - k.x) * 0.7, k.y - k.r * 0.12 + (y - k.y) * 0.7] as [number, number])); ctx.fill();
      ctx.fillStyle = mix('#b5503a', '#4a2a36', n); ctx.beginPath(); ctx.ellipse(k.x + k.r * 0.15, k.y - k.r * 0.18, k.r * 0.3, k.r * 0.16, 0.3, 0, Math.PI * 2); ctx.fill();
    }
  } else {
    // Syria: farmland or a ruined town, decided point by point
    ctx.fillStyle = mix('#b89263', '#2a2538', n); ctx.fillRect(0, 0, W, H);
    // farmland: fields with furrows and olive trees
    const field = 46;
    for (let y = -field; y < H + field; y += field) for (let x = -field; x < W + field; x += field) {
      if (s.isCity(x + field / 2, y + field / 2)) continue;
      const tone = pick(r, ['#9aa85a', '#b8a55a', '#7f9a4f', '#c49a5e', '#8fa063']);
      ctx.save(); ctx.translate(x + field / 2, y + field / 2); ctx.rotate((r() - 0.5) * 0.12);
      ctx.fillStyle = mix(tone, '#27322c', n); ctx.fillRect(-field / 2 + 1.5, -field / 2 + 1.5, field - 3, field - 3);
      ctx.strokeStyle = n > 0.5 ? 'rgba(0,0,0,.25)' : 'rgba(70,50,20,.22)'; ctx.lineWidth = 1.2; const vert = r() < 0.5;
      for (let k = -field / 2 + 5; k < field / 2; k += 5) { ctx.beginPath(); if (vert) { ctx.moveTo(k, -field / 2 + 2); ctx.lineTo(k, field / 2 - 2); } else { ctx.moveTo(-field / 2 + 2, k); ctx.lineTo(field / 2 - 2, k); } ctx.stroke(); }
      ctx.restore();
      if (r() < 0.45) for (let k = 0; k < 4; k++) { // olive trees
        const tx = x + 8 + (k % 2) * 24 + r() * 4, ty = y + 10 + Math.floor(k / 2) * 22 + r() * 4;
        ctx.save(); shadow(ctx, 3, 1.5, 2); ctx.fillStyle = mix('#6f8a5a', '#24342c', n); ctx.beginPath(); ctx.arc(tx, ty, 6 + r() * 2, 0, Math.PI * 2); ctx.fill(); ctx.restore();
        ctx.fillStyle = mix('#93a87a', '#30443a', n); ctx.beginPath(); ctx.arc(tx - 1.5, ty - 1.5, 3, 0, Math.PI * 2); ctx.fill();
      }
    }
    // the ruined town
    const blk = 34;
    for (let y = -blk; y < H + blk; y += blk) for (let x = -blk; x < W + blk; x += blk) {
      const cx = x + blk / 2, cy = y + blk / 2; if (!s.isCity(cx, cy)) continue;
      ctx.fillStyle = mix('#8f8a82', '#25232e', n); ctx.fillRect(x, y, blk, blk); // cracked street
      ctx.strokeStyle = mix('#6e6a64', '#16151c', n); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x + r() * blk, y); ctx.lineTo(x + r() * blk, y + blk * 0.5); ctx.lineTo(x + r() * blk, y + blk); ctx.stroke();
      const v = r();
      if (v < 0.5) { // a broken building seen from above: slab with holes, rubble spilling out
        ctx.save(); shadow(ctx, 5, 2, 3); ctx.fillStyle = mix(pick(r, ['#a59d8e', '#978f80', '#b0a796']), '#3a3748', n);
        ctx.beginPath(); ctx.moveTo(x + 4, y + 4); ctx.lineTo(x + blk - 4, y + 4 + r() * 5); ctx.lineTo(x + blk - 4 - r() * 10, y + blk - 4); ctx.lineTo(x + 4, y + blk - 4 - r() * 8); ctx.closePath(); ctx.fill(); ctx.restore();
        ctx.fillStyle = mix('#4a4640', '#0e0d14', n); ctx.beginPath(); ctx.ellipse(x + blk * (0.35 + r() * 0.3), y + blk * (0.35 + r() * 0.3), 4 + r() * 4, 3 + r() * 3, r(), 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = mix('#7a5a42', '#2a2028', n); ctx.lineWidth = 1; for (let k = 0; k < 3; k++) { const ax = x + 6 + r() * (blk - 12), ay = y + 6 + r() * (blk - 12); ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ax + (r() - 0.5) * 10, ay + (r() - 0.5) * 10); ctx.stroke(); } // rebar
      } else if (v < 0.8) { // rubble pile
        for (let k = 0; k < 9; k++) { ctx.fillStyle = mix(pick(r, ['#a8a093', '#8d867a', '#bdb5a6', '#7a7368']), '#2c2a36', n); ctx.save(); ctx.translate(cx + (r() - 0.5) * blk * 0.7, cy + (r() - 0.5) * blk * 0.7); ctx.rotate(r() * 3); ctx.fillRect(-3 - r() * 3, -2 - r() * 2, 6 + r() * 5, 4 + r() * 3); ctx.restore(); }
      } else { // crater
        ctx.fillStyle = mix('#6a645c', '#18161e', n); ctx.beginPath(); ctx.ellipse(cx, cy, blk * 0.36, blk * 0.3, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = mix('#4a4540', '#0c0b10', n); ctx.beginPath(); ctx.ellipse(cx, cy + 1, blk * 0.22, blk * 0.17, 0, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
}

/* ---------- things that move ---------- */
function truck(ctx: CanvasRenderingContext2D, x: number, y: number, dir: number, kind: number, n: number) {
  ctx.save(); ctx.translate(x, y); ctx.scale(dir, 1); shadow(ctx, 3, 1, 2);
  if (kind === 2) { // a pickup on the dirt track
    ctx.fillStyle = mix('#d9d4c8', '#55526a', n); ctx.fillRect(-11, -5, 22, 10); noShadow(ctx); ctx.fillStyle = mix('#3c4a58', '#1a1f2a', n); ctx.fillRect(2, -4, 5, 8);
  } else {
    ctx.fillStyle = kind ? mix('#b8433a', '#5a2430', n) : mix('#e6e1d4', '#5a5870', n); ctx.fillRect(-26, -6, 34, 12); // trailer / tanker
    if (!kind) { noShadow(ctx); ctx.fillStyle = mix('#a9a59a', '#3a384c', n); ctx.fillRect(-24, -2, 30, 1.5); }
    shadow(ctx, 3, 1, 2); ctx.fillStyle = mix('#2f6f8c', '#1d3446', n); ctx.fillRect(10, -5.5, 11, 11); noShadow(ctx); // cab
    ctx.fillStyle = mix('#a8d3e6', '#ffe9a8', n > 0.5 ? 1 : 0); ctx.fillRect(18, -4, 2.5, 8);
  }
  if (n > 0.5) { const g = ctx.createRadialGradient(34, 0, 0, 34, 0, 30); g.addColorStop(0, 'rgba(255,240,180,.45)'); g.addColorStop(1, 'rgba(255,240,180,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(20, -4); ctx.lineTo(64, -16); ctx.lineTo(64, 16); ctx.lineTo(20, 4); ctx.fill(); ctx.fillStyle = '#ff5040'; ctx.fillRect(-27, -5, 2, 3); ctx.fillRect(-27, 2, 2, 3); }
  ctx.restore();
}
function ship(ctx: CanvasRenderingContext2D, x: number, y: number, dir: number, kind: number, n: number) {
  ctx.save(); ctx.translate(x, y); ctx.scale(dir, 1);
  ctx.fillStyle = n > 0.5 ? 'rgba(150,180,230,.18)' : 'rgba(255,255,255,.4)'; ctx.beginPath(); ctx.moveTo(-30, -4); ctx.lineTo(-70, -10); ctx.lineTo(-70, 10); ctx.lineTo(-30, 4); ctx.fill(); // wake
  shadow(ctx, 4, 1.5, 3);
  if (kind === 1) { // dhow
    ctx.fillStyle = mix('#9a6a3e', '#3a2a30', n); ctx.beginPath(); ctx.moveTo(-16, -5); ctx.lineTo(16, -6); ctx.lineTo(20, 0); ctx.lineTo(16, 6); ctx.lineTo(-16, 5); ctx.closePath(); ctx.fill(); noShadow(ctx);
    ctx.fillStyle = mix('#f2ead6', '#7a7890', n); ctx.beginPath(); ctx.moveTo(-6, -2); ctx.lineTo(10, -12); ctx.lineTo(4, 2); ctx.closePath(); ctx.fill();
  } else { // tanker
    ctx.fillStyle = mix('#8c2f25', '#3e1e2a', n); ctx.beginPath(); ctx.moveTo(-34, -8); ctx.lineTo(28, -8); ctx.lineTo(36, 0); ctx.lineTo(28, 8); ctx.lineTo(-34, 8); ctx.closePath(); ctx.fill(); noShadow(ctx);
    ctx.fillStyle = mix('#4c4f58', '#1d1f28', n); ctx.fillRect(-20, -4, 42, 8);
    ctx.fillStyle = mix('#fffdf6', '#b9b6c8', n); ctx.fillRect(-32, -6, 10, 12);
  }
  if (n > 0.5) { // navigation and deck lights
    ctx.fillStyle = '#ffd77a'; ctx.fillRect(-30, -2, 2, 2); ctx.fillRect(-26, -2, 2, 2);
    ctx.fillStyle = '#ff4a3a'; ctx.beginPath(); ctx.arc(30, -6, 1.8, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#4aff8a'; ctx.beginPath(); ctx.arc(30, 6, 1.8, 0, Math.PI * 2); ctx.fill();
    const g = ctx.createRadialGradient(-28, 0, 0, -28, 0, 22); g.addColorStop(0, 'rgba(255,214,120,.35)'); g.addColorStop(1, 'rgba(255,214,120,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(-28, 0, 22, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}
/** Moving parts under the squares (seen through cleared squares and around the board). */
export function drawUnder(ctx: CanvasRenderingContext2D, s: Scene, n: number, t: number, dt: number) {
  if (s.lvl === 'iraq') {
    for (const tr of s.trucks) {
      const rd = s.roads[tr.road]; tr.x += tr.speed * dt; if (tr.x > s.W + 60) tr.x = -60; if (tr.x < -60) tr.x = s.W + 60;
      truck(ctx, tr.x, rd.y + (s.variant === 'dunes' ? 0 : (tr.speed > 0 ? 1 : -1) * rd.h * 0.22), tr.speed > 0 ? 1 : -1, tr.kind, n);
    }
  } else if (s.lvl === 'hormuz') {
    // drifting wave strips
    ctx.fillStyle = n > 0.5 ? 'rgba(140,170,230,.13)' : 'rgba(255,255,255,.28)';
    const r = rng(s.seed + 3);
    for (let i = 0; i < 46; i++) { const y = r() * s.H, sp = 0.2 + r() * 0.3, w = 10 + r() * 22, x = ((r() * s.W + t * sp) % (s.W + 60)) - 30; ctx.beginPath(); ctx.ellipse(x, y + Math.sin(t * 0.03 + i) * 1.5, w, 1.5, 0, 0, Math.PI * 2); ctx.fill(); }
    for (const sh of s.ships) { sh.x += sh.speed * sh.dir * dt; if (sh.x > s.W + 80) sh.x = -80; if (sh.x < -80) sh.x = s.W + 80; ship(ctx, sh.x, sh.y + Math.sin(t * 0.04 + sh.y) * 1, sh.dir, sh.kind, n); }
    if (n > 0.5) { // channel buoys blinking
      const r2 = rng(s.seed + 11); for (let i = 0; i < 5; i++) { const x = r2() * s.W, y = s.by + s.bh * (0.38 + r2() * 0.3); if ((Math.floor(t / 30) + i) % 3 === 0) { const g = ctx.createRadialGradient(x, y, 0, x, y, 9); g.addColorStop(0, i % 2 ? 'rgba(255,80,60,.9)' : 'rgba(80,255,140,.9)'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.fill(); } }
    }
  } else if (n > 0.3) { // Syria at night: small fires in the rubble
    for (const f of s.fires) { const k = 0.8 + 0.3 * Math.sin(t * 0.25 + f.phase); const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, 22 * k); g.addColorStop(0, 'rgba(255,150,60,.75)'); g.addColorStop(1, 'rgba(255,120,40,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(f.x, f.y, 22 * k, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#ffd34d'; ctx.beginPath(); ctx.ellipse(f.x, f.y - 2, 2.5 * k, 5 * k, 0, 0, Math.PI * 2); ctx.fill(); }
  }
}
/** Dust and smoke drifting over everything (Syria). Kept faint so the numbers stay readable. */
export function drawOver(ctx: CanvasRenderingContext2D, s: Scene, n: number, t: number, dt: number) {
  if (s.lvl !== 'syria') return;
  for (const d of s.dust) {
    d.x += d.v * dt; if (d.x - d.r > s.W) d.x = -d.r;
    const g = ctx.createRadialGradient(d.x, d.y, 0, d.x, d.y, d.r); g.addColorStop(0, n > 0.5 ? 'rgba(120,110,140,.10)' : 'rgba(210,190,150,.16)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2); ctx.fill();
  }
  for (const p of s.plumes) for (let i = 0; i < 6; i++) {
    const k = ((t * 0.006 + p.phase + i / 6) % 1), x = p.x + k * 40 + Math.sin(k * 6 + p.phase) * 6, y = p.y - k * 90, rad = 6 + k * 22;
    ctx.fillStyle = n > 0.5 ? `rgba(70,66,84,${0.28 * (1 - k)})` : `rgba(90,85,80,${0.22 * (1 - k)})`;
    ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill();
  }
}

/* ---------- the covered squares: paper tinted and patterned for each place ---------- */
export function tileColor(s: Scene, x: number, y: number, n: number) {
  if (s.lvl === 'hormuz') return mix('#a9c9d6', '#465072', n);
  if (s.lvl === 'syria') return s.isCity(x, y) ? mix('#e6dfd2', '#4d4a62', n) : mix('#d6c99a', '#4a4b5e', n);
  return mix('#ebd3a0', '#4f4a66', n);
}
export function tilePattern(ctx: CanvasRenderingContext2D, s: Scene, x: number, y: number, C: number, n: number, i: number) {
  const h = (i * 2654435761) >>> 0;
  ctx.save(); ctx.globalAlpha = n > 0.5 ? 0.18 : 0.3; ctx.lineWidth = 1;
  if (s.lvl === 'hormuz') { // a little wave
    ctx.strokeStyle = n > 0.5 ? '#c8d4ff' : '#ffffff'; const yy = y + C * (0.35 + (h % 30) / 100);
    ctx.beginPath(); ctx.moveTo(x + C * 0.22, yy); ctx.quadraticCurveTo(x + C * 0.36, yy - C * 0.1, x + C * 0.5, yy); ctx.quadraticCurveTo(x + C * 0.64, yy + C * 0.1, x + C * 0.78, yy); ctx.stroke();
  } else if (s.lvl === 'syria') {
    if (s.isCity(x + C / 2, y + C / 2)) { if (h % 3 === 0) { ctx.strokeStyle = '#5a5248'; ctx.beginPath(); ctx.moveTo(x + C * 0.2, y + C * 0.25); ctx.lineTo(x + C * 0.45, y + C * 0.45); ctx.lineTo(x + C * 0.4, y + C * 0.7); ctx.stroke(); } } // crack
    else { ctx.strokeStyle = '#7a6a3a'; for (let k = 1; k < 4; k++) { ctx.beginPath(); ctx.moveTo(x + C * 0.2, y + C * k / 4); ctx.lineTo(x + C * 0.8, y + C * k / 4); ctx.stroke(); } } // furrows
  } else { // sand speckles
    ctx.fillStyle = '#9a7440'; for (let k = 0; k < 3; k++) { const a = ((h >> (k * 5)) & 31) / 31, b = ((h >> (k * 5 + 15)) & 31) / 31; ctx.fillRect(x + C * (0.15 + a * 0.7), y + C * (0.15 + b * 0.7), 1.5, 1.5); }
  }
  ctx.restore();
}
