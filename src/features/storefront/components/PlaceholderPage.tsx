/**
 * PlaceholderPage — simple shell for destinations that have no content yet
 * (pages owned by another ERP module, or static information pages).
 */

import Link from "next/link";
import { ROUTES } from "@/features/storefront/utils/routes";

export default function PlaceholderPage({
  title,
  message,
}: {
  title: string;
  message: string;
}) {
  return (
    <div className="max-w-2xl mx-auto px-4 py-8">
      <div
        className="p-8 flex flex-col gap-4"
        style={{
          background: "var(--color-canvas)",
          border: "1px solid var(--color-frame)",
          borderRadius: "var(--radius)",
          boxShadow: "var(--shadow-sm)",
        }}
      >
        <h1
          className="text-2xl font-bold"
          style={{ color: "var(--color-text-main)" }}
        >
          {title}
        </h1>
        <p className="text-sm" style={{ color: "var(--color-text-muted)" }}>
          {message}
        </p>
        <div>
          <Link
            href={ROUTES.home}
            className="text-sm font-semibold underline"
            style={{ color: "var(--color-accent)" }}
          >
            ← Back to the store
          </Link>
        </div>
      </div>
    </div>
  );
}
