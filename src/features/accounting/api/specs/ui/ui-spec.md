# UI spec: Accounting module

Status: **draft 0.3** (revised after two agent builds, see §12), not yet reviewed by Marketplace (our neighbouring team).
Data source: the Accounting API, contract `stufe4/openapi.yaml` (version `0.1.0-draft`). Only operations and fields from that contract appear on these pages.
Design system: shared `DESIGN.md` and `tokens.css`. Until the shared versions exist, we use our stand-in `frontend/DESIGN.md` and `frontend/tokens.css` (built from the lecture excerpt, session 6, slide 16).

## 1. Purpose and users

Accountants of the shop use these pages in the back office. They check which invoices are still unpaid and book a customer's payment against an invoice. When Logistics reports a return, they issue a credit note. Customers never see these pages.

## 2. User journeys

**J1: Check invoices**

1. Open "Accounting" in the navigation → see all invoices.
2. Filter by payment status, e.g. "Open".
3. Click an invoice ID → see its lines, totals, status and credit notes.

**J1b: Find an invoice by ID (and correct a typo)**

1. Type an invoice ID in "Invoice ID", press "Open".
2. Unknown ID → see the error → fix the ID → press "Open" again → see the invoice.

**J2: Record a payment**

1. Open an invoice with status "Open".
2. Press "Record payment", enter the payment ID and the amount received, press "Book payment".
3. See the confirmation; the invoice status changes to "Paid".

**J3: Issue a credit note for a return**

1. Open the invoice of the returned order.
2. Press "Credit a return", enter the return ID and the returned quantity per product, press "Issue credit note".
3. See the new credit note and its amount; it is listed under the invoice's credit notes.

## 3. Screens, content and API mapping

Operations used (and only these; the page never calls `createInvoice`):

| Operation          | Request                                                                                |
| ------------------ | -------------------------------------------------------------------------------------- |
| `listInvoices`     | `GET /invoices`, with `?payment_status=open`, `paid` or `refunded`; no query for "All" |
| `getInvoice`       | `GET /invoices/{invoice_id}`                                                           |
| `recordPayment`    | `POST /invoices/{invoice_id}/payments`                                                 |
| `createCreditNote` | `POST /invoices/{invoice_id}/credit-notes`                                             |

Addresses: the pages are plain files, so addresses use `#`: S1 is `#/accounting`, S2 is `#/accounting/invoices/<invoice_id>`. They change once the shared shell decides (open point 1).

General display rules:

- The page shows no visible text other than the texts named in this spec, plus the "Error:" and "Success:" prefixes that DESIGN.md puts in front of message boxes.
- Amounts come from the API as integer cents (`*_minor`). They are shown as euros with exactly two decimals, a dot as decimal separator, a comma as thousands separator and the currency after the amount: `53431` → `534.31 EUR`, `123450` → `1,234.50 EUR`. The value shown must equal cents ÷ 100 exactly.
- VAT rates are shown with a percent sign: `19` → `19 %`.
- `payment_status` is shown as a status badge with text: `open` → "Open", `paid` → "Paid", `refunded` → "Refunded".
- The currency is always `EUR`. It is never an input.

### S1: Invoice list (start page of the module)

Address: `#/accounting`. Reached from the "Accounting" entry in the shared navigation.

Elements from top to bottom:

| Element                                                                | Type                   | API                                                                                                         |
| ---------------------------------------------------------------------- | ---------------------- | ----------------------------------------------------------------------------------------------------------- |
| Page heading "Invoices"                                                | heading 1              | –                                                                                                           |
| Section heading "Open an invoice"                                      | heading 2              | –                                                                                                           |
| "Invoice ID" input with hint "e.g. INV-1042", button "Open"            | input + primary button | `getInvoice`; on success S2 opens                                                                           |
| Section heading "Invoice list"                                         | heading 2              | –                                                                                                           |
| "Payment status" with options All, Open, Paid, Refunded (default: All) | select                 | `listInvoices`, query `payment_status` (omitted for All)                                                    |
| Table columns: Invoice, Order, Total, Status                           | table                  | `listInvoices` → `invoices[]`: `invoice_id`, `order_id`, `gross_total_minor` + `currency`, `payment_status` |
| Invoice ID in each row                                                 | link to S2             | –                                                                                                           |

