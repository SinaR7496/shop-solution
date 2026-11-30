import Link from "next/link";
import { ProjectHeader } from "@/shared/components/project-header";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";
import { examplePaidOrder } from "../../utils/example-paid-order";

const repo = "https://github.com/rohit4242/shop-solution/blob/main";

const sections = [
  { id: "handover", title: "Paid-order hand-over" },
  { id: "fields", title: "What POST /invoices expects" },
  { id: "result", title: "What you get back" },
  { id: "rules", title: "VAT and totals" },
  { id: "read", title: "Reading invoices" },
  { id: "errors", title: "Errors" },
  { id: "run", title: "Run it locally" },
  { id: "contracts", title: "Contracts and agents" },
];

const inProcessExample = `import { receivePaidOrder } from "@/features/accounting/server";

// In Storefront's server code, right after the Payment row is CONFIRMED.
// Storefront only hands the paid order over; Accounting creates the invoice.
const result = await receivePaidOrder(paidOrder);
if (result.ok) {
  // result.data.invoiceId, e.g. "INV-cm4x0k2a90000abcd1234efgh"
} else if (result.status === 409) {
  // already invoiced (e.g. a retry): read it with getInvoiceForOrder(orderId)
} else if (result.status === 503) {
  // Accounting is down: keep the order paid and retry later
} else {
  // 422: result.fieldErrors says which field is wrong
}`;

const fields: [string, string, string][] = [
  ["orderId", "Order.id", "The shared order ID (cuid). Our ORD-… also works."],
  ["customerId", "Order.customerId", "Customer.id of the buyer."],
  ["currency", "Order.currency", "EUR."],
  [
    "lines[].orderLineId",
    "OrderLine.id",
    "Links the invoice line to the order line.",
  ],
  [
    "lines[].productName, variantLabel",
    "OrderLine.productName, variantLabel",
    "Printed on the invoice line.",
  ],
  ["lines[].quantity", "OrderLine.quantity", "At least 1."],
  [
    "lines[].unitPriceMinor",
    "OrderLine.unitPriceMinor",
    "One unit, VAT included, in cents.",
  ],
  [
    "lines[].taxRateBasisPoints",
    "OrderLine.taxRateBasisPoints",
    "1900 (19 %) or 700 (7 %).",
  ],
  [
    "lines[].taxMinor",
    "OrderLine.taxMinor",
    "Optional. Must equal Accounting's VAT for the line.",
  ],
  [
    "lines[].discountMinor",
    "OrderDiscountAllocation.amountMinor",
    "Sum for the line, as stored. Default 0.",
  ],
  [
    "lines[].promotionId",
    "OrderDiscount.promotionId",
    "Only with a discount above 0.",
  ],
  [
    "lines[].sellerId, commissionBasisPoints",
    "Seller.id, the seller's rate at purchase",
    "Optional. Gives the seller's commission and payout.",
  ],
  [
    "shippingMinor, shippingMethod",
    "Order.shippingMinor, ShippingMethod",
    "Shipping incl. VAT; invoiced as its own line at 19 %. 0 = free.",
  ],
  [
    "shippingAddress",
    "OrderAddress",
    "Optional. Accounting then asks Logistics for the shipment.",
  ],
  [
    "totals.taxTotalMinor, grandTotalMinor",
    "Order.taxTotalMinor, grandTotalMinor",
    "Must equal the invoice's VAT and total.",
  ],
  [
    "payment.paymentId, status, amountMinor",
    "Payment.id, status, amountMinor",
    "status must be CONFIRMED; amount = grand total.",
  ],
  [
    "payment.provider, providerReference, confirmedAt",
    "Payment.provider, providerReference, confirmedAt",
    "The confirmed payment reference shown on the invoice.",
  ],
];

const errors: [string, string, string][] = [
  [
    "422",
    "VALIDATION_ERROR",
    "A field is wrong, or totals, VAT or the paid amount differ from the invoice. Nothing is created; fieldErrors names the field.",
  ],
  [
    "409",
    "CONFLICT",
    "The order already has an invoice, or the payment was already booked. Treat as done after a retry.",
  ],
  ["404", "NOT_FOUND", "No such invoice (or the order has none)."],
  [
    "401 / 403",
    "UNAUTHENTICATED / FORBIDDEN",
    "HTTP routes only: not signed in, or not Accounting staff.",
  ],
  [
    "503",
    "ACCOUNTING_UNAVAILABLE",
    "The Accounting service is down or refused this app's token. Retry later; the payment stays confirmed.",
  ],
  [
    "502",
    "ACCOUNTING_BAD_RESPONSE",
    "The Accounting service sent an answer this app cannot read.",
  ],
];

