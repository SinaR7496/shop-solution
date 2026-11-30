"use client";

/**
 * ProductSelectionContext — the customer's variation choices on the product
 * page, shared between ProductPurchasePanel (where they are made) and
 * ProductGallery (which shows the photo of the chosen option).
 *
 * When an option that has its own photo (ProductVariation.images) is chosen,
 * `imageRequest` is set; the gallery jumps to that image. `id` changes on every
 * choice so picking the same option again still brings its photo back.
 */

import { createContext, useContext, useState, type ReactNode } from "react";
import { Product } from "@/features/storefront/types/product";

interface ProductSelection {
  /** Chosen option per variation label, e.g. { Colour: 'Navy', Size: 'M' } */
  selections: Record<string, string>;
  select: (label: string, option: string) => void;
  imageRequest: { src: string; id: number } | null;
}

const SelectionContext = createContext<ProductSelection | null>(null);

export function ProductSelectionProvider({
  product,
  children,
}: {
  product: Product;
  children: ReactNode;
}) {
  const [selections, setSelections] = useState<Record<string, string>>({});
  const [imageRequest, setImageRequest] =
    useState<ProductSelection["imageRequest"]>(null);

  const select = (label: string, option: string) => {
    setSelections((current) => ({ ...current, [label]: option }));
    const src = product.variations?.find((group) => group.label === label)
      ?.images?.[option];
    if (src) setImageRequest({ src, id: Date.now() });
  };

  return (
    <SelectionContext.Provider value={{ selections, select, imageRequest }}>
      {children}
    </SelectionContext.Provider>
  );
}

/** Returns null outside a provider, so the components still work on their own. */
export function useProductSelection(): ProductSelection | null {
  return useContext(SelectionContext);
}
