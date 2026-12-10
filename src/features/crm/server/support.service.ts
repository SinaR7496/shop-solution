import "server-only";
import { z } from "zod";
import { db } from "@/server/db";
import {
  resolveCrmActor,
  requireCrmPermission,
  requireCrmCustomerAccess,
} from "./support.auth";
import {
  confirmSupportCustomer,
  validateSupportContext,
  listSupportOrders,
} from "./support-context";
import { supportNotFound } from "./support.error";
import {
  createSupportTicketSchema,
  supportExternalIdSchema,
  supportReplyInputSchema,
  supportReplySchema,
  supportTicketSchema,
} from "../schemas/support.schema";
import {
  customerSearchSchema,
  customerProfileSchema,
  paginationSchema,
  noteInputSchema,
  customerNoteSchema,
} from "../schemas/customer.schema";
import { cloudEventSchema } from "../schemas/event.schema";
import {
  customerHistoryEntrySchema,
  type CustomerHistoryEntry,
} from "../schemas/history.schema";

function toTicket(row: {
  id: string;
  customerId: string;
  kind: string;
  body: string;
  orderId: string | null;
  attemptId: string | null;
  createdAt: Date;
}) {
  return supportTicketSchema.parse({
    id: row.id,
    customerId: row.customerId,
    kind: row.kind,
    body: row.body,
    createdAt: row.createdAt.toISOString(),
    ...(row.kind === "order_question"
      ? { orderId: row.orderId }
      : { attemptId: row.attemptId }),
  });
}
function toReply(row: {
  id: string;
  ticketId: string;
  authorId: string;
  body: string;
  createdAt: Date;
}) {
  return supportReplySchema.parse({
    ...row,
    createdAt: row.createdAt.toISOString(),
  });
}
function toNote(row: {
  id: string;
  customerId: string;
  authorId: string;
  body: string;
  createdAt: Date;
}) {
  return customerNoteSchema.parse({
    ...row,
    createdAt: row.createdAt.toISOString(),
  });
}
function toCustomer(row: { id: string; displayName: string | null }) {
  return customerProfileSchema.parse({
    customerId: row.id,
    displayName: row.displayName,
  });
}

async function customerAccess(
  headers: Headers,
  id: unknown,
  permission = "tickets:read",
) {
  const actor = await resolveCrmActor(headers);
  const customerId = supportExternalIdSchema.parse(id);
  requireCrmCustomerAccess(actor, customerId, permission);
  return customerId;
}
async function findTicket(id: unknown) {
  return (
    (await db.crmSupportTicket.findUnique({
      where: { id: z.uuid().parse(id) },
    })) ?? supportNotFound()
  );
}

