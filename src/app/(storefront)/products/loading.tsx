/** Shown while `/products` reads Marketplace (first load, category or page change). */
export default function ProductsLoading() {
  return (
    <div
      className="max-w-screen-xl mx-auto px-4 py-8 flex flex-col gap-6"
      aria-busy="true"
    >
      <p className="sr-only" role="status">
        Loading products…
      </p>
      <div className="skeleton" style={{ height: "20px", width: "160px" }} />
      <div className="skeleton" style={{ height: "32px", width: "200px" }} />
      <div className="flex flex-wrap gap-2">
        {[1, 2, 3, 4].map((n) => (
          <div
            key={n}
            className="skeleton"
            style={{ height: "40px", width: "110px" }}
          />
        ))}
      </div>
      <ul className="product-grid" aria-hidden="true">
        {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
          <li key={n}>
            <div className="skeleton" style={{ height: "380px" }} />
          </li>
        ))}
      </ul>
    </div>
  );
}
