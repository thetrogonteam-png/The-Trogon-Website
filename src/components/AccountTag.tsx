/** Small marker for things readers can open only with a (free) account. */
export function AccountTag({ short = false }: { short?: boolean }) {
  return (
    <span className="lock" title="Free with an account">
      <svg width="9" height="10" viewBox="0 0 10 12" aria-hidden="true"><path d="M2.5 5V3.5a2.5 2.5 0 0 1 5 0V5" stroke="currentColor" strokeWidth="1.5" fill="none" /><rect x="1" y="5" width="8" height="6.5" rx="1.3" fill="currentColor" /></svg>
      {short ? 'Account' : 'Free with an account'}
    </span>
  );
}