export async function createSupportTicket(
  headers: Headers,
  id: unknown,
  input: unknown,
) {
  const customerId = await customerAccess(headers, id, "tickets:write");
  const data = createSupportTicketSchema.parse(input);
  await validateSupportContext(customerId, data);
  return toTicket(
    await db.crmSupportTicket.create({ data: { customerId, ...data } }),
  );
}
export async function listCustomerTickets(
  headers: Headers,
  id: unknown,
  input: unknown = {},
) {
  const customerId = await customerAccess(headers, id);
  const { limit, offset } = paginationSchema.parse(input);
  await confirmSupportCustomer(customerId);
  const rows = await db.crmSupportTicket.findMany({
    where: { customerId },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    take: limit,
    skip: offset,
  });
  return rows.map(toTicket);
}
export async function getSupportTicket(headers: Headers, id: unknown) {
  const actor = await resolveCrmActor(headers);
  const row = await findTicket(id);
  requireCrmCustomerAccess(actor, row.customerId);
  return toTicket(row);
}
export async function createSupportReply(
  headers: Headers,
  id: unknown,
  input: unknown,
) {
  const actor = await resolveCrmActor(headers);
  requireCrmPermission(actor, "tickets:reply");
  const { body } = supportReplyInputSchema.parse(input);
  const ticket = await findTicket(id);
  return toReply(
    await db.crmSupportReply.create({
      data: { ticketId: ticket.id, authorId: actor.userId, body },
    }),
  );
}
export async function listSupportReplies(
  headers: Headers,
  id: unknown,
  input: unknown = {},
) {
  const actor = await resolveCrmActor(headers);
  const { limit, offset } = paginationSchema.parse(input);
  const ticket = await findTicket(id);
  requireCrmCustomerAccess(actor, ticket.customerId);
  const replies = await db.crmSupportReply.findMany({
    where: { ticketId: ticket.id },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    take: limit,
    skip: offset,
  });
  return replies.map(toReply);
}
export async function searchCrmCustomers(headers: Headers, input: unknown) {
  const actor = await resolveCrmActor(headers);
  requireCrmPermission(actor, "customers:read");
  const { q, limit, offset } = customerSearchSchema.parse(input);
  const customers = await db.customer.findMany({
    where: {
      OR: [
        { id: { contains: q, mode: "insensitive" } },
        { displayName: { contains: q, mode: "insensitive" } },
      ],
    },
    select: { id: true, displayName: true },
    orderBy: { id: "asc" },
    take: limit,
    skip: offset,
  });
  return customers.map(toCustomer);
}
export async function getCrmCustomer(headers: Headers, id: unknown) {
  const customerId = await customerAccess(headers, id, "customers:read");
  return toCustomer(await confirmSupportCustomer(customerId));
}
export async function addCustomerNote(
  headers: Headers,
  id: unknown,
  input: unknown,
) {
  const actor = await resolveCrmActor(headers);
  requireCrmPermission(actor, "customer_notes:write");
  const customerId = supportExternalIdSchema.parse(id);
  const { body } = noteInputSchema.parse(input);
  await confirmSupportCustomer(customerId);
  return toNote(
    await db.crmCustomerNote.create({
      data: { customerId, authorId: actor.userId, body },
    }),
  );
}
export async function listCustomerNotes(
  headers: Headers,
  id: unknown,
  input: unknown = {},
) {
  const actor = await resolveCrmActor(headers);
  requireCrmPermission(actor, "customers:read");
  const customerId = supportExternalIdSchema.parse(id);
  const { limit, offset } = paginationSchema.parse(input);
  await confirmSupportCustomer(customerId);
  const notes = await db.crmCustomerNote.findMany({
    where: { customerId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit,
    skip: offset,
  });
  return notes.map(toNote);
}

export async function listCustomerHistory(
  headers: Headers,
  id: unknown,
  input: unknown = {},
) {
  const customerId = await customerAccess(headers, id, "customers:read");
  const { limit, offset } = paginationSchema.parse(input);
  await confirmSupportCustomer(customerId);
  const orders = await listSupportOrders(customerId);
  const ordersById = new Map(orders.map((order) => [order.orderId, order]));
  // A repeatable snapshot prevents a reply appearing without its question.
  const [tickets, events] = await db.$transaction(
    [
      db.crmSupportTicket.findMany({
        where: { customerId },
        include: { replies: true },
      }),
      db.crmReceivedEvent.findMany({
        orderBy: [{ receivedAt: "asc" }, { source: "asc" }, { eventId: "asc" }],
        where: {
          AND: [
            {
              OR: [
                { event: { path: ["type"], equals: "order.placed" } },
                { event: { path: ["type"], equals: "shipment.dispatched" } },
              ],
            },
            {
              OR: orders.map((order) => ({
                event: { path: ["data", "orderId"], equals: order.orderId },
              })),
            },
          ],
        },
      }),
    ],
    { isolationLevel: "RepeatableRead" },
  );
  const entries: CustomerHistoryEntry[] = [];
  const salesWithEvents = new Set<string>();
  for (const row of events) {
    const event = cloudEventSchema.parse(row.event);
    if (event.type === "campaign.sent") continue;
    const order = ordersById.get(event.data.orderId);
    if (!order) continue;
    if (event.type === "order.placed") {
      if (
        event.data.customerId !== customerId ||
        salesWithEvents.has(event.data.orderId)
      )
        continue;
      salesWithEvents.add(event.data.orderId);
    }
    const common = {
      id: JSON.stringify([
        event.type === "order.placed" ? "0-sale" : "1-shipment",
        event.source,
        event.id,
      ]),
      customerId,
      occurredAt: new Date(
        event.type === "order.placed"
          ? order.placedAt
          : (event.time ?? row.receivedAt),
      ).toISOString(),
      source: event.source,
      eventId: event.id,
      orderId: event.data.orderId,
    };
    entries.push(
      customerHistoryEntrySchema.parse(
        event.type === "order.placed"
          ? { ...common, type: event.type }
          : { ...common, type: event.type, shipmentId: event.data.shipmentId },
      ),
    );
  }
  for (const order of orders) {
    if (salesWithEvents.has(order.orderId)) continue;
    const source = "/storefront/orders";
    entries.push({
      id: JSON.stringify(["0-sale", source, order.orderId]),
      customerId,
      type: "order.placed",
      occurredAt: new Date(order.placedAt).toISOString(),
      source,
      eventId: order.orderId,
      orderId: order.orderId,
    });
  }
  for (const ticket of tickets) {
    entries.push({
      id: JSON.stringify(["2-ticket", ticket.id]),
      customerId,
      type: "ticket.created",
      occurredAt: ticket.createdAt.toISOString(),
      ticketId: ticket.id,
      body: ticket.body,
    });
    for (const reply of ticket.replies)
      entries.push({
        id: JSON.stringify(["3-reply", ticket.id, reply.id]),
        customerId,
        type: "ticket.replied",
        occurredAt: reply.createdAt.toISOString(),
        ticketId: ticket.id,
        replyId: reply.id,
        authorId: reply.authorId,
        body: reply.body,
      });
  }
  return entries
    .sort(
      (a, b) =>
        Date.parse(a.occurredAt) - Date.parse(b.occurredAt) ||
        Buffer.compare(Buffer.from(a.id), Buffer.from(b.id)),
    )
    .slice(offset, offset + limit);
}
