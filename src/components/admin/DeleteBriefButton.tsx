'use client';
import { useTransition } from 'react';
import { deleteBrief } from '@/app/admin/actions';
export function DeleteBriefButton({ id }: { id: number }) {
  const [p, start] = useTransition();
  return <button className="abtn danger" disabled={p} onClick={() => confirm('Delete this brief?') && start(() => deleteBrief(id))}>Delete</button>;
}
