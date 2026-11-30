"use client";

import { X } from "lucide-react";
import { useActionState, useId } from "react";
import { Button } from "@/shared/components/ui/button";
import { changeRoleAction } from "../server/actions/role-assignment";
import type { RoleSummary } from "../types/role-admin";
import type { RoleActionState } from "../utils/role-change-message";

const idle: RoleActionState = { status: "idle" };

// Roles of one account with revoke buttons and a grant form. One action
// state per row keeps the result message visible after the list refreshes.
export function UserRoleControls({
  userId,
  email,
  roleIds,
  roles,
}: {
  userId: string;
  email: string;
  roleIds: string[];
  roles: RoleSummary[];
}) {
  const [state, formAction, pending] = useActionState(changeRoleAction, idle);
  const selectId = useId();
  const grantable = roles.filter((role) => !roleIds.includes(role.id));

  return (
    <div className="flex flex-col gap-2">
      <ul className="flex flex-wrap gap-2" aria-label={`Roles of ${email}`}>
        {roleIds.length === 0 && (
          <li className="text-sm text-muted-foreground">No roles</li>
        )}
        {roleIds.map((roleId) => (
          <li key={roleId}>
            <form
              action={formAction}
              className="inline-flex items-center rounded-md border border-border bg-secondary text-sm text-secondary-foreground"
            >
              <input type="hidden" name="intent" value="revoke" />
              <input type="hidden" name="userId" value={userId} />
              <input type="hidden" name="roleId" value={roleId} />
              <span className="py-1 pl-3 pr-1 font-medium">{roleId}</span>
              <Button
                type="submit"
                variant="ghost"
                size="icon"
                className="min-h-11 min-w-11 sm:min-h-9 sm:min-w-9"
                disabled={pending}
                aria-label={`Revoke role ${roleId} from ${email}`}
              >
                <X aria-hidden="true" />
              </Button>
            </form>
          </li>
        ))}
      </ul>
      {grantable.length > 0 && (
        <form action={formAction} className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="intent" value="grant" />
          <input type="hidden" name="userId" value={userId} />
          <label htmlFor={selectId} className="sr-only">
            Role to grant to {email}
          </label>
          <select
            id={selectId}
            name="roleId"
            defaultValue={grantable[0].id}
            disabled={pending}
            className="h-11 min-w-36 rounded-md border border-input bg-card px-3 text-sm shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:h-9"
          >
            {grantable.map((role) => (
              <option key={role.id} value={role.id}>
                {role.id}
              </option>
            ))}
          </select>
          <Button
            type="submit"
            variant="outline"
            className="min-h-11 sm:min-h-9"
            disabled={pending}
          >
            Grant role
          </Button>
        </form>
      )}
      {state.status === "success" && (
        <p role="status" className="text-sm text-muted-foreground">
          {state.message}
        </p>
      )}
      {state.status === "error" && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {state.message}
        </p>
      )}
    </div>
  );
}
