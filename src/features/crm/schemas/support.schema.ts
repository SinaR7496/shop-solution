import { z } from "zod";

// Mirrors the CRM 0.5.0 integration contract, pending affected-owner review.
export const supportExternalIdSchema = z
  .string()
  .min(1)
  .max(200)
  .regex(/^\S+$/);
export const supportMessageSchema = z.string().trim().min(1).max(5000);
const timestampSchema = z.iso.datetime();

const orderQuestionInputSchema = z.strictObject({
  kind: z.literal("order_question"),
  body: supportMessageSchema,
  orderId: supportExternalIdSchema,
});
const failedPurchaseInputSchema = z.strictObject({
  kind: z.literal("failed_purchase"),
  body: supportMessageSchema,
  attemptId: supportExternalIdSchema,
});

export const createSupportTicketSchema = z.discriminatedUnion("kind", [
  orderQuestionInputSchema,
  failedPurchaseInputSchema,
]);

const ticketFields = {
  id: z.uuid(),
  customerId: supportExternalIdSchema,
  createdAt: timestampSchema,
};
export const supportTicketSchema = z.discriminatedUnion("kind", [
  orderQuestionInputSchema.extend(ticketFields),
  failedPurchaseInputSchema.extend(ticketFields),
]);
export const supportReplyInputSchema = z.strictObject({
  body: supportMessageSchema,
});
export const supportReplySchema = supportReplyInputSchema.extend({
  id: z.uuid(),
  ticketId: z.uuid(),
  authorId: supportExternalIdSchema,
  createdAt: timestampSchema,
});

export type CreateSupportTicket = z.infer<typeof createSupportTicketSchema>;
export type SupportTicket = z.infer<typeof supportTicketSchema>;
export type SupportReply = z.infer<typeof supportReplySchema>;
