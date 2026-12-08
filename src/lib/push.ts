import 'server-only';
import webpush from 'web-push';
import { q } from './db';

export const pushConfigured = () => !!(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
let ready = false;
function init() {
  if (ready || !pushConfigured()) return;
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:thetrogonteam@gmail.com', process.env.VAPID_PUBLIC_KEY!, process.env.VAPID_PRIVATE_KEY!);
  ready = true;
}
export async function pushToAll(payload: { title: string; body: string; url: string }) {
  if (!pushConfigured()) return { sent: 0, removed: 0 };
  init();
  const subs = await q<{ id: number; endpoint: string; p256dh: string; auth: string }>(
    `SELECT s.id, s.endpoint, s.p256dh, s.auth FROM push_subscriptions s LEFT JOIN users u ON u.id=s.user_id
     WHERE s.user_id IS NULL OR (u.push_pref AND NOT u.banned)`);
  let sent = 0; const dead: number[] = [];
  const data = JSON.stringify(payload);
  for (let i = 0; i < subs.length; i += 50) {
    await Promise.all(subs.slice(i, i + 50).map(async s => {
      try { await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, data, { TTL: 86400 }); sent++; }
      catch (e: any) { if (e?.statusCode === 404 || e?.statusCode === 410) dead.push(s.id); }
    }));
  }
  if (dead.length) await q(`DELETE FROM push_subscriptions WHERE id = ANY($1)`, [dead]);
  return { sent, removed: dead.length };
}
