'use client';
import { popFill, paperLip } from './paper';
import { useCallback, useEffect, useRef, useState } from 'react';

/* Hold Aleppo. Defend the citadel of Aleppo: stack stone blocks (falling blocks) while militants advance on the old city.
   Every completed row draws a militant rocket that blows it up; a row in one colour makes a bigger blast and scores a bonus.
   Points come only from completed rows. Each wave has a points target: reach it before the countdown ends and the militants
   fall back (the next wave is faster); miss it and they overrun the citadel. You also lose if the blocks reach the top.
   Paper cut-out style to match Flapping Trogon. Drawn on a 480x760 logical canvas. */

type Level = 'standard' | 'endless'; // Defend (waves of militants) or Endless (no waves: just points)
type Mode = 'menu' | 'ready' | 'play' | 'paused' | 'over';
const W = 480, H = 760;
const COLS = 10, ROWS = 20, HIDDEN = 2, CELL = 28;
const BX = 20, BY = 172; // board top-left (visible area)
const PX = 318, PW = 146; // side panel
const LEVELS: Record<Level, { name: string; tag: string; colors: number; gravity: number; target: number; step: number }> = {
  standard: { name: 'Defend the citadel', tag: '7 colours', colors: 7, gravity: 900, target: 300, step: 150 },
  endless: { name: 'Endless', tag: 'Endless · 7 colours', colors: 7, gravity: 900, target: 0, step: 0 },
};
/** Endless speeds up every 10 lines. */
const endlessLevel = (lines: number) => 1 + Math.floor(lines / 10);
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
  // pop-out: the layer floats on a wide soft shadow, and a tight shadow marks its cut edge
  target.save(); shadow(target, blur, 3, dy); target.drawImage(tmp, 0, 0); target.restore();
  target.save(); shadow(target, 2, 0.6, 1.5, 'rgba(30,20,10,.4)'); target.drawImage(tmp, 0, 0); target.restore();
}

