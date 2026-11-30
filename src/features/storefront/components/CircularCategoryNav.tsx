"use client";

/**
 * CircularCategoryNav — homepage "Shop by category" selector (circles with
 * outline icons), below the promotional cards.
 *
 * Renders CategoryShortcut items built by toCategoryShortcuts()
 * (src/services/categoryShortcuts.ts) from the category service; links come
 * from the service, never from here. Preview items (development only) have no
 * link and are shown muted and non-interactive.
 *
 * Receives the server-rendered categories as `initial`; reloads in the browser
 * only for "Try again" or a `?simulate=categories-…` preview.
 * Styles: .cat-circles in globals.css.
 */

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  categoriesPreviewRequested,
  loadCategories,
} from "@/features/storefront/server/services/categories";
import { toCategoryShortcuts } from "@/features/storefront/server/services/categoryShortcuts";
import type { CategoriesResult } from "@/features/storefront/types/category";
import type {
  CategoryIconId,
  CategoryShortcut,
} from "@/features/storefront/types/categoryShortcut";

// Outline icons on a 24px grid, drawn in one consistent style (stroke set in CSS)
const ICON_PATHS: Record<CategoryIconId, string[]> = {
  shirt: [
    "M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z",
  ],
  headphones: [
    "M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3",
  ],
  lamp: [
    "M8 2h8l4 10H4L8 2Z",
    "M12 12v6",
    "M8 22v-2c0-1.1.9-2 2-2h4a2 2 0 0 1 2 2v2H8Z",
  ],
  sparkles: [
    "m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z",
    "M5 3v4",
    "M3 5h4",
    "M19 17v4",
    "M17 19h4",
  ],
  dumbbell: [
    "M6 7h2.5v10H6z",
    "M15.5 7H18v10h-2.5z",
    "M3 9.5h3v5H3z",
    "M18 9.5h3v5h-3z",
    "M8.5 12h7",
  ],
  watch: [
    "M18 12a6 6 0 1 1-12 0 6 6 0 0 1 12 0z",
    "M12 10v2l1 1",
    "m16.13 7.66-.81-4.05a2 2 0 0 0-2-1.61h-2.68a2 2 0 0 0-2 1.61l-.78 4.05",
    "m7.88 16.36.8 4a2 2 0 0 0 2 1.61h2.72a2 2 0 0 0 2-1.61l.81-4.05",
  ],
  shoe: [
    "M2 16v-3.5l2.6-5.2 4 2.4a3 3 0 0 0 3.1 0l1-.6 6.6 3A3.5 3.5 0 0 1 22 15.2V16Z",
    "M2 16h20v1.5a1.5 1.5 0 0 1-1.5 1.5h-17A1.5 1.5 0 0 1 2 17.5Z",
    "m8.2 11.6.9-1.2",
    "m10.9 12 .9-1.3",
  ],
  book: [
    "M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z",
    "M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z",
  ],
  gamepad: [
    "M6 11h4",
    "M8 9v4",
    "M15 12h.01",
    "M18 10h.01",
    "M17.3 5H6.7a4 4 0 0 0-4 3.6C2.6 9.4 2 14.5 2 16a3 3 0 0 0 3 3c1 0 1.5-.5 2-1l1.4-1.4A2 2 0 0 1 9.8 16h4.4a2 2 0 0 1 1.4.6L17 18c.5.5 1 1 2 1a3 3 0 0 0 3-3c0-1.5-.6-6.6-.7-7.3A4 4 0 0 0 17.3 5z",
  ],
  car: [
    "M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2",
    "M9 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0z",
    "M9 17h6",
    "M19 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0z",
  ],
  grid: [
    "M3.5 3.5h7v7h-7z",
    "M13.5 3.5h7v7h-7z",
    "M3.5 13.5h7v7h-7z",
    "M13.5 13.5h7v7h-7z",
  ],
};

