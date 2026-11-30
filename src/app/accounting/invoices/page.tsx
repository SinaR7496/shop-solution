import { InvoicesScreen } from "@/features/accounting/server";

export const dynamic = "force-dynamic";
export const metadata = { title: "Invoices · Accounting" };

export default async function AccountingInvoicesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <InvoicesScreen searchParams={await searchParams} />;
}
