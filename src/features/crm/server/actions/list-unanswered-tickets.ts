import "server-only";
import { db } from "@/server/db";
import { requireCrmPermission, resolveCrmActor } from "../support.auth";

export async function listUnansweredTickets(headers: Headers) {
  const actor = await resolveCrmActor(headers);
  requireCrmPermission(actor, "customers:read");
  requireCrmPermission(actor, "tickets:read");

  return db.crmSupportTicket.findMany({
    where: { replies: { none: {} } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 20,
    select: {
      id: true,
      body: true,
      createdAt: true,
      customer: { select: { displayName: true } },
    },
  });
}