function Code({ children }: { children: string }) {
  return (
    <pre className="overflow-x-auto rounded-md border bg-muted p-4 text-xs leading-relaxed">
      <code>{children}</code>
    </pre>
  );
}

function Table({
  head,
  rows,
  label,
}: {
  head: string[];
  rows: string[][];
  label: string;
}) {
  return (
    <div
      role="region"
      aria-label={label}
      tabIndex={0}
      className="overflow-x-auto rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead className="border-b text-muted-foreground">
          <tr>
            {head.map((h) => (
              <th key={h} scope="col" className="py-2 pr-4 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row[0]} className="border-b align-top last:border-0">
              {row.map((cell, i) => (
                <td
                  key={i}
                  className={`py-2 pr-4 ${i < 2 ? "font-mono text-xs" : ""}`}
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-6">
      <Card>
        <CardHeader>
          <CardTitle>
            <h2 id={`${id}-title`} className="text-xl">
              {title}
            </h2>
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 text-sm leading-relaxed">
          {children}
        </CardContent>
      </Card>
    </section>
  );
}

const link = "rounded-sm text-link underline underline-offset-4";

/** /docs/accounting: how other teams use Accounting in the shared app. */
export function AccountingDocs() {
  return (
    <>
      <ProjectHeader />
      <main className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] gap-6 px-5 py-12 sm:px-8 sm:py-16">
        <header className="grid gap-3">
          <p className="text-xs font-semibold tracking-widest text-muted-foreground uppercase">
            Developer documentation
          </p>
          <h1 className="font-display text-4xl tracking-tight sm:text-5xl">
            Accounting
          </h1>
          <p className="max-w-3xl text-base text-muted-foreground">
            Accounting turns every paid order into exactly one invoice with
            German VAT, books the confirmed payment, works out Marketplace
            commission, and shows the invoices in the{" "}
            <Link href="/accounting/invoices" className={link}>
              invoice workspace
            </Link>
            . It never moves money.
          </p>
        </header>

        <nav aria-label="On this page">
          <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
            {sections.map((s) => (
              <li key={s.id}>
                <a
                  href={`#${s.id}`}
                  className={`${link} inline-flex min-h-11 items-center`}
                >
                  {s.title}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <Section id="handover" title="Paid-order hand-over (story steps f, k)">
          <p>
            Storefront owns checkout, orders and payments; Accounting owns
            invoices. Storefront never creates an invoice. Once a{" "}
            <code>Payment</code> is <code>CONFIRMED</code>, Storefront tells
            Accounting the order is paid by handing over the order and the
            payment. Accounting checks everything first, then creates the
            invoice and books the payment in one step, so an invoice is never
            half made.
          </p>
          <p>
            The hand-over is one call to a server function inside the shared
            app. No HTTP or token is needed:
          </p>
          <Code>{inProcessExample}</Code>
          <p>
            The same body also works over HTTP as{" "}
            <code>POST /api/v1/accounting/invoices</code>, for an Accounting
            staff session.
          </p>
        </Section>

        <Section id="fields" title="What POST /invoices expects">
          <p>
            Field names follow the shared Prisma schema, so checkout can copy
            its rows. Money is in cents with VAT included, as everywhere in the
            shop. This example is the demo order, checked by Accounting&apos;s
            tests:
          </p>
          <Code>{JSON.stringify(examplePaidOrder, null, 2)}</Code>
          <Table
            label="Paid order fields"
            head={["Field", "From the shared schema", "Rule"]}
            rows={fields}
          />
          <p>Unknown fields are rejected, so typos never pass silently.</p>
        </Section>

        <Section id="result" title="What you get back">
          <p>
            <code>{"{ ok: true, data: invoice }"}</code> with status{" "}
            <code>paid</code>. The invoice ID is <code>INV-</code> plus the
            order ID, e.g. <code>INV-cm4x0k2a90000abcd1234efgh</code>. For the
            example: lines 53.91, 19.99 and 4.99; VAT 8.61 + 1.31 + 0.80 ={" "}
            <strong>10.72</strong>; total <strong>78.89</strong>; seller SEL-1
            commission 2.40, payout 17.59. Over HTTP the invoice comes as{" "}
            <code>{"{ data: invoice }"}</code> with status 201.
          </p>
        </Section>

        <Section id="rules" title="VAT and totals">
          <ul className="list-disc space-y-1 pl-5">
            <li>
              The invoice is the binding tax document. VAT per line, after the
              line&apos;s discount: gross × rate / (100 + rate), rounded half up
              to the cent. The totals are the sum of the lines.
            </li>
            <li>
              Compute <code>OrderLine.taxMinor</code> and{" "}
              <code>Order.taxTotalMinor</code> the same way and every check
              passes. VAT taken once on a total can be a cent off (jumper plus
              shipping: 8.61 + 0.80 = 9.41 per line, but 9.40 on 58.90), and is
              rejected.
            </li>
            <li>
              Discounts are taken as Marketing stored them (
              <code>OrderDiscountAllocation.amountMinor</code>, VAT included).
              Accounting never recalculates them.
            </li>
            <li>
              Commission = line total after discount × the seller&apos;s rate /
              10000, rounded half up. Payout = sold − commission.
            </li>
          </ul>
        </Section>

        <Section id="read" title="Reading invoices (story step o)">
          <ul className="list-disc space-y-1 pl-5">
            <li>
              <code>getInvoiceForOrder(orderId)</code> or{" "}
              <code>GET /api/v1/accounting/invoices?orderId=…</code>: the
              invoice of one order; none means no invoice (e.g. the failed
              purchase of step l).
            </li>
            <li>
              <code>getInvoice(invoiceId)</code> or{" "}
              <code>GET /api/v1/accounting/invoices/{"{invoiceId}"}</code>: one
              invoice with lines, payments and seller payouts.
            </li>
            <li>
              <code>listInvoices({"{ customerId }"})</code>: a customer&apos;s
              invoices (CRM).
            </li>
          </ul>
        </Section>

        <Section id="errors" title="Errors">
          <p>
            Server functions return{" "}
            <code>{"{ ok: false, status, code, message }"}</code>; HTTP routes
            answer with the shared envelope{" "}
            <code>{"{ error: { code, message, fieldErrors? } }"}</code>.
          </p>
          <Table
            label="Error codes"
            head={["Status", "Code", "Meaning"]}
            rows={errors}
          />
        </Section>

        <Section id="run" title="Run it locally">
          <ol className="list-decimal space-y-1 pl-5">
            <li>
              Start the Accounting service from{" "}
              <code>src/features/accounting/api</code>:{" "}
              <code>python start.py</code> (port 8003; see its README).
            </li>
            <li>
              In the root <code>.env</code>:{" "}
              <code>ACCOUNTING_DEMO_MODE=&quot;true&quot;</code> for the local
              demo. Otherwise sign in with an account that has the{" "}
              <code>accountant</code> role (<code>invoices:read</code>,{" "}
              <code>invoices:write</code>), granted on <code>/admin/users</code>
              . <code>ACCOUNTING_API_URL</code> defaults to{" "}
              <code>http://127.0.0.1:8003</code>.
            </li>
            <li>
              Open <code>/accounting/invoices</code> and press{" "}
              <strong>Receive a paid order</strong>.
            </li>
          </ol>
          <p>
            On a shared system run the service with{" "}
            <code>ACCOUNTING_AUTH_MODE=token</code> and the same random{" "}
            <code>ACCOUNTING_API_TOKEN</code> on both sides. Demo mode is
            ignored in production.
          </p>
        </Section>

        <Section id="contracts" title="Contracts and agents">
          <ul className="list-disc space-y-1 pl-5">
            <li>
              <a href="/docs/accounting/openapi.yaml" className={link}>
                OpenAPI of the shared-app routes
              </a>{" "}
              (<code>/api/v1/accounting</code>).
            </li>
            <li>
              <a
                href={`${repo}/src/features/accounting/api/stufe4/openapi.yaml`}
                className={link}
              >
                OpenAPI of the Accounting service
              </a>{" "}
              (0.5.0, where invoices are computed and stored).
            </li>
            <li>
              <a
                href={`${repo}/src/features/accounting/README.md`}
                className={link}
              >
                Feature README
              </a>{" "}
              with the mapping to the shared tables, the MCP server and the
              agent safeguards.
            </li>
          </ul>
        </Section>
      </main>
    </>
  );
}
