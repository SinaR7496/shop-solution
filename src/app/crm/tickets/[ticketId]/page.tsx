import { CrmTicketDetail } from "@/features/crm/server";

export default async function CrmTicketPage({
  params,
}: {
  params: Promise<{ ticketId: string }>;
}) {
  return <CrmTicketDetail ticketId={(await params).ticketId} />;
}
