/* Shared paper cut-out look for the games (matched to Flapping Trogon):
   pieces are flat coloured paper that "pop out" with two shadows (a tight contact shadow under the edge
   and a wide soft one), and water is made of overlapping paper strips with wavy cut edges. */

type Ctx = CanvasRenderingContext2D;

/** Fill a shape as a popped-out paper piece. `lift` scales how far it stands off the layer below. */
export function popFill(ctx: Ctx, path: () => void, fill: string, lift = 1, night = false) {
  const set = (blur: number, dx: number, dy: number, a: number) => {
    ctx.shadowColor = night ? `rgba(0,0,8,${Math.min(0.85, a * 1.5)})` : `rgba(40,28,14,${a})`;
    ctx.shadowBlur = blur; ctx.shadowOffsetX = dx; ctx.shadowOffsetY = dy;
  };
  ctx.save();
  ctx.fillStyle = fill;
  set(10 * lift, 2 * lift, 5 * lift, 0.26); ctx.beginPath(); path(); ctx.fill(); // wide, soft: the piece floats
  set(1.5 * lift, 0.5 * lift, 1.2 * lift, 0.42); ctx.beginPath(); path(); ctx.fill(); // tight: the cut edge
  ctx.restore();
}

/** A faint lighter line along the top edge of a cut piece, where light catches the paper. */
export function paperLip(ctx: Ctx, x: number, y: number, w: number, night = false) {
  ctx.save(); ctx.strokeStyle = night ? 'rgba(255,255,255,.10)' : 'rgba(255,255,255,.45)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(x, y + 0.5); ctx.lineTo(x + w, y + 0.5); ctx.stroke(); ctx.restore();
}

/** Water as layers of cut paper: each strip has a scalloped top edge and casts a soft shadow upward-light, downward-dark. */
export function paperSea(ctx: Ctx, o: { x: number; y: number; w: number; h: number; band: number; start: number; shades: string[]; night: boolean; seed?: number }) {
  let r = (o.seed ?? 7) >>> 0; const rnd = () => ((r = (r * 1664525 + 1013904223) >>> 0) / 4294967296);
  ctx.save(); ctx.beginPath(); ctx.rect(o.x, o.y, o.w, o.h); ctx.clip();
  ctx.fillStyle = o.shades[0]; ctx.fillRect(o.x, o.y, o.w, o.h);
  let k = 0;
  for (let y = o.start; y < o.y + o.h + o.band; y += o.band, k++) {
    const amp = o.band * 0.13, wl = o.band * 0.95, ph = rnd() * wl, x0 = o.x - 10 - ph, x1 = o.x + o.w + wl;
    const edge = (dy: number) => { for (let x = x0; x < x1; x += wl) { ctx.lineTo(x, y + dy); ctx.quadraticCurveTo(x + wl / 4, y - amp + dy, x + wl / 2, y + dy); ctx.quadraticCurveTo(x + wl * 3 / 4, y + amp * 0.35 + dy, x + wl, y + dy); } };
    ctx.save();
    ctx.shadowColor = o.night ? 'rgba(0,0,10,.5)' : 'rgba(10,55,85,.30)'; ctx.shadowBlur = 7; ctx.shadowOffsetY = -2.5;
    ctx.fillStyle = o.shades[k % o.shades.length]; ctx.beginPath(); ctx.moveTo(x0, o.y + o.h + 10); edge(0); ctx.lineTo(x1, o.y + o.h + 10); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = o.night ? 'rgba(150,185,235,.14)' : 'rgba(255,255,255,.38)'; ctx.lineWidth = 1.2; // the light catching the cut edge
    ctx.beginPath(); ctx.moveTo(x0, y + 1); edge(1); ctx.stroke();
  }
  ctx.restore();
}