Order of rows: as returned by the API. No sorting, no paging.

### S2: Invoice detail

Address: `#/accounting/invoices/<invoice_id>`, e.g. `#/accounting/invoices/INV-1002`. Can be opened directly (deep link), e.g. from a Storefront order.

Elements from top to bottom:

| Element                                                                                                                                                                                                                                                                           | Type                                       | API (`getInvoice`)                                                                                                                              |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| "Back to all invoices"                                                                                                                                                                                                                                                            | link to S1                                 | –                                                                                                                                               |
| Page heading "Invoice INV-1002", status badge next to it                                                                                                                                                                                                                          | heading 1 + badge                          | `invoice_id`, `payment_status`                                                                                                                  |
| "Order: ORD-1002"                                                                                                                                                                                                                                                                 | link to the Storefront order page (see §7) | `order_id`                                                                                                                                      |
| Section heading "Totals"                                                                                                                                                                                                                                                          | heading 2                                  | –                                                                                                                                               |
| "Discount (already deducted)" with amount, **only if above 0** (0.4)                                                                                                                                                                                                              | text, before "Net"                         | `discount_total_minor`                                                                                                                          |
| "Net", "VAT", "Gross" with amounts                                                                                                                                                                                                                                                | text                                       | `net_total_minor`, `vat_total_minor`, `gross_total_minor`, `currency`                                                                           |
| Result message of S3 (success, or 409 when the invoice is no longer open)                                                                                                                                                                                                         | message box                                | –                                                                                                                                               |
| "Record payment"                                                                                                                                                                                                                                                                  | primary button, **only if status is Open** | opens S3 directly below                                                                                                                         |
| Section heading "Payments" (0.4)                                                                                                                                                                                                                                                  | heading 2                                  | –                                                                                                                                               |
| One list item per payment, "PAY-200002: 22.49 EUR"; without payments the info message "No payment booked yet."                                                                                                                                                                    | list (not a table)                         | `payments[]`: `payment_id`, `amount_minor`, `currency`                                                                                          |
| Section heading "Lines"                                                                                                                                                                                                                                                           | heading 2                                  | –                                                                                                                                               |
| Lines table: Product, Quantity, Net, VAT rate, VAT, Gross                                                                                                                                                                                                                         | table                                      | `lines[]`: `product_id`, `quantity`, `net_minor`, `vat_rate_percent`, `vat_minor`, `gross_minor`                                                |
| Line notes (0.4), only for lines with a packaging unit or a discount. VAT-inclusive order: "BAT-AA: packaging unit pack-4, 5.00 EUR incl. VAT per unit", "M1: discount 5.99 EUR incl. VAT (promotion PROMO-M1-10)". Net order: "… 4.20 EUR net per unit", "… discount 2.10 EUR …" | list below the table                       | `lines[]`: `packaging_unit`, `unit_price_gross_minor` or `unit_price_net_minor`, `discount_gross_minor` or `discount_net_minor`, `promotion_id` |
| Result of S4 (success message and credit note)                                                                                                                                                                                                                                    | message box + panel                        | see S4                                                                                                                                          |
| "Credit a return"                                                                                                                                                                                                                                                                 | secondary button, always shown             | opens S4 directly below                                                                                                                         |
| Section heading "Credit notes"                                                                                                                                                                                                                                                    | heading 2                                  | –                                                                                                                                               |
| "Credit notes" table: Credit note, Return, Amount                                                                                                                                                                                                                                 | table                                      | `credit_notes[]`: `credit_note_id`, `return_id`, `gross_total_minor`                                                                            |

