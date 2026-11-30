import { crmMcpHandler } from "@/features/crm/server";

export const runtime = "nodejs";
export const maxDuration = 30;
export { crmMcpHandler as GET, crmMcpHandler as POST, crmMcpHandler as DELETE };
