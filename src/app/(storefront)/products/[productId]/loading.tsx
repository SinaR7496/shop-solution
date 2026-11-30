/**
 * Product page loading state — ui-spec §5 "Loading"
 *
 * Skeleton for the gallery, heading, price, purchase panel and description,
 * laid out like page.tsx so nothing jumps when the product arrives.
 */

export default function ProductLoading() {
  return (
    <div className="max-w-screen-xl mx-auto px-4 py-8" aria-busy="true">
      <p role="status" className="sr-only">
        Loading product details…
      </p>

      <div
        className="skeleton mb-6"
        style={{ width: "40%", height: "var(--space-3)" }}
      />

      <div className="pdp-layout">
        <div className="pdp-layout__gallery">
          <div className="pdp-gallery pdp-gallery--single">
            <div className="pdp-gallery__frame skeleton" />
          </div>
        </div>

        <div className="pdp-layout__panel flex flex-col gap-6">
          <div className="flex flex-col gap-3">
            <div
              className="skeleton"
              style={{ width: "45%", height: "var(--font-size-sm)" }}
            />
            <div
              className="skeleton"
              style={{ width: "80%", height: "var(--font-size-3xl)" }}
            />
            <div
              className="skeleton"
              style={{ width: "30%", height: "var(--font-size-3xl)" }}
            />
            <div
              className="skeleton"
              style={{ width: "20%", height: "var(--font-size-sm)" }}
            />
          </div>
          <div className="flex gap-2">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="skeleton"
                style={{ width: "48px", height: "36px" }}
              />
            ))}
          </div>
          <div className="skeleton" style={{ width: "100%", height: "96px" }} />
          <div
            className="skeleton"
            style={{ width: "120px", height: "40px" }}
          />
          <div className="skeleton" style={{ width: "100%", height: "48px" }} />
        </div>
      </div>

      <div className="mt-12 flex flex-col gap-2">
        <div
          className="skeleton mb-2"
          style={{ width: "30%", height: "var(--font-size-xl)" }}
        />
        <div
          className="skeleton"
          style={{ width: "60%", height: "var(--font-size-sm)" }}
        />
        <div
          className="skeleton"
          style={{ width: "55%", height: "var(--font-size-sm)" }}
        />
        <div
          className="skeleton"
          style={{ width: "35%", height: "var(--font-size-sm)" }}
        />
      </div>
    </div>
  );
}
