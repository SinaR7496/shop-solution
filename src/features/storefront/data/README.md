# Mock data and mock behaviour

The backend is not connected yet. Everything the Storefront shows comes from
the files below. No API endpoints were invented: each mock stands for a
contract that is already listed in `docs/ui-spec.md` §4.

## Where things live

| What                                                        | File                                              | Stands for                                                                           |
| ----------------------------------------------------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Products and categories                                     | `src/data/products/mockProducts.ts`               | Marketplace `GET /products`, `GET /products/{productId}`                             |
| Homepage banners                                            | `src/data/banners/mockBanners.ts`                 | Marketing `banners[]`                                                                |
| Discount code rules                                         | `src/data/discounts/mockDiscountCodes.ts`         | Rules owned by Marketing                                                             |
| Saved addresses, shipping methods                           | `src/data/checkout/mockCheckoutData.ts`           | CRM profile, Logistics `shippingInfo`                                                |
| Homepage categories, incl. simulated call                   | `src/data/categories/catalogueCategories.ts`      | Marketplace categories (derived from the mock catalogue)                             |
| Circular category selector preview names (development only) | `src/data/categories/shortcutPreview.ts`          | Nothing yet: fills the ten-item row until Marketplace provides real categories       |
| Related products (preview only, incl. simulated call)       | `src/data/recommendations/mockRecommendations.ts` | Search & Recommendations `GET /api/v1/recommendations/similar`                       |
| Simulated module calls                                      | `src/lib/mock-api.ts`                             | Marketing discount validation, Logistics shipping options, Accounting order creation |
| Cart state                                                  | `src/lib/cart-store.ts`                           | Cart (browser `localStorage`, key `storefront.cart`)                                 |
| Login state                                                 | `src/lib/mock-session.ts`                         | Admin & Identity `isAuthenticated` (browser `sessionStorage`)                        |
| VAT rate and price formatting                               | `src/lib/pricing.ts`                              | Accounting `vatRate`                                                                 |

Product images are local files in `public/assets/images/products/` (photos from Unsplash).

## Behaviour

- **Cart**: stores only product id, variation and quantity. Names and prices
  are read from the product catalogue each time. The cart survives page
  navigation and reloads and is emptied after a successful order.
- **Prices** include 19% VAT. The VAT line shows the portion contained in the total.
- **Login**: any email and password sign you in. Signed-in customers get the
  saved addresses of the mock customer `C-1` pre-filled in checkout.
- **Out of stock**: product `P-6` (Instant Camera) cannot be added to the cart.
- **Simulated delays**: discount validation 0.4 s, shipping options 0.5 s, placing an order 0.9 s.
- **Order numbers** are random (`O-1000` to `O-9999`). Orders are not stored anywhere.

## Discount codes

A code only applies after it has been entered and submitted, in the cart or in
checkout Step 3. The applied code is shared between both pages.

| Code          | Result                                                                       |
| ------------- | ---------------------------------------------------------------------------- |
| `WELCOME10`   | €10.00 off                                                                   |
| `SPRING20`    | 20% off the subtotal                                                         |
| `FREESHIP`    | Deducts the cost of the selected shipping method                             |
| `MIN150`      | €15.00 off for a subtotal of €150 or more, otherwise `min_order_not_reached` |
| `EXPIRED5`    | `code_expired`                                                               |
| `INACTIVE`    | `code_inactive`                                                              |
| `COMINGSOON`  | `code_not_started`                                                           |
| anything else | `code_not_found`                                                             |

## Forcing loading, empty and error states

Add `?simulate=<scenario>` to the page URL. The parameter is read when the
simulated call is made, so it must be present on the page where the call happens.

