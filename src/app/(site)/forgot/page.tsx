import Link from 'next/link';
import { Header } from '@/components/Header';
import { ForgotForm } from '@/components/AuthForms';
export const metadata = { title: 'Reset password', robots: { index: false } };
export default function Forgot() {
  return (<><Header /><main id="main" className="wrap"><div className="auth">
    <h1>Reset your password</h1><p className="sub">We’ll email you a link to choose a new one.</p>
    <ForgotForm /><p className="alt"><Link href="/login">Back to sign in</Link></p>
  </div></main></>);
}
