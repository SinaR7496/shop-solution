import { z } from "zod";
import {
  supportExternalIdSchema,
  supportMessageSchema,
} from "./support.schema";

const historyEntrySchema = z.strictObject({
  id: z.string().min(1),
  customerId: supportExternalIdSchema,
  occurredAt: z.iso.datetime(),
});
const eventReference = {
  orderId: supportExternalIdSchema,
  // Preserve the existing CloudEvent envelope, whose identity has no 200-char cap.
  source: z.string().min(1),
  eventId: z.string().min(1),
};

// Source IDs and timestamps remain attached to their owning records.
export const customerHistoryEntrySchema = z.discriminatedUnion("type", [
  historyEntrySchema.extend({
    type: z.literal("order.placed"),
    ...eventReference,
  }),
  historyEntrySchema.extend({
    type: z.literal("shipment.dispatched"),
    ...eventReference,
    shipmentId: supportExternalIdSchema,
  }),
  historyEntrySchema.extend({
    type: z.literal("ticket.created"),
    ticketId: z.uuid(),
    body: supportMessageSchema,
  }),
  historyEntrySchema.extend({
    type: z.literal("ticket.replied"),
    ticketId: z.uuid(),
    replyId: z.uuid(),
    authorId: supportExternalIdSchema,
    body: supportMessageSchema,
  }),
]);

export type CustomerHistoryEntry = z.infer<typeof customerHistoryEntrySchema>;
