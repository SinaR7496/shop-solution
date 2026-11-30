"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { Button } from "@/shared/components/ui/button";
import { authClient } from "../auth-client";
import { safeReturnPath } from "../utils/safe-return-path";
import { withReturnPath } from "../utils/with-return-path";
import { SignOutButton } from "./sign-out-button";

const authPages = new Set(["/login", "/signup"]);

// Header control: "Sign in" for visitors, "Sign out" for signed-in users.
// Reads the session in the browser so pages can stay static; this is display
// only, protected actions still check the session on the server.
export function AccountNav() {
  const pathname = usePathname();
  const { data: session, isPending } = authClient.useSession();
  // Return to this page afterwards, but never loop back to /login or /signup.
  const returnPath = authPages.has(pathname) ? "/" : safeReturnPath(pathname);

  if (isPending) {
    // Same footprint as the button, so the header does not jump.
    return <span aria-hidden="true" className="inline-block h-9 w-20" />;
  }
  if (session) {
    return (
      <SignOutButton
        size="sm"
        className="min-h-9"
        redirectTo={returnPath as `/${string}`}
      />
    );
  }
  return (
    <Button asChild size="sm" className="min-h-9">
      <Link href={withReturnPath("/login", returnPath)}>Sign in</Link>
    </Button>
  );
}
