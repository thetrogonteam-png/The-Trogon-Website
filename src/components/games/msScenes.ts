/* Minesweeper look: one landscape fills the whole game, and the squares are pieces of that ground.
   Unopened squares are raised pieces of the ground with a gap around each; cleared squares are dug-down patches.
   Iraq: desert dunes and a highway with trucks · Hormuz: turquoise sea, rocky coast, waves and ships ·
   Syria: a ruined town and farmland, drifting dust and smoke.
   The squares are thick paper tiles, bright for each place; cleared squares are plain light ground with a few small details.
   Anything that moves stays in the border, never behind the numbers. */

export type Lvl = 'iraq' | 'hormuz' | 'syria';
type R = () => number;
type Pt = [number, number];
export type Scene = {
  lvl: Lvl; seed: number; variant: string; W: number; H: number;
  bx: number; by: number; bw: number; bh: number; cell: number; top: number;
  roads: { y: number; h: number; dir: number }[];
  trucks: { road: number; x: number; speed: number; kind: number }[];
  ships: { x: number; y: number; speed: number; kind: number; dir: number; s: number }[];
  rocks: { pts: Pt[]; x: number; y: number; r: number }[];
  shore: { side: 'left' | 'right' | 'top'; pts: Pt[] }[];
  cityZone: (x: number, y: number) => boolean;
  plumes: { x: number; y: number; phase: number }[];
  fires: { x: number; y: number; phase: number }[];
  dust: { x: number; y: number; r: number; v: number }[];
};

