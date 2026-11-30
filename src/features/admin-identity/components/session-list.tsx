"use client";

import { useActionState } from "react";
import { Button } from "@/shared/components/ui/button";
import { revokeSessionAction } from "../server/actions/own-account";
import type { AccountActionState, OwnSession } from "../types/own-account";

const idle: AccountActionState = { status: "idle" };

const dateTime = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
});

function device(userAgent: string | null) {
  if (!userAgent) return "Unknown device";
  return userAgent.length > 80 ? `${userAgent.slice(0, 77)}…` : userAgent;
}

// Active sessions of the signed-in account, newest first. Every session but
// the current one can be signed out here.
export function SessionList({ sessions }: { sessions: OwnSession[] }) {
  return (
    <ul className="flex flex-col divide-y divide-border rounded-xl border border-border bg-card">
      {sessions.map((session) => (
        <SessionRow key={session.id} session={session} />
      ))}
    </ul>
  );
}

function SessionRow({ session }: { session: OwnSession }) {
  const [state, formAction, pending] = useActionState(
    revokeSessionAction,
    idle,
  );
  return (
    <li className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 flex-col gap-1 text-sm">
        <p className="font-medium break-words">
          {device(session.userAgent)}
          {session.current && (
            <span className="ml-2 rounded-md bg-secondary px-2 py-0.5 text-xs text-secondary-foreground">
              This device
            </span>
          )}
        </p>
        <p className="text-muted-foreground">
          Signed in {dateTime.format(new Date(session.createdAt))} · expires{" "}
          {dateTime.format(new Date(session.expiresAt))}
        </p>
        {state.status !== "idle" && (
          <p
            role={state.status === "error" ? "alert" : "status"}
            className={
              state.status === "error" ? "text-destructive" : "text-foreground"
            }
          >
            {state.message}
          </p>
        )}
      </div>
      {!session.current && (
        <form action={formAction}>
          <input type="hidden" name="sessionId" value={session.id} />
          <Button
            type="submit"
            variant="outline"
            disabled={pending}
            className="h-11 sm:h-9"
          >
            {pending ? "Signing out…" : "Sign out this session"}
          </Button>
        </form>
      )}
    </li>
  );
}
