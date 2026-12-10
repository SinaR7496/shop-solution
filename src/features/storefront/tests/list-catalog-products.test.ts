import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  listDiscoveryOffers: vi.fn(),
  getSeller: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/features/marketplace/server", () => ({
  listDiscoveryOffers: mocks.listDiscoveryOffers,
  getSeller: mocks.getSeller,
}));

import {
  CATALOG_PAGE_SIZE,
  listCatalogProducts,
} from "../server/actions/list-catalog-products";

const offer = (
  n: number,
  overrides: Partial<{
    name: string;
    categorySlug: string;
    sellerId: string;
    priceMinor: number;
    maximumPriceMinor: number;
    availability: "in_stock" | "out_of_stock";
  }> = {},
) => ({
  offerId: `offer-${n}`,
  productId: `product-${n}`,
  sellerId: "seller-a",
  name: `Product ${String(n).padStart(3, "0")}`,
  categorySlug: "electronics",
  priceMinor: 1000,
  maximumPriceMinor: 1000,
  availability: "in_stock" as const,
  images: [{ imageUrl: `/api/v1/marketplace/images/img-${n}` }],
  ...overrides,
});

describe("listCatalogProducts", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getSeller.mockImplementation(async (sellerId: string) => ({
      sellerId,
      displayName: sellerId === "seller-a" ? "Alpen Audio" : "Other Shop",
    }));
  });

  it("maps public offers to cards with seller names, sorted by name", async () => {
    mocks.listDiscoveryOffers.mockResolvedValue([
      offer(2, { name: "Zebra lamp", sellerId: "seller-b" }),
      offer(1, {
        name: "apple stand",
        priceMinor: 12900,
        maximumPriceMinor: 13900,
        availability: "out_of_stock",
      }),
    ]);

    const result = await listCatalogProducts();

    expect(mocks.listDiscoveryOffers).toHaveBeenCalledWith("public");
    expect(result).toMatchObject({
      status: "ok",
      total: 2,
      page: 1,
      pageCount: 1,
    });
    if (result.status !== "ok") throw new Error("expected ok");
    expect(result.items.map((item) => item.name)).toEqual([
      "apple stand",
      "Zebra lamp",
    ]);
    expect(result.items[0]).toEqual({
      offerId: "offer-1",
      productId: "product-1",
      name: "apple stand",
      category: "electronics",
      categorySlug: "electronics",
      sellerName: "Alpen Audio",
      price: 129,
      priceVaries: true,
      images: ["/api/v1/marketplace/images/img-1"],
      inStock: false,
    });
    expect(result.items[1]).toMatchObject({
      sellerName: "Other Shop",
      priceVaries: false,
      inStock: true,
    });
  });

  it("filters by category slug", async () => {
    mocks.listDiscoveryOffers.mockResolvedValue([
      offer(1, { categorySlug: "audio" }),
      offer(2, { categorySlug: "electronics" }),
    ]);
    const result = await listCatalogProducts({ category: "audio" });
    if (result.status !== "ok") throw new Error("expected ok");
    expect(result.total).toBe(1);
    expect(result.items.map((item) => item.offerId)).toEqual(["offer-1"]);
  });

  it("pages through every offer", async () => {
    const all = Array.from({ length: CATALOG_PAGE_SIZE * 2 + 5 }, (_, i) =>
      offer(i + 1),
    );
    mocks.listDiscoveryOffers.mockResolvedValue(all);

    const pages = await Promise.all(
      [1, 2, 3].map((page) => listCatalogProducts({ page })),
    );
    const ids = pages.flatMap((p) =>
      p.status === "ok" ? p.items.map((item) => item.offerId) : [],
    );
    expect(pages.map((p) => p.status === "ok" && p.items.length)).toEqual([
      CATALOG_PAGE_SIZE,
      CATALOG_PAGE_SIZE,
      5,
    ]);
    expect(new Set(ids).size).toBe(all.length);
    expect(pages[0]).toMatchObject({ total: all.length, pageCount: 3 });
  });

  it("returns no items past the last page, with the real total", async () => {
    mocks.listDiscoveryOffers.mockResolvedValue([offer(1)]);
    const result = await listCatalogProducts({ page: 4 });
    expect(result).toMatchObject({
      status: "ok",
      items: [],
      total: 1,
      pageCount: 1,
      page: 4,
    });
  });

  it("treats an invalid page as the first page", async () => {
    mocks.listDiscoveryOffers.mockResolvedValue([offer(1)]);
    const result = await listCatalogProducts({ page: "abc" });
    expect(result).toMatchObject({ status: "ok", page: 1 });
  });

  it("reads each seller once and leaves the name out when it can't be read", async () => {
    mocks.listDiscoveryOffers.mockResolvedValue([
      offer(1),
      offer(2),
      offer(3, { sellerId: "seller-gone" }),
    ]);
    mocks.getSeller.mockImplementation(async (sellerId: string) => {
      if (sellerId === "seller-gone") throw new Error("not found");
      return { sellerId, displayName: "Alpen Audio" };
    });
    const result = await listCatalogProducts();
    if (result.status !== "ok") throw new Error("expected ok");
    expect(mocks.getSeller).toHaveBeenCalledTimes(2);
    expect(result.items.map((item) => item.sellerName)).toEqual([
      "Alpen Audio",
      "Alpen Audio",
      undefined,
    ]);
  });

  it("reports an error instead of substitute products when Marketplace fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.listDiscoveryOffers.mockRejectedValue(new Error("db down"));
    await expect(listCatalogProducts()).resolves.toEqual({ status: "error" });
  });
});
