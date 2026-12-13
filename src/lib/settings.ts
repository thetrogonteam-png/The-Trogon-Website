import 'server-only';
import { q, one } from './db';
import { DEFAULT_INTRO, DEFAULT_OUTRO, DEFAULT_WELCOME } from './standing';

export type Settings = {
  whatsappUrl: string;
  contactEmail: string;
  paidPlansEnabled: boolean;
  briefsTitle: string;
  articleIntro: string;
  articleOutro: string;
  welcomeSubject: string;
  welcomeHeading: string;
  welcomeBody: string;
};
const DEFAULTS: Settings = {
  whatsappUrl: 'https://www.whatsapp.com/channel/0029Vb7qazX3wtb1k870zu26',
  contactEmail: 'thetrogonteam@gmail.com',
  paidPlansEnabled: false,
  briefsTitle: 'Middle East Briefs',
  articleIntro: DEFAULT_INTRO,
  articleOutro: DEFAULT_OUTRO,
  welcomeSubject: DEFAULT_WELCOME.subject,
  welcomeHeading: DEFAULT_WELCOME.heading,
  welcomeBody: DEFAULT_WELCOME.body,
};
let cache: { at: number; v: Settings } | null = null;
export async function getSettings(): Promise<Settings> {
  if (cache && Date.now() - cache.at < 10_000) return cache.v;
  const rows = await q<{ key: string; value: any }>(`SELECT key, value FROM settings`);
  const v = { ...DEFAULTS } as any;
  for (const r of rows) if (r.key in DEFAULTS) v[r.key] = r.value;
  // Paid plans can only be on if Stripe is configured.
  if (!process.env.STRIPE_SECRET_KEY) v.paidPlansEnabled = false;
  cache = { at: Date.now(), v };
  return v;
}
export async function setSettings(patch: Partial<Settings>) {
  for (const [k, val] of Object.entries(patch)) {
    await q(`INSERT INTO settings (key, value) VALUES ($1,$2) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value`, [k, JSON.stringify(val)]);
  }
  cache = null;
}
export async function briefApiKey(): Promise<string | null> {
  if (process.env.BRIEF_API_KEY) return process.env.BRIEF_API_KEY;
  const r = await one<{ value: string }>(`SELECT value FROM settings WHERE key='briefApiKey'`);
  return r?.value ?? null;
}
