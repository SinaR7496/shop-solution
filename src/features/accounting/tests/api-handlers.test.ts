import { beforeEach, describe, expect, it, vi } from "vitest";

const checkAccountingStaff = vi.fn();
vi.mock("../server/session", () => ({ checkAccountingStaff }));

const receivePaidOrder = vi.fn();
const listInvoices = vi.fn();
const getInvoice = vi.fn();
vi.mock("../server/services/invoices", () => ({
  receivePaidOrder,
  listInvoices,
  getInvoice,
}));

const { createInvoiceHandler, getInvoiceHandler, listInvoicesHandler } =
  await import("../server/actions/api-handlers");

const base = "http://localhost/api/v1/accounting/invoices";

beforeEach(() => {
  vi.clearAllMocks();
  checkAccountingStaff.mockResolvedValue({ ok: true, mode: "staff" });
});

describe("/api/v1/accounting/invoices", () => {
  it.each([
    [401, "UNAUTHENTICATED"],
    [403, "FORBIDDEN"],
    [503, "IDENTITY_UNAVAILABLE"],
  ])(
    "answers %i (%s) and does nothing without staff access",
    async (status, code) => {
      checkAccountingStaff.mockResolvedValue({ ok: false, status });
      const response = await createInvoiceHandler(
        new Request(base, { method: "POST", body: "{}" }),
      );
      expect(response.status).toBe(status);
      expect((await response.json()).error.code).toBe(code);
      expect(receivePaidOrder).not.toHaveBeenCalled();
    },
  );

  it("creates the invoice and answers 201 with { data }", async () => {
    receivePaidOrder.mockResolvedValue({
      ok: true,
      data: { invoiceId: "INV-1" },
    });
    const response = await createInvoiceHandler(
      new Request(base, { method: "POST", body: JSON.stringify({ a: 1 }) }),
    );
    expect(response.status).toBe(201);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({ data: { invoiceId: "INV-1" } });
    expect(receivePaidOrder).toHaveBeenCalledWith({ a: 1 });
    expect(checkAccountingStaff).toHaveBeenCalledWith(
      expect.any(Headers),
      "invoices:write",
    );
  });

  it("answers 422 for a body that is not JSON", async () => {
    const response = await createInvoiceHandler(
      new Request(base, { method: "POST", body: "{not json" }),
    );
    expect(response.status).toBe(422);
    expect(receivePaidOrder).not.toHaveBeenCalled();
  });

  it("passes errors on in the shared envelope", async () => {
    receivePaidOrder.mockResolvedValue({
      ok: false,
      status: 422,
      code: "VALIDATION_ERROR",
      message: "The paid order is not valid.",
      fieldErrors: { orderId: ["bad"] },
    });
    const response = await createInvoiceHandler(
      new Request(base, { method: "POST", body: "{}" }),
    );
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({
      error: {
        code: "VALIDATION_ERROR",
        message: "The paid order is not valid.",
        fieldErrors: { orderId: ["bad"] },
      },
    });
  });

  it("forwards only the known, non-empty filters", async () => {
    listInvoices.mockResolvedValue({ ok: true, data: [] });
    await listInvoicesHandler(
      new Request(`${base}?orderId=ORD-1&customerId=&evil=1`),
    );
    expect(listInvoices).toHaveBeenCalledWith({ orderId: "ORD-1" });
    expect(checkAccountingStaff).toHaveBeenCalledWith(
      expect.any(Headers),
      "invoices:read",
    );
  });

  it("reads one invoice by its decoded ID", async () => {
    getInvoice.mockResolvedValue({ ok: true, data: { invoiceId: "INV-1" } });
    const response = await getInvoiceHandler(new Request(`${base}/INV-1`), {
      params: Promise.resolve({ invoiceId: "INV-1" }),
    });
    expect(response.status).toBe(200);
    expect(getInvoice).toHaveBeenCalledWith("INV-1");
  });
});
