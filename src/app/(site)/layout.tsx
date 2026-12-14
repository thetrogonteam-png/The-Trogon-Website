import { Suspense } from 'react';
import { Footer } from '@/components/Footer';
import { PwaRegister } from '@/components/client';
import { WelcomeTour } from '@/components/WelcomeTour';

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (<>{children}<Footer /><PwaRegister /><Suspense fallback={null}><WelcomeTour /></Suspense></>);
}
