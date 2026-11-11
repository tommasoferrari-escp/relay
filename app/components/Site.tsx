import Link from "next/link";
import { Mark } from "./Icon";

const LINKS: [string, string][] = [["/demo", "Demos"], ["/contracts", "Contracts"], ["/trust", "Trust"], ["/docs", "Docs"]];

/** The top bar every page shares. `end` replaces the one action on the right (the console puts sign-out there). */
export function TopBar({ active, links = LINKS, label = "Main", end }: { active?: string; links?: [string, string][]; label?: string; end?: React.ReactNode }) {
  return (
    <header className="topbar shell">
      <nav className="nav" aria-label={label}>
        <Link href="/" className="brand"><Mark />Relay</Link>
        <div className="nav-links">
          {links.map(([href, text]) => (
            <Link key={href} href={href} aria-current={active === href ? "page" : undefined}>{text}</Link>
          ))}
        </div>
        <div className="nav-end">{end ?? <Link href="/console" className="btn small">Open the console</Link>}</div>
      </nav>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="footer">
      <div className="shell mast">
        <div className="stack s">
          <span className="wordmark">Relay</span>
          <span>Answers, not access. Open source under AGPL-3.0. User data is never sold and never used for training.</span>
        </div>
        <nav aria-label="Footer">
          {LINKS.map(([href, text]) => <Link key={href} href={href}>{text}</Link>)}
          <Link href="/console">Console</Link>
        </nav>
      </div>
    </footer>
  );
}

/** Page frame for public pages: top bar, content, footer. `bare` leaves the width to the page (the home page sets its own sections). */
export function Site({ children, active, narrow, bare }: { children: React.ReactNode; active?: string; narrow?: boolean; bare?: boolean }) {
  return (
    <>
      <TopBar active={active} />
      <main className={bare ? undefined : narrow ? "shell narrow page" : "shell page"}>{children}</main>
      <Footer />
    </>
  );
}
