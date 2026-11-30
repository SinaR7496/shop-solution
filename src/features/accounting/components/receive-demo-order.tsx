"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Button } from "@/shared/components/ui/button";
import {
  receiveDemoPaidOrder,
  type DemoOrderState,
} from "../server/actions/demo";

const initial: DemoOrderState = { kind: "idle" };

export function ReceiveDemoOrder() {
  const [state, action, pending] = useActionState(
    receiveDemoPaidOrder,
    initial,
  );
  return (
    <form action={action} className="grid gap-3">
      <div>
        <Button type="submit" disabled={pending} className="min-h-11">
          {pending ? "Receiving…" : "Receive a paid order"}
        </Button>
      </div>
      <p role="status" className="text-sm">
        {state.kind === "created" && (
          <>
            Order <span className="font-mono">{state.orderId}</span> arrived
            paid. Invoice{" "}
            <Link
              href={`/accounting/invoices?invoice=${encodeURIComponent(state.invoiceId)}`}
              className="rounded-sm text-link underline underline-offset-4"
            >
              {state.invoiceId}
            </Link>{" "}
            was created.
          </>
        )}
      </p>
      {state.kind === "error" && (
        <p role="alert" className="text-sm text-destructive">
          {state.message}
        </p>
      )}
    </form>
  );
}
