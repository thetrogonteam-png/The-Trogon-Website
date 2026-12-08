export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs' || !process.env.DATABASE_URL) return;
  if (process.env.NEXT_PHASE === 'phase-production-build') return;
  const { runJobs } = await import('./lib/newsletter');
  const tick = () => runJobs().catch(e => console.error('[jobs]', e));
  setTimeout(tick, 5_000);
  setInterval(tick, 60_000);
}
