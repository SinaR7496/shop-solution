import {
  searchCrmCustomers,
  supportQuery,
  supportResponse,
} from "@/features/crm/server";

export async function GET(request: Request) {
  return supportResponse(request, async () =>
    searchCrmCustomers(request.headers, supportQuery(request)),
  );
}
