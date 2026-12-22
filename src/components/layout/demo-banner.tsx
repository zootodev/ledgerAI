/**
 * Visible label for the shared, read-only demo account. The button signs out
 * the demo session before taking the visitor to sign-up (the proxy redirects
 * authenticated visitors away from /signup).
 */
export function DemoBanner() {
  return (
    <div className="print:hidden border-b border-brand/30 bg-brand-soft/60 px-4 py-2 sm:px-6">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-medium text-brand-strong">
          You’re viewing demo data (Zooto Fashion Store). Changes aren’t saved.
        </p>
        <form action="/auth/demo/exit" method="post">
          <button
            type="submit"
            className="rounded-button bg-brand px-3 py-1.5 text-xs font-semibold text-on-accent transition-colors hover:bg-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            Create your own account
          </button>
        </form>
      </div>
    </div>
  );
}
