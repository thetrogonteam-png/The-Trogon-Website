import './admin.css';
import { requireAdmin } from '@/lib/auth';
export const metadata = { title: 'Dashboard', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';
export default async function AdminRoot({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return children;
}
