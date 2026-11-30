export type RoleSummary = { id: string; description: string | null };

export type UserListItem = {
  id: string;
  email: string;
  name: string;
  // Present only when the actor holds roles:read.
  roleIds?: string[];
};

type Denied =
  { kind: "unauthenticated" } | { kind: "forbidden" } | { kind: "unavailable" };

export type ListUsersResult =
  | {
      kind: "ok";
      users: UserListItem[];
      total: number;
      page: number;
      pageSize: number;
      query: string;
      // Empty unless the actor holds roles:read.
      roles: RoleSummary[];
      canReadRoles: boolean;
      canAssignRoles: boolean;
    }
  | Denied
  | { kind: "invalid"; fieldErrors: Record<string, string[]> };

export type RoleChangeAction = "grant" | "revoke";

// `changed: false` means the grant already existed (grant) or did not exist
// (revoke); no row was written.
export type RoleChangeResult =
  | { kind: "done"; action: RoleChangeAction; changed: boolean }
  | Denied
  | { kind: "invalid"; fieldErrors: Record<string, string[]> }
  | { kind: "not_found"; resource: "user" | "role" }
  // Revoking would leave no account holding roles:assign.
  | { kind: "last_role_admin" };
