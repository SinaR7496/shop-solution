/**
 * Product not found — ui-spec §5 "Not found (404)"
 */

import PlaceholderPage from "@/features/storefront/components/PlaceholderPage";

export default function ProductNotFound() {
  return (
    <PlaceholderPage
      title="Product not found"
      message="This product no longer exists."
    />
  );
}
