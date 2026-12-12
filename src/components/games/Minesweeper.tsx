'use client';
import { useCallback, useEffect, useRef, useState } from 'react';

/* Minesweeper on paper maps of the region. Iraq (easy, roadside bombs) · Strait of Hormuz (medium, sea mines) · Syria (hard, landmines).
   Classic rules: the first tap is safe, numbers count nearby hazards, flags and question marks, tap a number to clear around it.
   Computers get the classic board sizes; phones get boards that fit the screen. */

type Lvl = 'iraq' | 'hormuz' | 'syria';
type Mode = 'menu' | 'play' | 'won' | 'lost';
type Cfg = { cols: number; rows: number; mines: number };
const LEVELS: Record<Lvl, { name: string; level: string; mult: number; hazard: string; desk: Cfg; phone: Cfg; par: [number, number]; view: [number, number, number, number] }> = {
  iraq: { name: 'Iraq', level: 'Easy', mult: 1, hazard: 'roadside bomb', desk: { cols: 9, rows: 9, mines: 10 }, phone: { cols: 9, rows: 9, mines: 10 }, par: [120, 120], view: [38.4, 49.2, 28.6, 37.8] },
  hormuz: { name: 'Strait of Hormuz', level: 'Medium', mult: 2, hazard: 'sea mine', desk: { cols: 16, rows: 16, mines: 40 }, phone: { cols: 12, rows: 16, mines: 30 }, par: [360, 300], view: [55.3, 57.5, 25.55, 27.45] },
  syria: { name: 'Syria', level: 'Hard', mult: 3, hazard: 'landmine', desk: { cols: 30, rows: 16, mines: 99 }, phone: { cols: 14, rows: 20, mines: 55 }, par: [900, 600], view: [35.3, 42.6, 32.0, 37.5] },
};
const TOP = 58, PAD = 14, MENU_W = 520, MENU_H = 580;
const NUM = ['', '#1f5fbf', '#2e7d32', '#c62828', '#283593', '#8d2a1a', '#00838f', '#222222', '#6d6d6d'];
const NUM_N = ['', '#7fb2ff', '#7fd68a', '#ff8a80', '#a5b4ff', '#ffab91', '#80deea', '#eeeeee', '#bdbdbd'];

