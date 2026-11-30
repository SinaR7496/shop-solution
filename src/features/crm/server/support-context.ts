import "server-only";
import { z } from "zod";
import { db } from "@/server/db";
import { SupportError, supportNotFound } from "./support.error";
import {
  supportExternalIdSchema,
  type CreateSupportTicket,
} from "../schemas/support.schema";

const orderSchema = z.object({
  orderId: supportExternalIdSchema,
  customerId: supportExternalIdSchema,
  placedAt: z.iso.datetime({ offset: true }),
  items: z.array(z.record(z.string(), z.unknown())),
  total: z.number(),
});

// CRM owns profile content; this read never provisions a customer or identity.
export async function confirmSupportCustomer(customerId: string) {
  return (
    (await db.customer.findUnique({
      where: { id: customerId },
      select: { id: true, displayName: true },
    })) ?? supportNotFound()
  );
}

// The existing CRM proposal remains explicit configuration until Storefront
// supplies its public shared-server implementation. No direct Order table read.
export async function listSupportOrders(customerId: string) {
  let response: Response;
  try {
    const origin = new URL(process.env.CRM_STOREFRONT_API_URL ?? "");
    if (
      !["http:", "https:"].includes(origin.protocol) ||
      origin.username ||
      origin.password ||
      origin.search ||
      origin.hash ||
      origin.pathname !== "/"
    )
      throw new Error("Invalid owner origin");
    response = await fetch(
      `${origin.origin}/api/v1/customers/${encodeURIComponent(customerId)}/orders`,
      {
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(3000),
      },
    );
  } catch {
    throw new SupportError(
      503,
      "DEPENDENCY_UNAVAILABLE",
      "Storefront is unavailable. Please try again later.",
    );
  }
  if (response.status === 404) supportNotFound();
  if (response.status >= 500)
    throw new SupportError(
      503,
      "DEPENDENCY_UNAVAILABLE",
      "Storefront is unavailable. Please try again later.",
    );
  try {
    if (response.status !== 200) throw new Error("Unexpected status");
    const { data } = z
      .object({
        data: z.array(
          orderSchema.extend({ customerId: z.literal(customerId) }),
        ),
      })
      .parse(await response.json());
    if (new Set(data.map((order) => order.orderId)).size !== data.length)
      throw new Error("Duplicate order IDs");
    return data;
  } catch {
    throw new SupportError(
      502,
      "INVALID_UPSTREAM_RESPONSE",
      "Storefront returned an invalid response.",
    );
  }
}

export async function validateSupportContext(
  customerId: string,
  input: CreateSupportTicket,
) {
  await confirmSupportCustomer(customerId);
  if (input.kind === "failed_purchase")
    throw new SupportError(
      503,
      "DEPENDENCY_UNAVAILABLE",
      "Failed-purchase verification is not available yet. Please contact support with the attempt reference.",
    );
  const orders = await listSupportOrders(customerId);
  if (!orders.some((order) => order.orderId === input.orderId))
    supportNotFound();
}
