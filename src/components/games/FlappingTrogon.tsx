'use client';
import { useCallback, useEffect, useRef, useState } from 'react';

/* ============================================================
   Flapping Trogon. Fly the Trogon over Jerusalem, Cairo, Dubai and Tehran.
   Everything is drawn in code (no image assets except the bird).
   ============================================================ */

type City = 'jerusalem' | 'cairo' | 'dubai' | 'tehran';
type Mode = 'menu' | 'ready' | 'play' | 'paused' | 'over';
const W = 480, H = 720, GROUND = 640, BIRD_X = 150;
const CITIES: Record<City, { name: string; level: string; gap: number; speed: number; spacing: number; ramp: number }> = {
  jerusalem: { name: 'Jerusalem', level: 'Easy', gap: 205, speed: 2.5, spacing: 255, ramp: 0.004 },
  cairo: { name: 'Cairo', level: 'Medium', gap: 194, speed: 2.7, spacing: 248, ramp: 0.005 },
  dubai: { name: 'Dubai', level: 'Medium', gap: 182, speed: 2.9, spacing: 238, ramp: 0.006 },
  tehran: { name: 'Tehran', level: 'Hard', gap: 164, speed: 3.25, spacing: 226, ramp: 0.008 },
};
const GRAVITY = 0.42, FLAP = -7.4, MAX_FALL = 10.5;

type Obstacle = { x: number; gapY: number; w: number; landmark: boolean; damaged: boolean; seed: number; passed: boolean };
type Item = { x: number; y: number; taken: boolean; t: number };
type Particle = { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; color: string; kind: 'spark' | 'smoke' | 'debris' };
type Blast = { x: number; y: number; t: number; max: number; size: number };

/* ---------- tiny helpers ---------- */
function rng(seed: number) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
function mix(c1: string, c2: string, t: number) {
  const p = (c: string) => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
  const a = p(c1), b = p(c2);
  return `rgb(${a.map((v, i) => Math.round(lerp(v, b[i], t))).join(',')})`;
}
function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

/* ---------- paper cut-out palettes (day / night) ---------- */
// Flat paper colors. Every shape is a "sheet" with a soft drop shadow, like a layered paper diorama.
const PAL = {
  jerusalem: { skyTop: ['#9ad6e8', '#1d2550'], skyBot: ['#d4f0f4', '#3d3b6e'], hill: ['#8fbf7a', '#2e4a45'], far: ['#e8c98f', '#5b5478'], farDark: ['#d9b77a', '#4a4466'], accent: ['#3f7fc0', '#2b3c6b'], gold: ['#f2b632', '#c9932a'], tree: ['#4f8a4a', '#20372f'], mid: ['#f7e3b5', '#6e6488'], mid2: ['#e8cf96', '#5a5174'], ground: ['#e9c98a', '#4f4867'], groundEdge: ['#d9b16e', '#3d3756'], cloud: ['#ffffff', '#4a4a7a'] },
  dubai: { skyTop: ['#6cc0ef', '#0d1640'], skyBot: ['#ffd9a0', '#26306a'], hill: ['#f4d7a1', '#3a3552'], far: ['#b9d4e8', '#2a3a6b'], farDark: ['#9cc0dc', '#22305c'], accent: ['#f6f8fb', '#5c6a92'], gold: ['#ffd166', '#e0b04a'], tree: ['#4f9a5a', '#1d3a2c'], mid: ['#7fb8e0', '#2d4378'], mid2: ['#5a9bd0', '#22356a'], ground: ['#4a4e57', '#1f222b'], groundEdge: ['#f4d7a1', '#3a3352'], cloud: ['#ffffff', '#3d4880'] },
  cairo: { skyTop: ['#8ccbe6', '#1a1f48'], skyBot: ['#f6dcae', '#4a3a5c'], hill: ['#e8c07a', '#4d3e52'], far: ['#d9b27a', '#56486a'], farDark: ['#c99d62', '#47395a'], accent: ['#b98a4e', '#3e3150'], gold: ['#e6a93a', '#b88a2e'], tree: ['#5b8a3c', '#22352a'], mid: ['#e3c393', '#6a5878'], mid2: ['#c9a36c', '#584668'], ground: ['#d7b483', '#4a3e52'], groundEdge: ['#b8935f', '#3a3046'], cloud: ['#fff7ea', '#4a4470'] },
  tehran: { skyTop: ['#f0a868', '#22121a'], skyBot: ['#fad6a4', '#55261a'], hill: ['#cdb9a6', '#3e3034'], far: ['#a68e7c', '#3a2a2a'], farDark: ['#8f7a6a', '#2e2122'], accent: ['#f2e9da', '#5e4c4a'], gold: ['#e8a33a', '#b07a2a'], tree: ['#6b7a4a', '#2a2a20'], mid: ['#b8a796', '#4a3a36'], mid2: ['#9c8b7c', '#3a2c2a'], ground: ['#7a6b60', '#2c2321'], groundEdge: ['#5e5048', '#1e1716'], cloud: ['#8a7a74', '#3a2a2c'] },
} as const;
type PalKey = keyof typeof PAL.jerusalem;
const col = (c: City, k: PalKey, night: number) => mix(PAL[c][k][0], PAL[c][k][1], night);
const SHADOW = 'rgba(45,30,15,.38)';
function shadow(ctx: CanvasRenderingContext2D, blur = 10, dx = 3, dy = 6, color = SHADOW) { ctx.shadowColor = color; ctx.shadowBlur = blur; ctx.shadowOffsetX = dx; ctx.shadowOffsetY = dy; }
function noShadow(ctx: CanvasRenderingContext2D) { ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0; }

/* ---------- background layers (pre-rendered, day + night, shadows baked in) ---------- */
type Layers = { far: [HTMLCanvasElement, HTMLCanvasElement]; mid: [HTMLCanvasElement, HTMLCanvasElement] };
function makeCanvas(w: number, h: number) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

/** Draws one paper sheet: content is drawn flat, then pasted with a drop shadow. */
function sheet(target: CanvasRenderingContext2D, w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, blur = 12, dy = 6) {
  const tmp = makeCanvas(w, h), t = tmp.getContext('2d')!; draw(t);
  // pop-out: the layer floats on a wide soft shadow, and a tight shadow marks its cut edge
  target.save(); shadow(target, blur, 3, dy); target.drawImage(tmp, 0, 0); target.restore();
  target.save(); shadow(target, 2, 0.6, 1.5, 'rgba(30,20,10,.4)'); target.drawImage(tmp, 0, 0); target.restore();
}
function paperWindows(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: () => number, night: boolean, dayColor: string, cell = 10) {
  for (let yy = y + 8; yy < y + h - 6; yy += cell + 4) for (let xx = x + 6; xx < x + w - 8; xx += cell) {
    ctx.fillStyle = night ? (r() < 0.5 ? '#ffd77a' : '#2b2a48') : dayColor;
    ctx.fillRect(xx, yy, cell - 4, cell - 2);
  }
}

