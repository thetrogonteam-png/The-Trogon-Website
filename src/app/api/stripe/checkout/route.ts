import { NextResponse } from 'next/server';
import Stripe from 'stripe';
import { currentUser } from '@/lib/auth';
import { getSettings } from '@/lib/settings';
import { q } from '@/lib/db';
import { SITE } from '@/lib/config';

// Dormant until paid plans are switched on in Dashboard → Settings (requires Stripe keys).
export async function POST(req: Request) {
  const s = await getSettings();
  const u = await currentUser();
  if (!s.paidPlansEnabled || !process.env.STRIPE_SECRET_KEY) return NextResponse.redirect(`${SITE.url}/signup`, 303);
  if (!u) return NextResponse.redirect(`${SITE.url}/login?next=/subscribe`, 303);
  const plan = (await req.formData()).get('plan') === 'yearly' ? 'yearly' : 'monthly';
  const price = plan === 'yearly' ? process.env.STRIPE_PRICE_YEARLY : process.env.STRIPE_PRICE_MONTHLY;
  if (!price) return NextResponse.redirect(`${SITE.url}/subscribe`, 303);
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
  let customer = (await q<{ stripe_customer_id: string | null }>(`SELECT stripe_customer_id FROM users WHERE id=$1`, [u.id]))[0]?.stripe_customer_id;
  if (!customer) { customer = (await stripe.customers.create({ email: u.email, metadata: { userId: String(u.id) } })).id; await q(`UPDATE users SET stripe_customer_id=$2 WHERE id=$1`, [u.id, customer]); }
  const session = await stripe.checkout.sessions.create({
    mode: 'subscription', customer, line_items: [{ price, quantity: 1 }],
    success_url: `${SITE.url}/account?paid=1`, cancel_url: `${SITE.url}/subscribe`, allow_promotion_codes: true,
  });
  return NextResponse.redirect(session.url!, 303);
}
