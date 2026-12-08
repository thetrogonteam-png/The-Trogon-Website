'use client';
import { useTransition } from 'react';
import { setBanned, setComp, removeSubscriber } from '@/app/admin/actions';
export function SubscriberActions({ id, banned, comp }: { id: number; banned: boolean; comp: boolean }) {
  const [pending, start] = useTransition();
  return (
    <div style={{ display: 'flex', gap: 4, justifyContent: 'flex-end' }}>
      <button className="abtn" disabled={pending} title="Give this reader complimentary access to anything paid-only, if you ever turn on paid plans" onClick={() => start(() => setComp(id, !comp))}>{comp ? 'Remove comp' : 'Comp'}</button>
      <button className="abtn" disabled={pending} onClick={() => (banned || confirm('Ban this reader? They’ll be signed out and their comments hidden.')) && start(() => setBanned(id, !banned))}>{banned ? 'Unban' : 'Ban'}</button>
      <button className="abtn danger" disabled={pending} onClick={() => confirm('Delete this subscriber and all their data?') && start(() => removeSubscriber(id))}>Delete</button>
    </div>
  );
}