function buildLayers(city: City): Layers {
  const LW = W * 2;
  const make = (night: boolean): [HTMLCanvasElement, HTMLCanvasElement] => {
    const n = night ? 1 : 0, c = (k: PalKey) => col(city, k, n);
    const far = makeCanvas(LW, H), mid = makeCanvas(LW, H);
    const f = far.getContext('2d')!, m = mid.getContext('2d')!;
    const r = rng(city.length * 977 + (night ? 3 : 1));
    // hills / mountains
    sheet(f, LW, H, x => {
      x.fillStyle = c('hill'); x.beginPath(); x.moveTo(0, GROUND);
      if (city === 'tehran') {
        const ys: number[] = [];
        for (let px = 0; px <= LW; px += 60) { const y = 330 + Math.sin(px * 0.011) * 40 + Math.cos(px * 0.023) * 30; ys.push(y); x.lineTo(px, y); }
        x.lineTo(LW, GROUND); x.fill();
        x.fillStyle = night ? '#cfd0e0' : '#ffffff'; // snow caps
        ys.forEach((y, i) => { if (y < 330) { const px = i * 60; x.beginPath(); x.moveTo(px - 20, y + 16); x.lineTo(px, y); x.lineTo(px + 20, y + 16); x.lineTo(px + 8, y + 12); x.lineTo(px, y + 18); x.lineTo(px - 8, y + 12); x.fill(); } });
      } else {
        for (let px = 0; px <= LW; px += 40) x.lineTo(px, (city === 'dubai' ? 560 : city === 'cairo' ? 525 : 470) + Math.sin(px * 0.008) * 18 + Math.sin(px * 0.03) * 6);
        x.lineTo(LW, GROUND); x.fill();
      }
    }, 14, 5);
    if (city === 'cairo') sheet(f, LW, H, x => { // the Nile, with felucca sails
      x.fillStyle = night ? '#1d2b5a' : '#5fb3c9'; x.fillRect(0, 588, LW, GROUND - 588);
      x.fillStyle = night ? '#29407a' : '#8fd0de'; for (let px = 0; px < LW; px += 64) x.fillRect(px + 12, 600 + (px % 3) * 10, 30, 3);
      for (let k = 0; k < 4; k++) { const bx = 60 + k * 240; x.fillStyle = night ? '#3a2e2a' : '#6b4a2c'; x.fillRect(bx - 16, 596, 34, 5);
        x.fillStyle = night ? '#c9c6d8' : '#fffaf0'; x.beginPath(); x.moveTo(bx, 594); x.lineTo(bx, 548); x.lineTo(bx + 26, 594); x.closePath(); x.fill(); x.fillStyle = night ? '#3a2e2a' : '#6b4a2c'; x.fillRect(bx - 1, 546, 2, 50); }
    }, 6, 2);
    if (city === 'dubai') sheet(f, LW, H, x => { x.fillStyle = night ? '#1a2a5e' : '#5cc0e0'; x.fillRect(0, 575, LW, GROUND - 575); x.fillStyle = night ? '#24387a' : '#8fd6ec'; for (let px = 0; px < LW; px += 70) x.fillRect(px + 10, 590 + (px % 3) * 12, 34, 3); }, 6, 2);
    // far skyline
    sheet(f, LW, H, x => {
      for (let px = 0; px < LW; px += 26 + r() * 30) {
        const bw = 22 + r() * 34, bh = (city === 'dubai' ? 90 : 50) + r() * (city === 'dubai' ? 170 : 90);
        x.fillStyle = r() < 0.5 ? c('far') : c('farDark'); x.fillRect(px, GROUND - 40 - bh, bw, bh + 40);
        if (night) paperWindows(x, px, GROUND - 40 - bh, bw, bh, r, true, '', 9);
      }
    }, 10, 4);
    // landmarks (twice, for seamless tiling)
    sheet(f, LW, H, x => {
      for (const ox of [0, W]) {
        if (city === 'jerusalem') {
          x.fillStyle = c('far'); x.fillRect(ox, 548, W, 60); for (let px = ox; px < ox + W; px += 16) x.fillRect(px, 540, 9, 10); // Old City wall
          const dx = ox + 150; x.fillStyle = c('mid'); x.fillRect(dx - 52, 488, 104, 62); x.fillStyle = c('mid2'); x.fillRect(dx - 30, 462, 60, 28); // Dome of the Rock, in Jerusalem stone
          x.fillStyle = night ? '#ffd77a' : c('farDark'); for (let i = 0; i < 6; i++) { x.beginPath(); x.roundRect(dx - 46 + i * 16, 500, 9, 20, [4.5, 4.5, 0, 0]); x.fill(); }
          x.fillStyle = c('gold'); x.beginPath(); x.arc(dx, 464, 34, Math.PI, 0); x.fill(); x.fillRect(dx - 1.5, 420, 3, 12);
          const tx = ox + 360; x.fillStyle = c('mid'); x.fillRect(tx - 14, 430, 28, 120); x.fillRect(tx - 22, 470, 44, 80); x.beginPath(); x.arc(tx, 430, 14, Math.PI, 0); x.fill(); x.fillRect(tx - 1, 404, 2, 14); // Tower of David
          x.fillStyle = night ? '#ffd77a' : c('farDark'); for (let i = 0; i < 4; i++) x.fillRect(tx - 3, 444 + i * 22, 6, 10);
          x.fillStyle = c('tree'); for (let i = 0; i < 6; i++) { const cx = ox + 40 + i * 80 + r() * 20; x.beginPath(); x.ellipse(cx, 560, 7, 26, 0, 0, Math.PI * 2); x.fill(); }
        } else if (city === 'dubai') {
          const silver = night ? '#5c6a92' : '#e3e9f0', gold = c('gold'), glass = night ? '#2f4a86' : '#8cc4e8';
          // Museum of the Future: a silver ring with calligraphy cut-outs, on a green mound
          const mfx = ox + 48; x.fillStyle = night ? '#2a4434' : '#7fb069'; x.beginPath(); x.ellipse(mfx, 560, 52, 22, 0, Math.PI, 0); x.fill();
          x.fillStyle = silver; x.beginPath(); x.ellipse(mfx, 488, 34, 46, 0.12, 0, Math.PI * 2); x.ellipse(mfx + 4, 490, 17, 30, 0.12, 0, Math.PI * 2); x.fill('evenodd');
          x.strokeStyle = night ? '#3e4a70' : '#a9b5c4'; x.lineWidth = 2.5; for (let k = 0; k < 4; k++) { x.beginPath(); x.arc(mfx - 22 + k * 3, 470 + k * 14, 7, 0.3, 2.6); x.stroke(); }
          // Burj Khalifa
          const bx = ox + 150; x.fillStyle = c('far');
          for (const [w2, y] of [[46, 600], [38, 520], [30, 430], [22, 330], [14, 240], [8, 170]]) x.fillRect(bx - w2 / 2, y, w2, GROUND - y);
          x.fillRect(bx - 2, 90, 4, 90);
          x.fillStyle = glass; for (const [w2, y] of [[38, 520], [22, 330], [8, 170]]) x.fillRect(bx - w2 / 2 + 3, y + 4, 3, 70);
          if (night) { x.fillStyle = '#ffe9a8'; for (let y = 180; y < 600; y += 14) x.fillRect(bx - 1.5, y, 3, 6); x.fillStyle = '#ff5a5a'; x.beginPath(); x.arc(bx, 90, 3.5, 0, Math.PI * 2); x.fill(); }
          // Dubai Frame: a giant gold picture frame
          const fx = ox + 258; x.fillStyle = gold; x.fillRect(fx - 34, 418, 14, GROUND - 418); x.fillRect(fx + 20, 418, 14, GROUND - 418); x.fillRect(fx - 34, 410, 68, 16);
          x.fillStyle = glass; x.fillRect(fx - 28, 414, 56, 6);
          // Emirates Towers: twin silver towers with sloping tops
          for (const [ex, ew, top] of [[ox + 330, 24, 372], [ox + 362, 18, 410]] as [number, number, number][]) {
            x.fillStyle = silver; x.beginPath(); x.moveTo(ex - ew / 2, GROUND); x.lineTo(ex - ew / 2, top + 26); x.lineTo(ex + ew / 2, top); x.lineTo(ex + ew / 2, GROUND); x.fill();
            x.fillStyle = glass; x.fillRect(ex - 2, top + 30, 4, GROUND - top - 30);
          }
          // Burj Al Arab: the sail, on its own island
          const sx = ox + 428; x.fillStyle = silver; x.beginPath(); x.moveTo(sx - 22, 580); x.lineTo(sx - 22, 400); x.quadraticCurveTo(sx + 50, 440, sx + 34, 580); x.closePath(); x.fill();
          x.fillStyle = night ? '#3e4a70' : '#c8d3df'; x.fillRect(sx - 26, 380, 5, 200); x.beginPath(); x.ellipse(sx + 18, 470, 7, 4, 0, 0, Math.PI * 2); x.fill();
          for (let i = 0; i < 5; i++) { const px = ox + 30 + i * 95 + r() * 15; x.fillStyle = night ? '#3a2e40' : '#9a7448'; x.fillRect(px - 2, 540, 4, 40); x.fillStyle = c('tree'); for (let a = 0; a < 6; a++) { x.beginPath(); x.ellipse(px + Math.cos(a * 1.05) * 11, 540 + Math.sin(a * 1.05) * 4, 13, 4, a * 1.05, 0, Math.PI * 2); x.fill(); } }
        } else if (city === 'cairo') {
          // the pyramids of Giza: a sunlit face and a shaded face, with stepped blocks
          for (const [px, half, top] of [[ox + 78, 86, 382], [ox + 178, 62, 440], [ox + 236, 34, 500]] as [number, number, number][]) {
            x.fillStyle = c('far'); x.beginPath(); x.moveTo(px - half, 590); x.lineTo(px, top); x.lineTo(px + half, 590); x.closePath(); x.fill();
            x.fillStyle = c('accent'); x.beginPath(); x.moveTo(px, top); x.lineTo(px + half, 590); x.lineTo(px + half * 0.28, 590); x.closePath(); x.fill();
            x.strokeStyle = night ? 'rgba(0,0,0,.18)' : 'rgba(120,80,30,.22)'; x.lineWidth = 1;
            for (let yy = top + 14; yy < 590; yy += 12) { const k = (yy - top) / (590 - top); x.beginPath(); x.moveTo(px - half * k, yy); x.lineTo(px + half * k, yy); x.stroke(); }
          }
          // Cairo Tower: a slim lattice shaft with a lotus crown
          const ct = ox + 330; x.fillStyle = c('farDark'); x.fillRect(ct - 6, 330, 12, GROUND - 330);
          x.strokeStyle = night ? '#6e5f86' : '#e3c79a'; x.lineWidth = 1; for (let yy = 340; yy < 590; yy += 10) { x.beginPath(); x.moveTo(ct - 6, yy); x.lineTo(ct + 6, yy + 10); x.moveTo(ct + 6, yy); x.lineTo(ct - 6, yy + 10); x.stroke(); }
          x.fillStyle = c('farDark'); x.beginPath(); x.moveTo(ct - 6, 332); x.quadraticCurveTo(ct - 20, 318, ct - 16, 300); x.lineTo(ct + 16, 300); x.quadraticCurveTo(ct + 20, 318, ct + 6, 332); x.fill(); x.fillRect(ct - 1.5, 270, 3, 32);
          if (night) { x.fillStyle = '#ffd77a'; x.fillRect(ct - 12, 304, 24, 4); }
          // the Citadel's Muhammad Ali Mosque: a great dome and two pencil minarets
          const mq = ox + 424; x.fillStyle = c('mid');
          x.fillRect(mq - 40, 520, 80, GROUND - 520); x.beginPath(); x.arc(mq, 520, 30, Math.PI, 0); x.fill();
          for (const dx2 of [-30, 30]) { x.beginPath(); x.arc(mq + dx2, 524, 12, Math.PI, 0); x.fill(); }
          x.fillRect(mq - 1.5, 476, 3, 16);
          for (const dx2 of [-50, 50]) { x.fillRect(mq + dx2 - 3, 400, 6, GROUND - 400); x.beginPath(); x.moveTo(mq + dx2 - 3, 400); x.lineTo(mq + dx2, 372); x.lineTo(mq + dx2 + 3, 400); x.fill(); x.fillRect(mq + dx2 - 5, 450, 10, 3); }
          if (night) { x.fillStyle = '#ffd77a'; for (const dx2 of [-50, 50]) x.fillRect(mq + dx2 - 4, 452, 8, 2); }
          for (let i = 0; i < 4; i++) { const px = ox + 20 + i * 125 + r() * 20; x.fillStyle = night ? '#3a2e40' : '#9a7448'; x.fillRect(px - 2, 548, 4, 42); x.fillStyle = c('tree'); for (let a = 0; a < 6; a++) { x.beginPath(); x.ellipse(px + Math.cos(a * 1.05) * 11, 548 + Math.sin(a * 1.05) * 4, 13, 4, a * 1.05, 0, Math.PI * 2); x.fill(); } }
        } else {
          const mx = ox + 140; x.fillStyle = c('far'); // Milad Tower
          x.fillRect(mx - 5, 300, 10, GROUND - 300); x.beginPath(); x.moveTo(mx - 26, GROUND); x.lineTo(mx - 5, 520); x.lineTo(mx + 5, 520); x.lineTo(mx + 26, GROUND); x.fill();
          x.beginPath(); x.ellipse(mx, 300, 34, 22, 0, 0, Math.PI * 2); x.fill(); x.fillRect(mx - 2, 200, 4, 82);
          if (night) { x.fillStyle = '#ffb978'; x.fillRect(mx - 30, 297, 60, 5); }
          const ax = ox + 360; x.fillStyle = c('accent'); // Azadi Tower
          x.beginPath(); x.moveTo(ax - 60, GROUND - 30); x.quadraticCurveTo(ax - 28, 520, ax - 14, 460); x.lineTo(ax + 14, 460); x.quadraticCurveTo(ax + 28, 520, ax + 60, GROUND - 30); x.lineTo(ax + 34, GROUND - 30); x.quadraticCurveTo(ax, 540, ax - 34, GROUND - 30); x.closePath(); x.fill(); x.fillRect(ax - 18, 450, 36, 12);
        }
      }
    }, 12, 5);
    // mid layer: city blocks
    sheet(m, LW, H, x => {
      for (let px = -10; px < LW; px += 40 + r() * 34) {
        const bw = 36 + r() * 44, bh = 40 + r() * (city === 'dubai' ? 120 : 70), y = GROUND - bh;
        x.fillStyle = city === 'dubai' ? mix(['#7fb8e0', '#e6c27a', '#eef2f5', '#5a9bd0'][Math.floor(r() * 4)], '#22356a', night ? 0.7 : 0) : r() < 0.5 ? c('mid') : c('mid2'); x.fillRect(px, y, bw, bh);
        if (city === 'dubai') { const roof = r(); if (roof < 0.3) { x.beginPath(); x.moveTo(px, y); x.lineTo(px + bw, y - 18); x.lineTo(px + bw, y); x.fill(); } else if (roof < 0.5) { x.fillRect(px + bw / 2 - 1.5, y - 22, 3, 22); } }
        if (city === 'jerusalem') { x.fillStyle = c('mid2'); for (let i = 0; i < bw; i += 12) x.fillRect(px + i, y - 5, 7, 6); if (r() < 0.3) { x.fillStyle = c('mid'); x.beginPath(); x.arc(px + bw / 2, y, bw / 4, Math.PI, 0); x.fill(); } }
        if (city === 'dubai') { x.fillStyle = night ? '#3b5592' : '#a9d3f0'; x.fillRect(px + bw * 0.12, y, bw * 0.12, bh); }
        if (city === 'cairo') {
          const k = r();
          if (k < 0.22) { x.fillStyle = c('mid2'); const mx2 = px + bw * 0.7; x.fillRect(mx2 - 4, y - 46, 8, 46); x.fillRect(mx2 - 6, y - 30, 12, 3); x.beginPath(); x.ellipse(mx2, y - 48, 5, 7, 0, 0, Math.PI * 2); x.fill(); x.fillRect(mx2 - 0.75, y - 60, 1.5, 6); } // minaret
          else if (k < 0.42) { x.fillStyle = c('mid'); x.beginPath(); x.arc(px + bw / 2, y, bw / 3.2, Math.PI, 0); x.fill(); } // dome
          x.fillStyle = night ? '#3a2a22' : '#8a5a32'; if (r() < 0.6) { const mw = Math.min(18, bw * 0.35), my = y + 10 + r() * Math.max(4, bh - 40); x.fillRect(px + 6, my, mw, 16); } // mashrabiya
        }
        if (city === 'tehran' && r() < 0.35) { x.globalCompositeOperation = 'destination-out'; x.beginPath(); x.moveTo(px + bw * 0.25, y - 1); x.lineTo(px + bw * 0.45, y + 16); x.lineTo(px + bw * 0.6, y + 6); x.lineTo(px + bw * 0.8, y - 1); x.fill(); x.globalCompositeOperation = 'source-over'; }
        paperWindows(x, px, y, bw, bh, r, night, city === 'dubai' ? '#d8ecf8' : city === 'jerusalem' ? '#d9b97a' : city === 'cairo' ? '#b9895a' : '#7a6a5e', 11);
      }
    }, 12, 6);
    return [far, mid];
  };
  const d = make(false), nn = make(true);
  return { far: [d[0], nn[0]], mid: [d[1], nn[1]] };
}

