"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { demoPaidOrder } from "../../utils/example-paid-order";
import { receivePaidOrder } from "../services/invoices";
import { checkAccountingStaff, isDemoMode } from "../session";

export type DemoOrderState =
  | { kind: "idle" }
  | { kind: "created"; invoiceId: string; orderId: string }
  | { kind: "error"; message: string };

/**
 * The invoice page's "Receive a paid order" button: plays Storefront's part for the demo
 * (story steps f and k) by sending a freshly paid example order through the same
 * receivePaidOrder that Storefront calls. Only in demo mode, and only for an
 * allowed user.
 */
export async function receiveDemoPaidOrder(
  previous: DemoOrderState,
): Promise<DemoOrderState> {
  void previous;
  if (!isDemoMode())
    return {
      kind: "error",
      message:
        "The demo order is only available in demo mode (ACCOUNTING_DEMO_MODE).",
    };
  const access = await checkAccountingStaff(await headers(), "invoices:write");
  if (!access.ok)
    return { kind: "error", message: "You may not create invoices." };

  const result = await receivePaidOrder(demoPaidOrder());
  if (!result.ok) return { kind: "error", message: result.message };
  revalidatePath("/accounting/invoices");
  return {
    kind: "created",
    invoiceId: result.data.invoiceId,
    orderId: result.data.orderId,
  };
}
