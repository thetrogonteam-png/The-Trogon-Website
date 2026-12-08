'use client';
import { useTransition } from 'react';
import { adminDeleteComment, setBanned } from '@/app/admin/actions';
export function CommentModActions({ id, userId, banned }: { id: number; userId: number; banned: boolean }) {
  const [pending, start] = useTransition();
  return (<div className="acts">
    <button className="abtn" disabled={pending} onClick={() => start(() => adminDeleteComment(id))}>Delete</button>
    {!banned && <button className="abtn danger" disabled={pending} onClick={() => confirm('Ban this reader? All their comments will be hidden and they’ll be signed out.') && start(() => setBanned(userId, true))}>Ban user</button>}
  </div>);
}