export function rng(seed: number): R { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
export function mix(a: string, b: string, t: number) {
  const p = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const A = p(a), B = p(b); return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(',')})`;
}
const hex = (a: string, b: string, t: number) => { const m = mix(a, b, t).match(/\d+/g)!.map(Number); return '#' + m.map(v => v.toString(16).padStart(2, '0')).join(''); };
function shadow(ctx: CanvasRenderingContext2D, blur = 6, dx = 1.5, dy = 3, color = 'rgba(20,25,40,.3)') { ctx.shadowColor = color; ctx.shadowBlur = blur; ctx.shadowOffsetX = dx; ctx.shadowOffsetY = dy; }
function noShadow(ctx: CanvasRenderingContext2D) { ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0; }
const pick = <T,>(r: R, a: T[]) => a[Math.floor(r() * a.length)];
function blob(r: R, x: number, y: number, rad: number, n = 10, rough = 0.35): Pt[] {
  return Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, k = rad * (1 - rough / 2 + r() * rough); return [x + Math.cos(a) * k, y + Math.sin(a) * k * 0.8] as Pt; });
}
function smooth(ctx: CanvasRenderingContext2D, pts: Pt[]) {
  const n = pts.length, m = (i: number) => [(pts[i % n][0] + pts[(i + 1) % n][0]) / 2, (pts[i % n][1] + pts[(i + 1) % n][1]) / 2];
  ctx.beginPath(); const s = m(0); ctx.moveTo(s[0], s[1]);
  for (let i = 1; i <= n; i++) { const p = pts[i % n], e = m(i); ctx.quadraticCurveTo(p[0], p[1], e[0], e[1]); }
  ctx.closePath();
}
/** Clip drawing to the border (everything except the board). */
function clipBorder(ctx: CanvasRenderingContext2D, s: Scene) {
  ctx.beginPath(); ctx.rect(0, s.top, s.W, s.H - s.top); if (s.bw > 0) ctx.rect(s.bx - 3, s.by - 3, s.bw + 6, s.bh + 6); ctx.clip('evenodd');
}

/* ---------- colours ---------- */
export const PALETTE: Record<Lvl, { tile: [string, string]; ground: [string, string]; num: [string, string, string, string] }> = {
  //       tile (day, night)           cleared ground (day, night)     numbers: day 1 → 8, night 1 → 8
  iraq: { tile: ['#f2a23c', '#a8622a'], ground: ['#fcefd2', '#34304a'], num: ['#e07a18', '#3b1a02', '#ffe7c2', '#ff9a3a'] },
  hormuz: { tile: ['#1fb5b1', '#167273'], ground: ['#e2f5f1', '#1a3144'], num: ['#0f9e9b', '#03262c', '#d2fffb', '#38e0d8'] },
  syria: { tile: ['#93ab45', '#5a6a2c'], ground: ['#f4ead2', '#322f3e'], num: ['#6b8c1e', '#1c2405', '#efffc8', '#b9e05a'] },
};
/** Numbers in shades of the place's colour, darker as they rise (lighter to brighter at night). */
export function numColor(lvl: Lvl, k: number, night: number) {
  const p = PALETTE[lvl].num, t = (k - 1) / 7;
  return night > 0.5 ? hex(p[2], p[3], t) : hex(p[0], p[1], t);
}
/** Numbers on dug-down ground: light, getting warmer and brighter as they rise. */
export function digNumColor(lvl: Lvl, k: number) {
  const p = PALETTE[lvl].num; return hex(p[2], p[3], (k - 1) / 7);
}

/* ---------- making a scene ---------- */
export function makeScene(lvl: Lvl, W: number, H: number, board: { bx: number; by: number; bw: number; bh: number; cell: number; top: number }, seed = Math.floor(Math.random() * 1e9)): Scene {
  const r = rng(seed), { bx, by, bw, bh, cell, top } = board;
  const s: Scene = { lvl, seed, variant: '', W, H, bx, by, bw, bh, cell, top, roads: [], trucks: [], ships: [], rocks: [], shore: [], cityZone: () => false, plumes: [], fires: [], dust: [] };
  const B = Math.min(bx, by - top); // border width
  const rows = cell > 0 && bh > 0 ? Math.round(bh / cell) : 0;
  const rowY = (k: number) => by + (k + 0.5) * cell; // middle of a row of squares
  if (lvl === 'iraq') {
    // one highway along a row of squares, running on through the desert on both sides; one truck at a time
    const k = rows > 2 ? 1 + Math.floor(r() * (rows - 2)) : 0;
    s.roads.push({ y: rows ? rowY(k) : (top + H) / 2, h: rows ? cell : Math.max(16, Math.min(34, B * 0.55)), dir: r() < 0.5 ? 1 : -1 });
    s.trucks.push({ road: 0, x: r() * W, speed: 0.35 + r() * 0.25, kind: Math.floor(r() * 3) });
    for (let i = 0; i < 6; i++) s.dust.push({ x: r() * W, y: top + r() * (H - top), r: 18 + r() * 34, v: 0.12 + r() * 0.2 });
  } else if (lvl === 'hormuz') {
    s.variant = pick(r, ['left', 'right', 'top', 'open']);
    if (s.variant !== 'open') {
      const side = s.variant as 'left' | 'right' | 'top', pts: Pt[] = [], depth = B * (0.45 + r() * 0.25);
      if (side === 'top') for (let x = -20; x <= W + 20; x += 14 + r() * 20) pts.push([x, top + depth * (0.6 + r() * 0.6)]);
      else for (let y = top - 20; y <= H + 20; y += 14 + r() * 20) pts.push([side === 'left' ? depth * (0.6 + r() * 0.6) : W - depth * (0.6 + r() * 0.6), y]);
      s.shore.push({ side, pts });
    }
    for (let i = 0; i < 6; i++) { // rocky islets in the border
      const onSide = r() < 0.5, x = onSide ? (r() < 0.5 ? bx / 2 : W - bx / 2) : bx + r() * bw, y = onSide ? by + r() * bh : (r() < 0.5 ? top + (by - top) / 2 : by + bh + (H - by - bh) / 2);
      const rad = Math.max(5, B * (0.16 + r() * 0.16)); s.rocks.push({ x, y, r: rad, pts: blob(r, x, y, rad, 9, 0.5) });
    }
    // one ship at a time, sailing along a row of squares and across the board
    const sc = rows ? Math.max(0.35, Math.min(1.1, cell / 26)) : Math.max(0.35, Math.min(1, B / 80));
    const k = rows > 2 ? 1 + Math.floor(r() * (rows - 2)) : 0;
    s.ships.push({ x: r() * W, y: rows ? rowY(k) : (top + H) / 2, speed: 0.18 + r() * 0.14, kind: r() < 0.35 ? 1 : 0, dir: r() < 0.5 ? 1 : -1, s: sc });
  } else {
    s.variant = pick(r, ['city', 'farm', 'split', 'split']);
    if (s.variant === 'city') s.cityZone = () => true;
    else if (s.variant === 'farm') s.cityZone = () => false;
    else { const a = r() * Math.PI * 2, cx = W / 2, cy = (H + top) / 2; s.cityZone = (x, y) => (x - cx) * Math.cos(a) + (y - cy) * Math.sin(a) > 0; }
    const spots: Pt[] = [];
    for (let i = 0; i < 80; i++) { const x = r() * W, y = top + r() * (H - top); const inside = x > bx - 4 && x < bx + bw + 4 && y > by - 4 && y < by + bh + 4; if (!inside && s.cityZone(x, y)) spots.push([x, y]); }
    spots.slice(0, 3).forEach(([x, y]) => s.plumes.push({ x, y, phase: r() * 10 }));
    spots.slice(3, 8).forEach(([x, y]) => s.fires.push({ x, y, phase: r() * 10 }));
    for (let i = 0; i < 18; i++) s.dust.push({ x: r() * W, y: top + r() * (H - top), r: 10 + r() * 34, v: 0.15 + r() * 0.3 });
  }
  return s;
}

/* ---------- the still picture: border scenery and the board's ground ---------- */
export function drawGround(ctx: CanvasRenderingContext2D, s: Scene, n: number) {
  const r = rng(s.seed + 7), { W, H, top } = s, B = Math.min(s.bx, s.by - top);
  // the board area keeps calm ground (no town or roads under the squares), so pieces of it read cleanly
  const inBoard = (x: number, y: number, m = 0) => s.bw > 0 && x > s.bx - m && x < s.bx + s.bw + m && y > s.by - m && y < s.by + s.bh + m;
  ctx.save(); ctx.beginPath(); ctx.rect(0, top, W, H - top); ctx.clip();
  if (s.lvl === 'iraq') {
    ctx.fillStyle = mix('#f6c97c', '#3c3452', n); ctx.fillRect(0, top, W, H - top);
    const bands = ['#f9d898', '#efb965', '#e6a752'];
    for (let i = 0; i < 10; i++) { // big smooth dunes in three paper tones
      const y = top + r() * (H - top), amp = 8 + r() * 18, len = 120 + r() * 200, x0 = r() * W - 60;
      ctx.save(); shadow(ctx, 8, 0, 4, 'rgba(150,80,10,.25)'); ctx.fillStyle = mix(pick(r, bands), '#2c2640', n);
      ctx.beginPath(); ctx.moveTo(x0, y); ctx.bezierCurveTo(x0 + len * 0.3, y - amp * 2, x0 + len * 0.7, y - amp * 2, x0 + len, y); ctx.bezierCurveTo(x0 + len * 0.6, y - amp * 0.5, x0 + len * 0.4, y - amp * 0.5, x0, y); ctx.fill(); ctx.restore();
    }
    const gy = (y: number) => s.cell > 0 ? s.by + Math.round((y - s.by) / s.cell) * s.cell : y; // ripples sit on the square grid lines
    for (let i = 0; i < 26; i++) { const x = r() * W, y = gy(top + r() * (H - top)); ctx.strokeStyle = n > 0.5 ? 'rgba(200,190,255,.1)' : 'rgba(190,120,40,.25)'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 12, y - 4, x + 26, y); ctx.stroke(); }
    for (let i = 0; i < 16; i++) { const x = r() * W, y = top + r() * (H - top); ctx.fillStyle = mix('#6f8a3a', '#24382c', n); for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.arc(x + (r() - 0.5) * 10, y + (r() - 0.5) * 5, 2 + r() * 2.5, 0, Math.PI * 2); ctx.fill(); } }
    for (const rd of s.roads) {
      ctx.save(); shadow(ctx, 6, 0, 3, 'rgba(80,40,0,.3)'); ctx.fillStyle = mix('#d9b98a', '#2a2638', n); ctx.fillRect(-10, rd.y - rd.h / 2 - 4, W + 20, rd.h + 8); ctx.restore();
      ctx.fillStyle = mix('#4c4e57', '#15151e', n); ctx.fillRect(-10, rd.y - rd.h / 2, W + 20, rd.h);
      ctx.fillStyle = mix('#ffffff', '#8a8aa6', n); ctx.fillRect(-10, rd.y - rd.h / 2 + 1.5, W + 20, 1.2); ctx.fillRect(-10, rd.y + rd.h / 2 - 2.7, W + 20, 1.2);
      ctx.fillStyle = mix('#ffc928', '#b8962c', n); for (let x = -10; x < W + 20; x += 26) ctx.fillRect(x, rd.y - 1, 13, 2);
    }
  } else if (s.lvl === 'hormuz') {
    const g = ctx.createLinearGradient(0, top, 0, H); g.addColorStop(0, mix('#23b5c8', '#0e1d3a', n)); g.addColorStop(1, mix('#1590b0', '#091430', n));
    ctx.fillStyle = g; ctx.fillRect(0, top, W, H - top);
    for (const sh of s.shore) {
      const { side, pts } = sh, poly: Pt[] = side === 'top' ? [[-20, top - 20], ...pts, [W + 20, top - 20]] : side === 'left' ? [[-20, top - 20], ...pts, [-20, H + 20]] : [[W + 20, top - 20], ...pts, [W + 20, H + 20]];
      const off = (k: number): Pt[] => poly.map(([x, y], i) => (i === 0 || i === poly.length - 1 ? [x, y] : side === 'top' ? [x, y + k] : side === 'left' ? [x + k, y] : [x - k, y]) as Pt);
      const fillPoly = (p: Pt[]) => { ctx.beginPath(); p.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); ctx.fill(); };
      ctx.save(); ctx.globalAlpha = 0.55; ctx.fillStyle = mix('#8ee8e0', '#1d4060', n); fillPoly(off(10)); ctx.restore(); // shallows
      ctx.save(); shadow(ctx, 9, 2, 4); ctx.fillStyle = mix('#f1d39a', '#3a3450', n); fillPoly(poly); ctx.restore(); // beach
      ctx.fillStyle = mix('#c98e5a', '#3a2e44', n); fillPoly(off(-7)); // rock
      ctx.fillStyle = mix('#c0533a', '#4a2836', n);
      for (let i = 0; i < 6; i++) { const p = pick(r, pts); const [x, y] = side === 'top' ? [p[0], p[1] - 14] : side === 'left' ? [p[0] - 14, p[1]] : [p[0] + 14, p[1]]; ctx.beginPath(); ctx.ellipse(x, y, 5 + r() * 8, 3 + r() * 4, r(), 0, Math.PI * 2); ctx.fill(); }
      if (n > 0.5) for (let i = 0; i < 6; i++) { const p = pick(r, pts); const [x, y] = side === 'top' ? [p[0], p[1] - 18] : side === 'left' ? [p[0] - 18, p[1]] : [p[0] + 18, p[1]]; const gl = ctx.createRadialGradient(x, y, 0, x, y, 9); gl.addColorStop(0, 'rgba(255,214,120,.8)'); gl.addColorStop(1, 'rgba(255,214,120,0)'); ctx.fillStyle = gl; ctx.fillRect(x - 9, y - 9, 18, 18); }
    }
    for (const k of s.rocks) {
      if (inBoard(k.x, k.y, k.r * 1.6)) continue;
      ctx.save(); ctx.globalAlpha = 0.5; ctx.fillStyle = mix('#8ee8e0', '#1d4060', n); smooth(ctx, k.pts.map(([x, y]) => [k.x + (x - k.x) * 1.5, k.y + (y - k.y) * 1.5] as Pt)); ctx.fill(); ctx.restore();
      ctx.save(); shadow(ctx, 6, 2, 3); ctx.fillStyle = mix('#b98559', '#2e2840', n); smooth(ctx, k.pts); ctx.fill(); ctx.restore();
      ctx.fillStyle = mix('#d9a26c', '#3e3450', n); smooth(ctx, k.pts.map(([x, y]) => [k.x + (x - k.x) * 0.6, k.y - k.r * 0.15 + (y - k.y) * 0.6] as Pt)); ctx.fill();
    }
  } else {
    ctx.fillStyle = mix('#d8b47a', '#2c2838', n); ctx.fillRect(0, top, W, H - top);
    // everything sits on the square grid: each field is a block of 2×2 squares, furrows run across the squares, trees stand on square centres
    const u = s.cell > 0 ? s.cell : 30;
    const ox = s.bx - Math.ceil(s.bx / (u * 2)) * u * 2, oy = s.by - Math.ceil((s.by - top) / (u * 2)) * u * 2;
    for (let y = oy; y < H + u * 2; y += u * 2) for (let x = ox; x < W + u * 2; x += u * 2) { // fields and olive trees
      if (s.cityZone(x + u, y + u) && !inBoard(x + u, y + u, u)) continue;
      ctx.fillStyle = mix(pick(r, ['#a6c158', '#c8b04c', '#8fb04a', '#d39a4e', '#9cbd62']), '#28342c', n); ctx.fillRect(x + 0.75, y + 0.75, u * 2 - 1.5, u * 2 - 1.5);
      ctx.strokeStyle = n > 0.5 ? 'rgba(0,0,0,.25)' : 'rgba(90,60,20,.22)'; ctx.lineWidth = 1; const v = r() < 0.5, step = u / 5;
      for (let k = step / 2; k < u * 2; k += step) { ctx.beginPath(); if (v) { ctx.moveTo(x + k, y + 2); ctx.lineTo(x + k, y + u * 2 - 2); } else { ctx.moveTo(x + 2, y + k); ctx.lineTo(x + u * 2 - 2, y + k); } ctx.stroke(); }
      if (r() < 0.5) for (let k = 0; k < 3; k++) { const tx = x + u * (r() < 0.5 ? 0.5 : 1.5), ty = y + u * (r() < 0.5 ? 0.5 : 1.5);
        if (inBoard(tx, ty, u * 0.4)) continue; /* trees only off the board, each on a square's centre */ ctx.save(); shadow(ctx, 3, 1.5, 2); ctx.fillStyle = mix('#5f8a4a', '#203228', n); ctx.beginPath(); ctx.arc(tx, ty, u * 0.28, 0, Math.PI * 2); ctx.fill(); ctx.restore(); ctx.fillStyle = mix('#8db46c', '#2e4636', n); ctx.beginPath(); ctx.arc(tx - u * 0.07, ty - u * 0.07, u * 0.13, 0, Math.PI * 2); ctx.fill(); }
    }
    for (let y = oy; y < H + u; y += u) for (let x = ox; x < W + u; x += u) { // the town: one building per square, flat roofs, some broken, rubble
      if (!s.cityZone(x + u / 2, y + u / 2) || inBoard(x + u / 2, y + u / 2, u * 0.6)) continue;
      ctx.fillStyle = mix('#a39b8c', '#24222c', n); ctx.fillRect(x, y, u, u);
      if (r() < 0.75) {
        const w = u * (0.62 + r() * 0.26), h = u * (0.62 + r() * 0.26), ox = x + (u - w) / 2, oy = y + (u - h) / 2;
        ctx.save(); shadow(ctx, 5, 2, 3); ctx.fillStyle = mix(pick(r, ['#efe4cc', '#e2d3b4', '#f4ecdc', '#d9c9a8']), '#4a4658', n); ctx.fillRect(ox, oy, w, h); ctx.restore();
        if (r() < 0.45) { ctx.fillStyle = mix('#5a524a', '#0e0d14', n); ctx.beginPath(); ctx.moveTo(ox + w * 0.2, oy + h * 0.25); ctx.lineTo(ox + w * 0.75, oy + h * 0.15); ctx.lineTo(ox + w * 0.8, oy + h * 0.7); ctx.lineTo(ox + w * 0.35, oy + h * 0.8); ctx.closePath(); ctx.fill(); }
        else if (r() < 0.5) { ctx.fillStyle = mix('#6f9fb8', '#2a3a52', n); ctx.beginPath(); ctx.arc(ox + w * 0.75, oy + h * 0.28, u * 0.12, 0, Math.PI * 2); ctx.fill(); }
        else if (n > 0.5 && r() < 0.5) { ctx.fillStyle = '#ffd77a'; ctx.fillRect(ox + w * 0.4, oy + h * 0.4, 3, 3); }
      } else for (let k = 0; k < 6; k++) { ctx.fillStyle = mix(pick(r, ['#cfc3a8', '#b3a68c', '#e0d6c0']), '#34303e', n); ctx.save(); ctx.translate(x + r() * u, y + r() * u); ctx.rotate(r() * 3); ctx.fillRect(-3, -2, 5 + r() * 4, 3 + r() * 3); ctx.restore(); }
    }
  }
  ctx.restore();
}

/* ---------- the squares: pieces of the ground ----------
   Built once per game (and per day/night) from the ground picture: `raised` has every square as a raised piece of ground
   with a gap around it; `dug` has every square as a dug-down patch. Each frame copies one or the other, square by square. */
export function makeBoardArt(ground: HTMLCanvasElement, s: Scene, n: number, dpr: number, cols: number, rows: number) {
  const C = s.cell, W = s.W, H = s.H, gap = 2.5, d = Math.max(2, Math.round(C * 0.09)), rad = Math.max(2, C * 0.1);
  const mk = () => { const c = document.createElement('canvas'); c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); const x = c.getContext('2d')!; x.scale(dpr, dpr); return [c, x] as const; };
  const piece = (x: CanvasRenderingContext2D, sx: number, sy: number, w: number, h: number, dx = sx, dy = sy) =>
    x.drawImage(ground, sx * dpr, sy * dpr, w * dpr, h * dpr, dx, dy, w, h);
  const night = n > 0.5;
  const { bx, by, bw, bh } = s;

  // raised: the ground in the gaps sits in shade; each piece has a darker earthen side and a lit top face
  const [raised, R] = mk();
  piece(R, bx - 4, by - 4, bw + 8, bh + 8);
  R.fillStyle = night ? 'rgba(0,0,10,.42)' : 'rgba(60,35,10,.30)'; R.fillRect(bx, by, bw, bh);
  for (let i = 0; i < cols * rows; i++) {
    const x = bx + (i % cols) * C + 1, y = by + Math.floor(i / cols) * C + 1, w = C - gap, h = C - gap - d;
    R.save(); shadow(R, Math.max(2, C * 0.12), 0.5, Math.max(1.5, C * 0.07), night ? 'rgba(0,0,0,.55)' : 'rgba(50,30,10,.38)');
    R.fillStyle = night ? '#141020' : '#5a3a18'; R.beginPath(); R.roundRect(x, y + d, w, h, rad); R.fill(); R.restore();
    // the side: the same ground, cut and darkened
    R.save(); R.beginPath(); R.roundRect(x, y + d, w, h, rad); R.clip(); piece(R, x, y + d, w, h); R.fillStyle = night ? 'rgba(0,0,0,.5)' : 'rgba(70,40,10,.45)'; R.fillRect(x, y + d, w, h); R.restore();
    // the top: the piece of ground itself, a touch brighter
    R.save(); R.beginPath(); R.roundRect(x, y, w, h, rad); R.clip(); piece(R, x, y, w, h);
    const g = R.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, night ? 'rgba(255,255,255,.16)' : 'rgba(255,255,255,.30)'); g.addColorStop(0.55, 'rgba(255,255,255,.06)'); g.addColorStop(1, 'rgba(0,0,0,.05)');
    R.fillStyle = g; R.fillRect(x, y, w, h); R.restore();
    R.strokeStyle = night ? 'rgba(255,255,255,.22)' : 'rgba(255,255,255,.55)'; R.lineWidth = 1; R.beginPath(); R.moveTo(x + rad, y + 0.6); R.lineTo(x + w - rad, y + 0.6); R.stroke(); // lit top edge
    R.strokeStyle = night ? 'rgba(0,0,0,.35)' : 'rgba(80,50,20,.22)'; R.beginPath(); R.roundRect(x + 0.5, y + 0.5, w - 1, h - 1, rad); R.stroke();
  }

  // dug: the same ground, sunk and shaded, with soft walls on the top and left and a lit lip at the bottom and right
  const [dug, D] = mk();
  piece(D, bx - 4, by - 4, bw + 8, bh + 8);
  D.fillStyle = night ? 'rgba(0,0,12,.5)' : 'rgba(70,40,12,.42)'; D.fillRect(bx, by, bw, bh);
  for (let i = 0; i < cols * rows; i++) {
    const x = bx + (i % cols) * C, y = by + Math.floor(i / cols) * C, k = Math.max(2, C * 0.16);
    let g = D.createLinearGradient(0, y, 0, y + k); g.addColorStop(0, night ? 'rgba(0,0,0,.5)' : 'rgba(50,25,5,.42)'); g.addColorStop(1, 'rgba(0,0,0,0)'); D.fillStyle = g; D.fillRect(x, y, C, k);
    g = D.createLinearGradient(x, 0, x + k, 0); g.addColorStop(0, night ? 'rgba(0,0,0,.4)' : 'rgba(50,25,5,.3)'); g.addColorStop(1, 'rgba(0,0,0,0)'); D.fillStyle = g; D.fillRect(x, y, k, C);
    D.fillStyle = night ? 'rgba(255,255,255,.07)' : 'rgba(255,240,210,.22)'; D.fillRect(x, y + C - 1.2, C, 1.2); D.fillRect(x + C - 1.2, y, 1.2, C);
  }
  return { raised, dug, d, gap };
}

/* ---------- thick paper tile, drawn once per size and colour ---------- */
export function makeTile(lvl: Lvl, C: number, n: number, dpr: number) {
  const pad = 6, d = Math.max(2, Math.round(C * 0.09)), cv = document.createElement('canvas');
  cv.width = Math.round((C + pad * 2) * dpr); cv.height = Math.round((C + pad * 2) * dpr);
  const x = cv.getContext('2d')!; x.scale(dpr, dpr); x.translate(pad, pad);
  const base = n > 0.5 ? PALETTE[lvl].tile[1] : PALETTE[lvl].tile[0], w = C - 2.5, h = C - 2.5 - d, rad = Math.max(2, C * 0.08);
  x.save(); shadow(x, Math.max(3, C * 0.14), 0.5, Math.max(1.5, C * 0.08), 'rgba(20,20,40,.32)');
  x.fillStyle = hex(base, '#000000', 0.32); x.beginPath(); x.roundRect(1, 1 + d, w, h, rad); x.fill(); x.restore(); // the paper's thickness
  x.fillStyle = base; x.beginPath(); x.roundRect(1, 1, w, h, rad); x.fill(); // top face
  const g = x.createLinearGradient(0, 1, 0, 1 + h); g.addColorStop(0, 'rgba(255,255,255,.28)'); g.addColorStop(0.5, 'rgba(255,255,255,.04)'); g.addColorStop(1, 'rgba(0,0,0,.06)');
  x.fillStyle = g; x.beginPath(); x.roundRect(1, 1, w, h, rad); x.fill();
  x.strokeStyle = 'rgba(255,255,255,.45)'; x.lineWidth = 1; x.beginPath(); x.moveTo(1 + rad, 1.6); x.lineTo(1 + w - rad, 1.6); x.stroke(); // lit top edge
  return { cv, pad, d };
}

/* ---------- things that move (border only) ---------- */
function truck(ctx: CanvasRenderingContext2D, x: number, y: number, dir: number, kind: number, n: number, sc: number) {
  ctx.save(); ctx.translate(x, y); ctx.scale(dir * sc, sc); shadow(ctx, 3, 1, 2);
  ctx.fillStyle = [mix('#f4f1e8', '#5a5870', n), mix('#d8473a', '#5a2430', n), mix('#3a8fc0', '#22405a', n)][kind]; ctx.beginPath(); ctx.roundRect(-26, -6, 34, 12, 2); ctx.fill();
  ctx.fillStyle = mix('#ffcf3a', '#8a7a3a', n); ctx.beginPath(); ctx.roundRect(10, -5.5, 11, 11, 2); ctx.fill(); noShadow(ctx);
  ctx.fillStyle = mix('#a8d3e6', '#ffe9a8', n > 0.5 ? 1 : 0); ctx.fillRect(18, -4, 2.5, 8);
  if (n > 0.5) { const g = ctx.createRadialGradient(34, 0, 0, 34, 0, 30); g.addColorStop(0, 'rgba(255,240,180,.5)'); g.addColorStop(1, 'rgba(255,240,180,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(20, -4); ctx.lineTo(62, -15); ctx.lineTo(62, 15); ctx.lineTo(20, 4); ctx.fill(); ctx.fillStyle = '#ff5040'; ctx.fillRect(-27, -5, 2, 3); ctx.fillRect(-27, 2, 2, 3); }
  ctx.restore();
}
function ship(ctx: CanvasRenderingContext2D, x: number, y: number, dir: number, kind: number, n: number, sc: number) {
  ctx.save(); ctx.translate(x, y); ctx.scale(dir * sc, sc);
  ctx.fillStyle = n > 0.5 ? 'rgba(150,180,230,.2)' : 'rgba(255,255,255,.5)'; ctx.beginPath(); ctx.moveTo(-30, -4); ctx.lineTo(-74, -12); ctx.lineTo(-74, 12); ctx.lineTo(-30, 4); ctx.fill();
  shadow(ctx, 4, 1.5, 3);
  if (kind === 1) { ctx.fillStyle = mix('#b07a44', '#3a2a30', n); ctx.beginPath(); ctx.moveTo(-16, -5); ctx.lineTo(16, -6); ctx.lineTo(21, 0); ctx.lineTo(16, 6); ctx.lineTo(-16, 5); ctx.closePath(); ctx.fill(); noShadow(ctx); ctx.fillStyle = mix('#fffaf0', '#8a88a0', n); ctx.beginPath(); ctx.moveTo(-6, -2); ctx.lineTo(10, -13); ctx.lineTo(4, 2); ctx.closePath(); ctx.fill(); }
  else { ctx.fillStyle = mix('#d23a2c', '#4a1e2a', n); ctx.beginPath(); ctx.moveTo(-34, -8); ctx.lineTo(28, -8); ctx.lineTo(37, 0); ctx.lineTo(28, 8); ctx.lineTo(-34, 8); ctx.closePath(); ctx.fill(); noShadow(ctx); ctx.fillStyle = mix('#3e4250', '#1d1f28', n); ctx.fillRect(-20, -4, 42, 8); ctx.fillStyle = mix('#ffffff', '#b9b6c8', n); ctx.fillRect(-32, -6, 10, 12); }
  if (n > 0.5) { ctx.fillStyle = '#ffd77a'; ctx.fillRect(-30, -2, 2, 2); ctx.fillRect(-26, -2, 2, 2); ctx.fillStyle = '#ff4a3a'; ctx.beginPath(); ctx.arc(30, -6, 2, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#4aff8a'; ctx.beginPath(); ctx.arc(30, 6, 2, 0, Math.PI * 2); ctx.fill(); }
  ctx.restore();
}
/** What moves. Drawn twice a frame: 'border' (under nothing, moves things along) and, after the squares,
    'board' (the same things where they pass over the squares, half see-through so numbers stay readable). */
export function drawLive(ctx: CanvasRenderingContext2D, s: Scene, n: number, t: number, dt: number, pass: 'border' | 'board' = 'border') {
  if (pass === 'board') { if (s.bw <= 0) return; dt = 0; ctx.save(); ctx.beginPath(); ctx.rect(s.bx, s.by, s.bw, s.bh); ctx.clip(); ctx.globalAlpha = 0.5; }
  else { ctx.save(); clipBorder(ctx, s); }
  const B = Math.min(s.bx, s.by - s.top);
  if (s.lvl === 'iraq') {
    const sc = Math.max(0.4, Math.min(1.2, s.roads[0] ? s.roads[0].h / 30 : 1));
    for (const d of s.dust) { d.x += d.v * dt; if (d.x - d.r > s.W) d.x = -d.r; const g = ctx.createRadialGradient(d.x, d.y, 0, d.x, d.y, d.r); g.addColorStop(0, n > 0.5 ? 'rgba(120,110,150,.1)' : 'rgba(250,225,170,.32)'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2); ctx.fill(); }
    for (const tr of s.trucks) { const rd = s.roads[tr.road], d = rd.dir; tr.x += tr.speed * d * dt; if (tr.x > s.W + 60) tr.x -= s.W + 120; if (tr.x < -60) tr.x += s.W + 120; truck(ctx, tr.x, rd.y + d * rd.h * 0.22, d, tr.kind, n, sc); }
  } else if (s.lvl === 'hormuz') {
    ctx.fillStyle = n > 0.5 ? 'rgba(140,170,230,.15)' : 'rgba(255,255,255,.35)';
    const r = rng(s.seed + 3);
    const gy = (y: number) => s.cell > 0 && s.bw > 0 ? s.by + Math.round((y - s.by) / s.cell) * s.cell : y; // wave lines run along the square grid
    for (let i = 0; i < 50; i++) { const y = gy(s.top + r() * (s.H - s.top)), sp = 0.2 + r() * 0.3, w = 8 + r() * 18, x = ((r() * s.W + t * sp) % (s.W + 60)) - 30; ctx.beginPath(); ctx.ellipse(x, y + Math.sin(t * 0.03 + i) * 1.5, w, 1.4, 0, 0, Math.PI * 2); ctx.fill(); }
    for (const sh of s.ships) { sh.x += sh.speed * sh.dir * dt; if (sh.x > s.W + 80) sh.x = -80; if (sh.x < -80) sh.x = s.W + 80; ship(ctx, sh.x, sh.y + Math.sin(t * 0.04 + sh.y) * 1, sh.dir, sh.kind, n, sh.s); }
  } else {
    if (n > 0.3) for (const f of s.fires) { const k = 0.8 + 0.3 * Math.sin(t * 0.25 + f.phase), R = Math.max(10, B * 0.3) * k; const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, R); g.addColorStop(0, 'rgba(255,150,60,.75)'); g.addColorStop(1, 'rgba(255,120,40,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(f.x, f.y, R, 0, Math.PI * 2); ctx.fill(); }
    for (const d of s.dust) { d.x += d.v * dt; if (d.x - d.r > s.W) d.x = -d.r; const g = ctx.createRadialGradient(d.x, d.y, 0, d.x, d.y, d.r); g.addColorStop(0, n > 0.5 ? 'rgba(120,110,140,.12)' : 'rgba(235,215,170,.3)'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2); ctx.fill(); }
    const sz = Math.max(0.5, Math.min(1, B / 70));
    for (const p of s.plumes) for (let i = 0; i < 6; i++) { const k = ((t * 0.006 + p.phase + i / 6) % 1), x = p.x + k * 40 * sz + Math.sin(k * 6 + p.phase) * 5, y = p.y - k * 70 * sz, rad = (5 + k * 18) * sz; ctx.fillStyle = n > 0.5 ? `rgba(80,76,94,${0.35 * (1 - k)})` : `rgba(110,104,98,${0.32 * (1 - k)})`; ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill(); }
  }
  ctx.restore();
}
