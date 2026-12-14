"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUp, ListTree } from "lucide-react";
import type { Locale } from "@/lib/i18n";

interface Heading {
  id: string;
  text: string;
  level: number;
}

interface TableOfContentsProps {
  headings: Heading[];
  locale: Locale;
}

export function MobileContents({ headings, locale }: TableOfContentsProps) {
  const box = useRef<HTMLDetailsElement>(null);
  return <details className="mobile-toc" ref={box}>
    <summary><ListTree size={16} aria-hidden="true" />{locale === "zh" ? "本页目录" : "On this page"}</summary>
    <ul>{headings.map(heading => <li key={heading.id}>
      <a href={`#${heading.id}`} className={heading.level === 3 ? "toc-nested" : undefined}
        onClick={() => { if (box.current) box.current.open = false; }}>{heading.text}</a>
    </li>)}</ul>
  </details>;
}

export function TableOfContents({ headings, locale }: TableOfContentsProps) {
  const [activeId, setActiveId] = useState("");
  const panel = useRef<HTMLElement>(null);

  useEffect(() => {
    const elements = headings.map(h => document.getElementById(h.id));
    let frame = 0;
    function update() {
      frame = 0;
      if (!panel.current?.clientHeight) return;
      const offset = (parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 96) + 16;
      let id = "";
      for (const h of elements) {
        if (h && h.getBoundingClientRect().top <= offset) id = h.id;
      }
      setActiveId(id);
    }
    function schedule() { if (!frame) frame = requestAnimationFrame(update); }
    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [headings]);

  useEffect(() => {
    const link = panel.current?.querySelector('[aria-current="location"]');
    if (!link || !panel.current) return;
    const rect = link.getBoundingClientRect();
    const bounds = panel.current.getBoundingClientRect();
    if (rect.top < bounds.top || rect.bottom > bounds.bottom)
      panel.current.scrollTop += rect.top - bounds.top - bounds.height / 3;
  }, [activeId]);

  return (
    <aside ref={panel} className="doc-toc" aria-label={locale === "en" ? "On this page" : "本页目录"}>
      <h5><ListTree size={16} aria-hidden="true" />{locale === "en" ? "On this page" : "本页目录"}</h5>
      <ul>
        {headings.map(heading => (
          <li key={heading.id}>
            <a href={`#${heading.id}`} className={heading.level === 3 ? "toc-nested" : undefined}
              aria-current={activeId === heading.id ? "location" : undefined}>{heading.text}</a>
          </li>
        ))}
      </ul>
      <a href="#doc-title" className="doc-top"><ArrowUp size={14} aria-hidden="true" />{locale === "zh" ? "回到顶部" : "Back to top"}</a>
    </aside>
  );
}
