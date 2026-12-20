/**
 * Site-wide footer (Server Component), rendered by the root layout on every page,
 * including the login pages and the 404 page. Assignment 3, requirement 10.
 */
export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-slate-200 py-6 text-center text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
      <p>
        DeskFlow · CSC337 Advanced Web Technologies · <span data-testid="footer-student">Ali Raza (SP24-BCS-013)</span>
      </p>
    </footer>
  );
}
