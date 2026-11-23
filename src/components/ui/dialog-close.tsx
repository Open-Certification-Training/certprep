/** The round × in a dialog header. Closes the enclosing native <dialog>; Escape does the same. */
export function DialogClose({ label = "Close" }: { label?: string }) {
  return <form method="dialog">
    <button className="dialog-close" aria-label={label} title={`${label} (Esc)`}>
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
    </button>
  </form>;
}