Only one form (S3 or S4) is open at a time: opening one closes the other and clears what was typed in it. This keeps every button name unique on the screen.

### S3: Record payment (form on S2, below the totals)

| Element                                     | Type                            | API (`recordPayment`, `POST /invoices/{invoice_id}/payments`) |
| ------------------------------------------- | ------------------------------- | ------------------------------------------------------------- |
| Hint "Invoice total: 534.31 EUR"            | text                            | `gross_total_minor` from `getInvoice`                         |
| "Payment ID", hint "e.g. PAY-5001"          | input, required                 | body `payment_id`                                             |
| "Amount received (EUR)", hint "e.g. 534.31" | input, required, empty at start | body `amount_minor` (entered euros converted to cents)        |
| –                                           | –                               | body `currency` = `EUR` (fixed)                               |
| "Book payment"                              | primary button                  | sends `recordPayment`                                         |
| "Cancel"                                    | secondary button                | closes the form, no request                                   |

The page does **not** check whether the amount equals the invoice total. That rule belongs to the API (422), and the page shows the API's answer.

### S4: Issue credit note (form on S2, below the lines)

| Element                                                                                                                                                                     | Type                                                       | API (`createCreditNote`, `POST /invoices/{invoice_id}/credit-notes`)                                                                                                                                              |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| "Return ID", hint "e.g. RET-9001"                                                                                                                                           | input, required                                            | body `return_id`                                                                                                                                                                                                  |
| One row per invoice line: product (read only), "Invoiced: 2" (read only), "Quantity returned" (default 0)                                                                   | number input per line, label "Quantity returned for P-100" | body `items[]`: `product_id`, `quantity_returned` (only rows with a quantity above 0 are sent)                                                                                                                    |
| –                                                                                                                                                                           | –                                                          | body `order_id` = `order_id` of the invoice; body `currency` = `EUR`. Neither is an input.                                                                                                                        |
| "Issue credit note"                                                                                                                                                         | primary button                                             | sends `createCreditNote`                                                                                                                                                                                          |
| "Cancel"                                                                                                                                                                    | secondary button                                           | closes the form, no request                                                                                                                                                                                       |
| Result after success: heading "Credit note CN-1001-1", text "Return: RET-9001", lines table (Product, Quantity, Net, VAT rate, VAT, Gross) and "Net", "VAT", "Gross" totals | message box + panel with heading 3 and table               | response `CreditNote`: `credit_note_id`, `return_id`, `net_total_minor`, `vat_total_minor`, `gross_total_minor`, `lines[]`: `product_id`, `quantity`, `net_minor`, `vat_rate_percent`, `vat_minor`, `gross_minor` |

The contract has no operation to read a credit note later. The full credit note is therefore shown once, right after it is issued. Afterwards only the summary row on S2 remains.

## 4. States

| Screen          | Empty                                                                                                                                                                                        | Loading                                                      | Error                                                                                                                                                                                                                                                                                                                   | Success                                                                                                                                                                  |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| S1 list         | No invoices for "All": message "No invoices yet. Invoices appear here when the Storefront places orders." For a filter: "No invoices with status Paid." (status name as selected). No table. | Text "Loading invoices …"; status select disabled; no table. | Service down (see below), with button "Try again".                                                                                                                                                                                                                                                                      | Table with one row per invoice.                                                                                                                                          |
| S1 "Open" field | Input empty with hint "e.g. INV-1042".                                                                                                                                                       | Button disabled, text "Looking up …".                        | Messages in §5, input keeps its value.                                                                                                                                                                                                                                                                                  | S2 opens.                                                                                                                                                                |
| S2 detail       | No credit notes: "No credit notes for this invoice." in place of the credit notes table.                                                                                                     | Text "Loading invoice …"; no buttons.                        | 404, 422 or service down (§5), with link "Back to all invoices".                                                                                                                                                                                                                                                        | All elements of S2.                                                                                                                                                      |
| S3 payment      | Both inputs empty, hint shows the invoice total.                                                                                                                                             | "Book payment" disabled, text "Booking payment …".           | Message box above the form (§5); inputs keep their values; form stays open. Exception, 409: S2 is reloaded first. If the invoice is still Open, as before. If it is no longer Open, the form closes (there is no "Record payment" button any more) and the 409 message appears in the S3 result place below the totals. | Message "Payment PAY-5001 booked. Invoice INV-1002 is now paid."; form closes; S2 is reloaded (`getInvoice`): badge "Paid", no "Record payment" button.                  |
| S4 credit note  | Return ID empty, all quantities 0.                                                                                                                                                           | "Issue credit note" disabled, text "Issuing credit note …".  | Message box above the form (§5); inputs keep their values; form stays open.                                                                                                                                                                                                                                             | Message "Credit note CN-1001-1 issued for return RET-9001: 23.79 EUR." with the credit note result table; form closes; S2 is reloaded: the new row is in "Credit notes". |

