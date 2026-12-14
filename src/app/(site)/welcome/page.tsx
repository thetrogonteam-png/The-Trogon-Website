import { redirect } from 'next/navigation';

/** There's no separate welcome step any more: new accounts go straight back to reading. */
export default function Welcome() { redirect('/'); }
