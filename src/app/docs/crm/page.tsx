import Link from "next/link";
import { AccountNav } from "@/features/admin-identity";
import { ProjectHeader } from "@/shared/components/project-header";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";

export default function CrmGuide() {
  return (
    <>
      <ProjectHeader account={<AccountNav />} />
      <main className="mx-auto max-w-4xl space-y-6 px-5 py-8 sm:px-8">
        <h1 className="font-display text-4xl">CRM customer support</h1>
        <p className="text-muted-foreground">
          Questions, staff replies and customer history use the shared shop
          sign-in. Internal notes are visible to staff only.
        </p>
        <nav
          aria-label="CRM"
          className="flex flex-wrap gap-5 text-link underline"
        >
          <Link href="/account/support">My support</Link>
          <Link href="/crm">Staff workspace</Link>
          <a href="/docs/crm/openapi.yaml">OpenAPI 0.5.0 review candidate</a>
        </nav>
        <Card>
          <CardHeader>
            <CardTitle>Customer and staff access</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p>
              Customers see only the support records linked to their own shop
              profile. An account needs an existing customer profile; CRM does
              not create an identity binding.
            </p>
            <p>
              Staff access depends on current customer, ticket and note
              permissions. Use the same login as the Storefront. Removing a
              grant blocks the next operation.
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Current integration status</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p>
              Order questions need a verified order from the owning service. The
              shared checkout preview does not yet create those records.
              Unavailable order verification is shown as an error.
            </p>
            <p>
              Failed-purchase reports remain unavailable until a real
              purchase-attempt interface exists. This CRM contribution does not
              claim completion of the whole ERP story.
            </p>
            <p>
              CRM agent tools are available at <code>/api/mcp/crm</code> with
              the same native session and permissions. The feature README
              contains test, reset and review instructions.
            </p>
          </CardContent>
        </Card>
      </main>
    </>
  );
}
