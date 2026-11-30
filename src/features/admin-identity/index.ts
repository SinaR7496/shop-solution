export { authClient } from "./auth-client";
export { AccountNav } from "./components/account-nav";
export { SignOutButton } from "./components/sign-out-button";
export {
  passwordMaxLength,
  passwordMinLength,
  signInSchema,
  signUpSchema,
  type SignInInput,
  type SignUpInput,
} from "./schemas/credentials.schema";
export {
  shopPermissions,
  type ShopActor,
  type ShopActorResult,
  type ShopPermission,
  type ShopPermissionResult,
} from "./types/shop-permission";
export { safeReturnPath } from "./utils/safe-return-path";
export type { ShopCustomerResult } from "./types/shop-customer";
export {
  authMessages,
  signInWithEmail,
  signUpWithEmail,
  type FieldErrors,
  type SubmitOutcome,
} from "./utils/submit-credentials";
export { withReturnPath } from "./utils/with-return-path";
export type {
  ListUsersResult,
  RoleChangeResult,
  RoleSummary,
  UserListItem,
} from "./types/role-admin";
