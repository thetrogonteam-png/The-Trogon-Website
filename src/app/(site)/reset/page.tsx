import { Header } from '@/components/Header';
import { ResetForm } from '@/components/AuthForms';
export const metadata = { title: 'Choose a new password', robots: { index: false } };
export default async function Reset({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const t = (await searchParams).t || '';
  return (<><Header /><main id="main" className="wrap"><div className="auth">
    <h1>Choose a new password</h1><p className="sub">Then you’ll be signed in.</p><ResetForm token={t} />
  </div></main></>);
}
