import { getCrmCustomer, supportResponse } from "@/features/crm/server";

type Context = { params: Promise<{ customerId: string }> };
export async function GET(request: Request, context: Context) {
  return supportResponse(request, async () =>
    getCrmCustomer(request.headers, (await context.params).customerId),
  );
}
