import {
  createSupportReply,
  listSupportReplies,
  supportJson,
  supportQuery,
  supportResponse,
} from "@/features/crm/server";

type Context = { params: Promise<{ ticketId: string }> };
export async function GET(request: Request, context: Context) {
  return supportResponse(request, async () =>
    listSupportReplies(
      request.headers,
      (await context.params).ticketId,
      supportQuery(request),
    ),
  );
}
export async function POST(request: Request, context: Context) {
  return supportResponse(
    request,
    async () =>
      createSupportReply(
        request.headers,
        (await context.params).ticketId,
        await supportJson(request),
      ),
    201,
  );
}
