"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { authClient } from "@/features/admin-identity";
import { loginWithReturn, ROUTES } from "@/features/storefront/utils/routes";

export default function RequireAuth({
  children,
}: {
  children: React.ReactNode;
}) {
  const { data: session, isPending } = authClient.useSession();
  const isLoggedIn = isPending ? null : Boolean(session?.user);
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (isLoggedIn === false) {
      router.replace(loginWithReturn(pathname || ROUTES.account));
    }
  }, [isLoggedIn, pathname, router]);

  if (isLoggedIn !== true) {
    return null;
  }

  return <>{children}</>;
}
