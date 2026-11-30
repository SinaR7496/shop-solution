import { CrmCustomerSearch } from "@/features/crm/server";

export default async function CrmPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  const { q } = await searchParams;
  return <CrmCustomerSearch query={typeof q === "string" ? q : undefined} />;
}
