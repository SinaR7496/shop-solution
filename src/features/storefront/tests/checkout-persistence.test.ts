import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getCartCatalogItems: vi.fn() }));

vi.mock("@/features/storefront/server/actions/get-cart-catalog-items", () => ({
  getCartCatalogItems: mocks.getCartCatalogItems,
}));

import {
  addToCart,
  cartItemProblem,
  clearCart,
  refreshCartCatalog,
  summariseCart,
  type CartState,
} from "../utils/cart-store";
import { OrderError, submitCheckoutOrder } from "../utils/mock-api";
import type { CartLineSnapshot } from "../types/product";
import type { CheckoutData } from "../types/checkout";

const SNAPSHOT: CartLineSnapshot = {
  name: "Wireless headphones",
  sellerName: "Campus Goods",
  category: "electronics",
  price: 89,
  image: "/api/v1/marketplace/images/key",
  variantLabel: "Midnight blue",
  available: 4,
  offered: true,
};

function browserStorage() {
  const store = new Map<string, string>();
  vi.stubGlobal("window", {
    localStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
    },
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => true,
  });
  return store;
}

const stored = (store: Map<string, string>): CartState =>
  JSON.parse(store.get("storefront.cart") ?? "{}");

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("cart with Marketplace products", () => {
  it("keeps the offerItemId and shows the item from its snapshot", () => {
    const store = browserStorage();
    clearCart();
    addToCart("prv-p3", null, 2, "offer-item-3", SNAPSHOT);

    const state = stored(store);
    expect(state.lines).toEqual([
      expect.objectContaining({
        productId: "prv-p3",
        offerItemId: "offer-item-3",
        quantity: 2,
        snapshot: SNAPSHOT,
      }),
    ]);
    expect(summariseCart(state).items).toEqual([
      expect.objectContaining({
        productId: "prv-p3",
        offerItemId: "offer-item-3",
        productName: "Wireless headphones",
        variation: "Midnight blue",
        unitPrice: 89,
        lineTotal: 178,
        available: 4,
        offered: true,
      }),
    ]);
  });

  it("still drops lines that no catalogue can describe", () => {
    const state: CartState = {
      lines: [
        {
          lineId: "x::",
          productId: "unknown",
          offerItemId: "item-x",
          variation: null,
          quantity: 1,
        },
      ],
      discountCode: null,
      appliedDiscount: null,
    };
    expect(summariseCart(state).items).toEqual([]);
  });

  it("refreshes price and stock, and marks items that are gone", async () => {
    const store = browserStorage();
    clearCart();
    addToCart("prv-p3", null, 1, "offer-item-3", SNAPSHOT);
    addToCart("prv-p1", null, 1, "offer-item-1", { ...SNAPSHOT, name: "Lamp" });
    mocks.getCartCatalogItems.mockResolvedValue({
      "offer-item-3": { ...SNAPSHOT, price: 79, available: 1 },
      "offer-item-1": { offered: false },
    });

    expect(await refreshCartCatalog()).toBe(true);
    expect(mocks.getCartCatalogItems).toHaveBeenCalledWith([
      { productId: "prv-p3", offerItemId: "offer-item-3" },
      { productId: "prv-p1", offerItemId: "offer-item-1" },
    ]);
    const items = summariseCart(stored(store)).items;
    expect(items.map((i) => [i.unitPrice, cartItemProblem(i)])).toEqual([
      [79, null],
      [89, "No longer available"],
    ]);
  });

  it("keeps the snapshot when Marketplace cannot be asked", async () => {
    const store = browserStorage();
    clearCart();
    addToCart("prv-p3", null, 1, "offer-item-3", SNAPSHOT);
    mocks.getCartCatalogItems.mockRejectedValue(new Error("offline"));

    expect(await refreshCartCatalog()).toBe(false);
    expect(stored(store).lines[0].snapshot).toEqual(SNAPSHOT);
  });

  it("marks built-in demo products as not orderable", () => {
    const state: CartState = {
      lines: [
        { lineId: "P-5::", productId: "P-5", variation: null, quantity: 2 },
      ],
      discountCode: null,
      appliedDiscount: null,
    };
    const [item] = summariseCart(state).items;
    expect(item).toMatchObject({ productId: "P-5", sample: true });
    expect(item.offerItemId).toBeUndefined();
    expect(cartItemProblem(item)).toBe("Sample product, not sold in the shop");
  });

  it.each([
    [{ quantity: 1, available: 4, offered: true }, null],
    [{ quantity: 5, available: 4, offered: true }, "Only 4 left"],
    [{ quantity: 1, available: 0, offered: true }, "Sold out"],
    [{ quantity: 1, available: 0, offered: false }, "No longer available"],
    [{ quantity: 3 }, null],
  ])("reports %j as %j", (item, problem) => {
    expect(cartItemProblem(item)).toBe(problem);
  });
});

