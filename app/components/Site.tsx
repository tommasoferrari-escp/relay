import Link from "next/link";
import { Mark } from "./Icon";
import { NavMenu } from "./NavMenu";

const LINKS: [string, string][] = [["/#how", "How it works"], ["/use-cases", "Use cases"], ["/demo", "Demos"], ["/playground", "Playground"], ["/trust", "Trust"], ["/docs", "Developers"]];

/** The top bar every page shares. `end` replaces the one action on the right (the console puts sign-out there). */
export function TopBar({ active, links = LINKS, label = "Main", end }: { active?: string; links?: [string, string][]; label?: string; end?: React.ReactNode }) {
  const actions = end ?? <><Link href="/console" className="btn small quiet">Sign in</Link><Link href="/demo" className="btn small primary">Try a demo</Link></>;
  return (
    <header className="topbar">
      <nav className="nav shell" aria-label={label}>
        <Link href="/" className="brand"><Mark />Relay</Link>
        <div className="nav-links">
          {links.map(([href, text]) => (
            <Link key={href} href={href} aria-current={active === href ? "page" : undefined}>{text}</Link>
          ))}
        </div>
        <div className="nav-end">{actions}</div>
        <NavMenu links={links} active={active}>{actions}</NavMenu>
      </nav>
    </header>
  );
}

const FOOTER: [string, string][] = [["/#how", "How it works"], ["/use-cases", "Use cases"], ["/demo", "Demos"], ["/playground", "Playground"], ["/trust", "Trust"], ["/contracts", "Contracts"], ["/docs", "Developers"], ["/console", "Console"], ["/brand.html", "Brand guidelines"]];

export function Footer() {
  return (
    <footer className="footer">
      <div className="shell mast">
        <div className="stack s">
          <span className="wordmark"><Mark />Relay</span>
          <span>Answers, not access. Open source. Your data is never sold or used for training.</span>
        </div>
        <nav aria-label="Footer">
          {FOOTER.map(([href, text]) => <Link key={href} href={href}>{text}</Link>)}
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
