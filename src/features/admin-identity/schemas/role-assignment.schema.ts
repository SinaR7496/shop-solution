import { z } from "zod";

export const userListPageSize = 20;

// Search by email and page number from the /admin/users query string.
export const listUsersSchema = z.object({
  query: z.string().trim().max(254).optional().default(""),
  page: z.coerce.number().int().min(1).max(10_000).optional().default(1),
});
export type ListUsersInput = z.input<typeof listUsersSchema>;

// Grant or revoke one role. The IDs only need the right shape here; the
// service then checks that the user and the role exist.
export const roleAssignmentSchema = z.object({
  userId: z.string().trim().min(1).max(128),
  roleId: z.string().trim().min(1).max(64),
});
export type RoleAssignmentInput = z.input<typeof roleAssignmentSchema>;

// Input of `pnpm identity:grant <email> <role>`.
export const bootstrapGrantSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()),
  roleId: z.string().trim().min(1).max(64),
});
