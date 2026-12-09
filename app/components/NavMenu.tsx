"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Icon } from "./Icon";

/** The phone menu: one button in the top bar that opens the links and the page's actions as a sheet below it. */
export function NavMenu({ links, active, children }: { links: [string, string][]; active?: string; children?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  useEffect(() => { setOpen(false); }, [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    const wide = window.matchMedia("(min-width: 60rem)");
    const onWide = () => { if (wide.matches) setOpen(false); };
    document.addEventListener("keydown", onKey);
    wide.addEventListener("change", onWide);
    document.documentElement.classList.add("menu-open");
    return () => { document.removeEventListener("keydown", onKey); wide.removeEventListener("change", onWide); document.documentElement.classList.remove("menu-open"); };
  }, [open]);
  return (
    <>
      <button type="button" className="nav-toggle" aria-expanded={open} aria-controls="nav-panel" onClick={() => setOpen((o) => !o)}>
        <span className="visually-hidden">{open ? "Close menu" : "Open menu"}</span>
        <span className="nav-burger" aria-hidden="true" />
      </button>
      <div id="nav-panel" className="nav-panel" hidden={!open}>
        <div className="shell nav-panel-in">
          <div className="nav-panel-links">
            {links.map(([href, text]) => (
              <Link key={href} href={href} aria-current={active === href ? "page" : undefined} onClick={() => setOpen(false)}>{text}<Icon name="arrow" /></Link>
            ))}
          </div>
          <div className="nav-panel-end">{children}</div>
        </div>
      </div>
    </>
  );
}
