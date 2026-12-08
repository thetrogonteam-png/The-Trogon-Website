'use client';
import { useCallback, useEffect, useRef, useState } from 'react';

/* ============================================================
   Flappy Trogon. Fly the Trogon over Jerusalem, Dubai and Tehran.
   Everything is drawn in code (no image assets except the bird).
   ============================================================ */

type City = 'jerusalem' | 'dubai' | 'tehran';
type Mode = 'menu' | 'ready' | 'play' | 'over';
const W = 480, H = 720, GROUND = 640, BIRD_X = 150;
const CITIES: Record<City, { name: string; level: string; gap: number; speed: number; spacing: number; ramp: number }> = {
  jerusalem: { name: 'Jerusalem', level: 'Easy', gap: 205, speed: 2.5, spacing: 255, ramp: 0.004 },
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

/* ---------- city palettes (day / night) ---------- */
const PAL = {
  jerusalem: { skyTop: ['#7cc4ef', '#0f1638'], skyBot: ['#ffe3b0', '#3c2f5c'], far: ['#c9b48a', '#4a4366'], mid: ['#e6d3a8', '#6b6080'], hill: ['#a9b37a', '#2f3a3f'], ground: ['#d8c59a', '#5c5468'] },
  dubai: { skyTop: ['#3fa9f5', '#070d2b'], skyBot: ['#ffe9c9', '#1f2a5a'], far: ['#8fb3cf', '#1b2547'], mid: ['#6fa8d6', '#24345e'], hill: ['#f1d7a4', '#3a3352'], ground: ['#3b3f45', '#1d1f26'] },
  tehran: { skyTop: ['#e89a5a', '#1a0d12'], skyBot: ['#f7cf9a', '#4a1f14'], far: ['#8a7466', '#2d1d1e'], mid: ['#9a8a7c', '#3b2c2a'], hill: ['#c9b6a6', '#3a2e30'], ground: ['#6b5f57', '#2a2220'] },
} as const;
const col = (c: City, k: keyof typeof PAL.jerusalem, night: number) => mix(PAL[c][k][0], PAL[c][k][1], night);

/* ---------- background layers (pre-rendered, day + night) ---------- */
type Layers = { far: [HTMLCanvasElement, HTMLCanvasElement]; mid: [HTMLCanvasElement, HTMLCanvasElement] };
function makeCanvas(w: number, h: number) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

function drawWindows(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: () => number, night: boolean, dayColor: string, cell = 9) {
  for (let yy = y + 6; yy < y + h - 4; yy += cell + 3) for (let xx = x + 4; xx < x + w - 6; xx += cell) {
    if (night) { ctx.fillStyle = r() < 0.45 ? `rgba(255,${200 + Math.floor(r() * 40)},120,${0.75 + r() * 0.25})` : 'rgba(20,24,40,.5)'; }
    else ctx.fillStyle = dayColor;
    ctx.fillRect(xx, yy, cell - 4, cell - 3);
  }
}

function buildLayers(city: City): Layers {
  const LW = W * 2;
  const make = (night: boolean): [HTMLCanvasElement, HTMLCanvasElement] => {
    const n = night ? 1 : 0;
    const far = makeCanvas(LW, H), mid = makeCanvas(LW, H);
    const f = far.getContext('2d')!, m = mid.getContext('2d')!;
    const r = rng(city.length * 977 + (night ? 3 : 1));
    /* far: hills/mountains + landmarks */
    f.fillStyle = col(city, 'hill', n);
    f.beginPath(); f.moveTo(0, GROUND);
    if (city === 'tehran') { // Alborz mountains
      for (let x = 0; x <= LW; x += 60) f.lineTo(x, 330 + Math.sin(x * 0.011) * 40 + Math.cos(x * 0.023) * 30);
      f.lineTo(LW, GROUND); f.fill();
      f.fillStyle = night ? 'rgba(220,220,240,.35)' : 'rgba(255,255,255,.85)';
      for (let x = 0; x <= LW; x += 60) { const y = 330 + Math.sin(x * 0.011) * 40 + Math.cos(x * 0.023) * 30; if (y < 330) { f.beginPath(); f.moveTo(x - 22, y + 18); f.lineTo(x, y); f.lineTo(x + 22, y + 18); f.fill(); } }
    } else {
      for (let x = 0; x <= LW; x += 40) f.lineTo(x, (city === 'dubai' ? 560 : 470) + Math.sin(x * 0.008) * 18 + Math.sin(x * 0.03) * 6);
      f.lineTo(LW, GROUND); f.fill();
    }
    if (city === 'dubai') { // the Gulf
      const sea = f.createLinearGradient(0, 560, 0, GROUND); sea.addColorStop(0, night ? '#13204a' : '#49b6d9'); sea.addColorStop(1, night ? '#0a1230' : '#1b7fae');
      f.fillStyle = sea; f.fillRect(0, 575, LW, GROUND - 575);
    }
    const farCol = col(city, 'far', n);
    // generic far skyline
    for (let x = 0; x < LW; x += 26 + r() * 30) {
      const bw = 22 + r() * 34, bh = (city === 'dubai' ? 90 : 50) + r() * (city === 'dubai' ? 170 : 90);
      f.fillStyle = farCol; f.fillRect(x, GROUND - 40 - bh, bw, bh + 40);
      if (night) drawWindows(f, x, GROUND - 40 - bh, bw, bh, r, true, '', 8);
    }
    // landmarks (twice, for seamless tiling)
    for (const ox of [0, W]) {
      if (city === 'jerusalem') {
        // Old City wall
        f.fillStyle = mix('#d9c49a', '#5b5370', n); f.fillRect(ox, 548, W, 60);
        for (let x = ox; x < ox + W; x += 16) f.fillRect(x, 540, 9, 10);
        // Dome of the Rock
        const dx = ox + 150; f.fillStyle = mix('#3c7fc1', '#2b3c6b', n); f.fillRect(dx - 52, 488, 104, 62);
        f.fillStyle = mix('#ffffff', '#8890b0', n); for (let i = 0; i < 6; i++) f.fillRect(dx - 46 + i * 16, 500, 9, 20);
        f.fillStyle = mix('#3c7fc1', '#2b3c6b', n); f.fillRect(dx - 30, 462, 60, 28);
        const gold = f.createRadialGradient(dx - 10, 430, 4, dx, 452, 38); gold.addColorStop(0, night ? '#ffe6a0' : '#fff2b8'); gold.addColorStop(1, night ? '#b8862a' : '#e0a21c');
        f.fillStyle = gold; f.beginPath(); f.arc(dx, 464, 34, Math.PI, 0); f.fill();
        f.fillStyle = mix('#c9a24a', '#8a6a2a', n); f.fillRect(dx - 1.5, 420, 3, 12);
        // Tower of David
        const tx = ox + 360; f.fillStyle = mix('#e2cfa5', '#655c78', n); f.fillRect(tx - 14, 430, 28, 120); f.fillRect(tx - 22, 470, 44, 80);
        f.beginPath(); f.arc(tx, 430, 14, Math.PI, 0); f.fill(); f.fillRect(tx - 1, 404, 2, 14);
        f.fillStyle = night ? '#ffd27a' : 'rgba(80,60,30,.55)'; for (let i = 0; i < 4; i++) f.fillRect(tx - 3, 444 + i * 22, 6, 10);
        // cypress trees
        f.fillStyle = mix('#3f6b3a', '#1c2b25', n); for (let i = 0; i < 6; i++) { const cx = ox + 40 + i * 80 + r() * 20; f.beginPath(); f.ellipse(cx, 560, 7, 26, 0, 0, Math.PI * 2); f.fill(); }
      } else if (city === 'dubai') {
        // Burj Khalifa
        const bx = ox + 150; f.fillStyle = mix('#b9d3e6', '#3a4f7e', n);
        const steps = [[46, 600], [38, 520], [30, 430], [22, 330], [14, 240], [8, 170]];
        for (const [w2, y] of steps) f.fillRect(bx - w2 / 2, y, w2, GROUND - y);
        f.fillRect(bx - 2, 90, 4, 90);
        if (night) { f.fillStyle = 'rgba(255,240,200,.8)'; for (let y = 180; y < 600; y += 12) f.fillRect(bx - 1, y, 2, 5); f.fillStyle = '#ff4d4d'; f.beginPath(); f.arc(bx, 90, 3, 0, 7); f.fill(); }
        // Burj Al Arab (sail)
        const sx = ox + 370; f.fillStyle = mix('#f4f7fb', '#5c6a92', n);
        f.beginPath(); f.moveTo(sx - 22, 580); f.lineTo(sx - 22, 400); f.quadraticCurveTo(sx + 50, 440, sx + 34, 580); f.closePath(); f.fill();
        f.strokeStyle = mix('#9fb3c8', '#2a3456', n); f.lineWidth = 3; f.beginPath(); f.moveTo(sx - 22, 400); f.lineTo(sx - 22, 380); f.stroke();
        // palms
        f.strokeStyle = mix('#7a5a32', '#2a2230', n); f.fillStyle = mix('#3f8f4a', '#1d3a2c', n); f.lineWidth = 3;
        for (let i = 0; i < 5; i++) { const px = ox + 30 + i * 95 + r() * 15; f.beginPath(); f.moveTo(px, 580); f.quadraticCurveTo(px + 4, 560, px + 2, 540); f.stroke(); for (let a = 0; a < 5; a++) { f.beginPath(); f.ellipse(px + 2 + Math.cos(a * 1.25) * 10, 540 + Math.sin(a * 1.25) * 4, 12, 3.5, a * 1.25, 0, 7); f.fill(); } }
      } else {
        // Milad Tower
        const mx = ox + 140; f.fillStyle = mix('#b7b0a8', '#4a3a38', n);
        f.fillRect(mx - 5, 300, 10, GROUND - 300); f.beginPath(); f.moveTo(mx - 26, GROUND); f.lineTo(mx - 5, 520); f.lineTo(mx + 5, 520); f.lineTo(mx + 26, GROUND); f.fill();
        f.beginPath(); f.ellipse(mx, 300, 34, 22, 0, 0, Math.PI * 2); f.fill(); f.fillRect(mx - 2, 200, 4, 82);
        if (night) { f.fillStyle = 'rgba(255,190,120,.85)'; f.fillRect(mx - 30, 298, 60, 4); }
        // Azadi Tower
        const ax = ox + 360; f.fillStyle = mix('#efe6d6', '#5a4a48', n);
        f.beginPath(); f.moveTo(ax - 60, GROUND - 30); f.quadraticCurveTo(ax - 28, 520, ax - 14, 460); f.lineTo(ax + 14, 460); f.quadraticCurveTo(ax + 28, 520, ax + 60, GROUND - 30); f.lineTo(ax + 34, GROUND - 30); f.quadraticCurveTo(ax, 540, ax - 34, GROUND - 30); f.closePath(); f.fill();
        f.fillRect(ax - 18, 450, 36, 12);
        // static smoke columns from earlier strikes
        for (let i = 0; i < 3; i++) { const sx = ox + 60 + i * 150 + r() * 40; const g = f.createLinearGradient(0, 300, 0, 560); g.addColorStop(0, 'rgba(40,30,30,0)'); g.addColorStop(1, night ? 'rgba(30,20,20,.65)' : 'rgba(60,50,50,.5)'); f.fillStyle = g; f.beginPath(); f.moveTo(sx - 10, 560); f.quadraticCurveTo(sx - 30, 420, sx + 20, 300); f.quadraticCurveTo(sx + 30, 430, sx + 14, 560); f.fill(); }
      }
    }
    /* mid layer: generic city blocks */
    const midCol = col(city, 'mid', n);
    for (let x = -10; x < LW; x += 40 + r() * 34) {
      const bw = 36 + r() * 44, bh = 40 + r() * (city === 'dubai' ? 120 : 70);
      const y = GROUND - bh;
      if (city === 'dubai') {
        const g = m.createLinearGradient(x, y, x + bw, y + bh); g.addColorStop(0, night ? '#2b3f73' : '#7fbbe6'); g.addColorStop(1, night ? '#16224a' : '#3f7fb5');
        m.fillStyle = g; m.fillRect(x, y, bw, bh);
        drawWindows(m, x, y, bw, bh, r, night, 'rgba(255,255,255,.25)', 10);
      } else {
        m.fillStyle = midCol; m.fillRect(x, y, bw, bh);
        if (city === 'jerusalem') { m.fillStyle = mix('#cdb88d', '#584e6c', n); for (let i = 0; i < bw; i += 12) m.fillRect(x + i, y - 5, 7, 6); if (r() < 0.3) { m.beginPath(); m.arc(x + bw / 2, y, bw / 4, Math.PI, 0); m.fill(); } }
        drawWindows(m, x, y, bw, bh, r, night, city === 'jerusalem' ? 'rgba(90,70,40,.35)' : 'rgba(40,35,35,.35)', 11);
        if (city === 'tehran' && r() < 0.35) { m.fillStyle = col(city, 'hill', n); m.beginPath(); m.moveTo(x + bw * 0.3, y); m.lineTo(x + bw * 0.5, y + 14); m.lineTo(x + bw * 0.7, y + 4); m.lineTo(x + bw * 0.8, y); m.fill(); }
      }
    }
    return [far, mid];
  };
  const d = make(false), nn = make(true);
  return { far: [d[0], nn[0]], mid: [d[1], nn[1]] };
}

/* ---------- obstacles ---------- */
function drawObstacle(ctx: CanvasRenderingContext2D, city: City, o: Obstacle, gap: number, night: number, t: number) {
  const top = o.gapY - gap / 2, bot = o.gapY + gap / 2;
  const r = rng(o.seed);
  const segs: [number, number, boolean][] = [[0, top, true], [bot, GROUND, false]];
  for (const [y0, y1, isTop] of segs) {
    const x = o.x, w = o.w, h = y1 - y0;
    ctx.save();
    if (city === 'jerusalem') {
      // limestone tower with crenellated end
      const g = ctx.createLinearGradient(x, 0, x + w, 0); g.addColorStop(0, mix('#f1e2bd', '#8a7f9a', night)); g.addColorStop(1, mix('#cdb586', '#5a5070', night));
      ctx.fillStyle = g; ctx.fillRect(x, y0, w, h);
      ctx.strokeStyle = mix('#b59f72', '#463e58', night); ctx.lineWidth = 1;
      for (let y = y0 + 4; y < y1; y += 14) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.stroke(); const off = ((y - y0) / 14) % 2 ? 0 : w / 3; for (let xx = x + off; xx < x + w; xx += w / 1.5) { ctx.beginPath(); ctx.moveTo(xx, y); ctx.lineTo(xx, y + 14); ctx.stroke(); } }
      const capY = isTop ? y1 - 16 : y0;
      ctx.fillStyle = mix('#e8d6ab', '#7a6f8e', night); ctx.fillRect(x - 6, capY, w + 12, 16);
      for (let i = 0; i < 4; i++) ctx.fillRect(x - 6 + i * ((w + 12) / 3.5), isTop ? y1 : y0 - 9, (w + 12) / 7, 9);
      if (o.landmark && !isTop) { // Tower of David style dome
        ctx.fillStyle = mix('#e0cba0', '#6f6585', night); ctx.beginPath(); ctx.arc(x + w / 2, y0 - 9, w / 3, Math.PI, 0); ctx.fill(); ctx.fillRect(x + w / 2 - 1, y0 - 9 - w / 3 - 10, 2, 10);
      }
      ctx.fillStyle = night ? 'rgba(255,214,130,.9)' : 'rgba(80,60,30,.55)';
      for (let y = isTop ? y1 - 50 : y0 + 30; isTop ? y > y0 : y < y1; y += isTop ? -46 : 46) ctx.fillRect(x + w / 2 - 3, y, 6, 14);
    } else if (city === 'dubai') {
      const g = ctx.createLinearGradient(x, 0, x + w, 0); g.addColorStop(0, mix('#a8dcf7', '#3a5a9a', night)); g.addColorStop(0.55, mix('#4a98d4', '#1e3168', night)); g.addColorStop(1, mix('#2a6aa6', '#121d44', night));
      ctx.fillStyle = g;
      if (o.landmark && !isTop) { // stepped, Burj-style
        const steps = 4; for (let i = 0; i < steps; i++) { const sw = w * (1 - i * 0.18); ctx.fillRect(x + (w - sw) / 2, y0 + (h * i) / steps, sw, y1 - (y0 + (h * i) / steps)); }
      } else ctx.fillRect(x, y0, w, h);
      ctx.fillStyle = night ? 'rgba(255,236,170,.75)' : 'rgba(255,255,255,.28)';
      for (let y = y0 + 8; y < y1 - 4; y += 12) for (let xx = x + 6; xx < x + w - 6; xx += 10) if (!night || r() < 0.5) ctx.fillRect(xx, y, 5, 6);
      ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.beginPath(); ctx.moveTo(x + w * 0.15, y0); ctx.lineTo(x + w * 0.35, y0); ctx.lineTo(x + w * 0.05, y1); ctx.lineTo(x, y1); ctx.fill();
      ctx.fillStyle = mix('#dbe8f2', '#45507a', night); ctx.fillRect(x - 4, isTop ? y1 - 10 : y0, w + 8, 10);
      if (isTop) { ctx.fillStyle = mix('#c9d6e2', '#3a4468', night); ctx.beginPath(); ctx.ellipse(x + w / 2, y1, w / 2 + 8, 6, 0, 0, Math.PI * 2); ctx.fill(); }
    } else {
      // Tehran: concrete blocks, some damaged by blasts
      ctx.fillStyle = mix('#a89a8c', '#463936', night); ctx.fillRect(x, y0, w, h);
      ctx.fillStyle = mix('#8d7f72', '#382d2b', night); for (let y = y0 + 10; y < y1; y += 22) ctx.fillRect(x - 3, y, w + 6, 4); // balconies
      for (let y = y0 + 14; y < y1 - 6; y += 22) for (let xx = x + 7; xx < x + w - 8; xx += 14) {
        ctx.fillStyle = night ? (r() < 0.25 ? 'rgba(255,170,90,.85)' : 'rgba(15,10,10,.8)') : (r() < 0.15 ? '#2a201e' : 'rgba(40,50,60,.55)'); ctx.fillRect(xx, y, 8, 10);
      }
      if (o.damaged) {
        // jagged broken end + scorch + cracks + fire
        const edge = isTop ? y1 : y0; const dir = isTop ? -1 : 1;
        ctx.fillStyle = '#00000000'; ctx.globalCompositeOperation = 'destination-out';
        ctx.beginPath(); ctx.moveTo(x - 4, edge); for (let i = 0; i <= 6; i++) ctx.lineTo(x + (w * i) / 6, edge + dir * (6 + r() * 26)); ctx.lineTo(x + w + 4, edge); ctx.closePath(); ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
        const sc = ctx.createLinearGradient(0, edge, 0, edge + dir * 60); sc.addColorStop(0, 'rgba(20,10,8,.75)'); sc.addColorStop(1, 'rgba(20,10,8,0)'); ctx.fillStyle = sc; ctx.fillRect(x, Math.min(edge, edge + dir * 60), w, 60);
        ctx.strokeStyle = 'rgba(25,15,12,.7)'; ctx.lineWidth = 1.5; ctx.beginPath(); let cx = x + w * (0.3 + r() * 0.4), cy = edge + dir * 20; ctx.moveTo(cx, cy); for (let i = 0; i < 5; i++) { cx += (r() - 0.5) * 16; cy += dir * (12 + r() * 12); ctx.lineTo(cx, cy); } ctx.stroke();
        ctx.strokeStyle = '#5a4a40'; ctx.lineWidth = 2; for (let i = 0; i < 3; i++) { const rx = x + 8 + r() * (w - 16); ctx.beginPath(); ctx.moveTo(rx, edge + dir * 18); ctx.lineTo(rx + (r() - 0.5) * 10, edge - dir * 6); ctx.stroke(); } // rebar
        for (let i = 0; i < 3; i++) { // flames
          const fx = x + 10 + ((i + 0.5) * (w - 20)) / 3, fh = 12 + Math.sin(t * 0.25 + i * 2 + o.seed) * 5 + r() * 4;
          const fg = ctx.createRadialGradient(fx, edge + dir * 12, 1, fx, edge + dir * 12 - dir * fh, fh); fg.addColorStop(0, 'rgba(255,240,150,.95)'); fg.addColorStop(0.5, 'rgba(255,120,30,.85)'); fg.addColorStop(1, 'rgba(200,40,10,0)');
          ctx.fillStyle = fg; ctx.beginPath(); ctx.ellipse(fx, edge + dir * 12 - (dir * fh) / 2, 7, fh, 0, 0, Math.PI * 2); ctx.fill();
        }
      } else {
        ctx.fillStyle = mix('#b8ab9d', '#52433f', night); ctx.fillRect(x - 4, isTop ? y1 - 10 : y0, w + 8, 10);
        if (o.landmark && !isTop) { ctx.fillStyle = mix('#c2b8ac', '#584845', night); ctx.beginPath(); ctx.ellipse(x + w / 2, y0 - 6, w / 2 + 6, 9, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillRect(x + w / 2 - 1.5, y0 - 34, 3, 26); }
      }
    }
    ctx.restore();
  }
}
/** Collision box (slightly forgiving at damaged, jagged ends). */
const solidOf = (o: Obstacle, gap: number) => ({ top: o.gapY - gap / 2 - (o.damaged ? 8 : 0), bot: o.gapY + gap / 2 + (o.damaged ? 8 : 0) });

/* ---------- articles to collect ---------- */
function drawArticle(ctx: CanvasRenderingContext2D, it: Item, t: number) {
  const bob = Math.sin(t * 0.08 + it.x * 0.05) * 4;
  const x = it.x, y = it.y + bob;
  const halo = ctx.createRadialGradient(x, y, 4, x, y, 30); halo.addColorStop(0, 'rgba(255,240,170,.75)'); halo.addColorStop(1, 'rgba(255,240,170,0)');
  ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(x, y, 30, 0, Math.PI * 2); ctx.fill();
  ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(t * 0.05 + it.x) * 0.12);
  ctx.fillStyle = '#ffffff'; roundRect(ctx, -14, -18, 28, 36, 3); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.fillStyle = '#0e6462'; ctx.fillRect(-14, -18, 28, 9);
  ctx.fillStyle = '#fff'; ctx.font = '700 8px Merriweather, Georgia, serif'; ctx.textAlign = 'center'; ctx.fillText('T', 0, -11);
  ctx.fillStyle = '#9aa3a3'; for (let i = 0; i < 4; i++) ctx.fillRect(-9, -4 + i * 5, i === 3 ? 10 : 18, 2);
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
export function FlappyTrogon({ initialBest, shareUrl }: { initialBest: Best; shareUrl: string }) {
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
    obs: [] as Obstacle[], items: [] as Item[], parts: [] as Particle[], blasts: [] as Blast[], nextBlast: 60,
    shake: 0, flash: 0, score: 0, arts: 0, speed: 2.5, night: 0, overAt: 0, seed: 1,
  });
  const layers = useRef<Partial<Record<City, Layers>>>({});
  const birdImg = useRef<HTMLCanvasElement | null>(null);
  const reduced = useRef(false);

  useEffect(() => { try { const m = localStorage.getItem('flappy-muted'); if (m === '0') { setMuted(false); mutedRef.current = false; } } catch {} reduced.current = matchMedia('(prefers-reduced-motion: reduce)').matches; }, []);
  const play = (k: keyof ReturnType<typeof makeSound>, arg?: boolean) => { if (mutedRef.current) return; try { sound.current ??= makeSound(); (sound.current[k] as any)(arg); } catch {} };

  /* colorful bird: logo silhouette painted like a real trogon (green back, red belly) */
  useEffect(() => {
    const img = new Image(); img.src = '/games/trogon-bird.png';
    img.onload = () => {
      const c = makeCanvas(img.width, img.height), x = c.getContext('2d')!;
      x.drawImage(img, 0, 0); x.globalCompositeOperation = 'source-atop';
      const gr = x.createLinearGradient(0, 0, 0, img.height); gr.addColorStop(0, '#13a07a'); gr.addColorStop(0.45, '#0e7a6a'); gr.addColorStop(0.7, '#0e6462'); gr.addColorStop(1, '#0a4d4b'); x.fillStyle = gr; x.fillRect(0, 0, img.width, img.height);
      x.fillStyle = '#e8383d'; x.beginPath(); x.ellipse(img.width * 0.83, img.height * 0.9, img.width * 0.09, img.height * 0.17, -0.2, 0, Math.PI * 2); x.fill(); // red belly
      x.fillStyle = '#f2c14e'; x.beginPath(); x.moveTo(img.width, img.height * 0.66); x.lineTo(img.width * 0.95, img.height * 0.6); x.lineTo(img.width * 0.95, img.height * 0.72); x.fill(); // beak
      x.globalCompositeOperation = 'source-over'; x.fillStyle = '#fff'; x.beginPath(); x.arc(img.width * 0.925, img.height * 0.62, 6, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#111'; x.beginPath(); x.arc(img.width * 0.93, img.height * 0.62, 3.2, 0, Math.PI * 2); x.fill();
      birdImg.current = c;
    };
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
  const start = useCallback((c: City) => { setCity(c); reset(c); g.current.mode = 'ready'; setMode('ready'); canvas.current?.focus(); }, [reset]);

  const gameOver = useCallback(async () => {
    const s = g.current; if (s.mode !== 'play') return;
    s.mode = 'over'; s.overAt = performance.now(); setMode('over'); play('hit');
    s.shake = reduced.current ? 0 : 14; s.flash = 0.5;
    const prev = bestRef.current[s.city] ?? 0;
    if (s.score > prev) { setBest(b => ({ ...b, [s.city]: s.score })); setNewBest(true); }
    fetch('/api/games/score', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ game: 'flappy-trogon', level: s.city, score: s.score }) })
      .then(r => r.json()).then(j => { if (j.best != null) setBest(b => ({ ...b, [s.city]: Math.max(j.best, b[s.city] ?? 0) })); }).catch(() => {});
  }, []);

  /* ---------- main loop ---------- */
  useEffect(() => {
    const cv = canvas.current!; const ctx = cv.getContext('2d')!;
    const dpr = Math.min(2, window.devicePixelRatio || 1); cv.width = W * dpr; cv.height = H * dpr;
    let raf = 0, last = performance.now();
    layers.current.jerusalem ??= buildLayers('jerusalem');
    const loop = (now: number) => {
      const dt = Math.max(0, Math.min(2.5, (now - last) / 16.667)); last = now;
      const s = g.current; s.t += dt;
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
        if (s.y + 14 < GROUND) { s.vy = Math.min(MAX_FALL, s.vy + GRAVITY * dt); s.y = Math.min(GROUND - 14, s.y + s.vy * dt); s.rot = Math.min(1.4, s.rot + 0.08 * dt); }
      }
      if (s.flapT > 0) s.flapT -= dt;

      /* Tehran: air strikes in the distance */
      if (s.city === 'tehran') {
        s.nextBlast -= dt;
        if (s.nextBlast <= 0) {
          const big = Math.random() < 0.35;
          const near = s.obs.find(o => o.damaged && o.x > 60 && o.x < W - 60);
          const bx = near && Math.random() < 0.3 ? near.x + near.w / 2 : 30 + Math.random() * (W - 60);
          const by = near && bx === near.x + near.w / 2 ? near.gapY + CITIES.tehran.gap / 2 + 20 : 400 + Math.random() * 180;
          s.blasts.push({ x: bx, y: by, t: 0, max: big ? 70 : 45, size: big ? 1 : 0.6 });
          for (let i = 0; i < (big ? 26 : 12); i++) s.parts.push({ x: bx, y: by, vx: (Math.random() - 0.5) * 7, vy: -Math.random() * 7, life: 0, max: 50 + Math.random() * 30, size: 2 + Math.random() * 3, color: Math.random() < 0.5 ? '#ffb347' : '#5a4a40', kind: 'debris' });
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
      if (n > 0.05) { ctx.fillStyle = `rgba(255,255,255,${0.8 * n})`; const r = rng(7); for (let i = 0; i < 70; i++) { const tw = 0.5 + 0.5 * Math.sin(s.t * 0.05 + i); ctx.globalAlpha = n * tw; ctx.fillRect(r() * W, r() * 380, 1.6, 1.6); } ctx.globalAlpha = 1; }
      // sun / moon
      ctx.globalAlpha = 1 - n; const sun = ctx.createRadialGradient(370, 130, 10, 370, 130, 90); sun.addColorStop(0, c === 'tehran' ? 'rgba(255,210,140,1)' : 'rgba(255,250,220,1)'); sun.addColorStop(0.3, 'rgba(255,230,160,.6)'); sun.addColorStop(1, 'rgba(255,230,160,0)'); ctx.fillStyle = sun; ctx.beginPath(); ctx.arc(370, 130, 90, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = n; ctx.save(); ctx.beginPath(); ctx.arc(370, 120, 26, 0, Math.PI * 2); ctx.clip(); ctx.fillStyle = '#f4f1e6'; ctx.beginPath(); ctx.arc(370, 120, 26, 0, Math.PI * 2); ctx.arc(382, 112, 24, 0, Math.PI * 2, true); ctx.fill('evenodd'); ctx.restore(); ctx.globalAlpha = 1;
      // clouds (day)
      if (n < 0.95) { ctx.fillStyle = c === 'tehran' ? `rgba(120,100,95,${0.5 * (1 - n)})` : `rgba(255,255,255,${0.85 * (1 - n)})`; for (let i = 0; i < 4; i++) { const cx = ((i * 170 - s.dist * 0.08) % (W + 200) + W + 200) % (W + 200) - 100, cy = 70 + i * 55; for (const [ex, ey, rx, ry] of [[0, 0, 46, 15], [26, -9, 28, 14], [-24, -4, 24, 11]]) { ctx.beginPath(); ctx.ellipse(cx + ex, cy + ey, rx, ry, 0, 0, Math.PI * 2); ctx.fill(); } } }
      const tile = (img: [HTMLCanvasElement, HTMLCanvasElement], speedF: number) => {
        const off = -((s.dist * speedF) % (W * 2));
        for (const [i, a] of [[0, 1 - n], [1, n]] as const) { if (a < 0.02) continue; ctx.globalAlpha = a; ctx.drawImage(img[i], off, 0, W * 2, H); ctx.drawImage(img[i], off + W * 2, 0, W * 2, H); }
        ctx.globalAlpha = 1;
      };
      tile(L.far, 0.15);
      // blasts behind the city
      for (const b of s.blasts) {
        const k = b.t / b.max, R = (30 + 90 * b.size) * Math.min(1, k * 3);
        const fb = ctx.createRadialGradient(b.x, b.y, 2, b.x, b.y, R);
        fb.addColorStop(0, `rgba(255,250,210,${(1 - k) * 0.95})`); fb.addColorStop(0.35, `rgba(255,160,40,${(1 - k) * 0.85})`); fb.addColorStop(1, 'rgba(200,40,10,0)');
        ctx.fillStyle = fb; ctx.beginPath(); ctx.arc(b.x, b.y, R, 0, 7); ctx.fill();
        if (k < 0.15) { ctx.strokeStyle = `rgba(255,255,255,${(0.15 - k) * 4})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(b.x, b.y, R * 1.6, 0, 7); ctx.stroke(); }
      }
      for (const p of s.parts) if (p.kind === 'smoke') { const a = (1 - p.life / p.max) * 0.55; ctx.fillStyle = n > 0.5 ? `rgba(25,18,18,${a})` : `rgba(70,60,58,${a})`; ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 7); ctx.fill(); }
      tile(L.mid, 0.4);
      if (c === 'tehran') { const glow = ctx.createLinearGradient(0, GROUND - 140, 0, GROUND); glow.addColorStop(0, 'rgba(255,90,30,0)'); glow.addColorStop(1, `rgba(255,90,30,${0.18 + 0.18 * n})`); ctx.fillStyle = glow; ctx.fillRect(0, GROUND - 140, W, 140); }
      // obstacles & articles
      for (const o of s.obs) drawObstacle(ctx, c, o, cfg.gap, n, s.t);
      for (const it of s.items) if (!it.taken) drawArticle(ctx, it, s.t);
      // ground
      ctx.fillStyle = col(c, 'ground', n); ctx.fillRect(-20, GROUND, W + 40, H - GROUND + 20);
      ctx.fillStyle = c === 'dubai' ? (n > 0.5 ? '#c9b26a' : '#f4d35e') : 'rgba(0,0,0,.18)';
      const go = -(s.dist % 40);
      if (c === 'dubai') for (let x = go; x < W; x += 40) ctx.fillRect(x, GROUND + 38, 22, 4);
      else for (let x = go; x < W + 40; x += 40) { ctx.fillRect(x, GROUND, 2, 26); ctx.fillRect(x + 20, GROUND + 26, 2, 26); ctx.fillRect(x - 20, GROUND + 25, 40, 2); }
      ctx.fillStyle = c === 'jerusalem' ? mix('#bda877', '#4a4458', n) : c === 'dubai' ? mix('#e9cf96', '#3a3352', n) : mix('#4d423c', '#1c1514', n); ctx.fillRect(-20, GROUND, W + 40, 6);
      if (c === 'tehran') { ctx.fillStyle = 'rgba(30,22,20,.6)'; const r = rng(11); for (let i = 0; i < 14; i++) { const x = ((r() * W * 2 - s.dist) % (W + 40) + W + 40) % (W + 40) - 20; ctx.fillRect(x, GROUND + 8 + r() * 60, 6 + r() * 10, 4 + r() * 5); } }
      // particles (sparks, debris)
      for (const p of s.parts) if (p.kind !== 'smoke') { ctx.globalAlpha = 1 - p.life / p.max; ctx.fillStyle = p.color; ctx.fillRect(p.x, p.y, p.size, p.size); }
      ctx.globalAlpha = 1;
      // bird
      if (birdImg.current) {
        const bw = 128, bh = bw * (birdImg.current.height / birdImg.current.width);
        ctx.save(); ctx.translate(BIRD_X, s.y); ctx.rotate(s.rot);
        const squash = s.flapT > 0 ? 0.82 + 0.18 * (1 - s.flapT / 10) : 1;
        ctx.scale(1, squash);
        ctx.drawImage(birdImg.current, -bw * 0.84, -bh * 0.62, bw, bh);
        ctx.restore();
      }
      if (s.flash > 0.01) { ctx.fillStyle = `rgba(255,230,190,${s.flash})`; ctx.fillRect(-20, -20, W + 40, H + 40); }
      ctx.restore();
      // HUD
      if (s.mode === 'play' || s.mode === 'ready') {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.font = '900 52px Merriweather, Georgia, serif'; ctx.textAlign = 'center'; ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.fillStyle = '#fff';
        ctx.strokeText(String(s.score), W / 2, 86); ctx.fillText(String(s.score), W / 2, 86);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    const vis = () => { last = performance.now(); }; // no time jump after switching tabs
    document.addEventListener('visibilitychange', vis);
    return () => { cancelAnimationFrame(raf); document.removeEventListener('visibilitychange', vis); };
  }, [gameOver]);

  /* controls: Space on computers, tap on phones */
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.code !== 'Space' && e.key !== ' ') return;
      const tag = (e.target as HTMLElement)?.tagName; if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const s = g.current;
      if (tag === 'BUTTON' && (s.mode === 'menu' || s.mode === 'over')) return; // let Space press the focused button
      e.preventDefault();
      if (s.mode === 'over') { if (performance.now() - s.overAt > 700) start(s.city); return; }
      if (s.mode === 'menu') return;
      flap();
    };
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key);
  }, [flap, start]);

  const shareText = `I scored ${score} in Flappy Trogon over ${CITIES[city].name}${articles ? ` and grabbed ${articles} article${articles === 1 ? '' : 's'}` : ''}. Can you beat it?`;
  const e = encodeURIComponent;

  return (
    <div className="ft">
      <div className="ft-stage" onPointerDown={ev => { if ((ev.target as HTMLElement).closest('button,a')) return; ev.preventDefault(); flap(); }}>
        <canvas ref={canvas} className="ft-canvas" tabIndex={0} aria-label={`Flappy Trogon game. ${mode === 'play' ? `Score ${score}.` : ''} Press Space or tap to flap.`} />
        <button className="ft-mute" onClick={() => { const m = !muted; setMuted(m); mutedRef.current = m; try { localStorage.setItem('flappy-muted', m ? '1' : '0'); } catch {} }} aria-label={muted ? 'Turn sound on' : 'Mute sound'} aria-pressed={!muted}>{muted ? '🔇' : '🔊'}</button>
        {mode === 'play' && articles > 0 && <div className="ft-arts" aria-hidden="true">📰 {articles}</div>}
        {mode === 'menu' && (
          <div className="ft-overlay">
            <h2>Flappy Trogon</h2>
            <p>Fly the Trogon through the city. Grab articles (+5), clear each gap (+1).</p>
            <div className="ft-cities">
              {(Object.keys(CITIES) as City[]).map(c => (
                <button key={c} className={`ft-city ft-${c}`} onClick={() => start(c)}>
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
