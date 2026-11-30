"""The whole flow end to end against BOTH real running APIs (our API on :8003 started with
`python start.py`, the Logistics API on :8000, our token in .env):

  create invoice with shipping address -> book payment in Accounting
  -> Accounting calls Logistics POST /shipments -> invoice shows shipment created
  -> (if their contract has GET /shipments/{id}) Logistics has the shipment for our order

Skipped when either API is not running. The same flow against a stand-in Logistics runs
always: tests/test_flow.py::test_end_to_end_over_http.
"""
import json
import random
import urllib.request

ADDRESS = {"recipient_name": "E2E Test", "street": "Hauptstr. 5", "postal_code": "94469",
           "city": "Deggendorf", "country": "DE"}


def call(method: str, url: str, body=None, token=None):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    request = urllib.request.Request(url, method=method, headers=headers,
                                     data=json.dumps(body).encode() if body is not None else None)
    with urllib.request.urlopen(request, timeout=10) as r:
        return r.status, json.load(r)


def test_paid_order_gets_shipment_in_logistics(accounting_url, logistics_api, logistics_spec):
    number = f"9{random.randint(0, 99_999):05d}"
    order = {"order_id": f"ORD-{number}", "customer_id": "CUS-E2E", "currency": "EUR",
             "items": [{"product_id": "P-100", "quantity": 1, "unit_price_net_minor": 10_000,
                        "vat_category": "standard"}],
             "shipping_address": ADDRESS, "shipping_method": "EXPRESS"}
    status, invoice = call("POST", f"{accounting_url}/invoices", order)
    assert status == 201 and invoice["shipment"]["status"] == "awaiting_payment"

    status, invoice = call("POST", f"{accounting_url}/invoices/INV-{number}/payments", {
        "payment_id": f"PAY-{number}", "amount_minor": invoice["gross_total_minor"], "currency": "EUR"})
    assert status == 200 and invoice["payment_status"] == "paid"
    shipment = invoice["shipment"]
    assert shipment["status"] == "created", f"shipment not created: {shipment}"
    assert shipment["shipment_id"]

    item_paths = [p for p, ops in logistics_spec["paths"].items()
                  if p.startswith("/shipments/{") and p.count("/") == 2 and "get" in ops]
    if item_paths:
        url = logistics_api.base_url + item_paths[0].split("{")[0] + shipment["shipment_id"]
        _, in_logistics = call("GET", url, token=logistics_api.token)
        assert in_logistics.get("orderId") == f"O-{number}"  # Storefront's ID, same number
