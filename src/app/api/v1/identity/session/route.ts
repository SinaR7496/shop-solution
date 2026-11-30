import { handleSessionRequest } from "@/features/admin-identity/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return handleSessionRequest(request);
}
