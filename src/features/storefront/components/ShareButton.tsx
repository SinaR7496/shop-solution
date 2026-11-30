"use client";

/**
 * ShareButton — product page "Share" menu.
 *
 * Options:
 *   - Copy link: copies the page URL; the item briefly reads "Link copied".
 *   - Email: opens the mail app with the product name and link.
 *   - More options…: the device's share sheet (Web Share API), shown only
 *     where the browser supports it.
 * The menu closes on Esc, on clicking outside, and after an option is used;
 * focus goes to the first option on open and back to the button on Esc.
 *
 * Styles: .pdp-share* in globals.css.
 */

import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

const COPIED_MS = 2000;
const subscribeNoop = () => () => {};
const getCanNativeShare = () =>
  typeof navigator !== "undefined" && typeof navigator.share === "function";

export default function ShareButton({ title }: { title: string }) {
  const [open, setOpen] = useState(false);
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">(
    "idle",
  );
  const canNativeShare = useSyncExternalStore(
    subscribeNoop,
    getCanNativeShare,
    () => false,
  );
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const menuId = useId();

  useEffect(() => {
    return () => {
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
    };
  }, []);

  // Focus the first option on open; close on outside click.
  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    const handlePointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [open]);

  const pageUrl = () => window.location.href.split("#")[0];

  const flashCopyState = (state: "copied" | "failed") => {
    setCopyState(state);
    if (copiedTimer.current) clearTimeout(copiedTimer.current);
    copiedTimer.current = setTimeout(() => {
      setCopyState("idle");
      setOpen(false);
    }, COPIED_MS);
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(pageUrl());
      flashCopyState("copied");
    } catch {
      flashCopyState("failed");
    }
  };

  const emailHref = () =>
    `mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(`${title}\n${pageUrl()}`)}`;

  const nativeShare = async () => {
    setOpen(false);
    try {
      await navigator.share({ title, url: pageUrl() });
    } catch {
      // Cancelled by the user — nothing to do
    }
  };

  const handleMenuKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [],
    );
    const current = items.indexOf(document.activeElement as HTMLElement);
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      buttonRef.current?.focus();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      items[(current + step + items.length) % items.length]?.focus();
    } else if (event.key === "Tab") {
      setOpen(false);
    }
  };

  return (
    <div ref={rootRef} className="pdp-share">
      <button
        ref={buttonRef}
        type="button"
        className="pdp-share__button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((value) => !value)}
      >
        <ShareIcon />
        <span>Share</span>
      </button>

      {open && (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label="Share this product"
          className="pdp-share__menu"
          onKeyDown={handleMenuKeyDown}
        >
          <button
            type="button"
            role="menuitem"
            className="pdp-share__item"
            onClick={copyLink}
          >
            {copyState === "copied" ? <CheckIcon /> : <LinkIcon />}
            <span aria-live="polite">
              {copyState === "copied"
                ? "Link copied"
                : copyState === "failed"
                  ? "Could not copy — copy it from the address bar"
                  : "Copy link"}
            </span>
          </button>
          <a
            role="menuitem"
            className="pdp-share__item"
            href={emailHref()}
            onClick={() => setOpen(false)}
          >
            <MailIcon />
            <span>Email</span>
          </a>
          {canNativeShare && (
            <button
              type="button"
              role="menuitem"
              className="pdp-share__item"
              onClick={nativeShare}
            >
              <ShareIcon />
              <span>More options…</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}

const iconProps = {
  width: 18,
  height: 18,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.75,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

function ShareIcon() {
  return (
    <svg {...iconProps}>
      <circle cx="18" cy="5" r="2.5" />
      <circle cx="6" cy="12" r="2.5" />
      <circle cx="18" cy="19" r="2.5" />
      <path d="M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4" />
    </svg>
  );
}

function LinkIcon() {
  return (
    <svg {...iconProps}>
      <path d="M10 14a4 4 0 005.66 0l3-3a4 4 0 00-5.66-5.66l-1 1" />
      <path d="M14 10a4 4 0 00-5.66 0l-3 3a4 4 0 005.66 5.66l1-1" />
    </svg>
  );
}

function MailIcon() {
  return (
    <svg {...iconProps}>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M3 7l9 6 9-6" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg {...iconProps} style={{ color: "var(--color-success)" }}>
      <path d="M5 12l5 5 9-10" />
    </svg>
  );
}
