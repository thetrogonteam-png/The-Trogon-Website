import 'server-only';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import sharp from 'sharp';
import { q } from './db';

export const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || './data/uploads');
const MAX_IMAGE = 2000;
export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'];

function newName() {
  const d = new Date();
  return `${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${crypto.randomBytes(8).toString('hex')}`;
}

/** Stores an image as WebP (2000px max) plus an 800px variant. Returns the public URL. */
export async function saveImage(buf: Buffer, originalName?: string) {
  const base = newName();
  const abs = path.join(UPLOAD_DIR, base);
  await fs.mkdir(path.dirname(abs), { recursive: true });
  const img = sharp(buf, { failOn: 'none', animated: false }).rotate();
  const big = await img.clone().resize({ width: MAX_IMAGE, withoutEnlargement: true }).webp({ quality: 84 }).toBuffer({ resolveWithObject: true });
  await fs.writeFile(abs + '.webp', big.data);
  await img.clone().resize({ width: 800, withoutEnlargement: true }).webp({ quality: 80 }).toFile(abs + '-800.webp');
  const url = `/media/${base}.webp`;
  await q(`INSERT INTO uploads (path, original_name, mime, bytes, width, height) VALUES ($1,$2,'image/webp',$3,$4,$5)`,
    [url, originalName || null, big.data.length, big.info.width, big.info.height]);
  return { url, width: big.info.width, height: big.info.height };
}

export async function saveFile(buf: Buffer, originalName: string, mime: string) {
  const ext = (path.extname(originalName).toLowerCase().match(/^\.[a-z0-9]{1,5}$/)?.[0]) || '';
  const base = newName() + ext;
  const abs = path.join(UPLOAD_DIR, base);
  await fs.mkdir(path.dirname(abs), { recursive: true });
  await fs.writeFile(abs, buf);
  const url = `/media/${base}`;
  await q(`INSERT INTO uploads (path, original_name, mime, bytes) VALUES ($1,$2,$3,$4)`, [url, originalName, mime, buf.length]);
  return { url, bytes: buf.length };
}
export const prettyBytes = (n: number) => n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`;
