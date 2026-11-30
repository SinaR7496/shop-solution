import { AccountingDocs } from "@/features/accounting/server";

export const metadata = {
  title: "Accounting Docs | Shop Solution",
  description:
    "How Storefront hands a paid order to Accounting, and how to read invoices.",
};

export default function AccountingDocsPage() {
  return <AccountingDocs />;
}
