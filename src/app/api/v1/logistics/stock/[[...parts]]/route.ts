import { NextResponse } from "next/server";
import {
  logisticsSession,
  productIdSchema,
  reserveSchema,
  setStockSchema,
  validOrigin,
} from "@/features/logistics/server";
export const runtime = "nodejs";
const fail = (status: number, code: string, message: string) =>
  NextResponse.json({ error: { code, message } }, { status });

// Staff gateway for the stock operations of contract 1.4.0. Same session rules as the shipments gateway.
async function handle(
  request: Request,
  context: { params: Promise<{ parts?: string[] }> },
) {
  if (request.method !== "GET" && !validOrigin(request))
    return fail(403, "FORBIDDEN", "Invalid origin");
  if (!(await logisticsSession()))
    return fail(
      401,
      "UNAUTHENTICATED",
      "A Logistics staff session is required",
    );
  const { parts = [] } = await context.params;
  const product =
    parts.length === 1 &&
    parts[0] !== "reservations" &&
    productIdSchema.safeParse(parts[0]).success;
  const reserveRoute = parts.length === 1 && parts[0] === "reservations";
  const allowed =
    (request.method === "GET" && (parts.length === 0 || product)) ||
    (request.method === "PUT" && product) ||
    (request.method === "POST" && reserveRoute);
  if (!allowed)
    return fail(422, "VALIDATION_ERROR", "Unknown operation or invalid ID");
  let body: string | undefined;
  if (request.method !== "GET") {
    const data = await request.json().catch(() => null);
    const result = (reserveRoute ? reserveSchema : setStockSchema).safeParse(
      data,
    );
    if (!result.success)
      return fail(422, "VALIDATION_ERROR", "Invalid request body");
    body = JSON.stringify(result.data);
  }
  const base = process.env.LOGISTICS_API_URL ?? "http://127.0.0.1:8000";
  try {
    const response = await fetch(
      `${base}/stock${parts.length ? "/" + parts.join("/") : ""}`,
      {
        method: request.method,
        body,
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
        headers: {
          "Content-Type": "application/json",
          ...(process.env.LOGISTICS_API_TOKEN
            ? { Authorization: `Bearer ${process.env.LOGISTICS_API_TOKEN}` }
            : {}),
        },
      },
    );
    return NextResponse.json(await response.json(), {
      status: response.status,
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return fail(
      503,
      "SERVICE_UNAVAILABLE",
      "The Logistics API could not be reached",
    );
  }
}
export { handle as GET, handle as POST, handle as PUT };
