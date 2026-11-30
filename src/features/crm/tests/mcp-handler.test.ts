import { beforeEach, describe, expect, it, vi } from "vitest";
import { SupportError } from "../server/support.error";

const resolveCrmActor = vi.hoisted(() => vi.fn());
const getCrmCustomer = vi.hoisted(() => vi.fn());
vi.mock("../server/support.auth", () => ({ resolveCrmActor }));
vi.mock("../server/support.service", () => ({
  getCrmCustomer,
  addCustomerNote: vi.fn(),
  createSupportReply: vi.fn(),
  createSupportTicket: vi.fn(),
  getSupportTicket: vi.fn(),
  listCustomerHistory: vi.fn(),
  listCustomerNotes: vi.fn(),
  listCustomerTickets: vi.fn(),
  listSupportReplies: vi.fn(),
  searchCrmCustomers: vi.fn(),
}));
const { crmMcpHandler } = await import("../server/mcp/handler");

function request(
  method: string,
  params?: unknown,
  origin: string | undefined = "http://127.0.0.1:3000",
) {
  return new Request("http://localhost:3000/api/mcp/crm", {
    method: "POST",
    headers: {
      host: "127.0.0.1:3000",
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      "mcp-protocol-version": "2025-06-18",
      cookie: "better-auth.session_token=native-private-session",
      ...(origin === undefined ? {} : { origin }),
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method,
      ...(params === undefined ? {} : { params }),
    }),
  });
}
async function rpcBody(response: Response) {
  const body = await response.text();
  if (response.headers.get("content-type")?.includes("text/event-stream")) {
    const data = body.split(/\r?\n/).find((line) => line.startsWith("data: "));
    if (!data) throw new Error("MCP response did not include a data event.");
    return JSON.parse(data.slice(6));
  }
  return JSON.parse(body);
}
beforeEach(() => {
  vi.resetAllMocks();
  resolveCrmActor.mockResolvedValue({
    userId: "verified-user",
    customerId: "c-1",
    permissions: new Set(),
  });
});

describe("CRM MCP HTTP handler", () => {
  it("authenticates native sessions before discovery and sets no-store", async () => {
    const response = await crmMcpHandler(request("tools/list"));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(resolveCrmActor.mock.calls[0][0].get("cookie")).toContain(
      "native-private-session",
    );
    const body = await rpcBody(response);
    const tools = body.result.tools as {
      name: string;
      annotations: { readOnlyHint: boolean; idempotentHint: boolean };
    }[];
    expect(tools).toHaveLength(10);
    expect(
      tools.find((tool) => tool.name === "get_customer")?.annotations
        .readOnlyHint,
    ).toBe(true);
    expect(
      tools.find((tool) => tool.name === "create_reply")?.annotations
        .idempotentHint,
    ).toBe(false);
    expect(JSON.stringify(body)).not.toContain("native-private-session");
  });

  it("dispatches a protocol tool call through the same session-bound service", async () => {
    getCrmCustomer.mockResolvedValue({ customerId: "c-1", displayName: "Ada" });
    const response = await crmMcpHandler(
      request("tools/call", {
        name: "get_customer",
        arguments: { customerId: "c-1" },
      }),
    );
    const body = await rpcBody(response);
    expect(JSON.parse(body.result.content[0].text)).toEqual({
      data: { customerId: "c-1", displayName: "Ada" },
    });
    expect(getCrmCustomer.mock.calls[0][0].get("cookie")).toContain(
      "native-private-session",
    );
  });

  it.each([
    undefined,
    "https://attacker.example",
    "http://127.0.0.1:3000.attacker.example",
  ])(
    "rejects missing or foreign Origin %s before authentication",
    async (origin) => {
      const req = request("tools/list");
      if (origin === undefined) req.headers.delete("origin");
      else req.headers.set("origin", origin);
      const response = await crmMcpHandler(req);
      expect(response.status).toBe(403);
      expect(resolveCrmActor).not.toHaveBeenCalled();
    },
  );

  it.each([401, 503] as const)(
    "fails closed with HTTP %i when the authority denies access",
    async (status) => {
      resolveCrmActor.mockRejectedValue(
        new SupportError(
          status,
          status === 401 ? "UNAUTHENTICATED" : "DEPENDENCY_UNAVAILABLE",
          "Session unavailable.",
        ),
      );
      const response = await crmMcpHandler(request("tools/list"));
      expect(response.status).toBe(status);
      expect(response.headers.get("cache-control")).toBe("private, no-store");
      expect(getCrmCustomer).not.toHaveBeenCalled();
    },
  );
});
