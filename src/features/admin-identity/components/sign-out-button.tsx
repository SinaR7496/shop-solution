"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button, type ButtonProps } from "@/shared/components/ui/button";
import { authClient } from "../auth-client";

type SignOutButtonProps = Omit<ButtonProps, "onClick" | "type" | "asChild"> & {
  // Internal path to open after signing out. Defaults to the home page.
  redirectTo?: `/${string}`;
};

// Ends the Better Auth session, then reloads server data so server checks
// (readShopActor, checkShopPermission) see the signed-out state.
export function SignOutButton({
  redirectTo = "/",
  children = "Sign out",
  disabled,
  ...props
}: SignOutButtonProps) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  async function signOut() {
    setPending(true);
    setFailed(false);
    const { error } = await authClient
      .signOut()
      .catch(() => ({ error: { status: 0 } }));
    if (error) {
      setFailed(true);
      setPending(false);
      return;
    }
    router.replace(redirectTo);
    router.refresh();
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        {...props}
        disabled={disabled || pending}
        onClick={signOut}
      >
        {pending ? "Signing out…" : children}
      </Button>
      {failed ? (
        <span role="alert" className="text-sm text-destructive">
          Sign-out failed. Try again.
        </span>
      ) : null}
    </>
  );
}
