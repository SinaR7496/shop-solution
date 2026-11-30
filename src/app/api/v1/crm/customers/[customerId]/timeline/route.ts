import {
  listCustomerHistory,
  supportQuery,
  supportResponse,
} from "@/features/crm/server";

type Context = { params: Promise<{ customerId: string }> };
export async function GET(request: Request, context: Context) {
  return supportResponse(request, async () =>
    listCustomerHistory(
      request.headers,
      (await context.params).customerId,
      supportQuery(request),
    ),
  );
}
