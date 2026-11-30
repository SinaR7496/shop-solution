"use client";

import { useId, type FormEvent } from "react";

export type DiscountCodeFormProps = {
  value: string;
  onValueChange: (value: string) => void;
  onApply: (value: string) => void;
  disabled?: boolean;
  isPending?: boolean;
};

export default function DiscountCodeForm({
  value,
  onValueChange,
  onApply,
  disabled = false,
  isPending = false,
}: DiscountCodeFormProps) {
  const inputId = useId();
  const isDisabled = disabled || isPending;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!isDisabled) {
      onApply(value);
    }
  }

  return (
    <form
      aria-busy={isPending}
      className="w-full space-y-3"
      onSubmit={handleSubmit}
    >
      <label
        className="block text-sm font-medium text-slate-700"
        htmlFor={inputId}
      >
        Discount code
      </label>

      <div className="flex flex-col gap-3 sm:flex-row">
        <input
          autoComplete="off"
          className="block min-w-0 flex-1 rounded-lg border border-slate-300 px-3.5 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[var(--color-primary)] focus:ring-2 focus:ring-[var(--color-primary)]/20 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500 uppercase"
          disabled={isDisabled}
          id={inputId}
          name="discountCode"
          pattern="[A-Za-z0-9_]*"
          onChange={(event) => {
            const sanitized = event.target.value
              .toUpperCase()
              .replace(/[^A-Z0-9_]/g, "");
            onValueChange(sanitized);
          }}
          placeholder="Enter discount code"
          type="text"
          value={value}
        />
        <button
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[var(--color-primary)] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[var(--color-primary-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)] disabled:cursor-not-allowed disabled:bg-slate-400"
          disabled={isDisabled}
          type="submit"
        >
          {isPending ? (
            <>
              <span
                aria-hidden="true"
                className="size-4 animate-spin rounded-full border-2 border-current border-r-transparent"
              />
              Applying...
            </>
          ) : (
            "Apply"
          )}
        </button>
      </div>

      {isPending && (
        <p className="text-sm text-slate-600" role="status" aria-live="polite">
          Applying discount code...
        </p>
      )}
    </form>
  );
}
