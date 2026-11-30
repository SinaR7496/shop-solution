import { z } from "zod";
import {
  supportExternalIdSchema,
  supportMessageSchema,
} from "./support.schema";

const integerQuery = (fallback: number, minimum: number, maximum: number) =>
  z
    .string()
    .regex(/^\d+$/)
    .transform(Number)
    .pipe(z.number().int().min(minimum).max(maximum))
    .default(fallback);
export const paginationSchema = z.strictObject({
  limit: integerQuery(20, 1, 100),
  offset: integerQuery(0, 0, 2147483647),
});
export const customerSearchSchema = paginationSchema.extend({
  q: z.string().trim().min(1).max(200),
});
export const customerProfileSchema = z.strictObject({
  customerId: supportExternalIdSchema,
  displayName: z.string().nullable(),
});
export const noteInputSchema = z.strictObject({ body: supportMessageSchema });
export const customerNoteSchema = noteInputSchema.extend({
  id: z.uuid(),
  customerId: supportExternalIdSchema,
  authorId: supportExternalIdSchema,
  createdAt: z.iso.datetime(),
});
export type CrmCustomer = z.infer<typeof customerProfileSchema>;
export type CustomerNote = z.infer<typeof customerNoteSchema>;
