"use client"; // Error boundaries must be Client Components

/**
 * Product page error state — ui-spec §5 "Error"
 *
 * Shown when loading the product throws (e.g. Marketplace unreachable once
 * the real API replaces the mock). `retry` re-renders the segment (Next 16).
 */

import { useEffect } from "react";
import Link from "next/link";
import { ROUTES } from "@/features/storefront/utils/routes";

export default function ProductError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="max-w-2xl mx-auto px-4 py-8">
      <div
        role="alert"
        className="card p-8 flex flex-col gap-4"
        style={{ borderLeft: "4px solid var(--color-error)" }}
      >
        <h1
          className="text-xl font-bold"
          style={{ color: "var(--color-text-main)" }}
        >
          <span aria-hidden="true" style={{ color: "var(--color-error)" }}>
            ⚠{" "}
          </span>
          Something went wrong
        </h1>
        <p className="text-sm" style={{ color: "var(--color-text-muted)" }}>
          Could not load product details. Please try again later.
        </p>
        <div className="flex flex-wrap items-center gap-4">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => retry()}
          >
            Try again
          </button>
          <Link href={ROUTES.home} className="text-sm font-semibold underline">
            ← Back to the store
          </Link>
        </div>
      </div>
    </div>
  );
}
