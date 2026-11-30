import { handleResetRequest } from "@/features/admin-identity/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function POST() {
  return handleResetRequest();
}
