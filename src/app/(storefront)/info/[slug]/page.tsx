/**
 * Information placeholder pages — footer links and the checkout T&C link
 *
 * Routes: /info/about, /info/terms, /info/privacy, /info/contact
 *
 * Content has not been provided yet; replace the message per page when it is.
 */

import type { Metadata } from "next";
import PlaceholderPage from "@/features/storefront/components/PlaceholderPage";

const PAGES: Record<string, string> = {
  about: "About",
  terms: "Terms & Conditions",
  privacy: "Privacy Policy",
  contact: "Contact",
};

// Only the pages above exist; anything else is a 404.
export const dynamicParams = false;

export function generateStaticParams() {
  return Object.keys(PAGES).map((slug) => ({ slug }));
}

export async function generateMetadata(props: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await props.params;
  return { title: `${PAGES[slug] ?? "Information"} — ERP Storefront` };
}

export default async function InfoPage(props: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await props.params;

  return (
    <PlaceholderPage
      title={PAGES[slug]}
      message="The content for this page has not been provided yet."
    />
  );
}
