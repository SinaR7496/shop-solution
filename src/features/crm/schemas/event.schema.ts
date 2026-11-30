import { z } from "zod";

// CRM consumes the documented event envelope without owning orders or shipments.
const envelope = {
  specversion: z.literal("1.0"),
  source: z.string().min(1),
  id: z.string().min(1),
  time: z.iso.datetime({ offset: true }).optional(),
};

export const orderPlacedEventSchema = z.object({
  ...envelope,
  type: z.literal("order.placed"),
  data: z.object({
    orderId: z.string().min(1),
    customerId: z.string().min(1),
    // Item fields are not agreed with Storefront yet.
    items: z.array(z.record(z.string(), z.unknown())),
    total: z.number(),
  }),
});

export const shipmentDispatchedEventSchema = z.object({
  ...envelope,
  type: z.literal("shipment.dispatched"),
  data: z.object({
    shipmentId: z.string().min(1),
    orderId: z.string().min(1),
    carrier: z.string().min(1),
    trackingNumber: z.string().min(1),
  }),
});

export const campaignSentEventSchema = z.object({
  ...envelope,
  type: z.literal("campaign.sent"),
  data: z.object({
    campaignId: z.string().min(1),
    customerId: z.string().min(1),
    segmentId: z.string().min(1),
    subject: z.string().min(1),
  }),
});

export const cloudEventSchema = z.discriminatedUnion("type", [
  orderPlacedEventSchema,
  shipmentDispatchedEventSchema,
  campaignSentEventSchema,
]);

export type CloudEvent = z.infer<typeof cloudEventSchema>;
