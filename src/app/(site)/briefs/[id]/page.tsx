import { redirect } from 'next/navigation';
import { briefHref } from '@/lib/briefClean';

/** Briefs no longer have pages of their own: old links go to the brief on the briefs page. */
export default async function OldBriefLink({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  redirect(id ? briefHref(id) : '/briefs');
}