Further states on every screen:

- **Service down:** the API cannot be reached, gives no answer within 30 seconds (a page setting) or answers with a 5xx status → message box "The accounting service is not available. Please try again later."
- **Reload after a booking:** when S2 is reloaded after a payment or credit note, the page keeps showing the invoice and the result message; it does not switch to "Loading invoice …".
- **Not logged in / no permission:** handled by the shared shell and the Admin & Identity login (open point, §10). If the shell reports that the user may not use Accounting, the page shows only "You do not have access to Accounting." and makes no API request. Until the shell exists, a setting of the page decides this (default: access allowed).
- **Shared login (0.4, week 8).** On the shared system the page sends the Admin & Identity session cookie with every request (page setting `sendLoginSession`). The API may answer:
  - 401: in place of the data, an error box "Please sign in to the ERP first. Accounting uses the same login as every other module.", with a "Sign in" link to the page setting `loginUrl` if one is set. No "Try again" button.
  - 403: an error box "You do not have access to Accounting."
  - 503: an error box "Your login cannot be checked right now. Please try again in a moment."
    These boxes appear on S1 (list and "Open") and on S2.
- **JavaScript off:** the page shows only "This page needs JavaScript."

## 5. Validation and error texts

Checks in the page, before any request (the request is **not** sent if one fails). The message appears below the field.

| Field                            | Rule                                                                            | Message                                                                             |
| -------------------------------- | ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Invoice ID (S1)                  | required, starts with `INV-` and has more after it                              | "Please enter an invoice ID like INV-1042."                                         |
| Payment ID (S3)                  | required, starts with `PAY-` and has more after it                              | "Please enter a payment ID like PAY-5001."                                          |
| Amount received (S3)             | required; digits, optionally `.` or `,` and one or two decimals; greater than 0 | "Please enter an amount like 534.31."                                               |
| Return ID (S4)                   | required, starts with `RET-` and has more after it                              | "Please enter a return ID like RET-9001."                                           |
| Quantity returned (S4)           | whole number from 0 to the invoiced quantity                                    | "Enter a whole number from 0 to 2." (2 = invoiced quantity of that line)            |
| Quantity returned (S4), all rows | at least one row above 0                                                        | "Please enter a returned quantity for at least one product." (shown above the rows) |

API answers and the exact message shown (in a message box, with the text "Error:" before it):

