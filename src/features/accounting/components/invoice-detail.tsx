import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";
import type { Invoice } from "../types/invoice";
import { formatMinor } from "../utils/money";

const PAYMENT_LABEL = { open: "Open", paid: "Paid", refunded: "Refunded" };
const SHIPMENT_LABEL = {
  not_required: "No shipment needed",
  awaiting_payment: "Waiting for payment",
  pending: "Shipment requested, not confirmed yet",
  created: "Shipment created",
  rejected: "Shipment rejected by Logistics",
};

const dateTime = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Europe/Berlin",
});
function formatDate(iso: string | null) {
  if (!iso) return "–";
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : dateTime.format(date);
}

function Th({ children, end }: { children: React.ReactNode; end?: boolean }) {
  return (
    <th
      scope="col"
      className={`py-2 pr-4 font-medium last:pr-0 ${end ? "text-right" : ""}`}
    >
      {children}
    </th>
  );
}

export function InvoiceDetail({ invoice }: { invoice: Invoice }) {
  const money = (minor: number | null) =>
    minor === null ? "–" : formatMinor(minor, invoice.currency);
  return (
    <Card aria-labelledby="invoice-title">
      <CardHeader>
        <CardTitle>
          <h2 id="invoice-title" className="text-xl">
            Invoice {invoice.invoiceId}
          </h2>
        </CardTitle>
        <CardDescription>
          Order <span className="font-mono">{invoice.orderId}</span>
          {invoice.customerId && (
            <>
              {" "}
              · Customer <span className="font-mono">{invoice.customerId}</span>
            </>
          )}
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-6">
        <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
          <div>
            <dt className="text-muted-foreground">Payment</dt>
            <dd className="font-medium">
              {PAYMENT_LABEL[invoice.paymentStatus]}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Shipment</dt>
            <dd className="font-medium">
              {SHIPMENT_LABEL[invoice.shipmentStatus]}
              {invoice.shipmentId && (
                <span className="block font-mono font-normal">
                  {invoice.shipmentId}
                </span>
              )}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Discount</dt>
            <dd className="font-medium tabular-nums">
              {money(invoice.discountTotalMinor)}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Total incl. VAT</dt>
            <dd className="text-lg font-semibold tabular-nums">
              {money(invoice.grossTotalMinor)}
            </dd>
          </div>
        </dl>

        <div
          role="region"
          aria-label="Invoice lines"
          tabIndex={0}
          className="overflow-x-auto rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <table className="w-full min-w-[720px] text-left text-sm">
            <caption className="sr-only">
              Invoice lines. Prices include VAT; VAT is computed per line after
              the discount.
            </caption>
            <thead className="border-b text-muted-foreground">
              <tr>
                <Th>Item</Th>
                <Th end>Qty</Th>
                <Th end>Unit price</Th>
                <Th end>Discount</Th>
                <Th end>Net</Th>
                <Th end>VAT</Th>
                <Th end>Total</Th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {invoice.lines.map((line) => (
                <tr key={line.productId} className="border-b">
                  <td className="py-2 pr-4">
                    <div className="font-medium">
                      {line.description ?? line.productId}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {[
                        line.promotionId && `Promotion ${line.promotionId}`,
                        line.sellerId && `Seller ${line.sellerId}`,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </div>
                  </td>
                  <td className="py-2 pr-4 text-right">{line.quantity}</td>
                  <td className="py-2 pr-4 text-right">
                    {money(line.unitPriceMinor)}
                  </td>
                  <td className="py-2 pr-4 text-right">
                    {line.discountMinor ? `−${money(line.discountMinor)}` : "–"}
                  </td>
                  <td className="py-2 pr-4 text-right">
                    {money(line.netMinor)}
                  </td>
                  <td className="py-2 pr-4 text-right">
                    {money(line.vatMinor)}{" "}
                    <span className="text-muted-foreground">
                      ({line.vatRatePercent} %)
                    </span>
                  </td>
                  <td className="py-2 text-right font-medium">
                    {money(line.grossMinor)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="tabular-nums">
              <tr>
                <th scope="row" colSpan={4} className="pt-3 text-right">
                  Totals
                </th>
                <td className="pt-3 pr-4 text-right">
                  {money(invoice.netTotalMinor)}
                </td>
                <td className="pt-3 pr-4 text-right">
                  {money(invoice.vatTotalMinor)}
                </td>
                <td className="pt-3 text-right font-semibold">
                  {money(invoice.grossTotalMinor)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        <section aria-labelledby="payments-title" className="grid gap-2">
          <h3 id="payments-title" className="font-semibold">
            Payments
          </h3>
          {invoice.payments.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No payment booked yet.
            </p>
          ) : (
            <ul className="grid gap-1 text-sm">
              {invoice.payments.map((payment) => (
                <li key={payment.paymentId}>
                  <span className="font-medium tabular-nums">
                    {money(payment.amountMinor)}
                  </span>{" "}
                  confirmed {formatDate(payment.confirmedAt)}
                  {payment.provider && <> via {payment.provider}</>} · reference{" "}
                  <span className="font-mono">
                    {payment.providerReference ?? payment.paymentId}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {invoice.sellerPayouts.length > 0 && (
          <section aria-labelledby="payouts-title" className="grid gap-2">
            <h3 id="payouts-title" className="font-semibold">
              Marketplace sellers
            </h3>
            <ul className="grid gap-1 text-sm tabular-nums">
              {invoice.sellerPayouts.map((payout) => (
                <li key={payout.sellerId}>
                  <span className="font-mono">{payout.sellerId}</span>: sold{" "}
                  {money(payout.grossMinor)}, commission{" "}
                  {money(payout.commissionMinor)}, payout{" "}
                  <span className="font-medium">
                    {money(payout.payoutMinor)}
                  </span>
                </li>
              ))}
            </ul>
            <p className="text-xs text-muted-foreground">
              Calculated only; Accounting pays nobody.
            </p>
          </section>
        )}
      </CardContent>
    </Card>
  );
}