/* ---------- pre-rendered paper art ---------- */
/** One sprite per colour (day + night): a paper brick with its shadow baked in. */
function buildBlocks(): HTMLCanvasElement[][] {
  return [0, 1].map(night => COLORS.map((c, i) => {
    const s = makeCanvas(CELL + 10, CELL + 10), x = s.getContext('2d')!;
    const base = night ? mix(c, '#1c1830', 0.28) : c;
    // a flat piece of coloured paper popped up off the courtyard: soft float shadow + tight cut-edge shadow, a light lip on top
    popFill(x, () => rr(x, 4, 3, CELL - 2, CELL - 2, 3), base, 0.55, !!night);
    paperLip(x, 7, 3, CELL - 8, !!night);
    x.fillStyle = mix(c, '#000000', 0.3); x.strokeStyle = x.fillStyle; x.lineWidth = 2.2; // the mark: a darker cut-out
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

/** The old city of Aleppo, the citadel walls and the side cards (day + night). */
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
  // the old city of Aleppo on the horizon: flat roofs, domes and minarets (the Great Mosque's square minaret on the left)
  sheet(x, t => {
    t.fillStyle = P('#c99a64', '#4b3f5c');
    t.beginPath(); t.moveTo(0, 130); t.lineTo(0, 74);
    const roofs: [number, number][] = [[0, 74], [26, 74], [26, 68], [58, 68], [58, 72], [96, 72], [96, 66], [134, 66], [134, 71], [168, 71], [168, 64], [206, 64], [206, 70], [270, 70], [270, 65], [312, 65], [312, 71], [356, 71], [356, 67], [398, 67], [398, 72], [440, 72], [440, 66], [480, 66]];
    roofs.forEach(([px, py]) => t.lineTo(px, py)); t.lineTo(W, 130); t.closePath(); t.fill();
    t.fillStyle = P('#bb8a55', '#43384f');
    for (const [cx, cy, rad] of [[78, 72, 11], [150, 71, 9], [236, 70, 13], [334, 71, 9], [420, 72, 10]] as [number, number, number][]) { t.beginPath(); t.arc(cx, cy, rad, Math.PI, 0); t.fill(); t.fillRect(cx - 1, cy - rad - 6, 2, 6); }
    t.fillStyle = P('#c99a64', '#4b3f5c');
    t.fillRect(40, 30, 13, 44); t.fillRect(38, 28, 17, 4); t.fillRect(42, 22, 9, 6); // square minaret
    for (const mx of [190, 296, 462]) { t.fillRect(mx - 3, 40, 6, 32); t.beginPath(); t.moveTo(mx - 4, 40); t.lineTo(mx, 30); t.lineTo(mx + 4, 40); t.fill(); t.fillRect(mx - 5, 52, 10, 3); }
    if (night) { t.fillStyle = 'rgba(255,214,120,.85)'; for (let i = 0; i < 26; i++) t.fillRect(8 + (i * 53) % 464, 74 + (i * 7) % 12, 2.5, 2.5); }
  }, 8, 3);
  // dunes
  sheet(x, t => { t.fillStyle = P('#f0c588', '#5a4968'); t.beginPath(); t.moveTo(0, 96); for (let px = 0; px <= W; px += 20) t.lineTo(px, 90 + Math.sin(px * 0.018) * 8); t.lineTo(W, H); t.lineTo(0, H); t.fill(); }, 10, 4);
  // the stone ramp up to the citadel gate
  x.fillStyle = P('#efd9b0', '#6a5878'); x.beginPath(); x.moveTo(226, 92); x.lineTo(254, 92); x.lineTo(320, 168); x.lineTo(160, 168); x.fill();
  sheet(x, t => { t.fillStyle = P('#e6b273', '#4c3e5c'); t.beginPath(); t.moveTo(0, 128); for (let px = 0; px <= W; px += 20) t.lineTo(px, 124 + Math.sin(px * 0.03 + 1) * 6); t.lineTo(W, H); t.lineTo(0, H); t.fill(); }, 10, 4);
  // little paper scrub
  for (let i = 0; i < 9; i++) { const sx = 20 + r() * 440, sy = 104 + r() * 40; x.fillStyle = P('#7a9a4a', '#2c3a32'); x.beginPath(); x.ellipse(sx, sy, 6, 3, 0, 0, Math.PI * 2); x.ellipse(sx + 5, sy - 2, 4, 3, 0, 0, Math.PI * 2); x.fill(); }
  // the citadel: a sloped stone glacis, cut-stone walls with battlements, and two square towers
  sheet(x, t => {
    const L = BX - 16, R = BX + COLS * CELL + 16, T = BY - 12, Bm = BY + ROWS * CELL + 14;
    t.fillStyle = P('#cbb08a', '#4a4058'); t.beginPath(); t.moveTo(L - 22, Bm + 22); t.lineTo(L, T + 40); t.lineTo(R, T + 40); t.lineTo(R + 22, Bm + 22); t.closePath(); t.fill(); // glacis
    t.strokeStyle = P('#b69a74', '#3c3448'); t.lineWidth = 1; for (let yy = T + 60; yy < Bm + 20; yy += 18) { t.beginPath(); t.moveTo(L - 22 * ((yy - T - 40) / (Bm + 22 - T - 40)), yy); t.lineTo(R + 22 * ((yy - T - 40) / (Bm + 22 - T - 40)), yy); t.stroke(); }
    t.fillStyle = P('#e3cfa8', '#5c5270'); t.fillRect(L, T, R - L, Bm - T); // wall
    t.strokeStyle = P('#c6ad86', '#463e58'); t.lineWidth = 1; // ashlar courses
    for (let yy = T + 12, k = 0; yy < Bm; yy += 12, k++) { t.beginPath(); t.moveTo(L, yy); t.lineTo(R, yy); t.stroke(); for (let xx = L + (k % 2 ? 12 : 0); xx < R; xx += 24) { t.beginPath(); t.moveTo(xx, yy - 12); t.lineTo(xx, yy); t.stroke(); } }
    t.fillStyle = P('#e3cfa8', '#5c5270'); for (let xx = L; xx < R - 4; xx += 18) t.fillRect(xx, T - 12, 11, 12); // battlements
    for (const tx of [L - 14, R - 22]) { // towers
      t.fillStyle = P('#d9c39b', '#54496a'); t.fillRect(tx, T - 30, 36, 74);
      for (let xx = tx; xx < tx + 36; xx += 12) t.fillRect(xx, T - 40, 8, 10);
      t.fillStyle = P('#5c4a3a', '#1b1824'); t.fillRect(tx + 15, T - 12, 6, 14); // arrow slit
    }
  }, 12, 6);
  // the courtyard inside the walls: a hole cut in the paper, paved with paper flagstones, in shadow under the walls
  x.fillStyle = P('#4e4238', '#17141f'); x.fillRect(BX, BY, COLS * CELL, ROWS * CELL);
  for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
    const v = r(); x.fillStyle = P(v < 0.33 ? '#6a5a4a' : v < 0.66 ? '#64554a' : '#705f4c', v < 0.5 ? '#221e2c' : '#1f1b28');
    rr(x, BX + i * CELL + 1, BY + j * CELL + 1, CELL - 2, CELL - 2, 2); x.fill();
  }
  const inner = x.createLinearGradient(0, BY, 0, BY + 46); inner.addColorStop(0, 'rgba(20,10,0,.5)'); inner.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = inner; x.fillRect(BX, BY, COLS * CELL, 46);
  const side = x.createLinearGradient(BX, 0, BX + 18, 0); side.addColorStop(0, 'rgba(20,10,0,.35)'); side.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = side; x.fillRect(BX, BY, 18, ROWS * CELL);
  // side cards
  for (const [y, h] of CARDS) { x.save(); shadow(x, 10, 3, 5); x.fillStyle = P('#fffaf0', '#2b2740'); rr(x, PX, y, PW, h, 6); x.fill(); x.restore(); }
  return c;
}
const CARDS: [number, number][] = [[164, 128], [304, 152], [470, 166]];

function makeGrain() {
  const g = makeCanvas(W, H), x = g.getContext('2d')!, r = rng(42);
  for (let i = 0; i < 9000; i++) { x.fillStyle = `rgba(90,70,50,${r() * 0.07})`; x.fillRect(r() * W, r() * H, 1 + r(), 1 + r()); }
  for (let i = 0; i < 160; i++) { x.strokeStyle = `rgba(120,100,80,${0.03 + r() * 0.04})`; x.lineWidth = 0.6; x.beginPath(); const sx = r() * W, sy = r() * H; x.moveTo(sx, sy); x.lineTo(sx + (r() - 0.5) * 24, sy + (r() - 0.5) * 24); x.stroke(); }
  return g;
}

/* ---------- the militants (generic: no flags, banners or slogans) ---------- */
type Fighter = { fx: number; yj: number; kind: 'rifle' | 'rpg' | 'truck'; v: number; phase: number };
function makeMilitants(wave: number, seed: number): Fighter[] {
  const r = rng(seed), n = Math.min(34, 12 + wave * 3), out: Fighter[] = [];
  const trucks = Math.min(3, 1 + Math.floor(wave / 2));
  for (let i = 0; i < n; i++) out.push({ fx: r(), yj: r(), kind: r() < 0.3 ? 'rpg' : 'rifle', v: r() < 0.65 ? 0 : 1, phase: Math.floor(r() * 4) });
  for (let i = 0; i < trucks; i++) out.push({ fx: 0.12 + (i + r() * 0.6) / trucks * 0.76, yj: r() * 0.3, kind: 'truck', v: 0, phase: 0 });
  return out.sort((a, b) => a.yj - b.yj);
}
/** Where a fighter stands when the militants are `d` of the way out (1 = horizon, 0 = at the citadel). */
function placeFighter(f: Fighter, d: number) {
  const near = 1 - d, y = 104 + Math.pow(near, 1.15) * 44 + f.yj * (3 + near * 9), sc = 0.28 + near * 1.05; // feet on the dunes
  return { x: 240 + (f.fx - 0.5) * (170 + 290 * near), y, sc };
}
/* Militants are drawn once into small paper sprites (4 walking frames, day and night), then scaled. */
const SPR = 3; // sprite pixels per unit
type MilSprites = { foot: Record<string, HTMLCanvasElement[][]>; truck: HTMLCanvasElement[] };
function buildMilitants(): MilSprites {
  const paper = (w: number, h: number, draw: (x: CanvasRenderingContext2D) => void) => {
    const t = makeCanvas(w, h), tx = t.getContext('2d')!; draw(tx);
    const c = makeCanvas(w + 12, h + 12), x = c.getContext('2d')!; shadow(x, 5, 3, 5, 'rgba(30,20,10,.4)'); x.drawImage(t, 2, 2); return c;
  };
  const man = (kind: 'rifle' | 'rpg', v: number, frame: number, night: number) => paper(36 * SPR, 46 * SPR, x => {
    const N = (a: string, b: string) => mix(a, b, night * 0.55);
    const black = N('#1d1b1b', '#0c0b0d'), cloth = v ? N('#4b4a34', '#23231a') : black, rig = N('#4a4a32', '#222218'), pouch = N('#5c5c40', '#2c2c20');
    const skin = N('#b98a62', '#5e4636'), wood = N('#7a4f2a', '#3a2614'), metal = N('#2c2c2e', '#131314'), tube = N('#55603a', '#262c1a'), head = N('#4c5a32', '#22281a');
    x.scale(SPR, SPR); x.translate(18, 44);
    const step = [0, 1, 0, -1][frame], lift = (s: number) => Math.max(0, s) * 2.2;
    // legs and boots (walking toward the citadel)
    x.fillStyle = cloth; x.fillRect(-5.2, -17, 4.6, 16 - lift(step)); x.fillRect(0.6, -17, 4.6, 16 - lift(-step));
    x.fillStyle = black; x.fillRect(-6, -2.2 - lift(step), 5.6, 2.6); x.fillRect(0.4, -2.2 - lift(-step), 5.6, 2.6);
    // body, sleeves
    x.fillStyle = cloth; x.beginPath(); x.roundRect(-6.5, -31, 13, 15, 2.5); x.fill();
    x.fillRect(-9.5, -30, 3.6, 11); x.fillRect(5.9, -30, 3.6, 11);
    // chest rig with magazine pouches
    x.fillStyle = rig; x.fillRect(-5.5, -28.5, 11, 9.5); x.fillStyle = pouch; for (const px of [-4.8, -1.5, 1.8]) x.fillRect(px, -25, 2.8, 4.6);
    x.fillStyle = black; x.fillRect(-6.5, -18.4, 13, 1.6); // belt
    // head wrap covering the face, with an eye slit and a loose tail
    x.fillStyle = black; x.beginPath(); x.arc(0, -35.5, 5, 0, Math.PI * 2); x.fill();
    x.beginPath(); x.moveTo(3.5, -38); x.quadraticCurveTo(9, -37 + step, 10.5, -33.5 + step); x.lineTo(7.5, -34); x.lineTo(3.5, -35); x.fill();
    x.fillStyle = skin; x.fillRect(-3.4, -37.2, 6.8, 2.2);
    x.fillStyle = black; x.fillRect(-2.2, -36.6, 1.3, 1.2); x.fillRect(0.9, -36.6, 1.3, 1.2);
    if (kind === 'rifle') { // assault rifle held across the chest
      x.save(); x.translate(0, -23); x.rotate(-0.55);
      x.fillStyle = wood; x.fillRect(-11, -1.4, 5, 2.8); x.fillStyle = metal; x.fillRect(-6, -1.6, 13, 3.2); x.fillRect(7, -0.7, 6, 1.4);
      x.fillStyle = wood; x.fillRect(2.5, -1.8, 4, 1.4);
      x.fillStyle = metal; x.beginPath(); x.moveTo(-1.5, 1.4); x.quadraticCurveTo(0, 5.5, 2.4, 6.2); x.lineTo(3.6, 5); x.quadraticCurveTo(1.8, 4.2, 1.3, 1.4); x.fill(); // curved magazine
      x.restore();
      x.fillStyle = skin; x.beginPath(); x.arc(-7.6, -19, 1.7, 0, Math.PI * 2); x.arc(4.5, -26, 1.7, 0, Math.PI * 2); x.fill();
    } else { // RPG launcher on the right shoulder
      x.save(); x.translate(5, -31); x.rotate(-0.42);
      x.fillStyle = tube; x.fillRect(-9, -1.8, 20, 3.6); x.fillStyle = metal; x.beginPath(); x.moveTo(-9, -2.4); x.lineTo(-12, -3.4); x.lineTo(-12, 3.4); x.lineTo(-9, 2.4); x.fill();
      x.fillStyle = head; x.beginPath(); x.moveTo(11, -2.6); x.lineTo(15, -2.6); x.lineTo(19.5, 0); x.lineTo(15, 2.6); x.lineTo(11, 2.6); x.fill(); // warhead
      x.fillStyle = metal; x.fillRect(1, 1.8, 1.6, 3.4);
      x.restore();
      x.fillStyle = skin; x.beginPath(); x.arc(8, -27.5, 1.7, 0, Math.PI * 2); x.fill();
    }
  });
  const truck = (bounce: number, night: number) => paper(76 * SPR, 42 * SPR, x => {
    const N = (a: string, b: string) => mix(a, b, night * 0.55);
    const body = N('#e4dccb', '#7d786e'), dark = N('#2a2a2c', '#121214'), glass = N('#8fb8cc', '#2f3f56'), black = N('#1d1b1b', '#0c0b0d'), skin = N('#b98a62', '#5e4636'), rust = N('#b0794a', '#5c3e26');
    x.scale(SPR, SPR); x.translate(38, 38 - bounce);
    x.fillStyle = body; x.beginPath(); x.roundRect(-34, -16, 46, 10, 2); x.fill();               // bed and body
    x.beginPath(); x.moveTo(12, -6); x.lineTo(12, -24); x.lineTo(24, -24); x.lineTo(32, -15); x.lineTo(34, -6); x.closePath(); x.fill(); // cab
    x.fillStyle = glass; x.beginPath(); x.moveTo(15, -21.5); x.lineTo(23, -21.5); x.lineTo(29, -15); x.lineTo(15, -15); x.fill();
    x.fillStyle = rust; x.fillRect(-34, -9, 68, 2);
    x.fillStyle = dark; for (const wx of [-22, 22]) { x.beginPath(); x.arc(wx, -4 + bounce, 6.2, 0, Math.PI * 2); x.fill(); }
    x.fillStyle = N('#8c8c8c', '#3a3a3a'); for (const wx of [-22, 22]) { x.beginPath(); x.arc(wx, -4 + bounce, 2.4, 0, Math.PI * 2); x.fill(); }
    // mounted heavy gun with a gunner in the back
    x.fillStyle = dark; x.fillRect(-12, -27, 2, 12); x.fillRect(-21, -29.5, 26, 3); x.fillRect(5, -29, 9, 1.8); x.fillRect(-15, -32, 6, 3);
    x.fillStyle = black; x.beginPath(); x.roundRect(-27, -30, 9, 15, 2); x.fill();
    x.beginPath(); x.arc(-22.5, -34, 4.4, 0, Math.PI * 2); x.fill(); x.fillStyle = skin; x.fillRect(-21.6, -35.6, 4, 1.8);
  });
  const foot: Record<string, HTMLCanvasElement[][]> = {};
  for (const kind of ['rifle', 'rpg'] as const) for (const v of [0, 1]) foot[`${kind}${v}`] = [0, 1].map(n => [0, 1, 2, 3].map(fr => man(kind, v, fr, n)));
  return { foot, truck: [0, 1, 2, 3].map(i => truck(i % 2 ? 0.8 : 0, Math.floor(i / 2))) };
}
function drawFighter(ctx: CanvasRenderingContext2D, S: MilSprites, f: Fighter, x: number, y: number, sc: number, t: number, night: number, alpha: number) {
  const k = sc / SPR, ni = night > 0.5 ? 1 : 0;
  ctx.globalAlpha = alpha;
  if (f.kind === 'truck') { const ts = sc * 1.35, tk = ts / SPR, img = S.truck[ni * 2 + (Math.floor(t * 0.25) % 2)]; ctx.drawImage(img, x - 40 * ts, y - 40 * ts, img.width * tk, img.height * tk); }
  else { const img = S.foot[`${f.kind}${f.v}`][ni][(Math.floor(t * 0.16) + f.phase) % 4]; ctx.drawImage(img, x - 20 * sc, y - 46 * sc, img.width * k, img.height * k); }
  ctx.globalAlpha = 1;
}
/** Where a militant's rocket starts: an RPG carrier or a truck gunner. */
function launchPoint(list: Fighter[], d: number) {
  const shooters = list.filter(f => f.kind !== 'rifle'); const f = shooters[Math.floor(Math.random() * shooters.length)] ?? list[0];
  if (!f) return { x: 240, y: 90 };
  const p = placeFighter(f, d); return f.kind === 'truck' ? { x: p.x + 10 * p.sc * 1.35, y: p.y - 28 * p.sc * 1.35 } : { x: p.x + 20 * p.sc, y: p.y - 40 * p.sc };
}

/* ---------- effects ---------- */
type Rocket = { sx: number; sy: number; tx: number; ty: number; t: number; dur: number; row: number; hit: boolean; attack?: boolean; col?: number; big?: boolean };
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
export function HoldAleppo({ initialBest, shareUrl }: { initialBest: Best; shareUrl: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [mode, setMode] = useState<Mode>('menu');
  const [level, setLevel] = useState<Level>('standard');
  const [result, setResult] = useState({ score: 0, waves: 0, lines: 0, why: '' });
  const [best, setBest] = useState<Best>(initialBest);
  const bestRef = useRef(best); bestRef.current = best;
  const [newBest, setNewBest] = useState(false);
  const [muted, setMuted] = useState(true);
  const mutedRef = useRef(true);
  const [copied, setCopied] = useState(false);
  const sound = useRef<ReturnType<typeof makeSound> | null>(null);
  const art = useRef<{ scene: HTMLCanvasElement[]; blocks: HTMLCanvasElement[][]; grain: HTMLCanvasElement; mil: MilSprites } | null>(null);
  const reduced = useRef(false);
  const g = useRef({
    mode: 'menu' as Mode, level: 'standard' as Level, board: [] as number[][], cur: null as Piece | null, queue: [] as Next[], bag: [] as Key[],
    drop: 0, lockT: 0, resets: 0, soft: false,
    wave: 1, waveT: 0, waveTotal: 1, score: 0, wavePts: 0, lines: 0, held: 0, attack: -1, attackLeft: 0, attackNext: 0,
    clearing: null as null | { rows: number[]; rocket: boolean[]; t: number; dur: number },
    rockets: [] as Rocket[], bursts: [] as Burst[], bits: [] as Bit[], shake: 0, flash: 0,
    mil: [] as Fighter[], milSeed: 1, repel: -1, banner: { text: '', t: 0 }, t: 0, night: 0, overAt: 0,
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
  const target = () => lv().target + lv().step * (g.current.wave - 1);
  const endless = () => g.current.level === 'endless';
  const gravityMs = () => Math.max(70, lv().gravity * Math.pow(endless() ? 0.87 : 0.85, endless() ? endlessLevel(g.current.lines) - 1 : g.current.wave - 1));
  const topOut = () => endless() ? `The wall reached the top after ${g.current.lines} line${g.current.lines === 1 ? '' : 's'}.` : `The wall reached the top in wave ${g.current.wave}.`;

  const finish = useCallback((why: string) => {
    const s = g.current; if (s.mode === 'over') return;
    s.mode = 'over'; s.overAt = performance.now(); setMode('over');
    setResult({ score: s.score, waves: s.held, lines: s.lines, why });
    const prev = bestRef.current[s.level] ?? 0;
    if (s.score > prev) { setBest(b => ({ ...b, [s.level]: s.score })); setNewBest(true); } else setNewBest(false);
    fetch('/api/games/score', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ game: 'hold-aleppo', level: s.level, score: s.score }) })
      .then(r => r.json()).then(j => { if (j.best != null) setBest(b => ({ ...b, [s.level]: Math.max(j.best, b[s.level] ?? 0) })); }).catch(() => {});
  }, []);

  const spawn = useCallback(() => {
    const s = g.current; const n = s.queue.shift()!; s.queue.push(nextPiece());
    const sz = SHAPES[n.k].n; const p: Piece = { k: n.k, r: 0, x: Math.floor((COLS - sz) / 2), y: n.k === 'I' ? 0 : 1, c: n.c };
    s.cur = p; s.drop = 0; s.lockT = 0; s.resets = 0;
    if (!fits(p)) { s.cur = null; s.shake = reduced.current ? 0 : 12; play('fall'); finish(topOut()); }
  }, [finish]);

  const lockPiece = useCallback(() => {
    const s = g.current, p = s.cur!; let above = true;
    for (const [cx, cy] of cellsOf(p.k, p.r)) { const y = p.y + cy; if (y >= HIDDEN) above = false; s.board[y][p.x + cx] = p.c + 1; }
    s.cur = null; play('lock');
    if (above) { s.shake = reduced.current ? 0 : 12; finish(topOut()); return; }
    const full: number[] = [];
    for (let y = 0; y < ROWS + HIDDEN; y++) if (s.board[y].every(Boolean)) full.push(y);
    if (!full.length) { spawn(); return; }
    const same = full.map(y => s.board[y].every(v => v === s.board[y][0]));
    if (endless()) { // no militants: the rows flash and break apart
      s.clearing = { rows: full, rocket: same, t: 0, dur: 460 };
      play(same.some(Boolean) ? 'held' : 'whoosh');
      return;
    }
    s.clearing = { rows: full, rocket: same, t: 0, dur: 620 + 150 * (full.length - 1) + 450 };
    const d = Math.max(0, s.waveT / s.waveTotal);
    full.forEach((y, i) => {
      const at = launchPoint(s.mil, d);
      s.rockets.push({ sx: at.x, sy: at.y, tx: BX + COLS * CELL / 2 + (i - (full.length - 1) / 2) * 36, ty: BY + (y - HIDDEN) * CELL + CELL / 2, t: -i * 150, dur: 620, row: y, hit: false, big: same[i] });
      setTimeout(() => play('whoosh'), i * 150);
    });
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
  const hardDrop = () => { const s = g.current; if (!s.cur) return; let n = 0; while (tryMove(0, 1)) n++; lockPiece(); };


  const start = useCallback((l: Level) => {
    const s = g.current;
    Object.assign(s, { level: l, board: Array.from({ length: ROWS + HIDDEN }, () => Array(COLS).fill(0)), cur: null, bag: [],
      wave: 1, waveTotal: waveSeconds(1) * 1000, waveT: waveSeconds(1) * 1000, score: 0, lines: 0, held: 0, clearing: null, rockets: [], bursts: [], bits: [],
      shake: 0, flash: 0, milSeed: Math.floor(Math.random() * 1e9), repel: -1, attack: -1, attackLeft: 0, wavePts: 0, keys: {} });
    s.queue = [nextPiece(), nextPiece(), nextPiece()];
    s.mil = l === 'endless' ? [] : makeMilitants(1, s.milSeed);
    s.banner = l === 'endless' ? { text: 'Endless: score as much as you can', t: 2400 } : { text: `Wave 1: score ${LEVELS[l].target} before they arrive`, t: 2800 };
    setLevel(l); s.mode = 'play'; setMode('play'); spawn(); canvas.current?.focus({ preventScroll: true });
    if (matchMedia('(pointer: coarse)').matches) canvas.current?.closest('.ss')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [spawn]);
  const go = useCallback(() => { const s = g.current; if (s.mode !== 'ready') return; s.mode = 'play'; setMode('play'); spawn(); canvas.current?.focus(); }, [spawn]);
  const pause = useCallback((on: boolean) => { const s = g.current; if (on && s.mode === 'play') { s.mode = 'paused'; setMode('paused'); } else if (!on && s.mode === 'paused') { s.mode = 'play'; setMode('play'); canvas.current?.focus(); } }, []);

  /* ---------- main loop ---------- */
  useEffect(() => {
    const cv = canvas.current!; const ctx = cv.getContext('2d')!;
    const dpr = Math.min(2, window.devicePixelRatio || 1); cv.width = W * dpr; cv.height = H * dpr;
    art.current ??= { scene: [buildScene(false), buildScene(true)], blocks: buildBlocks(), grain: makeGrain(), mil: buildMilitants() };
    let raf = 0, last = performance.now();
    const loop = (now: number) => {
      const ms = Math.max(0, Math.min(50, now - last)); last = now;
      const s = g.current, A = art.current!, f = ms / 16.667; s.t += f;
      s.night += ((document.documentElement.dataset.theme === 'dark' ? 1 : 0) - s.night) * Math.min(1, 0.04 * f);
      const active = s.mode === 'play';

      /* --- game rules --- */
      if (s.mode === 'play') {
        // held keys repeat (auto-shift)
        for (const [k, dx] of [['ArrowLeft', -1], ['ArrowRight', 1]] as [string, number][]) {
          if (s.keys[k] == null) continue; s.keys[k] += ms;
          while (s.keys[k] > 170) { s.keys[k] -= 50; if (tryMove(dx, 0)) play('move'); }
        }
        if (s.repel < 0 && !endless()) s.waveT -= ms;
        if (!s.clearing && s.cur) {
          s.drop += ms;
          const interval = s.soft ? Math.min(45, gravityMs()) : gravityMs();
          while (s.drop >= interval && s.cur) { s.drop -= interval; if (!tryMove(0, 1)) break; }
          if (s.cur && !fits({ ...s.cur, y: s.cur.y + 1 })) { s.lockT += ms; if (s.lockT > 480) lockPiece(); } else s.lockT = 0;
        }
        // the militants arrive: they fire at the top of the wall, then fall back
        if (!endless() && s.waveT <= 0 && s.attack < 0 && s.repel < 0 && !s.clearing) { // missed the target: the militants storm the citadel
          s.attack = 0; s.cur = null; s.attackNext = 250; play('fall');
          s.attackLeft = Math.min(14, 3 + s.board.filter(row => row.some(Boolean)).length);
          s.banner = { text: 'The militants are storming the citadel!', t: 3000 };
        }
      }
      if (s.attack >= 0 && s.mode === 'play') {
        s.attack += ms; s.attackNext -= ms;
        if (s.attackLeft > 0 && s.attackNext <= 0) {
          s.attackLeft--; s.attackNext = 170 + Math.random() * 120;
          const rows: number[] = []; for (let y = 0; y < ROWS + HIDDEN; y++) if (s.board[y].some(Boolean)) rows.push(y);
          const y = rows.length ? rows[Math.floor(Math.random() * rows.length)] : ROWS + HIDDEN - 1 - Math.floor(Math.random() * 4);
          const at = launchPoint(s.mil, 0);
          s.rockets.push({ sx: at.x, sy: at.y, tx: BX + 20 + Math.random() * (COLS * CELL - 40), ty: BY + (y - HIDDEN) * CELL + CELL / 2, t: 0, dur: 400, row: y, hit: false, attack: true });
          play('whoosh');
        }
        if (s.attackLeft <= 0 && !s.rockets.some(r => r.attack) && s.attack > 1200)
          finish(`The militants overran the citadel in wave ${s.wave}. You had ${s.wavePts.toLocaleString()} of the ${target().toLocaleString()} points needed.`);
      }
      if (s.repel >= 0 && s.mode === 'play') {
        s.repel += ms;
        if (s.repel > 1800) {
          s.repel = -1; s.wave++; s.wavePts = 0; s.waveTotal = waveSeconds(s.wave) * 1000; s.waveT = s.waveTotal; s.milSeed++; s.mil = makeMilitants(s.wave, s.milSeed);
          s.banner = { text: `Wave ${s.wave}: score ${target().toLocaleString()}, they’re faster`, t: 2400 };
        }
      }
      // line clears and rockets
      if (s.clearing && active) {
        const c = s.clearing; c.t += ms;
        if (c.t >= c.dur) {
          const n = c.rows.length, rockets = c.rocket.filter(Boolean).length; // rockets = rows in one colour
          if (endless()) for (const y of c.rows) { // paper pieces fly off the cleared rows
            const ty = BY + (y - HIDDEN) * CELL + CELL / 2;
            s.board[y].forEach((v, x) => { if (v) for (let i = 0; i < 3; i++) s.bits.push({ x: BX + x * CELL + CELL / 2, y: ty, vx: (Math.random() - .5) * 7, vy: -2 - Math.random() * 5, life: 0, max: 45 + Math.random() * 25, size: 6 + Math.random() * 5, color: COLORS[v - 1] }); });
            s.shake = reduced.current ? 0 : c.rocket[c.rows.indexOf(y)] ? 10 : 4;
          }
          const lvBefore = endlessLevel(s.lines);
          s.board = s.board.filter((_, y) => !c.rows.includes(y)); while (s.board.length < ROWS + HIDDEN) s.board.unshift(Array(COLS).fill(0));
          const pts = [0, 100, 300, 500, 800][n] + rockets * 500;
          s.lines += n; s.score += pts; if (s.attack < 0 && s.repel < 0) s.wavePts += pts;
          s.banner = { text: rockets ? `Same-colour row! +${pts.toLocaleString()}` : `+${pts.toLocaleString()}`, t: 1300 };
          if (endless() && endlessLevel(s.lines) > lvBefore) s.banner = { text: `Level ${endlessLevel(s.lines)}: faster! +${pts.toLocaleString()}`, t: 1800 };
          if (!endless() && s.attack < 0 && s.repel < 0 && s.wavePts >= target()) { // target reached: they fall back
            s.repel = 0; s.held++; play('held'); s.banner = { text: `Wave ${s.wave} cleared! They’re falling back`, t: 2000 };
          }
          s.clearing = null; if (s.mode === 'play' && s.attack < 0) spawn();
        }
      }
      if (active || s.mode === 'over') {
        for (const r of s.rockets) {
          r.t += ms;
          if (r.t > 0 && r.t < r.dur && Math.random() < 0.5) { const k = r.t / r.dur, p = rocketPos(r, k); s.bits.push({ x: p.x, y: p.y, vx: 0, vy: -0.2, life: 0, max: 40, size: 5 + Math.random() * 3, color: '', smoke: true }); }
          if (!r.hit && r.t >= r.dur) {
            r.hit = true; play('boom'); s.shake = reduced.current ? 0 : r.big ? 14 : 8; s.flash = r.big ? 0.4 : 0.22;
            s.bursts.push({ x: r.tx, y: r.ty, t: 0, max: r.big ? 46 : 34, size: r.big ? 1.9 : r.attack ? 1 : 1.15 });
            if (r.big) for (let i = 0; i < 3; i++) s.bursts.push({ x: BX + 30 + i * 110, y: r.ty + (Math.random() - .5) * 10, t: -4 - i * 3, max: 38, size: 0.9 });
            const row = s.board[r.row] ?? [];
            const hitCols = row.map((_, x) => x);
            hitCols.forEach(x => { const v = row[x]; if (!v) return; for (let i = 0; i < (r.attack ? 5 : 3); i++) s.bits.push({ x: BX + x * CELL + CELL / 2, y: r.ty, vx: (Math.random() - .5) * 7, vy: -2 - Math.random() * 5, life: 0, max: 50 + Math.random() * 30, size: 6 + Math.random() * 6, color: COLORS[v - 1] }); });
            if (r.attack && s.board[r.row]) s.board[r.row] = s.board[r.row].map(() => 0); // the assault destroys the row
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
      // the militants, with a paper dust cloud
      const d = s.mode === 'menu' ? 1 : s.attack >= 0 ? 0 : s.repel >= 0 ? Math.min(1, s.repel / 1800) * 0.7 : Math.max(0, s.waveT / s.waveTotal);
      const fade = s.repel >= 0 ? Math.max(0, 1 - s.repel / 1500) : 1;
      if (s.mil.length && fade > 0) {
        // dust kicked up behind and around their feet: low, soft, drifting sand
        const near = 1 - d, footY = 104 + Math.pow(near, 1.15) * 44, spread = 170 + 290 * near;
        for (let i = 0; i < 26; i++) {
          const ph = (s.t * 0.004 + i * 0.37) % 1, fx = ((i * 0.61803) % 1 - 0.5) * spread * 1.1 + 240 + Math.sin(i * 2.3) * 8;
          const rx = (10 + (i % 5) * 4) * (0.5 + near) * (0.6 + ph), ry = rx * 0.32;
          ctx.globalAlpha = fade * (1 - ph) * (n > 0.5 ? 0.28 : 0.42); ctx.fillStyle = mix(i % 2 ? '#e9cf9e' : '#d9b980', '#5d4e6c', n);
          ctx.beginPath(); ctx.ellipse(fx - ph * 14 * (0.5 + near), footY - 2 - ph * (6 + near * 14), rx, ry, 0, 0, Math.PI * 2); ctx.fill();
        }
        ctx.globalAlpha = 1;
        const marching = s.mode === 'play' || s.mode === 'ready';
        for (const fi of s.mil) { const p = placeFighter(fi, d); drawFighter(ctx, A.mil, fi, p.x, p.y, p.sc, marching ? s.t : 0, n, fade); }
      }
      // locked blocks
      ctx.save(); ctx.beginPath(); ctx.rect(BX - 6, BY - 4, COLS * CELL + 12, ROWS * CELL + 10); ctx.clip();
      const sprites = A.blocks[n > 0.5 ? 1 : 0];
      const clr = s.clearing;
      for (let y = HIDDEN; y < ROWS + HIDDEN; y++) {
        const idx = clr ? clr.rows.indexOf(y) : -1;
        if (idx >= 0 && s.level !== 'endless') {
          const rk = s.rockets.find(r => r.row === y && !r.attack);
          if (!rk || rk.hit) continue; // blown away
        }
        for (let x = 0; x < COLS; x++) { const v = s.board[y]?.[x]; if (v) ctx.drawImage(sprites[v - 1], BX + x * CELL - 4, BY + (y - HIDDEN) * CELL - 3); }
        if (idx >= 0 && s.level === 'endless' && clr) { ctx.globalAlpha = 0.25 + 0.6 * Math.abs(Math.sin(clr.t / 70)); ctx.fillStyle = clr.rocket[idx] ? '#ffe27a' : '#fffaf0'; ctx.fillRect(BX, BY + (y - HIDDEN) * CELL, COLS * CELL, CELL); }
        else if (idx >= 0) { ctx.globalAlpha = 0.3 + 0.3 * Math.sin(s.t * 0.9); ctx.fillStyle = '#ff3b2f'; ctx.fillRect(BX, BY + (y - HIDDEN) * CELL, COLS * CELL, CELL); } // target warning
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
      const [c1, c2, c4] = CARDS;
      if (s.level === 'endless') {
        const lvl = endlessLevel(s.lines), into = s.lines % 10;
        title('ENDLESS', c1[0]);
        ctx.fillStyle = ink; ctx.font = '900 30px Merriweather, Georgia, serif'; ctx.fillText(`Level ${lvl}`, PX + 12, c1[0] + 56);
        ctx.fillStyle = mix('#ece2cf', '#3e3858', n); rr(ctx, PX + 12, c1[0] + 66, PW - 24, 8, 4); ctx.fill();
        ctx.fillStyle = '#0e6462'; rr(ctx, PX + 12, c1[0] + 66, Math.max(8, (PW - 24) * into / 10), 8, 4); ctx.fill();
        ctx.fillStyle = mute; ctx.font = '700 10.5px Merriweather, Georgia, serif'; ctx.fillText('Lines to next level', PX + 12, c1[0] + 96);
        ctx.fillStyle = ink; ctx.font = '900 15px Merriweather, Georgia, serif'; ctx.fillText(`${10 - into}`, PX + 12, c1[0] + 115);
      } else {
      title(`WAVE ${s.wave} · MILITANTS`, c1[0]);
      const secs = Math.max(0, Math.ceil(s.waveT / 1000)), urgent = secs <= 15 && s.mode === 'play' && s.attack < 0 && s.repel < 0;
      ctx.fillStyle = urgent ? '#d8342a' : ink; ctx.font = '900 30px Merriweather, Georgia, serif';
      ctx.fillText(s.attack >= 0 ? 'Overrun!' : s.repel >= 0 ? 'Cleared' : `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`, PX + 12, c1[0] + 56);
      ctx.fillStyle = mix('#ece2cf', '#3e3858', n); rr(ctx, PX + 12, c1[0] + 66, PW - 24, 8, 4); ctx.fill();
      ctx.fillStyle = urgent || s.attack >= 0 ? '#d8342a' : '#c97b2a'; rr(ctx, PX + 12, c1[0] + 66, Math.max(8, (PW - 24) * (1 - d)), 8, 4); ctx.fill();
      ctx.fillStyle = mute; ctx.font = '700 10.5px Merriweather, Georgia, serif'; ctx.fillText('Points needed', PX + 12, c1[0] + 96);
      const met = s.wavePts >= target() || s.repel >= 0; ctx.fillStyle = met ? '#2f8a3a' : ink; ctx.font = '900 15px Merriweather, Georgia, serif'; ctx.fillText(`${Math.min(s.wavePts, target()).toLocaleString()} / ${target().toLocaleString()}${met ? ' ✓' : ''}`, PX + 12, c1[0] + 115);
      }
      const mini = (p: Next, cx: number, cy: number, size: number) => {
        const cs = cellsOf(p.k, 0), xs = cs.map(c => c[0]), ys = cs.map(c => c[1]);
        const w = (Math.max(...xs) - Math.min(...xs) + 1) * size, h = (Math.max(...ys) - Math.min(...ys) + 1) * size;
        for (const [x, y] of cs) ctx.drawImage(sprites[p.c], cx - w / 2 + (x - Math.min(...xs)) * size - 4 * size / CELL, cy - h / 2 + (y - Math.min(...ys)) * size - 3 * size / CELL, (CELL + 10) * size / CELL, (CELL + 10) * size / CELL);
      };
      title('NEXT', c2[0]);
      s.queue.forEach((p, i) => mini(p, PX + PW / 2, c2[0] + 50 + i * 38, i === 0 ? 20 : 15));
      title('SCORE', c4[0]);
      ctx.fillStyle = ink; ctx.font = '900 26px Merriweather, Georgia, serif'; ctx.fillText(s.score.toLocaleString(), PX + 12, c4[0] + 52);
      ctx.font = '700 11.5px Merriweather, Georgia, serif'; ctx.fillStyle = mute;
      ctx.fillText(`Lines ${s.lines}`, PX + 12, c4[0] + 80); if (s.level !== 'endless') ctx.fillText(`Waves cleared ${s.held}`, PX + 12, c4[0] + 100);
      ctx.fillText(`Best ${(bestRef.current[s.level] ?? 0).toLocaleString()}`, PX + 12, c4[0] + 120);
      ctx.fillText(L.tag, PX + 12, c4[0] + 146);
      // rockets, bursts, debris
      for (const p of s.bits) if (p.smoke) { ctx.globalAlpha = (1 - p.life / p.max) * 0.7; ctx.fillStyle = mix('#8a807a', '#3a3236', n); ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill(); }
      ctx.globalAlpha = 1;
      for (const r of s.rockets) if (r.t > 0 && !r.hit) { const k = Math.min(1, r.t / r.dur), p = rocketPos(r, k); drawRocket(ctx, p.x, p.y, Math.atan2(p.dy, p.dx), s.t); }
      for (const b of s.bursts) drawBurst(ctx, b);
      for (const p of s.bits) if (!p.smoke) { ctx.globalAlpha = 1 - p.life / p.max; ctx.fillStyle = p.color; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.life * 0.2); ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.7); ctx.restore(); }
      ctx.globalAlpha = 1;
      // banner (paper ribbon over the board)
      if (s.banner.t > 0 && (s.mode === 'play' || s.mode === 'ready')) {
        const a = Math.min(1, s.banner.t / 300); ctx.globalAlpha = a; ctx.save(); shadow(ctx, 8, 2, 4);
        ctx.font = '900 14px Merriweather, Georgia, serif'; const tw = Math.min(COLS * CELL - 10, ctx.measureText(s.banner.text).width + 28);
        ctx.fillStyle = s.attack >= 0 ? '#c0392b' : '#0e6462'; const bx = BX + COLS * CELL / 2 - tw / 2, by = BY + 40;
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
    while (dy - t.my > CELL) { t.my += CELL; t.moved = true; tryMove(0, 1); }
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
  const shareText = level === 'endless'
    ? `I scored ${result.score.toLocaleString()} in Hold Aleppo Endless with ${result.lines} line${result.lines === 1 ? '' : 's'}. Can you beat it?`
    : `I scored ${result.score.toLocaleString()} in Hold Aleppo and held the citadel through ${result.waves} wave${result.waves === 1 ? '' : 's'}. Can you beat it?`;
  const enc = encodeURIComponent;
  return (
    <div className="ss">
      <div className="ft-stage ss-stage" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp}>
        <canvas ref={canvas} className="ft-canvas" tabIndex={0} aria-label="Hold Aleppo game. Arrow keys move and rotate, Space drops, P pauses." />
        <button className="ft-mute" onClick={() => { const m = !muted; setMuted(m); mutedRef.current = m; try { localStorage.setItem('games-muted', m ? '1' : '0'); } catch {} }} aria-label={muted ? 'Turn sound on' : 'Mute sound'} aria-pressed={!muted}>{muted ? '🔇' : '🔊'}</button>
        {(mode === 'play' || mode === 'paused') && <button className="ft-back ss-pause" onClick={() => pause(mode === 'play')}>{mode === 'play' ? 'Pause' : 'Resume'}</button>}
        {mode === 'menu' && (
          <div className="ft-overlay">
            <h2>Hold Aleppo</h2>
            <p>Hold the citadel: complete rows to drive back the militants (one-colour rows score a big bonus). Pick a mode:</p>
            <div className="ft-cities ss-modes">
              <button className="ft-city ss-siege" onClick={() => start('standard')}><strong>Defend</strong><span>Waves of militants</span><small>Reach each wave’s points target before the timer runs out to drive them back. Your best: {(best.standard ?? 0).toLocaleString()}</small></button>
              <button className="ft-city ss-endless" onClick={() => start('endless')}><strong>Endless</strong><span>No waves, no militants</span><small>Just see how many points you can get. Faster every 10 lines. Your best: {(best.endless ?? 0).toLocaleString()}</small></button>
            </div>
            <p className="ft-keys"><kbd>←</kbd> <kbd>→</kbd> move · <kbd>↑</kbd> rotate · <kbd>↓</kbd> faster · <kbd>Space</kbd> drop</p>
          </div>
        )}
        {mode === 'paused' && <div className="ft-overlay ft-over"><h2>Paused</h2><div className="ft-btns"><button className="btn" onClick={() => pause(false)}>Resume</button><button className="btn ghost" onClick={() => { g.current.mode = 'menu'; setMode('menu'); }}>Quit</button></div></div>}
        {mode === 'over' && (
          <div className="ft-overlay ft-over">
            <h2>{newBest ? 'New personal best!' : level === 'endless' ? 'Game over' : 'The citadel fell'}</h2>
            <p>{result.why}</p>
            <div className="ft-scores"><div><span>Score</span><strong>{result.score.toLocaleString()}</strong></div><div><span>Your best</span><strong>{(best[level] ?? result.score).toLocaleString()}</strong></div>{level === 'endless' ? <div><span>Lines</span><strong>{result.lines}</strong></div> : <div><span>Waves cleared</span><strong>{result.waves}</strong></div>}</div>
            <div className="ft-btns">
              <button className="btn" onClick={() => start(level)}>Play again</button>
              <button className="btn ghost" onClick={() => { g.current.mode = 'menu'; setMode('menu'); }}>Change mode</button>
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
        <button {...press(() => { tryMove(0, 1); }, true)} aria-label="Move down">▼</button>
        <button {...press(hardDrop)} aria-label="Drop">⤓</button>
      </div>
    </div>
  );
}
