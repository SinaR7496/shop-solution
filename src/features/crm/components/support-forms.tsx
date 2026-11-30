"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";
import {
  submitCustomerNote,
  submitSupportReply,
  submitSupportTicket,
} from "../server/actions/support.actions";
import type { SupportActionState } from "../server/actions/action-state";

const initial: SupportActionState = { succeeded: false, message: "" };
const textAreaClass =
  "min-h-32 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

function FormFeedback({
  state,
  id,
}: {
  state: SupportActionState;
  id: string;
}) {
  return state.message ? (
    <p
      id={id}
      role={state.succeeded ? "status" : "alert"}
      className={
        state.succeeded ? "text-sm text-foreground" : "text-sm text-destructive"
      }
    >
      {state.message}
    </p>
  ) : null;
}

export function SupportTicketForm({ customerId }: { customerId: string }) {
  const [kind, setKind] = useState("order_question");
  const [reference, setReference] = useState("");
  const [body, setBody] = useState("");
  const [state, action, pending] = useActionState(
    async (previous: SupportActionState, form: FormData) => {
      const result = await submitSupportTicket(customerId, previous, form);
      if (result.succeeded) {
        setBody("");
        setReference("");
      }
      return result;
    },
    initial,
  );
  const invalid = Boolean(state.message && !state.succeeded);
  return (
    <form action={action} className="space-y-4">
      <h2 className="text-xl font-semibold">New question or report</h2>
      <div className="space-y-2">
        <Label htmlFor="support-kind">Report type</Label>
        <select
          id="support-kind"
          name="kind"
          value={kind}
          onChange={(event) => setKind(event.target.value)}
          className="min-h-11 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <option value="order_question">Question about an order</option>
          <option value="failed_purchase">Failed purchase</option>
        </select>
      </div>
      <div className="space-y-2">
        <Label htmlFor="support-reference">
          {kind === "order_question"
            ? "Order reference"
            : "Failed attempt reference"}
        </Label>
        <Input
          id="support-reference"
          name="reference"
          required
          maxLength={200}
          className="min-h-11"
          value={reference}
          onChange={(event) => setReference(event.target.value)}
          aria-invalid={invalid}
          aria-describedby={invalid ? "ticket-result" : undefined}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="support-body">Question or report</Label>
        <textarea
          id="support-body"
          name="body"
          required
          maxLength={5000}
          value={body}
          onChange={(event) => setBody(event.target.value)}
          className={textAreaClass}
          aria-invalid={invalid}
          aria-describedby={invalid ? "ticket-result" : undefined}
        />
      </div>
      <FormFeedback state={state} id="ticket-result" />
      {state.ticketId && (
        <p>
          <Link
            className="text-link underline"
            href={`/crm/tickets/${state.ticketId}`}
          >
            Open saved question
          </Link>
        </p>
      )}
      <Button className="min-h-11" type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save question or report"}
      </Button>
    </form>
  );
}

export function SupportReplyForm({ ticketId }: { ticketId: string }) {
  const [body, setBody] = useState("");
  const [state, action, pending] = useActionState(
    async (previous: SupportActionState, form: FormData) => {
      const result = await submitSupportReply(ticketId, previous, form);
      if (result.succeeded) setBody("");
      return result;
    },
    initial,
  );
  const invalid = Boolean(state.message && !state.succeeded);
  return (
    <form action={action} className="space-y-4">
      <h2 className="text-xl font-semibold">Reply to customer</h2>
      <div className="space-y-2">
        <Label htmlFor="reply-body">Reply</Label>
        <textarea
          id="reply-body"
          name="body"
          required
          maxLength={5000}
          className={textAreaClass}
          value={body}
          onChange={(event) => setBody(event.target.value)}
          aria-invalid={invalid}
          aria-describedby={invalid ? "reply-result" : undefined}
        />
      </div>
      <FormFeedback state={state} id="reply-result" />
      <Button className="min-h-11" type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save reply"}
      </Button>
    </form>
  );
}

export function CustomerNoteForm({ customerId }: { customerId: string }) {
  const [body, setBody] = useState("");
  const [state, action, pending] = useActionState(
    async (previous: SupportActionState, form: FormData) => {
      const result = await submitCustomerNote(customerId, previous, form);
      if (result.succeeded) setBody("");
      return result;
    },
    initial,
  );
  const invalid = Boolean(state.message && !state.succeeded);
  return (
    <form action={action} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="note-body">Internal note</Label>
        <textarea
          id="note-body"
          name="body"
          required
          maxLength={5000}
          className={textAreaClass}
          value={body}
          onChange={(event) => setBody(event.target.value)}
          aria-invalid={invalid}
          aria-describedby="note-help note-result"
        />
        <p id="note-help" className="text-sm text-muted-foreground">
          Only authorized staff can read internal notes. They do not appear in
          customer support.
        </p>
      </div>
      <FormFeedback state={state} id="note-result" />
      <Button className="min-h-11" type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save internal note"}
      </Button>
    </form>
  );
}
