import { getSupportTicket, supportResponse } from "@/features/crm/server";

type Context = { params: Promise<{ ticketId: string }> };
export async function GET(request: Request, context: Context) {
  return supportResponse(request, async () =>
    getSupportTicket(request.headers, (await context.params).ticketId),
  );
}
