"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import {
  addCustomerNote,
  createSupportReply,
  createSupportTicket,
} from "../support.service";
import { actionFailure, type SupportActionState } from "./action-state";

function refreshSupport() {
  revalidatePath("/crm");
  revalidatePath("/crm/customers/[customerId]", "page");
  revalidatePath("/account/support");
}

export async function submitSupportTicket(
  customerId: string,
  _previous: SupportActionState,
  form: FormData,
): Promise<SupportActionState> {
  try {
    const kind = form.get("kind");
    const ticket = await createSupportTicket(
      new Headers(await headers()),
      customerId,
      {
        kind,
        body: form.get("body"),
        ...(kind === "order_question"
          ? { orderId: form.get("reference") }
          : { attemptId: form.get("reference") }),
      },
    );
    refreshSupport();
    return { succeeded: true, message: "Question saved.", ticketId: ticket.id };
  } catch (error) {
    return actionFailure(error);
  }
}

export async function submitSupportReply(
  ticketId: string,
  _previous: SupportActionState,
  form: FormData,
): Promise<SupportActionState> {
  try {
    await createSupportReply(new Headers(await headers()), ticketId, {
      body: form.get("body"),
    });
    revalidatePath(`/crm/tickets/${encodeURIComponent(ticketId)}`);
    refreshSupport();
    return {
      succeeded: true,
      message: "Reply saved. The customer can read it in support.",
    };
  } catch (error) {
    return actionFailure(error);
  }
}

export async function submitCustomerNote(
  customerId: string,
  _previous: SupportActionState,
  form: FormData,
): Promise<SupportActionState> {
  try {
    await addCustomerNote(new Headers(await headers()), customerId, {
      body: form.get("body"),
    });
    revalidatePath(`/crm/customers/${encodeURIComponent(customerId)}`);
    return { succeeded: true, message: "Internal note saved." };
  } catch (error) {
    return actionFailure(error);
  }
}
