import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";

export type CustomerLink = { customerId: string; userId: string };

const select = { id: true, userId: true } as const;
const toLink = (row: { id: string; userId: string }): CustomerLink => ({
  customerId: row.id,
  userId: row.userId,
});

export async function findCustomerLink(
  userId: string,
): Promise<CustomerLink | null> {
  const row = await db.customer.findUnique({ where: { userId }, select });
  return row ? toLink(row) : null;
}

// Inserts the empty Customer row. Returns null when another request created
// it first (unique violation on Customer.userId), so the caller re-reads.
export async function insertCustomerLink(
  userId: string,
): Promise<CustomerLink | null> {
  try {
    return toLink(await db.customer.create({ data: { userId }, select }));
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return null;
    }
    throw error;
  }
}
