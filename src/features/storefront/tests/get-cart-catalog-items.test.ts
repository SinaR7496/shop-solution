import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  class MarketplaceError extends Error {
    constructor(
      readonly status: number,
      readonly code: string,
    ) {
      super(code);
    }
  }
  return { getProduct: vi.fn(), MarketplaceError };
});

vi.mock("@/features/marketplace/server", () => ({
  getProduct: mocks.getProduct,
  MarketplaceError: mocks.MarketplaceError,
}));

import { getCartCatalogItems } from "../server/actions/get-cart-catalog-items";

const offerItem = (offerItemId: string, priceMinor: number, available = 5) => ({
  offerItemId,
  options: {},
  label: "Default",
  priceMinor,
  available,
  images: [],
  inheritsImages: true,
});

const catalog = {
  productId: "prod-1",
  name: "Headphones",
  description: "",
  categorySlug: "electronics",
  attributes: {},
  offers: [
    {
      offerId: "offer-cheap",
      sellerId: "seller-cheap",
      currency: "EUR",
      sellerDisplayName: "Cheap Shop",
      hasVariations: false,
      variationOptions: [],
      priceMinor: 8000,
      images: [{ imageUrl: "/img/cheap.jpg" }],
      items: [offerItem("item-cheap", 8000)],
    },
    {
      offerId: "offer-campus",
      sellerId: "seller-campus",
      currency: "EUR",
      sellerDisplayName: "Campus Goods",
      hasVariations: false,
      variationOptions: [],
      priceMinor: 8900,
      images: [{ imageUrl: "/img/campus.jpg" }],
      items: [offerItem("item-campus", 8900, 2)],
    },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("getCartCatalogItems", () => {
  it("returns current price and stock for items of any public offer", async () => {
    mocks.getProduct.mockResolvedValue(catalog);

    const result = await getCartCatalogItems([
      { productId: "prod-1", offerItemId: "item-campus" },
      { productId: "prod-1", offerItemId: "item-retired" },
    ]);

    expect(mocks.getProduct).toHaveBeenCalledTimes(1);
    expect(result["item-campus"]).toEqual({
      name: "Headphones",
      sellerName: "Campus Goods",
      category: "electronics",
      price: 89,
      image: "/img/campus.jpg",
      variantLabel: null,
      available: 2,
      offered: true,
    });
    expect(result["item-retired"]).toEqual({ offered: false });
  });

  it("marks items of a product that is gone as not offered", async () => {
    mocks.getProduct.mockRejectedValue(
      new mocks.MarketplaceError(404, "PRODUCT_NOT_FOUND"),
    );

    expect(
      await getCartCatalogItems([{ productId: "gone", offerItemId: "item-1" }]),
    ).toEqual({ "item-1": { offered: false } });
  });

  it("leaves items out when Marketplace cannot be read", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.getProduct.mockRejectedValue(new Error("connection lost"));

    expect(
      await getCartCatalogItems([{ productId: "prod-1", offerItemId: "a" }]),
    ).toEqual({});
  });

  it.each([
    null,
    "x",
    [{ productId: "" }],
    Array(101).fill({ productId: "p", offerItemId: "i" }),
  ])(
    "rejects malformed input %# without reading the catalog",
    async (input) => {
      expect(await getCartCatalogItems(input)).toEqual({});
      expect(mocks.getProduct).not.toHaveBeenCalled();
    },
  );
});
