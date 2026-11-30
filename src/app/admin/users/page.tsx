import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { ProjectHeader } from "@/shared/components/project-header";
import { UserAdminTable, listUsers } from "@/features/admin-identity/server";

export const metadata: Metadata = {
  title: "Accounts and roles · Shop Solution",
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const first = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value[0] : value;

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const params = await searchParams;
  const result = await listUsers(await headers(), {
    query: first(params.q),
    page: first(params.page),
  });
  if (result.kind === "unauthenticated") {
    redirect(`/login?next=${encodeURIComponent("/admin/users")}`);
  }

  return (
    <>
      <ProjectHeader />
      <main className="mx-auto flex max-w-6xl flex-col gap-6 px-5 py-8 sm:px-8">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold">Accounts and roles</h1>
          <p className="text-sm text-muted-foreground">
            Find an account by email and grant or revoke staff roles. Changes
            apply from the account&apos;s next request.
          </p>
        </div>
        {result.kind === "ok" && <UserAdminTable list={result} />}
        {result.kind === "forbidden" && (
          <Notice title="No access">
            Your account does not have permission to view accounts. Ask an
            administrator for the admin or auditor role.
          </Notice>
        )}
        {result.kind === "invalid" && (
          <Notice title="Invalid search">
            Check the search text and page number, then{" "}
            <a href="/admin/users" className="text-link underline">
              start again
            </a>
            .
          </Notice>
        )}
        {result.kind === "unavailable" && (
          <Notice title="Accounts are unavailable" alert>
            The account list cannot be loaded right now. Reload the page in a
            moment.
          </Notice>
        )}
      </main>
    </>
  );
}

function Notice({
  title,
  alert,
  children,
}: {
  title: string;
  alert?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section
      role={alert ? "alert" : undefined}
      className="rounded-xl border border-border bg-card p-6"
    >
      <h2 className="font-semibold">{title}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{children}</p>
    </section>
  );
}
