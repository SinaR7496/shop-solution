import {
  addCustomerNote,
  listCustomerNotes,
  supportJson,
  supportQuery,
  supportResponse,
} from "@/features/crm/server";

type Context = { params: Promise<{ customerId: string }> };
export async function GET(request: Request, context: Context) {
  return supportResponse(request, async () =>
    listCustomerNotes(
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
      addCustomerNote(
        request.headers,
        (await context.params).customerId,
        await supportJson(request),
      ),
    201,
  );
}
