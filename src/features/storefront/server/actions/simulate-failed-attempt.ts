import "server-only";
import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { readShopActor } from "@/features/admin-identity/server";
import { supportWithAttempt } from "../../utils/routes";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" } as const;
const optionalIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .regex(/^[A-Za-z0-9_-]+$/)
  .optional();

export async function simulateFailedAttemptHandler(
  request: Request,
): Promise<NextResponse> {
  const actorResult = await readShopActor(request.headers);
  if (actorResult.kind === "anonymous") {
    return NextResponse.json(
      {
        error: {
          code: "UNAUTHENTICATED",
          message: "Sign in to simulate a failed purchase attempt.",
        },
      },
      { status: 401, headers: NO_STORE_HEADERS },
    );
  }
  if (actorResult.kind === "unavailable") {
    return NextResponse.json(
      {
        error: {
          code: "SERVICE_UNAVAILABLE",
          message: "Identity service is temporarily unavailable.",
        },
      },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }

  const { searchParams } = new URL(request.url);
  const parsedProductId = optionalIdSchema.safeParse(
    searchParams.get("productId") ?? undefined,
  );
  const parsedOfferItemId = optionalIdSchema.safeParse(
    searchParams.get("offerItemId") ?? undefined,
  );
  if (!parsedProductId.success || !parsedOfferItemId.success) {
    return NextResponse.json(
      {
        error: {
          code: "INVALID_INPUT",
          message: "Invalid productId or offerItemId query parameter.",
        },
      },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const attemptId = `attempt-${randomUUID().slice(0, 8)}`;
  return NextResponse.json(
    {
      data: {
        attemptId,
        ...(parsedProductId.data ? { productId: parsedProductId.data } : {}),
        ...(parsedOfferItemId.data
          ? { offerItemId: parsedOfferItemId.data }
          : {}),
        supportUrl: supportWithAttempt(attemptId),
      },
    },
    { status: 200, headers: NO_STORE_HEADERS },
  );
}