| Operation                    | API answer       | Message                                                                                                                                                                              |
| ---------------------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `getInvoice` (S1 "Open", S2) | 404              | "Invoice INV-2000 not found. Please check the ID." (the ID the user entered)                                                                                                         |
| `getInvoice`                 | 422              | "Please enter an invoice ID like INV-1042."                                                                                                                                          |
| `listInvoices`               | 422              | Cannot happen through the page (the select only offers valid values); treated like service down.                                                                                     |
| `recordPayment`              | 404              | "Invoice INV-1002 not found. It may have been removed. Please go back to all invoices."                                                                                              |
| `recordPayment`              | 409              | "The payment was not booked: this payment ID was already used, or the invoice is no longer open. Please check the payment ID." Then S2 is reloaded so the current status is visible. |
| `recordPayment`              | 422              | "The payment was not booked. Only the full invoice total of 534.31 EUR can be booked. Please check the amount."                                                                      |
| `createCreditNote`           | 404              | "Invoice INV-1001 not found. It may have been removed. Please go back to all invoices."                                                                                              |
| `createCreditNote`           | 409              | "The credit note was not issued: return RET-9001 was already credited, or more units would be credited than were invoiced."                                                          |
| `createCreditNote`           | 422              | "The credit note was not issued. Please check the return ID and the quantities."                                                                                                     |
| any                          | no answer or 5xx | "The accounting service is not available. Please try again later."                                                                                                                   |

## 6. Accessibility

- Every input has a visible label above it (as named in §3). Tests find inputs by these labels.
- Everything works with the keyboard only: Tab reaches every link, select, input and button in reading order; Enter in an input submits its form; "Cancel" is reachable by Tab.
- Focus: when S1 or S2 opens, the focus moves to the page heading (heading 1). Headings and message boxes get focus only from the page, never by Tab, and show no focus outline; buttons, links, inputs and selects always show the focus outline. After a failed submit, the focus moves to the first field with an error, or to the error message box for API errors. After a success, the focus moves to the success message. After "Cancel", the focus goes back to the button that opened the form.
- Errors are never shown by colour alone: they always have text, and the message box starts with "Error:". Status badges always show their text.
- Announced to screen readers (not shown as extra text): the loading texts of §4, "Looking up …", "Booking payment …", "Issuing credit note …", every success and error message of §4 and §5, "3 invoices loaded." after the list appears (the number of rows; "1 invoice loaded." for one) and "Invoice INV-1002 loaded." after S2 appears.
- Tables have header cells for every column.

## 7. Design system and navigation

Components (only these, with values from `tokens.css` only):

- **Button:** primary ("Open", "Record payment", "Book payment", "Issue credit note") or secondary ("Credit a return", "Cancel"). Every button name is unique on its screen.
- **Input:** label above, error text below in `--color-error`.
- **Status badge:** Open, Paid, Refunded.
- **Message box:** error, success, info (empty states).
- **Table:** added in our stand-in DESIGN.md; not in the lecture excerpt (open point, §10).

Navigation:

- Comes from: the "Accounting" entry in the shared navigation → S1. A Storefront order page may link to `#/accounting/invoices/INV-<order number>` → S2.
- Goes to: S1 ↔ S2 inside the module. From S2 the order ID links to the **Storefront order page** of that order. This is our required link into a neighbouring module. Until Storefront confirms the address (open point 3), the link goes to the placeholder `/storefront/orders/<order_id>`, e.g. `/storefront/orders/ORD-1002`; the address is a setting of the page, so it can change without touching the pages.

## 8. Acceptance criteria

All criteria use the demo data the API starts with: INV-1001 (ORD-1001, 60.96 EUR, Paid), INV-1002 (ORD-1002, 534.31 EUR, Open), INV-1003 (ORD-1003, 40.13 EUR, Open). No credit notes at start.

