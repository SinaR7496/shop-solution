import Link from "next/link";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import type { ListUsersResult } from "../types/role-admin";
import { UserRoleControls } from "./user-role-controls";

type UserList = Extract<ListUsersResult, { kind: "ok" }>;

const pageHref = (query: string, page: number) => {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (page > 1) params.set("page", String(page));
  const search = params.toString();
  return search ? `/admin/users?${search}` : "/admin/users";
};

// Account list for /admin/users: email search, one row per account, role
// controls when the actor may assign roles.
export function UserAdminTable({ list }: { list: UserList }) {
  const pages = Math.max(1, Math.ceil(list.total / list.pageSize));
  const first = list.total === 0 ? 0 : (list.page - 1) * list.pageSize + 1;
  const last = Math.min(list.total, list.page * list.pageSize);

  return (
    <div className="flex flex-col gap-4">
      <form
        role="search"
        action="/admin/users"
        className="flex flex-wrap items-end gap-2"
      >
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <label htmlFor="user-search" className="text-sm font-medium">
            Search by email
          </label>
          <Input
            id="user-search"
            name="q"
            type="search"
            defaultValue={list.query}
            autoComplete="off"
            className="h-11 bg-card sm:h-9"
          />
        </div>
        <Button type="submit" className="min-h-11 sm:min-h-9">
          Search
        </Button>
      </form>

      <p role="status" className="text-sm text-muted-foreground">
        {list.total === 0
          ? list.query
            ? `No accounts match “${list.query}”.`
            : "No accounts yet."
          : `Showing ${first}–${last} of ${list.total} accounts`}
      </p>

      {list.users.length > 0 && (
        <div
          role="region"
          aria-label="Accounts"
          tabIndex={0}
          className="overflow-x-auto rounded-xl border border-border bg-card"
        >
          <table className="w-full text-left text-sm sm:min-w-[40rem]">
            <thead className="border-b border-border bg-muted text-muted-foreground max-sm:sr-only">
              <tr>
                <th scope="col" className="px-4 py-2 font-medium">
                  Email
                </th>
                <th scope="col" className="px-4 py-2 font-medium">
                  Name
                </th>
                {list.canReadRoles && (
                  <th scope="col" className="px-4 py-2 font-medium">
                    Roles
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {list.users.map((user) => (
                <tr
                  key={user.id}
                  className="border-b border-border align-top last:border-0 max-sm:block max-sm:py-3"
                >
                  <td className="px-4 py-3 font-medium break-all max-sm:block max-sm:py-0">
                    {user.email}
                  </td>
                  <td className="px-4 py-3 max-sm:block max-sm:py-0 max-sm:text-muted-foreground">
                    {user.name}
                  </td>
                  {list.canReadRoles && (
                    <td className="px-4 py-3 max-sm:block max-sm:pt-3 max-sm:pb-0">
                      {list.canAssignRoles ? (
                        <UserRoleControls
                          userId={user.id}
                          email={user.email}
                          roleIds={user.roleIds ?? []}
                          roles={list.roles}
                        />
                      ) : (user.roleIds ?? []).length > 0 ? (
                        user.roleIds!.join(", ")
                      ) : (
                        <span className="text-muted-foreground">No roles</span>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {pages > 1 && (
        <nav
          aria-label="Pages"
          className="flex items-center justify-between gap-2 text-sm"
        >
          {list.page > 1 ? (
            <Link
              href={pageHref(list.query, list.page - 1)}
              className="inline-flex min-h-11 items-center rounded-sm text-link hover:underline"
            >
              Previous
            </Link>
          ) : (
            <span />
          )}
          <span className="text-muted-foreground">
            Page {list.page} of {pages}
          </span>
          {list.page < pages ? (
            <Link
              href={pageHref(list.query, list.page + 1)}
              className="inline-flex min-h-11 items-center rounded-sm text-link hover:underline"
            >
              Next
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </div>
  );
}
