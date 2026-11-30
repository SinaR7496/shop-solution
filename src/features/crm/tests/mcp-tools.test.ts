import { beforeEach, describe, expect, it, vi } from "vitest";
import { SupportError } from "../server/support.error";

const services = vi.hoisted(() => ({
  addCustomerNote: vi.fn(),
  createSupportReply: vi.fn(),
  createSupportTicket: vi.fn(),
  getCrmCustomer: vi.fn(),
  getSupportTicket: vi.fn(),
  listCustomerHistory: vi.fn(),
  listCustomerNotes: vi.fn(),
  listCustomerTickets: vi.fn(),
  listSupportReplies: vi.fn(),
  searchCrmCustomers: vi.fn(),
}));
vi.mock("../server/support.service", () => services);
const { createCrmTools } = await import("../server/mcp/tools");
const ticketId = "05907028-c7dd-4ba8-8719-d09c0a26be4a";
const headers = new Headers({
  cookie: "better-auth.session_token=private-cookie",
});
const text = (
  result: Awaited<
    ReturnType<ReturnType<typeof createCrmTools>["get_ticket"]["run"]>
  >,
) => JSON.parse(result.content[0].text);
beforeEach(() => vi.resetAllMocks());

describe("CRM MCP tools", () => {
  it("forwards the request session and pagination to the shared authorized service", async () => {
    services.searchCrmCustomers.mockResolvedValue([
      { customerId: "c-1", displayName: "Ada" },
    ]);
    const result = await createCrmTools(headers).search_customers.run({
      q: "Ada",
      limit: 5,
      offset: 10,
    });
    expect(text(result)).toEqual({
      data: [{ customerId: "c-1", displayName: "Ada" }],
    });
    expect(services.searchCrmCustomers).toHaveBeenCalledWith(
      expect.any(Headers),
      { q: "Ada", limit: "5", offset: "10" },
    );
    expect(services.searchCrmCustomers.mock.calls[0][0].get("cookie")).toBe(
      headers.get("cookie"),
    );
    expect(JSON.stringify(result)).not.toContain("private-cookie");
  });

  it("keeps header snapshots isolated between concurrent callers", async () => {
    services.getCrmCustomer.mockImplementation(
      async (requestHeaders, customerId) => ({
        customerId,
        observed: requestHeaders.get("cookie"),
      }),
    );
    const first = new Headers({ cookie: "session=first" });
    const firstTools = createCrmTools(first);
    first.set("cookie", "session=mutated");
    await Promise.all([
      firstTools.get_customer.run({ customerId: "c-1" }),
      createCrmTools(
        new Headers({ cookie: "session=second" }),
      ).get_customer.run({ customerId: "c-2" }),
    ]);
    const observed = services.getCrmCustomer.mock.calls.map(
      ([requestHeaders]) => requestHeaders.get("cookie"),
    );
    expect(observed).toEqual(["session=first", "session=second"]);
  });

  it.each(["authorId", "actor", "sessionToken", "permissions"])(
    "rejects model-supplied %s before a reply write",
    async (field) => {
      const result = await createCrmTools(headers).create_reply.run({
        ticketId,
        body: "Reply",
        [field]: "forged",
      });
      expect(result.isError).toBe(true);
      expect(text(result).error.code).toBe("INVALID_INPUT");
      expect(services.createSupportReply).not.toHaveBeenCalled();
    },
  );

  it("does not invent an order or bypass unavailable attempt verification", async () => {
    services.createSupportTicket.mockRejectedValue(
      new SupportError(
        503,
        "DEPENDENCY_UNAVAILABLE",
        "Failed-purchase verification is not available yet.",
      ),
    );
    const input = {
      customerId: "c-1",
      ticket: {
        kind: "failed_purchase",
        attemptId: "attempt-1",
        body: "Purchase failed",
      },
    };
    const result = await createCrmTools(headers).create_ticket.run(input);
    expect(services.createSupportTicket).toHaveBeenCalledWith(
      expect.any(Headers),
      "c-1",
      input.ticket,
    );
    expect(result.isError).toBe(true);
    expect(text(result).error.status).toBe(503);
    expect(input.ticket).not.toHaveProperty("orderId");
  });

  it("returns the service's permission denial instead of trusting a model identity", async () => {
    services.listCustomerTickets.mockRejectedValue(
      new SupportError(
        403,
        "FORBIDDEN",
        "You do not have permission for this support operation.",
      ),
    );
    const result = await createCrmTools(headers).list_tickets.run({
      customerId: "another-customer",
    });
    expect(result.isError).toBe(true);
    expect(text(result).error.code).toBe("FORBIDDEN");
  });

  it("keeps unexpected service errors and credentials out of tool responses", async () => {
    services.getSupportTicket.mockRejectedValue(
      new Error("postgresql://secret-password@private-db"),
    );
    const result = await createCrmTools(headers).get_ticket.run({ ticketId });
    expect(result.isError).toBe(true);
    expect(text(result).error.code).toBe("INTERNAL_ERROR");
    expect(JSON.stringify(result)).not.toMatch(
      /secret-password|private-cookie|private-db/,
    );
  });

  it("classifies mutations separately from reads and exposes no reset or delete tool", () => {
    const tools = createCrmTools(headers);
    const writes = Object.entries(tools)
      .filter(([, tool]) => !tool.readOnly)
      .map(([name]) => name);
    expect(writes).toEqual([
      "create_ticket",
      "create_reply",
      "add_customer_note",
    ]);
    expect(Object.keys(tools)).not.toContain("reset");
    expect(Object.keys(tools)).not.toContain("delete_ticket");
  });
});
