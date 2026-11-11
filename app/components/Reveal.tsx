"use client";

import { useEffect } from "react";

/**
 * Scroll reveals. Elements marked `data-reveal` are visible by default; once this runs, the ones still below the fold wait
 * and rise in as they enter view. Children of `data-reveal="group"` come in one after another. Skipped under reduced motion.
 */
export function Reveal() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;
    const els = [...document.querySelectorAll<HTMLElement>("[data-reveal]")];
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        e.target.classList.add("reveal-in");
        io.unobserve(e.target);
      }
    }, { rootMargin: "0px 0px -12% 0px", threshold: 0.12 });
    for (const el of els) {
      if (el.getBoundingClientRect().top < window.innerHeight * 0.9) continue;
      el.classList.add("reveal-wait");
      if (el.dataset.reveal === "group") [...el.children].forEach((c, i) => (c as HTMLElement).style.setProperty("--i", String(i)));
      io.observe(el);
    }
    return () => io.disconnect();
  }, []);
  return null;
}
