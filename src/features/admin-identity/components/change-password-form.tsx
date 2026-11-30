"use client";

import { useActionState, useId } from "react";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";
import {
  passwordMaxLength,
  passwordMinLength,
} from "../schemas/credentials.schema";
import { changePasswordAction } from "../server/actions/own-account";
import type { AccountActionState } from "../types/own-account";

const idle: AccountActionState = { status: "idle" };

export function ChangePasswordForm() {
  const [state, formAction, pending] = useActionState(
    changePasswordAction,
    idle,
  );
  const id = useId();
  const fieldErrors = state.status === "error" ? state.fieldErrors : undefined;
  const currentError = fieldErrors?.currentPassword;
  const newError = fieldErrors?.newPassword;

  return (
    <form
      action={formAction}
      className="flex max-w-md flex-col gap-4"
      // A successful change clears the fields; an error keeps the checkbox.
      key={state.status === "success" ? state.message : "form"}
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-current`}>Current password</Label>
        <Input
          id={`${id}-current`}
          name="currentPassword"
          type="password"
          autoComplete="current-password"
          required
          className="h-11 sm:h-9"
          aria-invalid={currentError ? true : undefined}
          aria-describedby={currentError ? `${id}-current-error` : undefined}
        />
        {currentError && (
          <p id={`${id}-current-error`} className="text-sm text-destructive">
            {currentError}
          </p>
        )}
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-new`}>New password</Label>
        <Input
          id={`${id}-new`}
          name="newPassword"
          type="password"
          autoComplete="new-password"
          required
          minLength={passwordMinLength}
          maxLength={passwordMaxLength}
          className="h-11 sm:h-9"
          aria-invalid={newError ? true : undefined}
          aria-describedby={`${id}-new-hint${newError ? ` ${id}-new-error` : ""}`}
        />
        <p id={`${id}-new-hint`} className="text-sm text-muted-foreground">
          {passwordMinLength} to {passwordMaxLength} characters.
        </p>
        {newError && (
          <p id={`${id}-new-error`} className="text-sm text-destructive">
            {newError}
          </p>
        )}
      </div>
      <label className="flex min-h-11 items-center gap-3 text-sm">
        <input
          type="checkbox"
          name="revokeOtherSessions"
          defaultChecked
          className="size-4 accent-primary"
        />
        Sign out all other devices
      </label>
      <div className="flex flex-col gap-2">
        <Button
          type="submit"
          disabled={pending}
          className="h-11 self-start sm:h-9"
        >
          {pending ? "Changing password…" : "Change password"}
        </Button>
        {state.status === "error" && (
          <p role="alert" className="text-sm text-destructive">
            {state.message}
          </p>
        )}
        {state.status === "success" && (
          <p role="status" className="text-sm text-foreground">
            {state.message}
          </p>
        )}
      </div>
    </form>
  );
}
