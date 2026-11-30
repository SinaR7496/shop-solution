import { z } from "zod";
import { SupportError } from "../support.error";

export type SupportActionState = {
  succeeded: boolean;
  message: string;
  ticketId?: string;
};

export function actionFailure(error: unknown): SupportActionState {
  return {
    succeeded: false,
    message:
      error instanceof SupportError
        ? error.message
        : error instanceof z.ZodError
          ? "Check the required fields and reference identifiers."
          : "Unable to save support data. Please try again later.",
  };
}
