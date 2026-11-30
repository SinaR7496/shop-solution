import {
  createSupportTicket,
  listCustomerTickets,
  supportJson,
  supportQuery,
  supportResponse,
} from "@/features/crm/server";

type Context = { params: Promise<{ customerId: string }> };
export async function GET(request: Request, context: Context) {
  return supportResponse(request, async () =>
    listCustomerTickets(
      request.headers,
      (await context.params).customerId,
      supportQuery(request),
    ),
  );
}
export async function POST(request: Request, context: Context) {
  return supportResponse(
    request,
    async () =>
      createSupportTicket(
        request.headers,
        (await context.params).customerId,
        await supportJson(request),
      ),
    201,
  );
}
