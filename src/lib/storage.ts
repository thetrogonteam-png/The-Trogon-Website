import 'server-only';
import fs from 'node:fs/promises';
import path from 'node:path';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { q } from './db';

/**
 * File storage for uploaded images and PDFs.
 * - Cloudflare R2 (or any S3-compatible bucket) when S3_* variables are set. Required on Vercel.
 * - On Vercel without a bucket: the database (media_files), served from /media/…. Nothing to set up.
 * - Otherwise the server's own disk (UPLOAD_DIR), served from /media/… (Railway, local dev).
 */
export const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || './data/uploads');
const PUBLIC = (process.env.S3_PUBLIC_URL || '').replace(/\/$/, '');
export const usingBucket = () => !!(process.env.S3_BUCKET && process.env.S3_ENDPOINT && process.env.S3_ACCESS_KEY_ID && process.env.S3_SECRET_ACCESS_KEY && PUBLIC);
export const storageReady = () => true;
export const usingDatabase = () => !usingBucket() && !!process.env.VERCEL;

let client: S3Client | null = null;
const s3 = () => client ??= new S3Client({
  region: process.env.S3_REGION || 'auto',
  endpoint: process.env.S3_ENDPOINT,
  forcePathStyle: true, // works with R2, MinIO and S3
  credentials: { accessKeyId: process.env.S3_ACCESS_KEY_ID!, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY! },
});

/** Stores a file under `key` (e.g. "2026/12/abc.webp") and returns its public URL. */
export async function putFile(key: string, body: Buffer, contentType: string): Promise<string> {
  if (usingBucket()) {
    await s3().send(new PutObjectCommand({
      Bucket: process.env.S3_BUCKET, Key: key, Body: body, ContentType: contentType,
      CacheControl: 'public, max-age=31536000, immutable',
    }));
    return `${PUBLIC}/${key}`;
  }
  if (usingDatabase()) {
    await q(`INSERT INTO media_files (key, content_type, body) VALUES ($1,$2,$3) ON CONFLICT (key) DO UPDATE SET content_type=EXCLUDED.content_type, body=EXCLUDED.body`, [key, contentType, body]);
    return `/media/${key}`;
  }
  const abs = path.join(UPLOAD_DIR, key);
  await fs.mkdir(path.dirname(abs), { recursive: true });
  await fs.writeFile(abs, body);
  return `/media/${key}`;
}

/** True for images we stored ourselves (which have an 800px variant next to them). */
export function isOwnMedia(url: string) {
  return url.startsWith('/media/') || (!!PUBLIC && url.startsWith(PUBLIC + '/'));
}
export const MEDIA_PUBLIC_BASE = PUBLIC;