| ID    | Journey | Given … when … then …                                                                                                                                                                                                                                                                                                                                                      |
| ----- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC-1  | J1      | Given the demo data, when the user opens Accounting, then the table shows INV-1001 / ORD-1001 / 60.96 EUR / Paid, INV-1002 / ORD-1002 / 534.31 EUR / Open and INV-1003 / ORD-1003 / 40.13 EUR / Open.                                                                                                                                                                      |
| AC-2  | J1      | Given the demo data, when the user selects payment status "Open", then only INV-1002 and INV-1003 are listed.                                                                                                                                                                                                                                                              |
| AC-3  | J1      | Given no invoice is refunded, when the user selects "Refunded", then the page shows "No invoices with status Refunded." and no table.                                                                                                                                                                                                                                      |
| AC-4  | J1      | Given the demo data, when the user clicks INV-1002, then the page shows "Invoice INV-1002", badge "Open", "Order: ORD-1002", Net 449.00 EUR, VAT 85.31 EUR, Gross 534.31 EUR, one line P-300 / 1 / 449.00 EUR / 19 % / 85.31 EUR / 534.31 EUR, and "No credit notes for this invoice."                                                                                     |
| AC-5  | J1b     | Given the API returns 404 for INV-2000, when the user enters INV-2000 in "Invoice ID" and presses "Open", then the page shows "Invoice INV-2000 not found. Please check the ID." and the input keeps "INV-2000".                                                                                                                                                           |
| AC-6  | J1b     | Given any data, when the user enters "ORD-1002" in "Invoice ID" and presses "Open", then the page shows "Please enter an invoice ID like INV-1042." and no request is sent to the API.                                                                                                                                                                                     |
| AC-7  | J2      | Given INV-1002 is open, when the user records payment PAY-5001 with amount 534.31, then the page shows "Payment PAY-5001 booked. Invoice INV-1002 is now paid.", the badge shows "Paid" and there is no "Record payment" button.                                                                                                                                           |
| AC-8  | J2      | Given INV-1002 is open, when the user records payment PAY-5001 with amount 500.00, then the page shows "The payment was not booked. Only the full invoice total of 534.31 EUR can be booked. Please check the amount.", the badge still shows "Open" and both inputs keep their values.                                                                                    |
| AC-9  | J2      | Given INV-1002 is open, when the user presses "Book payment" with an empty "Payment ID", then the page shows "Please enter a payment ID like PAY-5001." below the field and no request is sent.                                                                                                                                                                            |
| AC-10 | J2      | Given INV-1001 is paid, when the user opens INV-1001, then there is no "Record payment" button.                                                                                                                                                                                                                                                                            |
| AC-11 | J3      | Given INV-1001 without credit notes, when the user issues a credit note with return ID RET-9001 and quantity returned 1 for P-100, then the page shows "Credit note CN-1001-1 issued for return RET-9001: 23.79 EUR." and the "Credit notes" table lists CN-1001-1 / RET-9001 / 23.79 EUR.                                                                                 |
| AC-12 | J3      | Given RET-9001 was already credited on INV-1001, when the user issues a credit note with RET-9001 again, then the page shows "The credit note was not issued: return RET-9001 was already credited, or more units would be credited than were invoiced." and the inputs keep their values.                                                                                 |
| AC-13 | J3      | Given the credit note form of INV-1001, when the user enters RET-9002, leaves all quantities at 0 and presses "Issue credit note", then the page shows "Please enter a returned quantity for at least one product." and no request is sent.                                                                                                                                |
| AC-14 | all     | Given the API is not running, when the user opens Accounting, then the page shows "The accounting service is not available. Please try again later." and a "Try again" button.                                                                                                                                                                                             |
| AC-15 | J1      | Given the API answers slowly, when the user opens Accounting, then "Loading invoices …" is shown until the list appears.                                                                                                                                                                                                                                                   |
| AC-16 | J1      | Given INV-1002 is open, when the user opens it, then "ORD-1002" is a link to `/storefront/orders/ORD-1002`.                                                                                                                                                                                                                                                                |
| AC-17 | J1b, J2 | Given the demo data, when the user uses only the keyboard (Tab, typing, Enter) to open INV-1002 by ID and book payment PAY-5001 with 534.31, then the payment is booked as in AC-7.                                                                                                                                                                                        |
| AC-18 | J1b     | Given S1 is open, when the user presses Tab from the top of the page, then the "Invoice ID" input is reached before the "Payment status" select and the invoice table.                                                                                                                                                                                                     |
| AC-19 | J2      | Given the payment form of INV-1002 is open and INV-1002 gets paid elsewhere in the meantime, when the user books PAY-5002 with 534.31, then the form closes, the badge shows "Paid", there is no "Record payment" button and the page shows "The payment was not booked: this payment ID was already used, or the invoice is no longer open. Please check the payment ID." |

