/**
 * Product detail segment layout
 *
 * Applies to the product page and its loading / error / not-found screens only;
 * the shared header, footer and other routes are untouched.
 *   - Font: Inter, as named in tokens.css (--font-family). next/font downloads it
 *     at build time and self-hosts it — the browser makes no request to Google.
 *   - Colour: .theme-product (globals.css) sets the brand colour from
 *     ui-spec §7 / MODULE.md (#1a4273).
 */

import { Inter } from "next/font/google";

const inter = Inter({ subsets: ["latin"], display: "swap" });

export default function ProductLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <div className={`theme-product ${inter.className}`}>{children}</div>;
}
