import { CrmCustomerWorkspace } from "@/features/crm/server";

export default async function CrmCustomerPage({
  params,
}: {
  params: Promise<{ customerId: string }>;
}) {
  return <CrmCustomerWorkspace customerId={(await params).customerId} />;
}