/* ---------- helpers ---------- */
function mix(a: string, b: string, t: number) {
  const p = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const A = p(a), B = p(b); return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(',')})`;
}
function rng(seed: number) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function makeCanvas(w: number, h: number) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
function shadow(ctx: CanvasRenderingContext2D, blur = 8, dx = 2, dy = 4, color = 'rgba(20,25,40,.35)') { ctx.shadowColor = color; ctx.shadowBlur = blur; ctx.shadowOffsetX = dx; ctx.shadowOffsetY = dy; }
function noShadow(ctx: CanvasRenderingContext2D) { ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0; }
/** Draws on a separate sheet and pastes it with one paper shadow. */
function sheet(ctx: CanvasRenderingContext2D, w: number, h: number, scale: number, draw: (c: CanvasRenderingContext2D) => void, blur = 9) {
  const c = makeCanvas(w * scale, h * scale), x = c.getContext('2d')!; x.scale(scale, scale); draw(x);
  ctx.save(); shadow(ctx, blur, 2, 4); ctx.drawImage(c, 0, 0, w, h); ctx.restore();
}
const fmtTime = (ms: number) => { const s = ms / 1000; return s < 100 ? s.toFixed(1) : Math.floor(s).toString(); };

/* ---------- maps ---------- */
type P = (lon: number, lat: number) => [number, number];
function projector(view: [number, number, number, number], x0: number, y0: number, w: number, h: number) {
  const [l0, l1, a0, a1] = view, lc = (l0 + l1) / 2, ac = (a0 + a1) / 2, cos = Math.cos(ac * Math.PI / 180);
  const k = Math.max(w / ((l1 - l0) * cos), h / (a1 - a0)); // cover: fill the whole rectangle
  const p: P = (lon, lat) => [x0 + w / 2 + (lon - lc) * k * cos, y0 + h / 2 - (lat - ac) * k];
  return { p, k };
}
function poly(ctx: CanvasRenderingContext2D, p: P, pts: number[][], close = true) {
  ctx.beginPath(); pts.forEach(([lo, la], i) => { const [x, y] = p(lo, la); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }); if (close) ctx.closePath();
}
function river(ctx: CanvasRenderingContext2D, p: P, pts: number[][], width: number, color: string) {
  ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); const xy = pts.map(([a, b]) => p(a, b)); ctx.moveTo(xy[0][0], xy[0][1]);
  for (let i = 1; i < xy.length - 1; i++) { const mx = (xy[i][0] + xy[i + 1][0]) / 2, my = (xy[i][1] + xy[i + 1][1]) / 2; ctx.quadraticCurveTo(xy[i][0], xy[i][1], mx, my); }
  ctx.lineTo(xy[xy.length - 1][0], xy[xy.length - 1][1]); ctx.stroke(); ctx.restore();
}
function label(ctx: CanvasRenderingContext2D, x: number, y: number, text: string, n: number, size = 11, big = false) {
  ctx.save(); ctx.font = `${big ? 900 : 700} ${size}px Merriweather, Georgia, serif`; ctx.textAlign = 'center';
  if (big) { ctx.fillStyle = n > 0.5 ? 'rgba(220,220,240,.22)' : 'rgba(90,70,40,.22)'; ctx.fillText(text.split('').join(' '), x, y); }
  else { ctx.lineWidth = 3; ctx.strokeStyle = n > 0.5 ? 'rgba(20,20,35,.8)' : 'rgba(255,250,240,.85)'; ctx.strokeText(text, x, y); ctx.fillStyle = n > 0.5 ? '#e8e6f2' : '#3b3226'; ctx.fillText(text, x, y); }
  ctx.restore();
}
function glow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, a = 0.5) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(255,214,120,${a})`); g.addColorStop(1, 'rgba(255,214,120,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
}
/* small paper landmarks (u = size unit in px) */
function dome(ctx: CanvasRenderingContext2D, x: number, y: number, u: number, n: number, gold = false) {
  ctx.fillStyle = mix('#efe3c6', '#4a4560', n); ctx.fillRect(x - u * 1.1, y - u * 0.9, u * 2.2, u * 0.9);
  ctx.fillStyle = gold ? mix('#d9a62e', '#8a6c2a', n) : mix('#3f8fa6', '#2c4f6a', n); ctx.beginPath(); ctx.arc(x, y - u * 0.9, u * 0.8, Math.PI, 0); ctx.fill();
  ctx.fillStyle = mix('#efe3c6', '#4a4560', n); ctx.fillRect(x + u * 1.25, y - u * 2.4, u * 0.38, u * 2.4); ctx.beginPath(); ctx.moveTo(x + u * 1.2, y - u * 2.4); ctx.lineTo(x + u * 1.44, y - u * 2.9); ctx.lineTo(x + u * 1.68, y - u * 2.4); ctx.fill();
  if (n > 0.5) { glow(ctx, x, y - u * 0.4, u * 3, 0.35); ctx.fillStyle = '#ffd77a'; ctx.fillRect(x - u * 0.6, y - u * 0.55, u * 0.3, u * 0.3); ctx.fillRect(x + u * 0.3, y - u * 0.55, u * 0.3, u * 0.3); }
}
function ziggurat(ctx: CanvasRenderingContext2D, x: number, y: number, u: number, n: number) {
  ctx.fillStyle = mix('#c99a5e', '#5a4658', n); for (let i = 0; i < 3; i++) { const w = u * (3 - i * 0.8); ctx.fillRect(x - w / 2, y - u * 0.6 * (i + 1), w, u * 0.6); }
  ctx.fillStyle = mix('#a97a42', '#43354a', n); ctx.fillRect(x - u * 0.15, y - u * 1.8, u * 0.3, u * 1.8);
}
function derrick(ctx: CanvasRenderingContext2D, x: number, y: number, u: number, n: number, t: number) {
  ctx.strokeStyle = mix('#4a4a52', '#9a96b0', n); ctx.lineWidth = Math.max(1, u * 0.18);
  ctx.beginPath(); ctx.moveTo(x - u, y); ctx.lineTo(x, y - u * 2.6); ctx.lineTo(x + u, y); ctx.moveTo(x - u * 0.6, y - u); ctx.lineTo(x + u * 0.6, y - u); ctx.stroke();
  const f = 0.8 + 0.25 * Math.sin(t * 0.2); ctx.fillStyle = '#f7892a'; ctx.beginPath(); ctx.ellipse(x + u * 1.5, y - u * 1.9, u * 0.35 * f, u * 0.7 * f, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffd34d'; ctx.beginPath(); ctx.ellipse(x + u * 1.5, y - u * 1.75, u * 0.18 * f, u * 0.38 * f, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = mix('#4a4a52', '#9a96b0', n); ctx.fillRect(x + u * 1.4, y - u * 1.2, u * 0.2, u * 1.2);
}
function leaningMinaret(ctx: CanvasRenderingContext2D, x: number, y: number, u: number, n: number) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(0.12); ctx.fillStyle = mix('#c4a06a', '#4e4258', n); ctx.fillRect(-u * 0.45, -u * 3.2, u * 0.9, u * 3.2);
  ctx.fillStyle = mix('#a98652', '#40364a', n); for (let i = 1; i < 5; i++) ctx.fillRect(-u * 0.45, -u * 0.65 * i, u * 0.9, u * 0.12);
  ctx.beginPath(); ctx.arc(0, -u * 3.2, u * 0.45, Math.PI, 0); ctx.fill(); ctx.restore();
}
function palm(ctx: CanvasRenderingContext2D, x: number, y: number, u: number, n: number) {
  ctx.fillStyle = mix('#7a5a3a', '#2e2430', n); ctx.fillRect(x - u * 0.1, y - u * 1.4, u * 0.2, u * 1.4);
  ctx.fillStyle = mix('#4f8a4a', '#24402f', n); for (let a = 0; a < 5; a++) { ctx.beginPath(); ctx.ellipse(x + Math.cos(a * 1.26) * u * 0.5, y - u * 1.45 + Math.sin(a * 1.26) * u * 0.2, u * 0.6, u * 0.18, a * 1.26, 0, Math.PI * 2); ctx.fill(); }
}
function tanker(ctx: CanvasRenderingContext2D, x: number, y: number, u: number, n: number, ang = -0.35) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang); shadow(ctx, 3, 1, 2);
  ctx.fillStyle = mix('#8c2f25', '#4a2230', n); ctx.beginPath(); ctx.moveTo(-u * 2.4, -u * 0.5); ctx.lineTo(u * 2, -u * 0.5); ctx.lineTo(u * 2.5, 0); ctx.lineTo(u * 2, u * 0.5); ctx.lineTo(-u * 2.4, u * 0.5); ctx.closePath(); ctx.fill(); noShadow(ctx);
  ctx.fillStyle = mix('#4c4f58', '#22242c', n); ctx.fillRect(-u * 1.5, -u * 0.28, u * 3, u * 0.56);
  ctx.fillStyle = mix('#fffdf6', '#c9c6d8', n); ctx.fillRect(-u * 2.3, -u * 0.38, u * 0.7, u * 0.76);
  if (n > 0.5) { ctx.fillStyle = '#ffd77a'; ctx.fillRect(-u * 2.15, -u * 0.12, u * 0.18, u * 0.18); ctx.fillStyle = '#ff5a4a'; ctx.fillRect(u * 2.3, -u * 0.06, u * 0.14, u * 0.14); }
  ctx.restore();
}
function citadel(ctx: CanvasRenderingContext2D, x: number, y: number, u: number, n: number) {
  ctx.fillStyle = mix('#c7a774', '#4b4058', n); ctx.beginPath(); ctx.moveTo(x - u * 2.2, y); ctx.lineTo(x - u * 1.2, y - u * 1.1); ctx.lineTo(x + u * 1.2, y - u * 1.1); ctx.lineTo(x + u * 2.2, y); ctx.fill();
  ctx.fillStyle = mix('#e4d0a6', '#5c5270', n); ctx.fillRect(x - u * 1.2, y - u * 1.9, u * 2.4, u * 0.8);
  for (let i = 0; i < 5; i++) ctx.fillRect(x - u * 1.2 + i * u * 0.55, y - u * 2.15, u * 0.3, u * 0.3);
  ctx.fillRect(x - u * 0.3, y - u * 1.1, u * 0.6, u * 1.1);
  if (n > 0.5) glow(ctx, x, y - u, u * 3, 0.3);
}
function ruins(ctx: CanvasRenderingContext2D, x: number, y: number, u: number, n: number) {
  ctx.fillStyle = mix('#e2c79a', '#5e5068', n);
  for (let i = 0; i < 5; i++) ctx.fillRect(x - u * 2.2 + i * u * 0.9, y - u * (1.8 - (i % 2) * 0.5), u * 0.32, u * (1.8 - (i % 2) * 0.5));
  ctx.fillRect(x - u * 2.3, y - u * 1.95, u * 1.4, u * 0.22);
  // arch
  ctx.beginPath(); ctx.moveTo(x + u * 2.5, y); ctx.lineTo(x + u * 2.5, y - u * 2.2); ctx.lineTo(x + u * 4.3, y - u * 2.2); ctx.lineTo(x + u * 4.3, y); ctx.lineTo(x + u * 3.8, y); ctx.arc(x + u * 3.4, y - u * 0.9, u * 0.4, 0, Math.PI, true); ctx.lineTo(x + u * 3, y); ctx.closePath(); ctx.fill();
}
function hills(ctx: CanvasRenderingContext2D, pts: [number, number][], u: number, n: number, color: string) {
  ctx.fillStyle = mix(color, '#3a3446', n);
  for (const [x, y] of pts) { ctx.beginPath(); ctx.moveTo(x - u * 1.4, y); ctx.lineTo(x, y - u * 1.3); ctx.lineTo(x + u * 1.4, y); ctx.fill(); }
}

