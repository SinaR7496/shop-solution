import { describe, expect, it } from "vitest";
import {
  parseSuggestions,
  SUGGESTION_LIMIT,
  suggestionUrl,
} from "../utils/search-suggestions";

const item = (overrides: Record<string, unknown> = {}) => ({
  offerId: "offer-1",
  productId: "prod-1",
  sellerId: "seller-1",
  name: "Smart Speaker",
  category: "electronics",
  imageUrls: ["https://example.test/speaker.jpg"],
  priceMinor: 4999,
  currency: "EUR",
  availability: "in_stock",
  ...overrides,
});

describe("suggestionUrl", () => {
  it("does not search for fewer than two characters", () => {
    expect(suggestionUrl("")).toBeNull();
    expect(suggestionUrl("a")).toBeNull();
    expect(suggestionUrl("  a  ")).toBeNull();
  });

  it("asks the search API for a short page of the trimmed query", () => {
    const url = suggestionUrl("  smart tea & mugs ");
    expect(url).not.toBeNull();
    const parsed = new URL(url!, "http://localhost");
    expect(parsed.pathname).toBe("/api/v1/search");
    expect(parsed.searchParams.get("q")).toBe("smart tea & mugs");
    expect(parsed.searchParams.get("pageSize")).toBe(String(SUGGESTION_LIMIT));
  });
});

describe("parseSuggestions", () => {
  it("maps search items to suggestions with price in major units", () => {
    const result = parseSuggestions({
      data: { items: [item()], total: 12, page: 1, pageSize: 6 },
    });
    expect(result).toEqual({
      total: 12,
      items: [
        {
          productId: "prod-1",
          offerId: "offer-1",
          name: "Smart Speaker",
          category: "electronics",
          price: 49.99,
          image: "https://example.test/speaker.jpg",
          inStock: true,
        },
      ],
    });
  });

  it("marks out-of-stock offers and handles missing images", () => {
    const result = parseSuggestions({
      data: {
        items: [item({ availability: "out_of_stock", imageUrls: [] })],
        total: 1,
      },
    });
    expect(result?.items[0]).toMatchObject({ inStock: false, image: null });
  });

  it("skips items without a product ID, name or numeric price", () => {
    const result = parseSuggestions({
      data: {
        items: [
          item({ productId: undefined }),
          item({ name: 7 }),
          item({ priceMinor: "4999" }),
          null,
          item({ productId: "prod-2" }),
        ],
        total: 5,
      },
    });
    expect(result?.items.map((s) => s.productId)).toEqual(["prod-2"]);
  });

  it("returns an empty list for a search with no matches", () => {
    expect(parseSuggestions({ data: { items: [], total: 0 } })).toEqual({
      items: [],
      total: 0,
    });
  });

  it("treats malformed answers as errors, not as empty results", () => {
    expect(parseSuggestions(null)).toBeNull();
    expect(parseSuggestions("oops")).toBeNull();
    expect(parseSuggestions({ error: { code: "unavailable" } })).toBeNull();
    expect(parseSuggestions({ data: { items: "nope" } })).toBeNull();
  });
});
