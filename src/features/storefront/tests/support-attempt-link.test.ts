import { beforeEach, describe, expect, it, vi } from "vitest";

const readShopActor = vi.hoisted(() => vi.fn());
vi.mock("@/features/admin-identity/server", () => ({ readShopActor }));

import { simulateFailedAttemptHandler } from "../server/actions/simulate-failed-attempt";
import { supportWithAttempt } from "../utils/routes";

describe("supportWithAttempt", () => {
  it("builds /account/support?reportType=failed_purchase&attemptId=... with URL-encoded attemptId", () => {
    expect(supportWithAttempt("attempt-123")).toBe(
      "/account/support?reportType=failed_purchase&attemptId=attempt-123",
    );
    expect(supportWithAttempt("O-1001/attempt 1")).toBe(
      "/account/support?reportType=failed_purchase&attemptId=O-1001%2Fattempt%201",
    );
  });
});

describe("simulateFailedAttemptHandler", () => {
  beforeEach(() => {
    readShopActor.mockReset();
  });

  it("returns 401 when unauthenticated", async () => {
    readShopActor.mockResolvedValue({ kind: "anonymous" });

    const response = await simulateFailedAttemptHandler(
      new Request(
        "http://localhost:3000/api/v1/storefront/orders/failed-attempt",
      ),
    );

    expect(response.status).toBe(401);
  });

  it("returns attemptId, optional productId, and supportUrl for authenticated customers", async () => {
    readShopActor.mockResolvedValue({
      kind: "authenticated",
      actor: { userId: "user-1", emailVerified: true },
    });

    const response = await simulateFailedAttemptHandler(
      new Request(
        "http://localhost:3000/api/v1/storefront/orders/failed-attempt?productId=prod-1",
      ),
    );

    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      data: { attemptId: string; productId?: string; supportUrl: string };
    };
    expect(body.data.attemptId).toMatch(/^attempt-[0-9a-f]{8}$/);
    expect(body.data.productId).toBe("prod-1");
    expect(body.data.supportUrl).toBe(
      `/account/support?reportType=failed_purchase&attemptId=${body.data.attemptId}`,
    );
  });
});