| URL                                      | State shown                                                                           |
| ---------------------------------------- | ------------------------------------------------------------------------------------- |
| `/products?simulate=empty`               | Catalogue: "No products available at the moment."                                     |
| `/products?simulate=error`               | Catalogue: "Could not load products. Please try again later."                         |
| `/cart?simulate=discount-error`          | Discount code: "Could not validate discount code. Please try again."                  |
| `/checkout?simulate=discount-error`      | Same, in checkout Step 3                                                              |
| `/checkout?simulate=shipping-error`      | Step 2: shipping options unavailable, with "Try again"                                |
| `/checkout?simulate=shipping-empty`      | Step 2: no shipping options                                                           |
| `/checkout?simulate=order-error`         | Step 3: "We could not place your order. Please try again."                            |
| `/checkout?simulate=order-unavailable`   | Step 3: "Order service is currently unavailable. Please try again later."             |
| `/?simulate=categories-loading`          | Circular category selector: skeleton circles (stays loading)                          |
| `/?simulate=categories-empty`            | Circular category selector: no real categories (development previews still show)      |
| `/?simulate=categories-error`            | Circular category selector: "Couldn’t load categories." — "Try again" then loads them |
| `/products/P-1?simulate=related-loading` | Related Products: loading skeleton (stays loading)                                    |
| `/products/P-1?simulate=related-empty`   | Related Products: "No related products are available for this item yet."              |
| `/products/P-1?simulate=related-error`   | Related Products: "Related products could not be loaded right now." with "Try again"  |

## Homepage categories

`loadCategories()` in `src/services/categories.ts` supplies the categories for
the circular category selector (below the promotional cards) and the header
navigation; components receive the `CategorySummary` model from
`src/types/category.ts` and nothing else.

- **Now:** categories come from the mock catalogue (`src/data/categories`), in
  development and production alike, because the whole catalogue is still the
  Marketplace stand-in. The selector therefore links exactly the catalogue's
  categories to the existing filter `/products?category=<name>`. No sample
  categories exist beyond the catalogue. `imageUrl` stays in the model for
  later use.
- **Marketplace:** add its client in `src/services/`, map its categories to
  `CategorySummary` (key = Marketplace category ID, href = catalogue URL for
  that ID) and return it from `loadCategories()` without a mock fallback.
  Do this together with replacing the mock product catalogue, so the selector
  and catalogue filtering keep using the same data.

### Preview categories and Sale

- **Preview categories** in the circular selector (Beauty, Accessories, …)
  come from `loadShortcutPreviews()` and exist **only in development**, so the
  row can be reviewed with the approved ten entries. They are muted,
  non-clickable, have no products or IDs, and are not part of the production
  bundle. Delete `shortcutPreview.ts` once Marketplace categories arrive.
- **Sale** (header navigation, "Sale%") comes from `loadSaleNavigation()` in
  `src/services/sale.ts`. It is a navigation action owned by Marketing, not a
  category. No sale page or Marketing contract exists yet, so it is shown as
  a non-clickable placeholder. When Marketing is connected, that service
  returns the destination and the header shows Sale% as a link.

## Related products: preview data vs. real API

The Related Products section on the product page reads from
`loadRelatedProducts()` in `src/services/related-products.ts`:

- **Development** (`npm run dev`): shows a fixed preview list from the mock
  catalogue, marked with a **Preview data** badge. These are not
  recommendations — every product page shows the same list minus itself.
- **Production builds**: always call the Search & Recommendations API
  (through the proxy `src/app/api/v1/recommendations/similar`). Mock data is never used.
- To try the real API in development, set
  `NEXT_PUBLIC_RELATED_PRODUCTS_SOURCE=api` in `.env.local` and restart.
  Until Marketplace product IDs are shared with Search & Recommendations, the
  service answers 404 for Storefront IDs and the section shows the empty state.
  No ID mapping is done anywhere.

Logging in from the checkout gate returns to `/checkout` without the
parameter. To test a checkout scenario as a signed-in customer, log in first
and then open the URL.

## Replacing a mock

Keep the function and hook names and replace the bodies:
`validateDiscountCode`, `fetchShippingMethods` and `placeOrder` in
`src/lib/mock-api.ts`; `getProductById` and the product list in
`src/data/products`; `useCart` and the cart actions in `src/lib/cart-store.ts`;
`useMockSession` in `src/lib/mock-session.ts`.
