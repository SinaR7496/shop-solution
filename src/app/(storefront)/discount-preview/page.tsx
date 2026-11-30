"use client";

import Link from "next/link";
import { useState } from "react";
import DiscountCodeForm from "@/features/storefront/components/discount-code-form";

export default function DiscountPreviewPage() {
  const [code, setCode] = useState("");
  const [message, setMessage] = useState("");

  function handleApply(submittedCode: string) {
    setMessage(
      `Demo only: Apply received "${submittedCode}". No validation or discount was performed.`,
    );
  }

  return (
    <div className="flex items-center justify-center bg-slate-50 px-4 py-10 sm:px-6">
      <section className="w-full max-w-xl">
        <Link
          className="mb-6 inline-block text-sm font-medium text-[var(--color-primary)] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]"
          href="/login"
        >
          Back to login
        </Link>

        <div className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-9">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Discount code preview
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              Preview of the discount code form. Applying a code here does not
              validate it or change any prices.
            </p>
          </div>

          <DiscountCodeForm
            value={code}
            onValueChange={setCode}
            onApply={handleApply}
          />

          {message && (
            <p className="text-sm text-slate-600" role="status">
              {message}
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
