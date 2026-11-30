export type OwnSession = {
  id: string;
  createdAt: string;
  expiresAt: string;
  userAgent: string | null;
  current: boolean;
};

export type OwnAccount = {
  name: string;
  email: string;
  emailVerified: boolean;
  sessions: OwnSession[];
};

export type OwnAccountResult =
  | { kind: "ok"; account: OwnAccount }
  | { kind: "unauthenticated" }
  | { kind: "unavailable" };

export type FieldErrors = Partial<
  Record<"currentPassword" | "newPassword", string>
>;

export type ChangePasswordResult =
  | { kind: "changed"; otherSessionsEnded: number }
  | { kind: "invalid"; fieldErrors: FieldErrors }
  | { kind: "wrong_password" }
  | { kind: "unauthenticated" }
  | { kind: "unavailable" };

export type RevokeSessionResult =
  | { kind: "revoked" }
  | { kind: "current_session" }
  | { kind: "not_found" }
  | { kind: "unauthenticated" }
  | { kind: "unavailable" };

export type AccountActionState =
  | { status: "idle" }
  | { status: "success"; message: string }
  | { status: "error"; message: string; fieldErrors?: FieldErrors };
