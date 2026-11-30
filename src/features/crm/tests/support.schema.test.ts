import { describe, expect, it } from "vitest";
import {
  createSupportTicketSchema,
  supportReplyInputSchema,
} from "../schemas/support.schema";
import {
  paginationSchema,
  customerSearchSchema,
  noteInputSchema,
} from "../schemas/customer.schema";
import { customerHistoryEntrySchema } from "../schemas/history.schema";

describe("CRM input boundaries", () => {
  it("accepts an order question or a failed attempt, never a mixed context", () => {
    expect(
      createSupportTicketSchema.parse({
        kind: "order_question",
        orderId: "order-1",
        body: " Question ",
      }).body,
    ).toBe("Question");
    expect(
      createSupportTicketSchema.parse({
        kind: "failed_purchase",
        attemptId: "attempt-1",
        body: "Report",
      }),
    ).toMatchObject({ attemptId: "attempt-1" });
    for (const input of [
      {
        kind: "order_question",
        orderId: "order-1",
        attemptId: "attempt-1",
        body: "Question",
      },
      { kind: "failed_purchase", orderId: "order-1", body: "Report" },
      { kind: "order_question", orderId: "with spaces", body: "Question" },
      {
        kind: "order_question",
        orderId: "order-1",
        customerId: "forged",
        body: "Question",
      },
    ])
      expect(createSupportTicketSchema.safeParse(input).success).toBe(false);
  });
  it.each(["", " \n ", "x".repeat(5001), null, 42])(
    "rejects invalid reply/note body %j",
    (body) => {
      expect(supportReplyInputSchema.safeParse({ body }).success).toBe(false);
      expect(noteInputSchema.safeParse({ body }).success).toBe(false);
    },
  );
  it("requires bounded integer pagination with no extra query fields", () => {
    expect(paginationSchema.parse({})).toEqual({ limit: 20, offset: 0 });
    for (const input of [
      { limit: "0" },
      { limit: "101" },
      { offset: "-1" },
      { limit: "1e2" },
      { offset: "2147483648" },
      { extra: "field" },
    ])
      expect(paginationSchema.safeParse(input).success).toBe(false);
    expect(customerSearchSchema.safeParse({ q: " " }).success).toBe(false);
  });
  it("requires canonical source references and UTC timestamps in public history", () => {
    const entry = {
      id: "event",
      customerId: "customer-1",
      occurredAt: "2026-11-30T10:00:00.000Z",
      type: "shipment.dispatched",
      orderId: "order-1",
      source: "/test",
      eventId: "event-1",
      shipmentId: "shipment-1",
    };
    expect(customerHistoryEntrySchema.safeParse(entry).success).toBe(true);
    expect(
      customerHistoryEntrySchema.safeParse({ ...entry, shipmentId: undefined })
        .success,
    ).toBe(false);
    expect(
      customerHistoryEntrySchema.safeParse({
        ...entry,
        occurredAt: "2026-11-30T11:00:00+01:00",
      }).success,
    ).toBe(false);
  });
});
