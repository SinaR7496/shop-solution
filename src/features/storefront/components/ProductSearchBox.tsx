"use client";

/**
 * ProductSearchBox: the header search field with live suggestions.
 *
 * Suggestions are real Marketplace offers from the search API (see
 * utils/search-suggestions); clicking one opens `/products/[productId]`.
 * Enter without a highlighted suggestion opens the results page
 * `/products?q=…`, which uses the same API with paging.
 *
 * Keyboard (ARIA combobox pattern): Arrow Down/Up move through the
 * suggestions, Enter opens the highlighted one, Escape closes the list
 * (a second Escape is left to the header, which closes the search panel).
 */

import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { useId, useState, type RefObject } from "react";
import { formatCurrency } from "@/features/storefront/utils/pricing";
import { isUnoptimizedImage } from "@/features/storefront/utils/image-src";
import { ROUTES, productUrl } from "@/features/storefront/utils/routes";
import {
  MIN_SUGGESTION_QUERY,
  useProductSuggestions,
} from "@/features/storefront/utils/search-suggestions";

/** `/products?q=…` for a search term. */
export function searchResultsUrl(query: string): string {
  return `${ROUTES.catalogue}?${new URLSearchParams({ q: query.trim() })}`;
}

function SearchIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
      strokeWidth={1.5}
      stroke="currentColor"
      aria-hidden="true"
      className="site-header__search-icon"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z"
      />
    </svg>
  );
}

export default function ProductSearchBox({
  inputRef,
}: {
  inputRef: RefObject<HTMLInputElement | null>;
}) {
  const router = useRouter();
  const params = useSearchParams();
  const [value, setValue] = useState(params.get("q") ?? "");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const listId = useId();
  const optionId = (index: number) => `${listId}-option-${index}`;

  const state = useProductSuggestions(value);
  const items = state.status === "ok" ? state.items : [];
  const query = value.trim();
  const showList = open && query.length >= MIN_SUGGESTION_QUERY;
  // The last option is "See all results"; it exists whenever there is a list.
  const optionCount = showList ? items.length + 1 : 0;
  const activeIndex = active < optionCount ? active : -1;

  const openProduct = (productId: string) => {
    setOpen(false);
    router.push(productUrl(productId));
  };
  const openResults = () => {
    if (!query) return;
    setOpen(false);
    router.push(searchResultsUrl(query));
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (!showList) {
        setOpen(true);
        return;
      }
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((current) => {
        const from = current < optionCount ? current : -1;
        // -1 is the text field itself, so Up from the first option returns there.
        const next = from + step;
        if (next < -1) return optionCount - 1;
        if (next >= optionCount) return -1;
        return next;
      });
    } else if (event.key === "Enter") {
      if (showList && activeIndex >= 0 && activeIndex < items.length) {
        event.preventDefault();
        openProduct(items[activeIndex].productId);
      }
      // Otherwise the form submits to the results page.
    } else if (event.key === "Escape" && showList) {
      // Close only the list; the header's Escape closes the whole panel.
      event.stopPropagation();
      event.nativeEvent.stopImmediatePropagation();
      setOpen(false);
      setActive(-1);
    }
  };

  return (
    <div
      className="site-header__search-wrap"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setOpen(false);
          setActive(-1);
        }
      }}
    >
      <form
        action={ROUTES.catalogue}
        method="get"
        role="search"
        className="site-header__search"
        onSubmit={(event) => {
          event.preventDefault();
          openResults();
        }}
      >
        <SearchIcon />
        <input
          ref={inputRef}
          name="q"
          type="search"
          value={value}
          placeholder="Search products…"
          aria-label="Search products"
          autoComplete="off"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={showList}
          aria-controls={listId}
          aria-activedescendant={
            showList && activeIndex >= 0 ? optionId(activeIndex) : undefined
          }
          onChange={(event) => {
            setValue(event.target.value);
            setOpen(true);
            setActive(-1);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
        />
        <button type="submit" className="site-header__search-submit">
          Search
        </button>
      </form>

      {showList && (
        <div className="site-header__suggestions">
          <p className="sr-only" role="status" aria-live="polite">
            {state.status === "loading"
              ? "Searching…"
              : state.status === "error"
                ? "Search is unavailable right now."
                : state.status === "ok"
                  ? `${state.total} ${state.total === 1 ? "product" : "products"} found`
                  : ""}
          </p>
          {state.status === "loading" && (
            <p className="site-header__suggestions-note">Searching…</p>
          )}
          {state.status === "error" && (
            <p className="site-header__suggestions-note" role="alert">
              Search is unavailable right now. Please try again in a moment.
            </p>
          )}
          {state.status === "ok" && items.length === 0 && (
            <p className="site-header__suggestions-note">
              No products match “{query}”.
            </p>
          )}
          <ul id={listId} role="listbox" aria-label="Product suggestions">
            {items.map((item, index) => (
              <li
                key={item.offerId}
                id={optionId(index)}
                role="option"
                aria-label={`${item.name}, ${formatCurrency(item.price)}${item.inStock ? "" : ", out of stock"}`}
                aria-selected={index === activeIndex}
                className="site-header__suggestion"
                data-active={index === activeIndex || undefined}
                // Keep focus in the field so the list stays open until the click lands.
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => openProduct(item.productId)}
                onMouseEnter={() => setActive(index)}
              >
                <span className="site-header__suggestion-thumb">
                  {item.image && (
                    <Image
                      src={item.image}
                      alt=""
                      fill
                      sizes="44px"
                      style={{ objectFit: "cover" }}
                      unoptimized={isUnoptimizedImage(item.image)}
                    />
                  )}
                </span>
                <span className="site-header__suggestion-text">
                  <span className="site-header__suggestion-name">
                    {item.name}
                  </span>
                  {!item.inStock && (
                    <span className="site-header__suggestion-meta">
                      Out of stock
                    </span>
                  )}
                </span>
                <span className="site-header__suggestion-price">
                  {formatCurrency(item.price)}
                </span>
              </li>
            ))}
            <li
              id={optionId(items.length)}
              role="option"
              aria-selected={activeIndex === items.length}
              className="site-header__suggestion site-header__suggestion--all"
              data-active={activeIndex === items.length || undefined}
              onMouseDown={(event) => event.preventDefault()}
              onClick={openResults}
              onMouseEnter={() => setActive(items.length)}
            >
              See all results for “{query}”
              {state.status === "ok" && state.total > items.length
                ? ` (${state.total})`
                : ""}
            </li>
          </ul>
        </div>
      )}
    </div>
  );
}
