import { Footer } from '@/components/Footer';
import { PwaRegister } from '@/components/client';

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (<>{children}<Footer /><PwaRegister /></>);
}
