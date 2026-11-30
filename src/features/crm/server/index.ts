import "server-only";
export {
  createSupportTicket,
  listCustomerTickets,
  getSupportTicket,
  createSupportReply,
  listSupportReplies,
  listCustomerHistory,
  searchCrmCustomers,
  getCrmCustomer,
  addCustomerNote,
  listCustomerNotes,
} from "./support.service";
export { resolveCrmActor } from "./support.auth";
export { SupportError } from "./support.error";
export {
  supportJson,
  supportQuery,
  supportResponse,
  supportFailure,
} from "./support.http";
export {
  CrmCustomerSearch,
  CrmCustomerWorkspace,
  CrmTicketDetail,
  OwnSupportWorkspace,
} from "../components/support-pages";

export { crmMcpHandler } from "./mcp/handler";
export { crmOpenApiResponse } from "./contract";
