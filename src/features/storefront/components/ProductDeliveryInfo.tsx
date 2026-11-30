/**
 * ProductDeliveryInfo — product page: expected shipping time and return policy.
 *
 * Shipping times are display-only: they come from the same Logistics stand-in
 * the checkout uses (mockShippingMethods → `estimatedDelivery`). The Storefront
 * does not calculate shipping costs or pick carriers (MODULE.md §5); the exact
 * method and price are chosen in checkout Step 2.
 *
 * The return policy is a shop-wide placeholder until the owning module confirms
 * it (layout: "kostenlose Rückgabe – 14 Tage").
 */

import { mockShippingMethods } from "@/features/storefront/data/checkout";

/** Placeholder — to be confirmed with the module that owns returns. */
export const RETURN_POLICY_DAYS = 14;

const STANDARD_ID = "standard-delivery";
const EXPRESS_ID = "express-delivery";

export default function ProductDeliveryInfo({ inStock }: { inStock: boolean }) {
  const standard = mockShippingMethods.find(
    (method) => method.id === STANDARD_ID,
  );
  const express = mockShippingMethods.find(
    (method) => method.id === EXPRESS_ID,
  );

  return (
    <ul className="pdp-info-list" aria-label="Delivery and returns">
      <li>
        <TruckIcon />
        <div>
          {inStock && standard ? (
            <>
              <p
                className="font-semibold"
                style={{ color: "var(--color-text-main)" }}
              >
                Delivery in {standard.estimatedDelivery}
              </p>
              {express && (
                <p>
                  Express available: {express.estimatedDelivery}. Shipping
                  options are chosen at checkout.
                </p>
              )}
            </>
          ) : (
            <p
              className="font-semibold"
              style={{ color: "var(--color-text-main)" }}
            >
              Currently not available for delivery
            </p>
          )}
        </div>
      </li>
      <li>
        <ReturnIcon />
        <div>
          <p
            className="font-semibold"
            style={{ color: "var(--color-text-main)" }}
          >
            Free returns within {RETURN_POLICY_DAYS} days
          </p>
          <p>Return unused items in their original packaging.</p>
        </div>
      </li>
    </ul>
  );
}

function TruckIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      aria-hidden="true"
    >
      <path d="M3 7h11v9H3zM14 10h4l3 3v3h-7z" strokeLinejoin="round" />
      <circle cx="7" cy="17.5" r="1.75" />
      <circle cx="17.5" cy="17.5" r="1.75" />
    </svg>
  );
}

function ReturnIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      aria-hidden="true"
    >
      <path d="M9 14L4 9l5-5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M4 9h10a6 6 0 010 12h-3" strokeLinecap="round" />
    </svg>
  );
}