## 9. Out of scope

- Creating invoices: the Storefront creates them through the API (`createInvoice`). The page never calls `createInvoice`.
- Changing or deleting invoices: invoices are never changed.
- Partial payments, refunds, setting the status "Refunded", undoing a payment.
- A list of all credit notes or a credit note page (no operation in the contract).
- Ledger, seller payouts and commissions (not built yet, no operations).
- Invoice dates, customer names or addresses, sorting, paging, search by anything other than invoice ID (no such fields or operations in the contract).
- PDF download, printing, sending invoices by e-mail.
- The login screen itself (shared shell, Admin & Identity).
- Currencies other than EUR.

## 10. Open points

| #   | Point                                                                                                                                                                                                                               | Waiting for                                 |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| 1   | One shared frontend or separate ones; framework; our folder; page addresses (`#/accounting/...` for now).                                                                                                                           | Class decision, frontend group              |
| 2   | Login and roles: how the page learns who is logged in and whether they may use Accounting (a page setting for now).                                                                                                                 | Admin & Identity (`POST /login`, `GET /me`) |
| 3   | Address of the Storefront order page for the link on S2 (placeholder `/storefront/orders/<order_id>` for now).                                                                                                                      | Storefront                                  |
| 4   | The lecture's DESIGN.md excerpt has no table component; our stand-in adds one. The shared version should include it.                                                                                                                | Frontend group                              |
| 5   | Port: the Accounting API and the Logistics example both use 8000. Resolved in session 7: Accounting uses 8003.                                                                                                                      | All teams                                   |
| 6   | Contract proposal: a 409 for `recordPayment` has two causes (payment ID used / invoice not open) with no code to tell them apart, so the page shows one combined message. A machine-readable error code would allow exact messages. | Contract review                             |
| 7   | Contract proposal: no operation to read a credit note later (see S4).                                                                                                                                                               | Contract review                             |

## 11. Review by the neighbouring team (Marketplace)

Questions for the review: Does the spec only use operations from our contract? Is a state missing? Where should your pages link to ours, and ours to yours?

| Feedback  | What we changed |
| --------- | --------------- |
| (pending) |                 |

## 12. Changes

**0.2, after the first agent build.** The agent filled these gaps with its own choices, so the spec now decides them:

- Method and path for every operation (the GET paths were missing).
- The field names of credit note lines.
- `#` addresses instead of `/accounting/...`.
- Every heading and every screen-reader announcement named; no other visible text.
- "Invoice ID" lookup above the invoice list (the first build put it below); new AC-18.
- Payment 409 when the invoice is no longer open: form closes, message below the totals; new AC-19.
- Focus after opening a page, after success and after "Cancel"; no focus outline on headings.
- Interim answers for open points 1–3: placeholder Storefront address, access setting.

**0.4, week 8 (the finished, tested ERP; specs/story-week8/spec.md, API contract 0.3.0).** Step o of the demo story needs the payments and the discount on the invoice page:

- S2 gets a "Payments" section, the "Discount (already deducted)" total, and line notes for packaging units and promotions (VAT-inclusive or net, as the order says). The lines table keeps its six columns.
- Every screen handles the shared login (401, 403 and 503).
- New page settings `sendLoginSession` and `loginUrl`.
- Tests: `frontend/tests/test_j5_story_invoices.py`.

**0.3, after the second agent build.** The second build met every acceptance criterion and named four choices the spec still left open. We agreed with all four and wrote them into the spec, so spec and page say the same:

- "Error:" and "Success:" prefixes from DESIGN.md are allowed text.
- Only one form open at a time.
- "No answer" means no answer within 30 seconds.
- Reloading S2 after a booking keeps the page and the result message, without the loading state.
