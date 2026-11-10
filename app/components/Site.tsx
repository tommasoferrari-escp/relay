import Link from "next/link";

const LINKS: [string, string][] = [["/demo", "Demos"], ["/contracts", "Contracts"], ["/trust", "Trust"], ["/docs", "Docs"], ["/console", "Console"]];

/** Page frame for public pages: top navigation, content, footer. */
export function Site({ children, active, narrow }: { children: React.ReactNode; active?: string; narrow?: boolean }) {
  return (
    <>
      <div className="navline">
        <nav className="nav" aria-label="Main">
          <Link href="/" className="brand"><i aria-hidden="true" />Relay</Link>
          {LINKS.map(([href, label]) => (
            <Link key={href} href={href} className={active === href ? "on" : undefined}>{label}</Link>
          ))}
        </nav>
      </div>
      <main className={narrow ? "wrap narrow" : "wrap"}>{children}</main>
      <footer className="site">
        <span>Relay · open source (AGPL-3.0) · answers, not access</span>
        <span>User data is never sold and never used for training.</span>
      </footer>
    </>
  );
}