let moon: HTMLCanvasElement | null = null;
/** A paper crescent, cut once and reused. */
function moonCanvas() {
  if (moon) return moon;
  moon = makeCanvas(64, 64); const x = moon.getContext('2d')!;
  x.fillStyle = '#f6f0dc'; x.beginPath(); x.arc(30, 30, 28, 0, Math.PI * 2); x.fill();
  x.globalCompositeOperation = 'destination-out'; x.beginPath(); x.arc(44, 22, 24, 0, Math.PI * 2); x.fill();
  return moon;
}
/** Faint paper fibre texture laid over the whole scene. */
function makeGrain() {
  const g = makeCanvas(W, H), x = g.getContext('2d')!, r = rng(42);
  for (let i = 0; i < 9000; i++) { x.fillStyle = `rgba(90,70,50,${r() * 0.07})`; x.fillRect(r() * W, r() * H, 1 + r(), 1 + r()); }
  for (let i = 0; i < 160; i++) { x.strokeStyle = `rgba(120,100,80,${0.03 + r() * 0.04})`; x.lineWidth = 0.6; x.beginPath(); const sx = r() * W, sy = r() * H; x.moveTo(sx, sy); x.lineTo(sx + (r() - 0.5) * 24, sy + (r() - 0.5) * 24); x.stroke(); }
  return g;
}

