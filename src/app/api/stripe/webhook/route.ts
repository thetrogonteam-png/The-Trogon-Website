import { NextResponse } from 'next/server';
import Stripe from 'stripe';
import { q } from '@/lib/db';

export async function POST(req: Request) {
  if (!process.env.STRIPE_SECRET_KEY || !process.env.STRIPE_WEBHOOK_SECRET) return new NextResponse('Not configured', { status: 404 });
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
  let event: Stripe.Event;
  try { event = stripe.webhooks.constructEvent(await req.text(), req.headers.get('stripe-signature') || '', process.env.STRIPE_WEBHOOK_SECRET); }
  catch { return new NextResponse('Bad signature', { status: 400 }); }
  if (event.type.startsWith('customer.subscription.')) {
    const sub = event.data.object as Stripe.Subscription;
    const active = ['active', 'trialing', 'past_due'].includes(sub.status);
    await q(`UPDATE users SET plan = CASE WHEN plan='comp' THEN 'comp' ELSE $2 END WHERE stripe_customer_id=$1`, [String(sub.customer), active ? 'paid' : 'free']);
  }
  return NextResponse.json({ received: true });
}
