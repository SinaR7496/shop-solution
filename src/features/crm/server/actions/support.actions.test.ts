import { beforeEach, describe, expect, it, vi } from "vitest";
import { SupportError } from "../support.error";

const state = vi.hoisted(() => ({
  createTicket: vi.fn(),
  createReply: vi.fn(),
  addNote: vi.fn(),
  revalidate: vi.fn(),
}));
vi.mock("next/headers", () => ({
  headers: async () =>
    new Headers({ cookie: "better-auth.session_token=native-session" }),
}));
vi.mock("next/cache", () => ({ revalidatePath: state.revalidate }));
vi.mock("../support.service", () => ({
  createSupportTicket: state.createTicket,
  createSupportReply: state.createReply,
  addCustomerNote: state.addNote,
}));

const { submitCustomerNote, submitSupportReply, submitSupportTicket } =
  await import("./support.actions");
const initial = { succeeded: false, message: "" };
function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}
beforeEach(() => {
  vi.resetAllMocks();
});

describe("support form actions", () => {
  it("does not claim success or revalidate after a rejected owner reference", async () => {
    state.createTicket.mockRejectedValue(
      new SupportError(404, "NOT_FOUND", "Order not found."),
    );
    const result = await submitSupportTicket(
      "customer-1",
      initial,
      form({
        kind: "order_question",
        reference: "unknown",
        body: "Where is it?",
      }),
    );
    expect(result).toEqual({ succeeded: false, message: "Order not found." });
    expect(state.revalidate).not.toHaveBeenCalled();
  });

  it("returns only a confirmed ticket ID and ignores caller-supplied authors", async () => {
    state.createTicket.mockResolvedValue({ id: "ticket-1" });
    const result = await submitSupportTicket(
      "customer-1",
      initial,
      form({
        kind: "order_question",
        reference: "order-1",
        body: "Question",
        authorId: "forged",
      }),
    );
    expect(result).toEqual({
      succeeded: true,
      message: "Question saved.",
      ticketId: "ticket-1",
    });
    expect(state.createTicket).toHaveBeenCalledWith(
      expect.any(Headers),
      "customer-1",
      { kind: "order_question", body: "Question", orderId: "order-1" },
    );
    expect(state.createTicket.mock.calls[0][0].get("cookie")).toContain(
      "native-session",
    );
    expect(state.revalidate).toHaveBeenCalledWith("/account/support");
  });

  it("never presents an unavailable failed-attempt save as success", async () => {
    state.createTicket.mockRejectedValue(
      new SupportError(
        503,
        "DEPENDENCY_UNAVAILABLE",
        "Failed-purchase verification is not available yet.",
      ),
    );
    const result = await submitSupportTicket(
      "customer-1",
      initial,
      form({
        kind: "failed_purchase",
        reference: "attempt-1",
        body: "Purchase failed",
      }),
    );
    expect(result.succeeded).toBe(false);
    expect(result.ticketId).toBeUndefined();
    expect(state.createTicket).toHaveBeenCalledWith(
      expect.any(Headers),
      "customer-1",
      {
        kind: "failed_purchase",
        body: "Purchase failed",
        attemptId: "attempt-1",
      },
    );
  });

  it("keeps service failure details out of the client response", async () => {
    state.createReply.mockRejectedValue(
      new Error("private database connection detail"),
    );
    const result = await submitSupportReply(
      "ticket-1",
      initial,
      form({ body: "Answer" }),
    );
    expect(result.succeeded).toBe(false);
    expect(result.message).not.toContain("database");
    expect(state.revalidate).not.toHaveBeenCalled();
  });

  it("passes note writes through the authorized service and refreshes staff profile", async () => {
    state.addNote.mockResolvedValue({ id: "note-1" });
    const result = await submitCustomerNote(
      "customer-1",
      initial,
      form({ body: "Internal note", authorId: "forged" }),
    );
    expect(result.succeeded).toBe(true);
    expect(state.addNote).toHaveBeenCalledWith(
      expect.any(Headers),
      "customer-1",
      { body: "Internal note" },
    );
    expect(state.revalidate).toHaveBeenCalledWith("/crm/customers/customer-1");
  });
});
