import type {
  AccountActionState,
  ChangePasswordResult,
  RevokeSessionResult,
} from "../types/own-account";

const unavailable =
  "Your account cannot be changed right now. Try again in a moment.";
const signedOut = "Your session has ended. Sign in again to continue.";

// Plain-language results of the /account forms.
export function changePasswordMessage(
  result: ChangePasswordResult,
): AccountActionState {
  switch (result.kind) {
    case "changed":
      return {
        status: "success",
        message:
          result.otherSessionsEnded > 0
            ? `Password changed. Signed out ${result.otherSessionsEnded} other ${result.otherSessionsEnded === 1 ? "device" : "devices"}.`
            : "Password changed.",
      };
    case "invalid":
      return {
        status: "error",
        message: "Check the highlighted fields.",
        fieldErrors: result.fieldErrors,
      };
    case "wrong_password":
      return {
        status: "error",
        message: "The current password is not correct. Nothing was changed.",
        fieldErrors: {
          currentPassword: "The current password is not correct.",
        },
      };
    case "unauthenticated":
      return { status: "error", message: signedOut };
    case "unavailable":
      return { status: "error", message: unavailable };
  }
}

export function revokeSessionMessage(
  result: RevokeSessionResult,
): AccountActionState {
  switch (result.kind) {
    case "revoked":
      return { status: "success", message: "The session was signed out." };
    case "current_session":
      return {
        status: "error",
        message: "Use Sign out to end the session on this device.",
      };
    case "not_found":
      return {
        status: "error",
        message: "This session no longer exists. The list is refreshed.",
      };
    case "unauthenticated":
      return { status: "error", message: signedOut };
    case "unavailable":
      return { status: "error", message: unavailable };
  }
}
