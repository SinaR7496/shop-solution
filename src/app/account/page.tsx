import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { ProjectHeader } from "@/shared/components/project-header";
import {
  OwnAccountView,
  readOwnAccount,
} from "@/features/admin-identity/server";

export const metadata: Metadata = { title: "Your account · Shop Solution" };

export default async function AccountPage() {
  const result = await readOwnAccount(await headers());
  if (result.kind === "unauthenticated") {
    redirect(`/login?next=${encodeURIComponent("/account")}`);
  }
  return (
    <>
      <ProjectHeader />
      <OwnAccountView result={result} />
    </>
  );
}
