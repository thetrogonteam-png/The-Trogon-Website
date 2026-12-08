import { Header } from '@/components/Header';
import { AccountNav } from '@/components/AccountNav';
import { requireUser } from '@/lib/auth';
export const metadata = { title: 'Your account', robots: { index: false } };
export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  await requireUser('/account');
  return (<><Header /><main id="main" className="wrap"><div className="account"><AccountNav />{<div>{children}</div>}</div></main></>);
}