/* ---------- obstacles (paper towers) ---------- */
function bodyPath(ctx: CanvasRenderingContext2D, x: number, w: number, y0: number, y1: number, isTop: boolean, jagged: boolean, r: () => number) {
  ctx.beginPath();
  if (!jagged) { ctx.rect(x, y0, w, y1 - y0); return; }
  const edge = isTop ? y1 : y0, dir = isTop ? -1 : 1, far = isTop ? y0 : y1;
  ctx.moveTo(x, far); ctx.lineTo(x, edge);
  for (let i = 1; i <= 6; i++) ctx.lineTo(x + (w * i) / 6, edge + dir * (r() * 24));
  ctx.lineTo(x + w, far); ctx.closePath();
}
function drawObstacle(ctx: CanvasRenderingContext2D, city: City, o: Obstacle, gap: number, night: number, t: number) {
  const top = o.gapY - gap / 2, bot = o.gapY + gap / 2;
  const n = night;
  for (const [y0, y1, isTop] of [[0, top, true], [bot, GROUND, false]] as [number, number, boolean][]) {
    const x = o.x, w = o.w, r = rng(o.seed + (isTop ? 1 : 2));
    const jag = city === 'tehran' && o.damaged;
    ctx.save();
    const dv = o.seed % 3; // Dubai glass: blue, gold or silver
    const body = city === 'jerusalem' ? mix('#f6e2b4', '#7a6f8e', n) : city === 'cairo' ? mix(['#e4c391', '#d8ab78', '#ead2a6'][dv], '#6a5676', n) : city === 'dubai' ? mix(['#6fb4e4', '#e2b85c', '#b9d6dc'][dv], ['#2a3f78', '#6e5a2e', '#3c5470'][dv], n) : mix('#b4a596', '#4a3c38', n);
    shadow(ctx); ctx.fillStyle = body; bodyPath(ctx, x, w, y0, y1, isTop, jag, r); ctx.fill(); noShadow(ctx);
    bodyPath(ctx, x, w, y0, y1, isTop, jag, rng(o.seed + (isTop ? 1 : 2))); ctx.clip();
    if (city === 'jerusalem') {
      ctx.fillStyle = mix('#e8cf96', '#665c7e', n); ctx.fillRect(x + w - 14, y0, 14, y1 - y0); // shaded side strip
      ctx.fillStyle = mix('#e4c991', '#5e5478', n); for (let y = y0 + 22; y < y1; y += 28) ctx.fillRect(x, y, w, 3);
      ctx.fillStyle = n > 0.5 ? '#ffd77a' : '#8a6a3a'; for (let y = isTop ? y1 - 52 : y0 + 30; isTop ? y > y0 : y < y1; y += isTop ? -46 : 46) ctx.fillRect(x + w / 2 - 4, y, 8, 16);
    } else if (city === 'cairo') { // Mamluk-style: striped stone (ablaq), wooden mashrabiya and arched windows
      ctx.fillStyle = mix('#c9965f', '#4e3e5c', n); for (let y = y0 + 10; y < y1; y += 22) ctx.fillRect(x, y, w, 6);
      ctx.fillStyle = mix('#b3814e', '#45375a', n); ctx.fillRect(x + w - 10, y0, 10, y1 - y0);
      const wood = mix('#8a5a32', '#3a2a22', n);
      for (let y = isTop ? y1 - 70 : y0 + 26; isTop ? y > y0 : y < y1 - 30; y += isTop ? -64 : 64) {
        ctx.fillStyle = wood; ctx.fillRect(x + 14, y, w - 28, 30);
        ctx.strokeStyle = n > 0.5 ? '#ffcf7a' : mix('#e9cfa0', '#6a5676', n); ctx.lineWidth = 1;
        for (let k = 0; k < 6; k++) { ctx.beginPath(); ctx.moveTo(x + 14 + k * (w - 28) / 6, y); ctx.lineTo(x + 14 + (k + 1) * (w - 28) / 6, y + 30); ctx.moveTo(x + 14 + (k + 1) * (w - 28) / 6, y); ctx.lineTo(x + 14 + k * (w - 28) / 6, y + 30); ctx.stroke(); }
        ctx.fillStyle = n > 0.5 ? '#ffd77a' : '#6b4524'; const ay = y + (isTop ? -28 : 40); if (ay > y0 + 4 && ay < y1 - 22) { ctx.beginPath(); ctx.moveTo(x + w / 2 - 6, ay + 18); ctx.lineTo(x + w / 2 - 6, ay + 6); ctx.arc(x + w / 2, ay + 6, 6, Math.PI, 0); ctx.lineTo(x + w / 2 + 6, ay + 18); ctx.fill(); }
      }
    } else if (city === 'dubai') {
      const light = mix(['#a8d8f4', '#f4d995', '#e2f0f3'][dv], ['#3b5596', '#8a7440', '#506a88'][dv], n), deep = mix(['#4f95c8', '#c0943a', '#8fb3bd'][dv], ['#1d2c5a', '#4e3f1e', '#2b3c54'][dv], n);
      for (let y = y0 + 6; y < y1; y += 10) { ctx.fillStyle = deep; ctx.fillRect(x, y, w, 2); } // glass floor lines
      ctx.fillStyle = light; ctx.globalAlpha = 0.75; ctx.beginPath(); ctx.moveTo(x + 6, y1); ctx.lineTo(x + 20, y1); ctx.lineTo(x + 44, y0); ctx.lineTo(x + 30, y0); ctx.fill(); ctx.globalAlpha = 1; // diagonal sheen
      ctx.fillStyle = deep; ctx.fillRect(x + w - 10, y0, 10, y1 - y0); // shaded side
      if (n > 0.3) for (let y = y0 + 8; y < y1 - 4; y += 20) for (let xx = x + 8; xx < x + w - 14; xx += 14) { if (r() < 0.45) { ctx.fillStyle = '#ffe9a8'; ctx.fillRect(xx, y, 7, 4); } }
    } else {
      ctx.fillStyle = mix('#9c8b7c', '#3a2c2a', n); for (let y = y0 + 12; y < y1; y += 24) ctx.fillRect(x, y, w, 5); // balcony strips
      for (let y = y0 + 18; y < y1 - 6; y += 24) for (let xx = x + 8; xx < x + w - 8; xx += 15) { ctx.fillStyle = n > 0.5 ? (r() < 0.3 ? '#ffb978' : '#1e1616') : (r() < 0.2 ? '#3a2e2a' : '#6a5c52'); ctx.fillRect(xx, y, 8, 10); }
      if (jag) { // scorch marks near the broken end
        const edge = isTop ? y1 : y0; ctx.fillStyle = 'rgba(30,18,14,.55)'; ctx.fillRect(x, isTop ? edge - 46 : edge, w, 46);
      }
    }
    ctx.restore();
    // cap / crown (separate paper piece with its own shadow)
    ctx.save(); shadow(ctx, 6, 2, 4);
    const capY = isTop ? y1 - 14 : y0;
    if (city === 'jerusalem') {
      ctx.fillStyle = mix('#fbefd2', '#8a7f9e', n); ctx.fillRect(x - 6, capY, w + 12, 14);
      if (o.landmark && !isTop) { // a stone drum and dome resting on the roof
        ctx.fillRect(x + 4, y0 - 12, w - 8, 12);
        ctx.fillStyle = mix('#e8c25a', '#a8893a', n); ctx.beginPath(); ctx.arc(x + w / 2, y0 - 12, (w - 8) / 2, Math.PI, 0); ctx.closePath(); ctx.fill();
        ctx.fillRect(x + w / 2 - 1.5, y0 - 12 - (w - 8) / 2 - 10, 3, 11);
      } else for (let i = 0; i < 4; i++) ctx.fillRect(x - 6 + i * ((w + 12) / 3.5), isTop ? y1 : y0 - 9, (w + 12) / 7, 9);
    } else if (city === 'cairo') {
      ctx.fillStyle = mix('#f0dcb4', '#7a6688', n); ctx.fillRect(x - 5, capY, w + 10, 14);
      if (o.landmark && !isTop) { // a Mamluk minaret top: slimmer shaft, balcony and bulb
        ctx.fillRect(x + w / 2 - 9, y0 - 34, 18, 34); ctx.fillRect(x + w / 2 - 14, y0 - 38, 28, 5);
        ctx.fillRect(x + w / 2 - 6, y0 - 58, 12, 20); ctx.beginPath(); ctx.ellipse(x + w / 2, y0 - 62, 8, 10, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = mix('#e6a93a', '#b88a2e', n); ctx.fillRect(x + w / 2 - 1, y0 - 80, 2, 10); ctx.beginPath(); ctx.arc(x + w / 2, y0 - 82, 2.5, 0, Math.PI * 2); ctx.fill();
      } else if (!isTop) for (let i = 0; i < 6; i++) { // leaf-shaped crenellations
        const cx2 = x - 5 + (i + 0.5) * ((w + 10) / 6); ctx.beginPath(); ctx.moveTo(cx2 - 5, y0); ctx.lineTo(cx2 - 5, y0 - 6); ctx.quadraticCurveTo(cx2, y0 - 16, cx2 + 5, y0 - 6); ctx.lineTo(cx2 + 5, y0); ctx.fill(); }
    } else if (city === 'dubai') {
      ctx.fillStyle = mix('#eef6fb', '#4a5682', n); ctx.fillRect(x - 4, isTop ? y1 - 10 : y0, w + 8, 10);
      if (isTop) { ctx.beginPath(); ctx.ellipse(x + w / 2, y1, w / 2 + 8, 6, 0, 0, Math.PI * 2); ctx.fill(); }
      else if (o.landmark) { // stepped crown and spire, like the Burj
        ctx.fillStyle = mix(['#6fb4e4', '#e2b85c', '#b9d6dc'][dv], ['#2a3f78', '#6e5a2e', '#3c5470'][dv], n);
        ctx.fillRect(x + 10, y0 - 14, w - 20, 14); ctx.fillRect(x + 20, y0 - 26, w - 40, 12); ctx.fillRect(x + w / 2 - 2, y0 - 50, 4, 24);
      } else if (dv === 1) { ctx.beginPath(); ctx.moveTo(x - 4, y0); ctx.lineTo(x + w + 4, y0 - 20); ctx.lineTo(x + w + 4, y0); ctx.fill(); } // sloped roof
    } else if (!jag) {
      ctx.fillStyle = mix('#c8bbad', '#584845', n); ctx.fillRect(x - 4, isTop ? y1 - 10 : y0, w + 8, 10);
      if (o.landmark && !isTop) { ctx.beginPath(); ctx.ellipse(x + w / 2, y0 - 6, w / 2 + 6, 9, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillRect(x + w / 2 - 1.5, y0 - 34, 3, 26); }
    }
    ctx.restore();
    if (jag) { // bent rebar at the broken end
      const edge = isTop ? y1 : y0, dir = isTop ? -1 : 1, fr = rng(o.seed + 9);
      ctx.save(); ctx.strokeStyle = n > 0.5 ? '#2a2020' : '#4e4038'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) { const rx = x + 10 + fr() * (w - 20); ctx.beginPath(); ctx.moveTo(rx, edge - dir * 4); ctx.lineTo(rx + (fr() - 0.5) * 12, edge + dir * 16); ctx.stroke(); }
      ctx.restore();
    }
  }
}
/** Collision box (slightly forgiving at damaged, jagged ends). */
const solidOf = (o: Obstacle, gap: number) => ({ top: o.gapY - gap / 2 - (o.damaged ? 8 : 0), bot: o.gapY + gap / 2 + (o.damaged ? 8 : 0) });

/* ---------- Tehran: fires burning in the distance, smoke slowly rising ---------- */
const FIRES = [70, 220, 370].map((x, i) => ({ x, y: 548 + (i % 2) * 14, s: 0.8 + (i % 3) * 0.2 }));
function drawFires(ctx: CanvasRenderingContext2D, off: number, t: number, n: number) {
  for (const tileX of [off, off + W, off + W * 2, off + W * 3]) for (const [i, f] of FIRES.entries()) {
    const fx = tileX + f.x; if (fx < -120 || fx > W + 120) continue;
    // smoke: paper puffs drifting up and to the right, growing and fading
    for (let k = 0; k < 9; k++) {
      const p = ((t * 0.0016 * f.s + k / 9 + i * 0.13) % 1), y = f.y - 20 - p * 330, x = fx + Math.sin(p * 4 + i) * 10 + p * 46, r = (12 + p * 34) * f.s;
      ctx.globalAlpha = Math.min(1, (1 - p) * 1.4) * 0.72;
      ctx.fillStyle = n > 0.5 ? '#140e0f' : '#4c403d'; ctx.beginPath(); ctx.arc(x + 3, y + 5, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = mix('#7a6e6a', '#2e2426', n); ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // flames: layered paper tongues that flicker
    for (const [j, [cc, sc]] of ([['#d8342a', 1], ['#f7892a', 0.7], ['#ffd34d', 0.42]] as [string, number][]).entries()) {
      ctx.fillStyle = cc;
      for (let q = -1; q <= 1; q++) {
        const fl = 1 + Math.sin(t * 0.22 + q * 1.7 + i * 2 + j) * 0.18, hh = (44 - Math.abs(q) * 14) * sc * f.s * fl, ww = 13 * sc * f.s, cx = fx + q * 15 * f.s;
        ctx.beginPath(); ctx.moveTo(cx - ww, f.y); ctx.quadraticCurveTo(cx - ww * 0.5, f.y - hh * 0.6, cx + Math.sin(t * 0.15 + q) * 3, f.y - hh); ctx.quadraticCurveTo(cx + ww * 0.5, f.y - hh * 0.6, cx + ww, f.y); ctx.closePath(); ctx.fill();
      }
    }
  }
}

/* ---------- Dubai: flashy cars on the road ---------- */
type Car = { x: number; lane: 0 | 1; vx: number; kind: 'super' | 'suv' | 'limo'; color: string; trim: string };
const CAR_STYLES: { kind: Car['kind']; color: string; trim: string }[] = [
  { kind: 'super', color: '#9be22d', trim: '#1c1c1c' }, { kind: 'super', color: '#ff7a1a', trim: '#1c1c1c' }, { kind: 'super', color: '#ff6fb1', trim: '#1c1c1c' },
  { kind: 'super', color: '#d4af37', trim: '#1c1c1c' }, { kind: 'suv', color: '#1e1e22', trim: '#c8c8c8' }, { kind: 'suv', color: '#f4f1ea', trim: '#2a2a2a' },
  { kind: 'suv', color: '#d4af37', trim: '#2a2a2a' }, { kind: 'limo', color: '#f4f1ea', trim: '#1e1e22' }, { kind: 'limo', color: '#1e1e22', trim: '#cfc3a0' },
];
function newCar(lane: 0 | 1): Car {
  const st = CAR_STYLES[Math.floor(Math.random() * CAR_STYLES.length)], fast = st.kind === 'super' ? 1.6 : 0;
  return lane === 0 ? { x: W + 140, lane, vx: -(13 + fast * 2 + Math.random() * 3), ...st } : { x: -140, lane, vx: 10 + fast * 2 + Math.random() * 3, ...st }; // they fly by
}
/** A speeding car: a fading motion trail, then the car itself stretched a little. */
function drawCar(ctx: CanvasRenderingContext2D, car: Car, t: number, night: number) {
  const base = car.lane === 0 ? GROUND + 33 : GROUND + 76, sc = car.lane === 0 ? 1.08 : 1.3, dir = Math.sign(car.vx);
  for (let k = 4; k >= 1; k--) { ctx.globalAlpha = 0.09 * (5 - k); drawCarShape(ctx, car, car.x - dir * k * 13 * sc, base, sc, dir, t, night, 1.05, false); } // motion trail
  ctx.globalAlpha = 1; drawCarShape(ctx, car, car.x, base, sc, dir, t, night, 1.12, true);
}
function drawCarShape(ctx: CanvasRenderingContext2D, car: Car, cx: number, base: number, sc: number, dir: number, t: number, night: number, stretch: number, main: boolean) {
  const body = mix(car.color, '#141428', night * 0.45), glass = mix('#2c3e50', '#0d1424', night), rim = mix('#d7d7d7', '#6b6b78', night);
  ctx.save(); ctx.translate(cx, base); ctx.scale(sc * dir * stretch, sc);
  if (main) { ctx.fillStyle = 'rgba(20,15,10,.35)'; ctx.beginPath(); ctx.ellipse(-6, 1, 46, 4, 0, 0, Math.PI * 2); ctx.fill(); } // road shadow
  if (main) shadow(ctx, 6, 2, 3, 'rgba(20,15,10,.35)'); ctx.fillStyle = body; ctx.beginPath();
  let wheels: number[] = [], r = 6.5;
  if (car.kind === 'super') { // low wedge supercar
    for (const [px, py] of [[-36, -3], [-36, -11], [-20, -13], [-6, -21], [10, -21], [26, -12], [36, -9], [38, -3]]) ctx.lineTo(px, py);
    ctx.closePath(); ctx.fill(); noShadow(ctx);
    ctx.fillStyle = glass; ctx.beginPath(); ctx.moveTo(-14, -14); ctx.lineTo(-4, -19.5); ctx.lineTo(9, -19.5); ctx.lineTo(20, -13); ctx.closePath(); ctx.fill();
    ctx.fillStyle = car.trim; ctx.fillRect(-37, -9, 5, 3); ctx.fillRect(-12, -4, 16, 2); // spoiler lip + side intake
    wheels = [-22, 24];
  } else if (car.kind === 'suv') { // boxy luxury off-roader
    ctx.roundRect(-33, -28, 64, 24, 3); ctx.fill(); noShadow(ctx);
    ctx.fillStyle = glass; ctx.fillRect(-26, -25, 15, 9); ctx.fillRect(-8, -25, 15, 9); ctx.fillRect(10, -25, 12, 9);
    ctx.fillStyle = car.trim; ctx.fillRect(-35, -10, 68, 3); ctx.beginPath(); ctx.arc(-35, -16, 6, 0, Math.PI * 2); ctx.fill(); // trim + spare wheel
    wheels = [-20, 20]; r = 7.5;
  } else { // long luxury saloon with a tall grille
    for (const [px, py] of [[-40, -3], [-40, -13], [-24, -14], [-16, -24], [10, -24], [16, -15], [38, -14], [40, -3]]) ctx.lineTo(px, py);
    ctx.closePath(); ctx.fill(); noShadow(ctx);
    ctx.fillStyle = car.trim; ctx.fillRect(-40, -14, 80, 2.2); // two-tone line
    ctx.fillStyle = glass; ctx.fillRect(-13, -22, 10, 7); ctx.fillRect(-1, -22, 9, 7);
    ctx.fillStyle = rim; ctx.fillRect(37, -14, 3, 9); // grille
    wheels = [-26, 26]; r = 7;
  }
  // lights: headlights at the front, tail lights at the back; beams at night
  ctx.fillStyle = '#fff6c8'; ctx.fillRect(car.kind === 'limo' ? 33 : 32, -11, 5, 2.5); ctx.fillStyle = '#e8342b'; ctx.fillRect(car.kind === 'super' ? -36 : -34, -10, 3, 3);
  if (main && night > 0.3) { // soft, blurry headlight beam fading into the dark
    ctx.save(); ctx.filter = 'blur(5px)'; ctx.globalAlpha = 0.55 * night;
    const beam = ctx.createLinearGradient(36, 0, 110, 0); beam.addColorStop(0, 'rgba(255,243,176,.9)'); beam.addColorStop(1, 'rgba(255,243,176,0)');
    ctx.fillStyle = beam; ctx.beginPath(); ctx.moveTo(36, -12); ctx.lineTo(110, -22); ctx.lineTo(110, 6); ctx.lineTo(36, -7); ctx.closePath(); ctx.fill();
    const glow = ctx.createRadialGradient(38, -10, 0, 38, -10, 12); glow.addColorStop(0, 'rgba(255,250,215,1)'); glow.addColorStop(1, 'rgba(255,250,215,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(38, -10, 12, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  }
  for (const wx of wheels) { // spinning rims
    ctx.fillStyle = '#141414'; ctx.beginPath(); ctx.arc(wx, -r + 1, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = rim; ctx.lineWidth = 1.6; const a = t * 1.6;
    for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(wx + Math.cos(a + k * 2.09) * r * 0.65, -r + 1 + Math.sin(a + k * 2.09) * r * 0.65); ctx.lineTo(wx - Math.cos(a + k * 2.09) * r * 0.65, -r + 1 - Math.sin(a + k * 2.09) * r * 0.65); ctx.stroke(); }
  }
  ctx.restore();
}

/* ---------- Jerusalem: Israeli flags waving along the foreground wall ---------- */
function drawFlag(ctx: CanvasRenderingContext2D, x: number, t: number, night: number) {
  const top = GROUND - 70, fw = 36, fh = 25, cols = 18, blue = mix('#0038b8', '#22346e', night * 0.6), white = mix('#ffffff', '#a9aec8', night * 0.6);
  ctx.save(); shadow(ctx, 4, 1.5, 2.5, 'rgba(30,20,10,.35)');
  ctx.fillStyle = mix('#d9d4c8', '#6c6880', night); ctx.fillRect(x - 1, top - 3, 2.4, 73); // pole
  ctx.beginPath(); ctx.arc(x + 0.2, top - 4, 2.2, 0, Math.PI * 2); ctx.fill(); noShadow(ctx);
  // Cloth: fixed at the pole, rippling more toward the free end; two waves of different speed give gusts,
  // folds shorten the cloth a little, and light/shade follows the slope of each fold.
  const gust = 0.75 + 0.25 * Math.sin(t * 0.021 + x * 0.01);
  const off = (u: number) => (Math.sin(t * 0.16 - u * 7.5) * 2.6 + Math.sin(t * 0.09 - u * 4.2 + 1.3) * 1.6) * u * gust + u * u * 2.2; // vertical ripple + slight droop
  const slope = (u: number) => off(u + 0.02) - off(u - 0.02);
  // positions along the cloth (folds pull it shorter), then smooth bands drawn as curved shapes
  const xs: number[] = [x + 1.2], ys: number[] = [];
  for (let i = 0; i <= cols; i++) { const u = i / cols; ys.push(top + off(u)); if (i < cols) xs.push(xs[i] + (fw / cols) * (1 - Math.min(0.35, Math.abs(slope((i + 0.5) / cols)) * 0.09))); }
  const band = (a0: number, a1: number, color: string) => {
    ctx.fillStyle = color; ctx.beginPath();
    for (let i = 0; i <= cols; i++) ctx.lineTo(xs[i], ys[i] + fh * a0);
    for (let i = cols; i >= 0; i--) ctx.lineTo(xs[i], ys[i] + fh * a1);
    ctx.closePath(); ctx.fill();
  };
  band(0, 1, white); band(0.12, 0.26, blue); band(0.74, 0.88, blue);
  for (let i = 0; i < cols; i++) { // soft light and shade across the folds
    const light = Math.max(-0.3, Math.min(0.3, -slope((i + 0.5) / cols) * 0.1));
    ctx.fillStyle = light < 0 ? `rgba(0,0,40,${-light})` : `rgba(255,255,255,${light * 0.6})`;
    ctx.beginPath(); ctx.moveTo(xs[i], ys[i]); ctx.lineTo(xs[i + 1], ys[i + 1]); ctx.lineTo(xs[i + 1], ys[i + 1] + fh); ctx.lineTo(xs[i], ys[i] + fh); ctx.closePath(); ctx.fill();
  }
  const px = xs[cols];
  // Star of David at the middle of the flag, following the cloth
  const um = 0.5, flagLen = px - x, cx = x + 1.2 + flagLen / 2, cy = top + off(um) + fh / 2, sq = 1 - Math.min(0.35, Math.abs(slope(um)) * 0.09);
  ctx.strokeStyle = blue; ctx.lineWidth = 1.2;
  for (const rot of [0, Math.PI]) { ctx.beginPath(); for (let k = 0; k < 3; k++) { const a2 = rot - Math.PI / 2 + k * (Math.PI * 2 / 3); ctx[k ? 'lineTo' : 'moveTo'](cx + Math.cos(a2) * 5 * sq, cy + Math.sin(a2) * 5); } ctx.closePath(); ctx.stroke(); }
  ctx.restore();
}

/* ---------- Cairo: market stalls along the street ---------- */
function drawMarket(ctx: CanvasRenderingContext2D, x: number, t: number, night: number) {
  const base = GROUND + 2, wood = mix('#7a4e2a', '#2e2230', night);
  ctx.save(); shadow(ctx, 5, 2, 3, 'rgba(30,20,10,.35)');
  ctx.fillStyle = wood; ctx.fillRect(x, base - 64, 4, 64); ctx.fillRect(x + 96, base - 64, 4, 64); // poles
  // striped awning with a scalloped edge
  const stripes = ['#c0392b', '#f3e2c0', '#e6a93a', '#f3e2c0', '#1f7a72', '#f3e2c0'];
  for (let i = 0; i < 10; i++) { ctx.fillStyle = mix(stripes[i % stripes.length], '#2a2238', night * 0.55); ctx.beginPath(); ctx.moveTo(x - 6 + i * 11.2, base - 74); ctx.lineTo(x - 6 + (i + 1) * 11.2, base - 74); ctx.lineTo(x - 6 + (i + 1) * 11.2, base - 58); ctx.quadraticCurveTo(x - 6 + (i + 0.5) * 11.2, base - 52, x - 6 + i * 11.2, base - 58); ctx.closePath(); ctx.fill(); if (i === 0) noShadow(ctx); }
  // table with spice cones and pots
  shadow(ctx, 4, 1.5, 2, 'rgba(30,20,10,.3)'); ctx.fillStyle = wood; ctx.fillRect(x + 4, base - 24, 92, 6); ctx.fillRect(x + 10, base - 18, 4, 18); ctx.fillRect(x + 86, base - 18, 4, 18); noShadow(ctx);
  const spices = ['#c0392b', '#e67e22', '#f1c40f', '#8e5a2b', '#27ae60'];
  for (let i = 0; i < 5; i++) { ctx.fillStyle = mix(spices[i], '#2a2238', night * 0.5); const sx = x + 14 + i * 14; ctx.beginPath(); ctx.moveTo(sx - 6, base - 24); ctx.quadraticCurveTo(sx, base - 40, sx + 6, base - 24); ctx.fill(); }
  ctx.fillStyle = mix('#b5652f', '#3a2a2a', night); ctx.beginPath(); ctx.ellipse(x + 86, base - 30, 6, 7, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillRect(x + 83, base - 40, 6, 4);
  // hanging lanterns (fanous), swaying, glowing at night
  for (const [lx, ph] of [[x + 26, 0], [x + 70, 1.7]] as [number, number][]) {
    const sw = Math.sin(t * 0.06 + ph) * 2.5, ly = base - 50;
    ctx.strokeStyle = wood; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(lx, base - 58); ctx.lineTo(lx + sw, ly); ctx.stroke();
    if (night > 0.3) { const gl = ctx.createRadialGradient(lx + sw, ly + 7, 0, lx + sw, ly + 7, 18); gl.addColorStop(0, `rgba(255,210,120,${0.55 * night})`); gl.addColorStop(1, 'rgba(255,210,120,0)'); ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(lx + sw, ly + 7, 18, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = mix('#c99a3a', '#8a6a2a', night); ctx.beginPath(); ctx.moveTo(lx + sw - 5, ly + 3); ctx.lineTo(lx + sw, ly); ctx.lineTo(lx + sw + 5, ly + 3); ctx.lineTo(lx + sw + 4, ly + 12); ctx.lineTo(lx + sw, ly + 15); ctx.lineTo(lx + sw - 4, ly + 12); ctx.closePath(); ctx.fill();
    ctx.fillStyle = night > 0.3 ? '#ffe08a' : '#7fc7c0'; ctx.fillRect(lx + sw - 2.5, ly + 4, 5, 6);
  }
  // a rug hanging from the awning
  ctx.fillStyle = mix('#8e2a2a', '#3a2232', night * 0.6); ctx.fillRect(x + 104, base - 66, 20, 34); ctx.strokeStyle = mix('#e6a93a', '#8a6a2a', night); ctx.lineWidth = 1.5; ctx.strokeRect(x + 107, base - 63, 14, 28);
  ctx.fillStyle = mix('#e6a93a', '#8a6a2a', night); ctx.beginPath(); ctx.moveTo(x + 114, base - 56); ctx.lineTo(x + 119, base - 49); ctx.lineTo(x + 114, base - 42); ctx.lineTo(x + 109, base - 49); ctx.fill();
  ctx.restore();
}

/* ---------- articles to collect (paper cards) ---------- */
function drawArticle(ctx: CanvasRenderingContext2D, it: Item, t: number) {
  const bob = Math.sin(t * 0.06 + it.y * 0.1) * 3; // gentle float, no wobble
  ctx.save(); ctx.translate(it.x, it.y + bob);
  shadow(ctx, 8, 3, 5); ctx.fillStyle = '#fffdf6'; ctx.fillRect(-15, -19, 30, 38); noShadow(ctx);
  ctx.fillStyle = '#0e6462'; ctx.fillRect(-15, -19, 30, 10);
  ctx.fillStyle = '#fffdf6'; ctx.font = '700 8px Merriweather, Georgia, serif'; ctx.textAlign = 'center'; ctx.fillText('T', 0, -11);
  ctx.fillStyle = '#b9b2a2'; for (let i = 0; i < 4; i++) ctx.fillRect(-10, -4 + i * 5, i === 3 ? 11 : 20, 2.2);
  ctx.restore();
}

/* ---------- sound (Web Audio, off by default) ---------- */
function makeSound() {
  let ac: AudioContext | null = null;
  const ctx = () => (ac ??= new (window.AudioContext || (window as any).webkitAudioContext)());
  const tone = (f: number, d: number, type: OscillatorType = 'sine', vol = 0.12, slide = 0) => {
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
    flap: () => tone(520, 0.09, 'triangle', 0.08, 260),
    coin: () => { tone(880, 0.08, 'square', 0.05); setTimeout(() => tone(1320, 0.12, 'square', 0.05), 70); },
    point: () => tone(660, 0.05, 'sine', 0.04),
    hit: () => { tone(160, 0.25, 'sawtooth', 0.12, -100); noise(0.2, 0.2, 900); },
    boom: (big: boolean) => noise(big ? 0.9 : 0.5, big ? 0.35 : 0.18, big ? 380 : 700),
  };
}

/* ============================================================ */
type Best = Partial<Record<City, number>>;
export function FlappingTrogon({ initialBest, shareUrl }: { initialBest: Best; shareUrl: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [mode, setMode] = useState<Mode>('menu');
  const [city, setCity] = useState<City>('jerusalem');
  const [score, setScore] = useState(0);
  const [articles, setArticles] = useState(0);
  const [best, setBest] = useState<Best>(initialBest);
  const bestRef = useRef(best); bestRef.current = best;
  const [newBest, setNewBest] = useState(false);
  const [muted, setMuted] = useState(true);
  const [copied, setCopied] = useState(false);
  const sound = useRef<ReturnType<typeof makeSound> | null>(null);
  const mutedRef = useRef(true);
  const g = useRef({
    mode: 'menu' as Mode, city: 'jerusalem' as City, y: H / 2 - 40, vy: 0, rot: 0, flapT: 0, dist: 0, t: 0,
    obs: [] as Obstacle[], items: [] as Item[], parts: [] as Particle[], blasts: [] as Blast[], nextBlast: 60, cars: [] as Car[], nextCar: [40, 90],
    shake: 0, flash: 0, score: 0, arts: 0, speed: 2.5, night: 0, overAt: 0, seed: 1,
  });
  const layers = useRef<Partial<Record<City, Layers>>>({});
  const birdImg = useRef<HTMLCanvasElement | null>(null);
  const birdOutline = useRef<HTMLCanvasElement | null>(null);
  const grain = useRef<HTMLCanvasElement | null>(null);
  const reduced = useRef(false);

  useEffect(() => { try { const m = localStorage.getItem('games-muted'); if (m === '0') { setMuted(false); mutedRef.current = false; } } catch {} reduced.current = matchMedia('(prefers-reduced-motion: reduce)').matches; }, []);
  const play = (k: keyof ReturnType<typeof makeSound>, arg?: boolean) => { if (mutedRef.current) return; try { sound.current ??= makeSound(); (sound.current[k] as any)(arg); } catch {} };

  /* the bird: exactly the logo's teal silhouette */
  useEffect(() => {
    const img = new Image(); img.src = '/games/trogon-bird.png';
    img.onload = () => {
      const c = makeCanvas(img.width, img.height), x = c.getContext('2d')!;
      x.drawImage(img, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#0e6462'; x.fillRect(0, 0, img.width, img.height);
      birdImg.current = c;
      // a version with a thin white outline, faded in for dark mode
      const pad = 4, o = makeCanvas(img.width + pad * 2, img.height + pad * 2), ox = o.getContext('2d')!;
      const white = makeCanvas(img.width, img.height), wx = white.getContext('2d')!; wx.drawImage(img, 0, 0); wx.globalCompositeOperation = 'source-in'; wx.fillStyle = '#ffffff'; wx.fillRect(0, 0, img.width, img.height);
      for (let a = 0; a < 16; a++) ox.drawImage(white, pad + Math.cos(a / 16 * Math.PI * 2) * 3, pad + Math.sin(a / 16 * Math.PI * 2) * 3);
      ox.drawImage(c, pad, pad); birdOutline.current = o;
    };
    grain.current = makeGrain();
  }, []);

  const reset = useCallback((c: City) => {
    const s = g.current; const cfg = CITIES[c];
    Object.assign(s, { city: c, y: H / 2 - 40, vy: 0, rot: 0, dist: 0, obs: [], items: [], parts: [], blasts: [], score: 0, arts: 0, speed: cfg.speed, shake: 0, flash: 0, seed: Math.floor(Math.random() * 1e9) });
    const r = rng(s.seed);
    for (let i = 0; i < 4; i++) spawn(s, cfg, W + 140 + i * cfg.spacing, r);
    setScore(0); setArticles(0); setNewBest(false);
    layers.current[c] ??= buildLayers(c);
  }, []);
  function spawn(s: typeof g.current, cfg: (typeof CITIES)[City], x: number, r = Math.random) {
    const gapY = 150 + cfg.gap / 2 + r() * (GROUND - 300 - cfg.gap);
    const o: Obstacle = { x, gapY, w: 72, landmark: r() < 0.18, damaged: s.city === 'tehran' && r() < 0.55, seed: Math.floor(r() * 1e6), passed: false };
    s.obs.push(o);
    if (r() < 0.55) s.items.push({ x: x + o.w / 2, y: gapY + (r() - 0.5) * (cfg.gap * 0.45), taken: false, t: 0 });
  }

  const flap = useCallback(() => {
    const s = g.current;
    if (s.mode === 'ready') { s.mode = 'play'; setMode('play'); }
    if (s.mode !== 'play') return;
    s.vy = FLAP; s.flapT = 10; play('flap');
  }, []);
  /** Hovering a city button shows that city behind the menu. */
  const preview = (c: City) => { const s = g.current; if (s.mode !== 'menu') return; layers.current[c] ??= buildLayers(c); s.city = c; s.cars = []; };
  const pause = useCallback((on: boolean) => { const s = g.current; if (on && s.mode === 'play') { s.mode = 'paused'; setMode('paused'); } else if (!on && s.mode === 'paused') { s.mode = 'play'; setMode('play'); canvas.current?.focus(); } }, []);
  const start = useCallback((c: City) => { setCity(c); reset(c); g.current.mode = 'ready'; setMode('ready'); canvas.current?.focus(); }, [reset]);

  const gameOver = useCallback(async () => {
    const s = g.current; if (s.mode !== 'play') return;
    s.mode = 'over'; s.overAt = performance.now(); setMode('over'); play('hit');
    s.vy = Math.min(s.vy, -5.5); // a little knock upward before it drops
    s.shake = reduced.current ? 0 : 14; s.flash = 0.5;
    const prev = bestRef.current[s.city] ?? 0;
    if (s.score > prev) { setBest(b => ({ ...b, [s.city]: s.score })); setNewBest(true); }
    fetch('/api/games/score', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ game: 'flapping-trogon', level: s.city, score: s.score }) })
      .then(r => r.json()).then(j => { if (j.best != null) setBest(b => ({ ...b, [s.city]: Math.max(j.best, b[s.city] ?? 0) })); }).catch(() => {});
  }, []);

  /* ---------- main loop ---------- */
  useEffect(() => {
    const cv = canvas.current!; const ctx = cv.getContext('2d')!;
    const dpr = Math.min(2, window.devicePixelRatio || 1); cv.width = W * dpr; cv.height = H * dpr;
    let raf = 0, last = performance.now();
    layers.current.jerusalem ??= buildLayers('jerusalem');
    // draw the other cities' backgrounds in spare moments, so hovering a city button switches instantly
    const idle = (cb: () => void) => ('requestIdleCallback' in window ? (window as any).requestIdleCallback(cb, { timeout: 1500 }) : setTimeout(cb, 200));
    (Object.keys(CITIES) as City[]).forEach((c, i) => setTimeout(() => idle(() => { layers.current[c] ??= buildLayers(c); }), 300 + i * 250));
    const loop = (now: number) => {
      const s = g.current;
      const dt = s.mode === 'paused' ? 0 : Math.max(0, Math.min(2.5, (now - last) / 16.667)); last = now; // paused: everything holds still
      s.t += dt;
      const cfg = CITIES[s.city];
      const targetNight = document.documentElement.dataset.theme === 'dark' ? 1 : 0;
      s.night += (targetNight - s.night) * Math.min(1, 0.04 * dt);
      const moving = s.mode !== 'over';
      const speed = s.mode === 'play' ? s.speed : 1.2;
      if (moving) s.dist += speed * dt;

      /* physics */
      if (s.mode === 'play') {
        s.speed += cfg.ramp * dt * 0.05;
        s.vy = Math.min(MAX_FALL, s.vy + GRAVITY * dt); s.y += s.vy * dt;
        if (s.y < 10) { s.y = 10; s.vy = 0; }
        s.rot = Math.max(-0.5, Math.min(1.1, s.vy * 0.075));
        for (const o of s.obs) {
          o.x -= speed * dt;
          if (!o.passed && o.x + o.w < BIRD_X - 12) { o.passed = true; s.score += 1; setScore(s.score); play('point'); }
          const sol = solidOf(o, cfg.gap);
          const bx = BIRD_X, by = s.y, rad = 14;
          if (bx + rad > o.x && bx - rad < o.x + o.w && (by - rad < sol.top || by + rad > sol.bot)) { gameOver(); break; }
        }
        for (const it of s.items) {
          it.x -= speed * dt;
          if (!it.taken && Math.hypot(it.x - BIRD_X, it.y - s.y) < 30) {
            it.taken = true; s.score += 5; s.arts += 1; setScore(s.score); setArticles(s.arts); play('coin');
            for (let i = 0; i < 14; i++) s.parts.push({ x: it.x, y: it.y, vx: (Math.random() - 0.5) * 5, vy: (Math.random() - 0.5) * 5, life: 0, max: 30, size: 2 + Math.random() * 2, color: Math.random() < 0.5 ? '#ffe27a' : '#ffffff', kind: 'spark' });
          }
        }
        if (s.y + 14 >= GROUND) { s.y = GROUND - 14; gameOver(); }
        s.obs = s.obs.filter(o => o.x > -100); s.items = s.items.filter(i => i.x > -40 && !i.taken);
        const lastObs = s.obs[s.obs.length - 1];
        if (!lastObs || lastObs.x < W + 140 - cfg.spacing) spawn(s, cfg, (lastObs?.x ?? W) + cfg.spacing);
      } else if (s.mode === 'ready' || s.mode === 'menu') {
        s.y = H / 2 - 40 + Math.sin(s.t * 0.08) * 10; s.rot = 0;
      } else if (s.mode === 'over') {
        if (s.y < H + 120) { s.vy = Math.min(MAX_FALL * 1.4, s.vy + GRAVITY * dt); s.y += s.vy * dt; s.rot = Math.min(2.2, s.rot + 0.09 * dt); } // tumbles off the screen
      }
      if (s.flapT > 0) s.flapT -= dt;
      // Dubai traffic: cars cruise by in both lanes
      if (s.city === 'dubai') {
        for (const lane of [0, 1] as const) { s.nextCar[lane] -= dt; if (s.nextCar[lane] <= 0) { s.cars.push(newCar(lane)); s.nextCar[lane] = 45 + Math.random() * 110; } }
        for (const car of s.cars) car.x += car.vx * dt;
        s.cars = s.cars.filter(car => car.x > -220 && car.x < W + 220);
      } else if (s.cars.length) s.cars = [];

      /* Tehran: air strikes in the distance */
      if (s.city === 'tehran') {
        s.nextBlast -= dt;
        if (s.nextBlast <= 0) {
          const big = Math.random() < 0.35;
          const near = s.obs.find(o => o.damaged && o.x > 60 && o.x < W - 60);
          const bx = near && Math.random() < 0.3 ? near.x + near.w / 2 : 30 + Math.random() * (W - 60);
          const by = near && bx === near.x + near.w / 2 ? near.gapY + CITIES.tehran.gap / 2 + 20 : 400 + Math.random() * 180;
          s.blasts.push({ x: bx, y: by, t: 0, max: big ? 70 : 45, size: big ? 1 : 0.6 });
          for (let i = 0; i < (big ? 26 : 12); i++) s.parts.push({ x: bx, y: by, vx: (Math.random() - 0.5) * 7, vy: -Math.random() * 7, life: 0, max: 50 + Math.random() * 30, size: 2 + Math.random() * 3, color: ['#f7892a', '#ffd34d', '#5a4a40', '#b4a596'][Math.floor(Math.random() * 4)], kind: 'debris' });
          if (big && !reduced.current) { s.shake = Math.max(s.shake, 9); s.flash = Math.max(s.flash, 0.32); }
          play('boom', big);
          s.nextBlast = 70 + Math.random() * 110;
        }
      }
      for (const b of s.blasts) {
        b.t += dt;
        if (b.t % 6 < dt) s.parts.push({ x: b.x + (Math.random() - 0.5) * 30, y: b.y - 10, vx: (Math.random() - 0.5) * 0.6, vy: -0.6 - Math.random() * 0.6, life: 0, max: 140, size: 14 + Math.random() * 16 * b.size, color: 'smoke', kind: 'smoke' });
      }
      s.blasts = s.blasts.filter(b => b.t < b.max);
      for (const p of s.parts) { p.life += dt; p.x += (p.vx - (moving && p.kind !== 'spark' ? speed * 0.6 : 0)) * dt; p.y += p.vy * dt; if (p.kind === 'debris') p.vy += 0.2 * dt; if (p.kind === 'smoke') p.size += 0.15 * dt; }
      s.parts = s.parts.filter(p => p.life < p.max).slice(-260);
      s.shake *= Math.pow(0.86, dt); s.flash *= Math.pow(0.9, dt);

      /* ---------- draw ---------- */
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.save();
      if (s.shake > 0.3) ctx.translate((Math.random() - 0.5) * s.shake, (Math.random() - 0.5) * s.shake);
      const n = s.night, c = s.city, L = (layers.current[c] ??= buildLayers(c));
      const sky = ctx.createLinearGradient(0, 0, 0, GROUND); sky.addColorStop(0, col(c, 'skyTop', n)); sky.addColorStop(1, col(c, 'skyBot', n));
      ctx.fillStyle = sky; ctx.fillRect(-20, -20, W + 40, H + 40);
      if (n > 0.05) { const r = rng(7); for (let i = 0; i < 46; i++) { const tw = 0.6 + 0.4 * Math.sin(s.t * 0.05 + i); ctx.globalAlpha = n * tw; ctx.fillStyle = '#fff6d8'; const sx = r() * W, sy = r() * 380, sz = 1.5 + r() * 2; ctx.beginPath(); ctx.moveTo(sx, sy - sz * 2); ctx.lineTo(sx + sz * 0.6, sy); ctx.lineTo(sx, sy + sz * 2); ctx.lineTo(sx - sz * 0.6, sy); ctx.fill(); } ctx.globalAlpha = 1; }
      // paper sun / moon
      ctx.save(); shadow(ctx, 12, 3, 6);
      if (n < 0.98) { ctx.globalAlpha = 1 - n; ctx.fillStyle = c === 'tehran' ? '#ffcf7a' : '#ffd166'; ctx.beginPath(); ctx.arc(370, 130, 40, 0, Math.PI * 2); ctx.fill(); }
      if (n > 0.02) { ctx.globalAlpha = n; ctx.drawImage(moonCanvas(), 340, 90); }
      ctx.restore(); ctx.globalAlpha = 1;
      // paper clouds
      ctx.save(); shadow(ctx, 10, 2, 5); ctx.fillStyle = col(c, 'cloud', n);
      for (let i = 0; i < 4; i++) { const cx = ((i * 170 - s.dist * 0.08) % (W + 200) + W + 200) % (W + 200) - 100, cy = 70 + i * 55; ctx.beginPath(); for (const [ex, ey, rx, ry] of [[0, 0, 46, 15], [26, -9, 28, 14], [-24, -4, 24, 11]]) { ctx.moveTo(cx + ex + rx, cy + ey); ctx.ellipse(cx + ex, cy + ey, rx, ry, 0, 0, Math.PI * 2); } ctx.fill(); }
      ctx.restore();
      const tile = (img: [HTMLCanvasElement, HTMLCanvasElement], speedF: number) => {
        const off = -((s.dist * speedF) % (W * 2));
        for (const [i, a] of [[0, 1 - n], [1, n]] as const) { if (a < 0.02) continue; ctx.globalAlpha = a; ctx.drawImage(img[i], off, 0, W * 2, H); ctx.drawImage(img[i], off + W * 2, 0, W * 2, H); }
        ctx.globalAlpha = 1;
      };
      tile(L.far, 0.15);
      if (c === 'tehran') drawFires(ctx, -((s.dist * 0.15) % (W * 2)), s.t, n);
      // air strikes: layered paper bursts behind the city
      for (const b of s.blasts) {
        const k = b.t / b.max, grow = Math.min(1, k * 4), R = (34 + 80 * b.size) * grow * (1 - k * 0.25);
        ctx.save(); ctx.globalAlpha = Math.min(1, (1 - k) * 1.6); shadow(ctx, 10, 3, 5, 'rgba(90,20,0,.35)');
        for (const [cc, sc] of [['#d8342a', 1], ['#f7892a', 0.74], ['#ffd34d', 0.48], ['#fff6d0', 0.22]] as [string, number][]) {
          ctx.fillStyle = cc; ctx.beginPath(); const spikes = 11, rr = R * sc;
          for (let i = 0; i <= spikes * 2; i++) { const ang = (i / (spikes * 2)) * Math.PI * 2 + b.x, rad = i % 2 ? rr * 0.62 : rr; ctx.lineTo(b.x + Math.cos(ang) * rad, b.y + Math.sin(ang) * rad); }
          ctx.closePath(); ctx.fill(); noShadow(ctx);
        }
        ctx.restore();
      }
      for (const p of s.parts) if (p.kind === 'smoke') { // paper smoke puffs (darker disc offset = paper shadow)
        const a = Math.min(1, (1 - p.life / p.max) * 1.4); ctx.globalAlpha = a;
        ctx.fillStyle = n > 0.5 ? '#160f10' : '#4a3f3c'; ctx.beginPath(); ctx.arc(p.x + 2, p.y + 4, p.size, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = n > 0.5 ? '#2e2426' : '#7a6e6a'; ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
      tile(L.mid, 0.4);
      // obstacles & articles
      for (const o of s.obs) drawObstacle(ctx, c, o, cfg.gap, n, s.t);
      for (const it of s.items) if (!it.taken) drawArticle(ctx, it, s.t);
      // paper ground strip
      ctx.save(); shadow(ctx, 12, 0, -4, 'rgba(45,30,15,.3)'); ctx.fillStyle = col(c, 'ground', n); ctx.fillRect(-20, GROUND, W + 40, H - GROUND + 20); ctx.restore();
      ctx.fillStyle = col(c, 'groundEdge', n); ctx.fillRect(-20, GROUND, W + 40, 7);
      const go = -(s.dist % 48);
      if (c === 'dubai') { ctx.fillStyle = n > 0.5 ? '#c9b26a' : '#f4d35e'; for (let x = go - 48; x < W; x += 48) ctx.fillRect(x, GROUND + 40, 26, 5); }
      else { ctx.fillStyle = mix(c === 'jerusalem' ? '#dcb877' : c === 'cairo' ? '#c49c68' : '#6a5c52', c === 'jerusalem' ? '#454060' : c === 'cairo' ? '#3e3448' : '#231c1a', n); for (let x = go - 48; x < W + 48; x += 48) { ctx.fillRect(x + 4, GROUND + 16, 40, 22); ctx.fillRect(x + 28, GROUND + 46, 40, 22); } }
      if (c === 'dubai') for (const lane of [0, 1]) for (const car of s.cars) if (car.lane === lane) drawCar(ctx, car, s.t, n);
      if (c === 'cairo') { const fo = -(s.dist % 300); for (let x = fo - 300; x < W + 120; x += 300) drawMarket(ctx, x + 40, s.t, n); }
      if (c === 'jerusalem') { const fo = -(s.dist % 240); for (let x = fo - 240; x < W + 60; x += 240) drawFlag(ctx, x + 90, s.t, n); }
      if (c === 'tehran') { ctx.fillStyle = n > 0.5 ? '#141010' : '#3a302c'; const r = rng(11); for (let i = 0; i < 12; i++) { const x = ((r() * W * 2 - s.dist) % (W + 40) + W + 40) % (W + 40) - 20; ctx.beginPath(); ctx.moveTo(x, GROUND + 12 + r() * 50); ctx.lineTo(x + 8 + r() * 8, GROUND + 6 + r() * 50); ctx.lineTo(x + 14, GROUND + 16 + r() * 50); ctx.fill(); } }
      // sparks & debris (little paper bits)
      for (const p of s.parts) if (p.kind !== 'smoke') { ctx.globalAlpha = 1 - p.life / p.max; ctx.fillStyle = p.color; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.life * 0.2); ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.7); ctx.restore(); }
      ctx.globalAlpha = 1;
      // the bird, with a paper shadow
      if (birdImg.current) {
        const bw = 128, bh = bw * (birdImg.current.height / birdImg.current.width);
        ctx.save(); ctx.translate(BIRD_X, s.y); ctx.rotate(s.rot);
        const squash = s.flapT > 0 ? 0.82 + 0.18 * (1 - s.flapT / 10) : 1;
        ctx.scale(1, squash); shadow(ctx, 8, 3, 6, 'rgba(30,20,10,.4)');
        ctx.drawImage(birdImg.current, -bw * 0.84, -bh * 0.62, bw, bh);
        if (n > 0.02 && birdOutline.current) { // dark mode: thin white outline
          noShadow(ctx); ctx.globalAlpha = n; const k = bw / birdImg.current.width, p = 4 * k;
          ctx.drawImage(birdOutline.current, -bw * 0.84 - p, -bh * 0.62 - p, bw + p * 2, bh + p * 2); ctx.globalAlpha = 1;
        }
        ctx.restore();
      }
      if (grain.current) { ctx.globalCompositeOperation = 'multiply'; ctx.drawImage(grain.current, 0, 0); ctx.globalCompositeOperation = 'source-over'; }
      if (s.flash > 0.01) { ctx.fillStyle = `rgba(255,230,190,${s.flash})`; ctx.fillRect(-20, -20, W + 40, H + 40); }
      ctx.restore();
      // HUD
      if (s.mode === 'play' || s.mode === 'ready' || s.mode === 'paused') {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.font = '900 54px Merriweather, Georgia, serif'; ctx.textAlign = 'center'; shadow(ctx, 6, 3, 5, 'rgba(30,20,10,.45)'); ctx.fillStyle = '#fffdf6';
        ctx.fillText(String(s.score), W / 2, 86); noShadow(ctx);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    const vis = () => { last = performance.now(); if (document.hidden) pause(true); }; // switching tabs or apps pauses; no time jump on return
    document.addEventListener('visibilitychange', vis);
    return () => { cancelAnimationFrame(raf); document.removeEventListener('visibilitychange', vis); };
  }, [gameOver, pause]);

  /* controls: Space on computers, tap on phones */
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName; if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const s = g.current;
      if ((e.key === 'p' || e.key === 'P' || e.key === 'Escape') && (s.mode === 'play' || s.mode === 'paused')) { e.preventDefault(); pause(s.mode === 'play'); return; }
      if (e.code !== 'Space' && e.key !== ' ') return;
      if (s.mode === 'paused') { e.preventDefault(); pause(false); return; }
      if (tag === 'BUTTON' && (s.mode === 'menu' || s.mode === 'over')) return; // let Space press the focused button
      e.preventDefault();
      if (s.mode === 'over') { if (performance.now() - s.overAt > 700) start(s.city); return; }
      if (s.mode === 'menu') return;
      flap();
    };
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key);
  }, [flap, start, pause]);

  const shareText = `I scored ${score} in Flapping Trogon over ${CITIES[city].name}${articles ? ` and grabbed ${articles} article${articles === 1 ? '' : 's'}` : ''}. Can you beat it?`;
  const e = encodeURIComponent;

  return (
    <div className="ft">
      <div className="ft-stage" onPointerDown={ev => { if ((ev.target as HTMLElement).closest('button,a')) return; ev.preventDefault(); flap(); }}>
        <canvas ref={canvas} className="ft-canvas" tabIndex={0} aria-label={`Flapping Trogon game. ${mode === 'play' ? `Score ${score}.` : ''} Press Space or tap to flap, P to pause.`} />
        <button className="ft-mute" onClick={() => { const m = !muted; setMuted(m); mutedRef.current = m; try { localStorage.setItem('games-muted', m ? '1' : '0'); } catch {} }} aria-label={muted ? 'Turn sound on' : 'Mute sound'} aria-pressed={!muted}>{muted ? '🔇' : '🔊'}</button>
        {(mode === 'play' || mode === 'paused') && <button className="ft-back ss-pause" onClick={() => pause(mode === 'play')}>{mode === 'play' ? 'Pause' : 'Resume'}</button>}
        {mode === 'paused' && <div className="ft-overlay ft-over"><h2>Paused</h2><div className="ft-btns"><button className="btn" onClick={() => pause(false)}>Resume</button><button className="btn ghost" onClick={() => { g.current.mode = 'menu'; setMode('menu'); }}>Quit</button></div></div>}
        {mode === 'play' && articles > 0 && <div className="ft-arts" aria-hidden="true">📰 {articles}</div>}
        {mode === 'menu' && (
          <div className="ft-overlay">
            <h2>Flapping Trogon</h2>
            <p>Fly the Trogon through the city. Grab articles (+5), clear each gap (+1).</p>
            <div className="ft-cities" onMouseLeave={() => { if (g.current.mode === 'menu') g.current.city = city; }}>
              {(Object.keys(CITIES) as City[]).map(c => (
                <button key={c} className={`ft-city ft-${c}`} onClick={() => start(c)} onMouseEnter={() => preview(c)} onFocus={() => preview(c)}>
                  <strong>{CITIES[c].name}</strong><span>{CITIES[c].level}</span><small>Your best: {best[c] ?? 0}</small>
                </button>))}
            </div>
            <p className="ft-keys">Press <kbd>Space</kbd> or tap to flap</p>
          </div>
        )}
        {mode === 'ready' && <div className="ft-overlay ft-ready"><p><strong>{CITIES[city].name}</strong> · {CITIES[city].level}</p><p className="ft-tap">Press <kbd>Space</kbd> or tap to start</p>
          <button className="ft-back" onClick={() => { g.current.mode = 'menu'; setMode('menu'); }}>← Change city</button></div>}
        {mode === 'over' && (
          <div className="ft-overlay ft-over">
            <h2>{newBest ? 'New personal best!' : 'Game over'}</h2>
            <div className="ft-scores"><div><span>Score</span><strong>{score}</strong></div><div><span>Best · {CITIES[city].name}</span><strong>{best[city] ?? score}</strong></div><div><span>Articles</span><strong>{articles}</strong></div></div>
            <div className="ft-btns">
              <button className="btn" onClick={() => start(city)}>Play again</button>
              <button className="btn ghost" onClick={() => { g.current.mode = 'menu'; setMode('menu'); }}>Change city</button>
            </div>
            <div className="ft-share">
              <span>Share your score</span>
              <a href={`https://wa.me/?text=${e(shareText + ' ' + shareUrl)}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>
              <a href={`https://twitter.com/intent/tweet?text=${e(shareText)}&url=${e(shareUrl)}`} target="_blank" rel="noopener noreferrer">X</a>
              <button onClick={async () => { if (navigator.share) { try { await navigator.share({ text: shareText, url: shareUrl }); return; } catch {} } await navigator.clipboard.writeText(`${shareText} ${shareUrl}`); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>{copied ? 'Copied' : 'Copy'}</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