function CategoryIcon({ id }: { id: CategoryIconId }) {
  return (
    <svg
      className="cat-circles__icon"
      width="36"
      height="36"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      {ICON_PATHS[id].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

function ShortcutItem({ item }: { item: CategoryShortcut }) {
  const body = (
    <>
      <span className="cat-circles__circle">
        <CategoryIcon id={item.icon} />
      </span>
      <span className="cat-circles__label">{item.name}</span>
    </>
  );
  if (!item.href) {
    return (
      <span
        className="cat-circles__item cat-circles__item--preview"
        aria-disabled="true"
        title={`${item.name}: coming soon`}
      >
        {body}
        <span className="sr-only"> (coming soon)</span>
      </span>
    );
  }
  return (
    <Link href={item.href} className="cat-circles__item">
      {body}
    </Link>
  );
}

/** Edge fades on the scrolling row (only where items are hidden) and keyboard reveal. */
function useEdgeFades() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      el.toggleAttribute("data-fade-start", el.scrollLeft > 1);
      el.toggleAttribute(
        "data-fade-end",
        el.scrollLeft < el.scrollWidth - el.clientWidth - 1,
      );
    };
    // Keyboard focus: bring the whole item into view, clear of the edge fades
    const reveal = (event: FocusEvent) => {
      const item = event.target instanceof HTMLElement ? event.target : null;
      if (!item) return;
      const box = el.getBoundingClientRect();
      const r = item.getBoundingClientRect();
      const margin = 32;
      const delta =
        r.left < box.left + margin
          ? r.left - box.left - margin
          : r.right > box.right - margin
            ? r.right - box.right + margin
            : 0;
      if (delta !== 0) {
        const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)")
          .matches;
        el.scrollBy({ left: delta, behavior: smooth ? "smooth" : "auto" });
      }
    };
    update();
    el.addEventListener("scroll", update, { passive: true });
    el.addEventListener("focusin", reveal);
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => {
      el.removeEventListener("scroll", update);
      el.removeEventListener("focusin", reveal);
      observer.disconnect();
    };
  }, []);
  return ref;
}

const SKELETON_COUNT = 10;

/** Desktop column count: one per item, at least eight. */
const columns = (count: number) =>
  ({ "--cc-cols": Math.max(count, 8) }) as React.CSSProperties;

export default function CircularCategoryNav({
  initial,
  previewNames,
}: {
  initial: CategoriesResult;
  previewNames: string[];
}) {
  const [result, setResult] = useState<CategoriesResult | null>(initial);
  const attempt = useRef(0);
  const request = useRef(0);
  const scrollerRef = useEdgeFades();

  const load = useCallback(async () => {
    const id = ++request.current;
    await Promise.resolve();
    if (id !== request.current) return;
    setResult(null);
    const next = await loadCategories(attempt.current);
    if (id === request.current) setResult(next);
  }, []);

  useEffect(() => {
    if (categoriesPreviewRequested()) void load();
  }, [load]);

  const retry = useCallback(() => {
    attempt.current += 1;
    void load();
  }, [load]);

  let content: React.ReactNode;
  if (result === null) {
    content = (
      <>
        <p className="sr-only" role="status">
          Loading categories…
        </p>
        <ul
          className="cat-circles__list"
          aria-hidden="true"
          style={columns(SKELETON_COUNT)}
        >
          {Array.from({ length: SKELETON_COUNT }, (_, i) => (
            <li key={i}>
              <span className="cat-circles__item">
                <span className="cat-circles__circle skeleton" />
                <span className="cat-circles__label">
                  <span className="skeleton cat-circles__label-skeleton" />
                </span>
              </span>
            </li>
          ))}
        </ul>
      </>
    );
  } else if (result.status === "error") {
    content = (
      <div className="cat-circles__message" role="alert">
        <span>Couldn’t load categories.</span>
        <button type="button" className="cat-circles__retry" onClick={retry}>
          Try again
        </button>
      </div>
    );
  } else {
    const items = toCategoryShortcuts(result.categories, previewNames);
    content =
      items.length === 0 ? (
        <p className="cat-circles__message" role="status">
          No categories to show yet.
        </p>
      ) : (
        <ul className="cat-circles__list" style={columns(items.length)}>
          {items.map((item) => (
            <li key={item.key}>
              <ShortcutItem item={item} />
            </li>
          ))}
        </ul>
      );
  }

  return (
    <nav
      aria-label="Shop by category"
      aria-busy={result === null}
      className="cat-circles"
    >
      <div ref={scrollerRef} className="cat-circles__scroller">
        {content}
      </div>
    </nav>
  );
}
