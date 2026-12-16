import { notFound } from 'next/navigation';
import { Header } from '@/components/Header';
import { OilRunTurbo } from '@/components/games/OilRunTurbo';
import { adminOrNull } from '@/lib/auth';

/* Hidden page: only the admin can open it (everyone else gets "not found"); not linked anywhere and kept out of search. */
export const dynamic = 'force-dynamic';
export const metadata = { title: 'Oil Run Turbo', robots: { index: false, follow: false } };

export default async function OilRunTurboPage() {
  if (!(await adminOrNull())) notFound();
  return (<>
    <Header active="games" />
    <main id="main" className="wrap ft-page">
      <div className="ft-head"><p className="kicker">Games · hidden</p><h1>Oil Run Turbo</h1><p>Oil Run with every setting: prize, speed, sea size, look and any mix of modes. Only you can see this page.</p></div>
      <OilRunTurbo />
    </main>
  </>);
}