/** The paper map for a level, filling the given rectangle. */
function drawMap(ctx: CanvasRenderingContext2D, lvl: Lvl, x0: number, y0: number, w: number, h: number, n: number, scale: number, t = 0) {
  const { p, k } = projector(LEVELS[lvl].view, x0, y0, w, h);
  const u = Math.max(3, Math.min(9, Math.min(w, h) / 60)); // landmark size
  const water = mix('#78c0d4', '#1b3050', n), waterDeep = mix('#5aa6c2', '#142640', n), rv = mix('#4aa3c8', '#3a6a9a', n);
  ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, w, h); ctx.clip();
  if (lvl === 'iraq') {
    ctx.fillStyle = mix('#e6d2a8', '#2c2838', n); ctx.fillRect(x0, y0, w, h);
    // the Gulf
    ctx.fillStyle = water; poly(ctx, p, [[47.95, 29.97], [48.6, 29.9], [50, 29.6], [50, 27.5], [47.4, 27.5], [47.7, 28.6], [48.0, 29.3], [47.7, 29.6]]); ctx.fill();
    sheet(ctx, x0 + w, y0 + h, scale, c => {
      c.fillStyle = mix('#f4e5c2', '#3c3650', n);
      poly(c, p, [[42.4, 37.1], [44.2, 37.3], [44.8, 37.2], [45.4, 35.9], [46.1, 35.1], [45.6, 34.3], [46.2, 33.2], [47.5, 32.4], [47.9, 31.0], [48.0, 30.5], [48.5, 29.95], [47.95, 29.97], [47.7, 30.1], [46.6, 29.1], [44.7, 29.2], [42.1, 31.1], [39.0, 32.0], [38.8, 33.4], [41.0, 34.4], [41.2, 34.8], [41.4, 36.5]]); c.fill();
      // marshes
      c.fillStyle = mix('#a9c98a', '#2f4a3c', n); for (const [lo, la, r] of [[46.9, 31.2, 0.35], [47.3, 31.5, 0.3], [46.5, 31.6, 0.25]]) { const [x, y] = p(lo, la); c.beginPath(); c.ellipse(x, y, r * k, r * k * 0.6, 0.3, 0, Math.PI * 2); c.fill(); }
    });
    const rw = Math.max(2.5, k * 0.09);
    river(ctx, p, [[42.4, 37.1], [43.1, 36.3], [43.6, 35.3], [43.9, 34.2], [44.4, 33.3], [45.5, 32.5], [46.6, 31.4], [47.4, 31.0]], rw, rv); // Tigris
    river(ctx, p, [[40.6, 34.6], [41.9, 34.4], [42.8, 33.7], [43.8, 33.3], [44.3, 32.5], [45.3, 31.6], [46.3, 31.0], [47.4, 31.0]], rw, rv); // Euphrates
    river(ctx, p, [[47.4, 31.0], [47.8, 30.5], [48.5, 29.95]], rw * 1.3, rv); // Shatt al-Arab
    let [x, y] = p(44.4, 33.3); dome(ctx, x, y, u, n); label(ctx, x, y + u * 1.9, 'Baghdad', n);
    [x, y] = p(43.13, 36.34); leaningMinaret(ctx, x, y, u, n); label(ctx, x, y + u * 1.9, 'Mosul', n);
    [x, y] = p(44.4, 35.47); derrick(ctx, x, y, u, n, t); label(ctx, x, y + u * 1.9, 'Kirkuk', n);
    [x, y] = p(46.1, 30.96); ziggurat(ctx, x, y, u, n); label(ctx, x, y + u * 1.9, 'Ur', n);
    for (const [lo, la] of [[47.6, 30.7], [47.85, 30.4], [48.1, 30.2], [47.5, 30.4]]) { const [a, b] = p(lo, la); palm(ctx, a, b, u, n); }
    [x, y] = p(47.8, 30.5); label(ctx, x + u * 3, y + u * 1.8, 'Basra', n);
    [x, y] = p(42.6, 32.8); label(ctx, x, y, 'IRAQ', n, Math.max(14, u * 3.2), true);
  } else if (lvl === 'hormuz') {
    ctx.fillStyle = water; ctx.fillRect(x0, y0, w, h);
    // deeper shipping channel
    ctx.fillStyle = waterDeep; poly(ctx, p, [[55.3, 26.25], [56.2, 26.55], [56.6, 26.6], [57.5, 26.2], [57.5, 25.9], [56.6, 26.35], [56.2, 26.35], [55.3, 26.0]]); ctx.fill();
    // wave strips
    ctx.fillStyle = n > 0.5 ? 'rgba(140,170,220,.12)' : 'rgba(255,255,255,.22)';
    const r = rng(9); for (let i = 0; i < 40; i++) { const wx = x0 + r() * w, wy = y0 + r() * h; ctx.beginPath(); ctx.ellipse(wx + Math.sin(t * 0.01 + i) * 3, wy, 10 + r() * 16, 1.4, 0, 0, Math.PI * 2); ctx.fill(); }
    sheet(ctx, x0 + w, y0 + h, scale, c => {
      c.fillStyle = mix('#e4cfa2', '#3a3448', n); // Iran
      poly(c, p, [[54.5, 26.8], [55.4, 26.95], [55.9, 27.02], [56.3, 27.18], [56.6, 27.15], [56.9, 27.08], [57.15, 26.85], [57.3, 26.6], [57.35, 26.2], [57.45, 25.8], [58.5, 25.7], [58.5, 28.5], [54.5, 28.5]]); c.fill();
      c.fillStyle = mix('#d6bd8c', '#383244', n); // Musandam (Oman) and the UAE coast
      poly(c, p, [[54.5, 25.4], [55.6, 25.62], [56.0, 25.65], [56.08, 26.0], [56.18, 26.22], [56.27, 26.39], [56.42, 26.22], [56.38, 25.95], [56.36, 25.6], [56.4, 24.5], [54.5, 24.5]]); c.fill();
      c.fillStyle = mix('#e8d6aa', '#3e3850', n); // Qeshm
      poly(c, p, [[55.28, 26.6], [55.6, 26.72], [55.95, 26.86], [56.27, 26.98], [56.22, 26.88], [55.9, 26.72], [55.55, 26.58], [55.3, 26.52]]); c.fill();
      c.fillStyle = mix('#c8664a', '#5a3040', n); let [hx, hy] = p(56.46, 27.06); c.beginPath(); c.ellipse(hx, hy, k * 0.045, k * 0.04, 0, 0, Math.PI * 2); c.fill(); // Hormuz island (red soil)
      c.fillStyle = mix('#e0cc9e', '#3c3650', n); [hx, hy] = p(56.36, 26.86); c.beginPath(); c.ellipse(hx, hy, k * 0.04, k * 0.025, 0.4, 0, Math.PI * 2); c.fill(); // Larak
    });
    const hl: [number, number][] = [[55.6, 27.25], [56.0, 27.3], [56.7, 27.35], [57.2, 27.1], [56.25, 25.9], [56.3, 26.1]].map(([a, b]) => p(a, b));
    hills(ctx, hl, u * 1.2, n, '#bba07a');
    let [x, y] = p(56.28, 27.19); dome(ctx, x - u * 2, y, u * 0.8, n); ctx.fillStyle = mix('#6a6a74', '#9a96b0', n); ctx.fillRect(x + u * 0.5, y - u * 2.6, u * 0.2, u * 2.6); ctx.fillRect(x + u * 0.5, y - u * 2.6, u * 1.6, u * 0.2); // port crane
    if (n > 0.5) for (let i = 0; i < 7; i++) glow(ctx, x - u * 4 + i * u * 1.2, y - u * 0.2, u, 0.6);
    label(ctx, x, y + u * 1.7, 'Bandar Abbas', n);
    [x, y] = p(56.0, 26.78); label(ctx, x, y + u * 0.4, 'Qeshm', n);
    [x, y] = p(56.46, 27.06); label(ctx, x + u * 3.4, y + u * 0.3, 'Hormuz', n, 10);
    for (const [lo, la, a] of [[56.15, 26.45, -0.33], [56.75, 26.42, 0.25], [55.7, 26.27, -0.3], [57.1, 26.15, 0.4]]) { const [tx, ty] = p(lo, la); tanker(ctx, tx, ty, u, n, a); }
    [x, y] = p(56.6, 27.35); label(ctx, x, y, 'IRAN', n, Math.max(14, u * 3), true);
    [x, y] = p(56.3, 25.75); label(ctx, x, y, 'OMAN', n, Math.max(12, u * 2.4), true);
  } else {
    ctx.fillStyle = mix('#e6d4ae', '#2c2838', n); ctx.fillRect(x0, y0, w, h);
    ctx.fillStyle = water; poly(ctx, p, [[30, 30], [34.9, 32.0], [35.1, 33.1], [35.5, 34.0], [35.9, 34.6], [35.75, 35.5], [35.8, 36.0], [36.2, 36.6], [35.6, 36.8], [30, 37]]); ctx.fill(); // the Mediterranean
    sheet(ctx, x0 + w, y0 + h, scale, c => {
      c.fillStyle = mix('#f2e1ba', '#3c3650', n);
      poly(c, p, [[36.6, 36.8], [37.0, 36.65], [38.2, 36.9], [40.0, 36.9], [41.2, 37.1], [42.35, 37.1], [41.8, 36.6], [41.3, 35.6], [41.0, 34.4], [38.8, 33.4], [36.9, 32.3], [35.85, 32.7], [35.85, 33.3], [36.4, 34.4], [35.97, 34.65], [35.9, 35.4], [35.8, 35.9], [36.15, 35.95], [36.6, 36.2]]); c.fill();
      c.fillStyle = mix('#a9c98a', '#2f4a3c', n); poly(c, p, [[35.97, 34.7], [36.3, 34.9], [36.4, 35.6], [36.2, 35.95], [35.9, 35.6]]); c.fill(); // green coast
    });
    const rw = Math.max(2.5, k * 0.08);
    river(ctx, p, [[37.9, 37.3], [38.05, 36.85], [38.2, 36.3], [38.3, 36.0]], rw, rv);
    ctx.fillStyle = rv; let [lx, ly] = p(38.25, 35.95); const [lx2] = p(38.75, 35.95); ctx.beginPath(); ctx.ellipse((lx + lx2) / 2, ly, (lx2 - lx) / 2 + k * 0.08, k * 0.07, -0.1, 0, Math.PI * 2); ctx.fill(); // Lake Assad
    river(ctx, p, [[38.7, 35.95], [39.0, 35.95], [39.5, 35.9], [40.1, 35.3], [40.9, 34.5], [41.1, 34.3]], rw, rv);
    let [x, y] = p(36.3, 33.51); dome(ctx, x, y, u, n, true); label(ctx, x, y + u * 1.9, 'Damascus', n);
    [x, y] = p(37.16, 36.2); citadel(ctx, x, y, u, n); label(ctx, x, y + u * 1.9, 'Aleppo', n);
    [x, y] = p(38.27, 34.55); ruins(ctx, x - u, y, u, n); label(ctx, x, y + u * 1.9, 'Palmyra', n);
    [x, y] = p(36.72, 34.73); dome(ctx, x, y, u * 0.75, n); label(ctx, x, y + u * 1.6, 'Homs', n);
    [x, y] = p(40.14, 35.34); label(ctx, x, y + u * 1.6, 'Deir ez-Zor', n, 10);
    [lx, ly] = p(38.6, 35.1); label(ctx, lx, ly, 'SYRIA', n, Math.max(14, u * 3.2), true);
  }
  ctx.restore();
}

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
  const mapArt = useRef<Record<string, HTMLCanvasElement>>({});
  const reduced = useRef(false);
  const g = useRef({
    mode: 'menu' as Mode, lvl: 'iraq' as Lvl, phone: false, cfg: LEVELS.iraq.desk, cell: 40, W: MENU_W, H: MENU_H, bx: PAD, by: TOP,
    mine: new Uint8Array(0), open: new Uint8Array(0), mark: new Uint8Array(0), adj: new Uint8Array(0), openAt: new Float32Array(0), boomAt: new Float32Array(0),
    placed: false, started: 0, elapsed: 0, opened: 0, points: 0, flags: 0, hit: -1, t: 0, night: 0, hover: -1, press: -1,
    bursts: [] as Burst[], shake: 0, endAt: 0,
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
    const pref = ph ? 40 : l === 'iraq' ? 48 : 32;
    const cell = Math.max(ph ? 20 : 22, Math.min(pref, Math.floor((avail - PAD * 2) / cfg.cols)));
    return { cfg, cell, W: cfg.cols * cell + PAD * 2, H: TOP + cfg.rows * cell + PAD, ph };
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
    Object.assign(s, { mode: 'play' as Mode, lvl: l, cfg: L.cfg, cell: L.cell, W: L.W, H: L.H, bx: PAD, by: TOP,
      mine: new Uint8Array(n), open: new Uint8Array(n), mark: new Uint8Array(n), adj: new Uint8Array(n), openAt: new Float32Array(n), boomAt: new Float32Array(n).fill(-1),
      placed: false, started: 0, elapsed: 0, opened: 0, points: 0, flags: 0, hit: -1, bursts: [], shake: 0, hover: -1 });
    grain.current = makeGrain(L.W, L.H);
    setLvl(l); setDims({ W: L.W, H: L.H }); setMode('play'); setFlagMode(false); setPeek(false);
    if (L.ph) setTimeout(() => wrapEl.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
  // eslint-disable-next-line react-hooks/exhaustive-deps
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
      // the map (drawn once per size, level and day/night, except Hormuz's moving water and Kirkuk's flame stay subtle)
      const mk = `${lv}-${s.W}x${s.H}-${nightKey}`;
      if (!mapArt.current[mk]) { const c = makeCanvas(s.W * dpr, s.H * dpr), x = c.getContext('2d')!; x.scale(dpr, dpr); drawMap(x, lv, 0, TOP - 6, s.W, s.H - TOP + 6, nightKey, dpr); mapArt.current[mk] = c; }
      ctx.drawImage(mapArt.current[mk], 0, 0, s.W, s.H);

      if (s.mode !== 'menu') {
        const { cols, rows } = s.cfg, C = s.cell, bx = s.bx, by = s.by, total = cols * rows;
        const tileDay = lv === 'hormuz' ? '#b9cfda' : lv === 'syria' ? '#e2d2b0' : '#ead4a6', tileNight = '#4b4769';
        const edge = mix(lv === 'hormuz' ? '#b9c6cc' : '#cdbb98', '#24223a', n);
        // board frame
        ctx.save(); shadow(ctx, 10, 0, 4); ctx.fillStyle = 'rgba(0,0,0,0.001)'; ctx.fillRect(bx, by, cols * C, rows * C); ctx.restore();
        for (let i = 0; i < total; i++) {
          const x = bx + (i % cols) * C, y = by + Math.floor(i / cols) * C;
          if (s.open[i]) {
            const k = Math.min(1, Math.max(0, (now - s.openAt[i]) / 160));
            // opened: the map shows through a light paper wash
            ctx.fillStyle = n > 0.5 ? 'rgba(10,10,24,0.5)' : 'rgba(255,252,245,0.62)'; ctx.fillRect(x, y, C, C);
            ctx.strokeStyle = n > 0.5 ? 'rgba(255,255,255,.06)' : 'rgba(90,70,40,.12)'; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, C - 1, C - 1);
            if (k < 1) { // the paper square lifting off
              ctx.save(); ctx.globalAlpha = 1 - k; ctx.translate(x + C / 2, y + C / 2 - k * C * 0.3); ctx.rotate(k * 0.6); ctx.scale(1 - k * 0.3, 1 - k * 0.3);
              ctx.fillStyle = mix(tileDay, tileNight, n); ctx.fillRect(-C / 2 + 1, -C / 2 + 1, C - 2, C - 2); ctx.restore();
            }
            if (s.mine[i] && (s.mode === 'lost' || s.mode === 'won')) {
              if (i === s.hit) { ctx.fillStyle = 'rgba(214,58,44,.55)'; ctx.fillRect(x, y, C, C); }
              if (s.mark[i] === 1) drawFlag(ctx, x + C / 2, y + C / 2, C, n); else drawHazard(ctx, lv, x + C / 2, y + C / 2, C, n, s.t);
            } else if (s.adj[i] && k > 0.3) {
              ctx.fillStyle = (n > 0.5 ? NUM_N : NUM)[s.adj[i]]; ctx.font = `900 ${Math.round(C * 0.58)}px Merriweather, Georgia, serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
              ctx.fillText(String(s.adj[i]), x + C / 2, y + C / 2 + C * 0.04);
            }
          } else {
            // a paper square with a soft edge underneath
            const v = ((i * 2654435761) >>> 0) % 7 / 100;
            ctx.fillStyle = edge; ctx.fillRect(x + 1.5, y + 2.5, C - 2, C - 2);
            const hov = i === s.hover && s.mode === 'play', pr = i === s.press && s.mode === 'play';
            ctx.fillStyle = mix(tileDay, tileNight, Math.min(1, n + v + (hov ? -0.04 : 0) + (pr ? 0.08 : 0)));
            ctx.fillRect(x + 1, y + 1 + (pr ? 1 : 0), C - 2.5, C - 2.5);
            if (!pr) { ctx.fillStyle = n > 0.5 ? 'rgba(255,255,255,.10)' : 'rgba(255,255,255,.55)'; ctx.fillRect(x + 1, y + 1, C - 2.5, 2); ctx.fillRect(x + 1, y + 1, 2, C - 2.5); }
            if (s.mark[i] === 1) drawFlag(ctx, x + C / 2, y + C / 2, C, n);
            else if (s.mark[i] === 2) { ctx.fillStyle = mix('#0e6462', '#4fb3ae', n); ctx.font = `900 ${Math.round(C * 0.55)}px Merriweather, Georgia, serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('?', x + C / 2, y + C / 2 + 1); }
            if (s.mode === 'lost' && s.mark[i] === 1 && !s.mine[i]) { ctx.strokeStyle = '#d63a2c'; ctx.lineWidth = Math.max(2, C * 0.08); ctx.beginPath(); ctx.moveTo(x + C * 0.2, y + C * 0.2); ctx.lineTo(x + C * 0.8, y + C * 0.8); ctx.moveTo(x + C * 0.8, y + C * 0.2); ctx.lineTo(x + C * 0.2, y + C * 0.8); ctx.stroke(); }
          }
        }
        for (const b of s.bursts) drawBurst(ctx, b);
      }
      // top bar
      ctx.save(); shadow(ctx, 8, 0, 3); ctx.fillStyle = mix('#fffaf0', '#262238', n); ctx.fillRect(0, 0, s.W, TOP - 8); ctx.restore();
      ctx.fillStyle = mix('#0e6462', '#4fb3ae', n); ctx.fillRect(0, TOP - 10, s.W, 2);
      const ink = mix('#1f2a2a', '#ecebf4', n), mute = mix('#6b7676', '#9a96b0', n);
      ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left'; ctx.fillStyle = mute; ctx.font = '700 10.5px Merriweather, Georgia, serif';
      ctx.fillText(`${(s.W < 440 && lv === 'hormuz' ? 'Hormuz' : LEVELS[lv].name).toUpperCase()} · ${LEVELS[lv].level.toUpperCase()}`, 14, 20);
      if (s.mode !== 'menu') {
        const left = s.cfg.mines - s.flags, secs = s.placed ? (s.mode === 'play' ? now - s.started : s.elapsed) : 0;
        ctx.fillStyle = ink; ctx.font = '900 20px Merriweather, Georgia, serif'; ctx.fillText(`${left}`, 14, 43);
        const lw = ctx.measureText(`${left}`).width; ctx.fillStyle = mute; ctx.font = '700 11px Merriweather, Georgia, serif'; ctx.fillText(left === 1 ? 'left' : 'left', 20 + lw, 42);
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