const CHECKOUT: CheckoutData = {
  customerId: null,
  guestEmail: null,
  shippingAddress: {
    fullName: "Casey Example",
    street: "Teststraße",
    houseNumber: "7",
    postcode: "10115",
    city: "Berlin",
    country: "Germany",
  },
  billingAddress: {
    fullName: "Casey Example",
    street: "Teststraße",
    houseNumber: "7",
    postcode: "10115",
    city: "Berlin",
    country: "Germany",
  },
  shippingMethod: "Standard Parcel Delivery",
  shippingMethodCode: "STANDARD",
  paymentMethod: "Visa ending in •••• 4242",
  cartItems: [
    {
      itemId: "prv-p3::",
      productId: "prv-p3",
      offerItemId: "offer-item-3",
      productName: "Wireless headphones",
      sellerName: "Campus Goods",
      thumbnailUrl: "",
      unitPrice: 89,
      quantity: 2,
      lineTotal: 178,
    },
  ],
  subtotal: 178,
  discountCode: null,
  discountAmount: 0,
  totalAmount: 181.99,
  currency: "EUR",
} as CheckoutData;

function respond(status: number, body?: unknown) {
  const fetch = vi.fn().mockResolvedValue(
    new Response(body === undefined ? null : JSON.stringify(body), {
      status,
    }),
  );
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

async function rejection(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    return error instanceof OrderError ? error.kind : error;
  }
  return "resolved";
}

describe("submitCheckoutOrder", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns the saved order and sends the Marketplace item", async () => {
    const fetch = respond(201, {
      data: {
        persisted: true,
        orderId: "O-870321",
        customerId: "cust-c",
        paymentReference: "PAY-870321-abc",
        placedAt: "2026-12-07T16:48:37.645Z",
        grandTotalMinor: 18199,
      },
    });

    const order = await submitCheckoutOrder(CHECKOUT, true);

    expect(order).toMatchObject({
      orderId: "O-870321",
      customerId: "cust-c",
      totalAmount: 181.99,
      paymentStatus: "pending",
    });
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe("/api/v1/storefront/orders");
    expect(JSON.parse(init.body).items).toEqual([
      { productId: "prv-p3", offerItemId: "offer-item-3", quantity: 2 },
    ]);
  });

  it.each([
    [
      200,
      { data: { persisted: false, reason: "no_catalog_items" } },
      "not_saved",
    ],
    [401, { error: { code: "UNAUTHENTICATED" } }, "sign_in"],
    [503, { error: { code: "SERVICE_UNAVAILABLE" } }, "unavailable"],
    [400, { error: { code: "INVALID_INPUT" } }, "failed"],
    [409, { error: { code: "ITEMS_UNAVAILABLE" } }, "items_unavailable"],
    [500, undefined, "unavailable"],
    [201, { data: {} }, "failed"],
  ])(
    "never confirms an order the server did not save (%i)",
    async (status, body, kind) => {
      respond(status, body);
      expect(await rejection(submitCheckoutOrder(CHECKOUT, true))).toBe(kind);
    },
  );

  it("reports a network failure as unavailable", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
    expect(await rejection(submitCheckoutOrder(CHECKOUT, true))).toBe(
      "unavailable",
    );
  });

  it("asks every guest to sign in, without a request or a simulated order", async () => {
    const fetch = respond(201, {});
    expect(await rejection(submitCheckoutOrder(CHECKOUT, false))).toBe(
      "sign_in",
    );
    const demoOnly = {
      ...CHECKOUT,
      cartItems: [{ ...CHECKOUT.cartItems[0], offerItemId: undefined }],
    };
    expect(await rejection(submitCheckoutOrder(demoOnly, false))).toBe(
      "sign_in",
    );
    expect(fetch).not.toHaveBeenCalled();
  });
});
