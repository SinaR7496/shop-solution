import "server-only";
import {
  findCustomerLink,
  insertCustomerLink,
  type CustomerLink,
} from "../repositories/customer-repository";

export type { CustomerLink };

// Returns the Customer row of a signed-in user, creating the empty row on
// first customer use (first cart, checkout). Pass the user ID from
// readShopActor, never one taken from request input. An existing row is
// returned as it is: CRM owns and fills its profile fields. Concurrent first
// calls create exactly one row and all return it. Database errors propagate;
// map them to 503.
export async function getOrCreateCustomer(
  userId: string,
): Promise<CustomerLink> {
  const existing = await findCustomerLink(userId);
  if (existing) return existing;
  const created = await insertCustomerLink(userId);
  if (created) return created;
  // Lost the race: another request inserted the row after our read.
  const winner = await findCustomerLink(userId);
  if (!winner) throw new Error("customer row missing after unique violation");
  return winner;
}
