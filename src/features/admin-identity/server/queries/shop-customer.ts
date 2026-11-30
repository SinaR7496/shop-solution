import "server-only";
import { db } from "@/server/db";
import type { ShopCustomerResult } from "../../types/shop-customer";
import { readShopActor } from "../services/shop-actor";

// Identity owns the user/customer binding. This query never provisions a row
// and never accepts a caller-supplied user ID or an email-based identity match.
export async function resolveShopCustomer(
  headers: Headers,
): Promise<ShopCustomerResult> {
  try {
    const result = await readShopActor(headers);
    if (result.kind !== "authenticated") return result;
    const customer = await db.customer.findUnique({
      where: { userId: result.actor.userId },
      select: { id: true },
    });
    return {
      kind: "authenticated",
      actor: result.actor,
      customerId: customer?.id ?? null,
    };
  } catch {
    return { kind: "unavailable" };
  }
}
