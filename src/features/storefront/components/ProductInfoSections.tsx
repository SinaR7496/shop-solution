/**
 * ProductInfoSections — product page expandable sections below the purchase area.
 *
 *   - Description (open by default)
 *   - Details — the product's key facts as a list
 *   - Shipping & returns — delivery options and their estimated times from the
 *     Logistics stand-in (mockShippingMethods), plus the return policy
 *
 * Native <details>/<summary>: keyboard and screen-reader support built in, no
 * client JavaScript, and the text stays in the page for search engines and
 * the browser's find-in-page. Styles: .pdp-sections* in globals.css.
 *
 * Shipping prices and the final method are decided at checkout by Logistics
 * (MODULE.md §5); this only lists what is available.
 */

import { mockShippingMethods } from "@/features/storefront/data/checkout";
import { RETURN_POLICY_DAYS } from "@/features/storefront/components/ProductDeliveryInfo";
import { formatCurrency } from "@/features/storefront/utils/pricing";
import { Product } from "@/features/storefront/types/product";

export default function ProductInfoSections({ product }: { product: Product }) {
  return (
    <div className="pdp-sections">
      <Section title="Description" defaultOpen>
        <p style={{ lineHeight: "var(--line-height-relaxed)" }}>
          {product.description}
        </p>
      </Section>

      {product.details.length > 0 && (
        <Section title="Details">
          <ul className="pdp-details-list">
            {product.details.map((detail) => (
              <li key={detail}>{detail}</li>
            ))}
          </ul>
        </Section>
      )}

      <Section title="Shipping & returns">
        <div className="flex flex-col gap-4">
          <div>
            <h3 className="pdp-sections__subheading">Delivery options</h3>
            <table className="pdp-shipping-table">
              <thead>
                <tr>
                  <th scope="col">Method</th>
                  <th scope="col">Estimated delivery</th>
                  <th scope="col">Price</th>
                </tr>
              </thead>
              <tbody>
                {mockShippingMethods.map((method) => (
                  <tr key={method.id}>
                    <td>{method.label}</td>
                    <td>{method.estimatedDelivery}</td>
                    <td>
                      {method.price === 0
                        ? "Free"
                        : formatCurrency(method.price)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="pdp-sections__note">
              You choose the delivery method at checkout.
            </p>
          </div>
          <div>
            <h3 className="pdp-sections__subheading">Returns</h3>
            <p>
              Free returns within {RETURN_POLICY_DAYS} days of delivery. Items
              must be unused and in their original packaging.
            </p>
          </div>
        </div>
      </Section>
    </div>
  );
}

function Section({
  title,
  defaultOpen = false,
  children,
}: {
  title: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  return (
    <details className="pdp-sections__item" open={defaultOpen}>
      <summary className="pdp-sections__summary">
        <h2>{title}</h2>
        <svg
          className="pdp-sections__chevron"
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          aria-hidden="true"
        >
          <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </summary>
      <div className="pdp-sections__content">{children}</div>
    </details>
  );
}
