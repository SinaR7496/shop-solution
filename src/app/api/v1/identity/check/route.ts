import { handleCheckRequest } from "@/features/admin-identity/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return handleCheckRequest(request);
}
