"""Rules of the Accounting -> Logistics flow (accounting/shipments.py), no HTTP.
Criteria: docs/session7/flow.md (AC-n)."""
import pytest

from accounting.shipments import (build_shipment_request, classify_response, storefront_order_id,
                                  validate_shipping)


def make_address(**overrides):
    address = {"recipient_name": "Lea Hoffmann", "street": "Hauptstr. 5", "postal_code": "94469",
               "city": "Deggendorf", "country": "DE"}
    address.update(overrides)
    return address


def make_order(**overrides):
    order = {"order_id": "ORD-100001", "customer_id": "CUS-1", "currency": "EUR",
             "shipping_address": make_address(), "shipping_method": "EXPRESS"}
    order.update(overrides)
    return order


# AC-5: an order without shipping address needs no shipment
def test_validate_shipping_without_address_returns_none():
    assert validate_shipping({"order_id": "ORD-1"}) is None


def test_validate_shipping_trims_and_keeps_method():
    shipping = validate_shipping(make_order(shipping_address=make_address(city="  Passau ")))
    assert shipping == {"shipping_address": make_address(city="Passau"), "shipping_method": "EXPRESS"}


def test_validate_shipping_method_defaults_to_standard():
    order = make_order()
    del order["shipping_method"]
    assert validate_shipping(order)["shipping_method"] == "STANDARD"


# AC-8: invalid shipping data is refused before an invoice exists
@pytest.mark.parametrize("order", [
    make_order(shipping_method="express"),                         # Logistics wants capitals
    make_order(shipping_address=make_address(country="de")),
    make_order(shipping_address=make_address(country="DEU")),
    make_order(shipping_address=make_address(street="")),
    make_order(shipping_address=make_address(city=None)),
    make_order(shipping_address=make_address(street="x" * 101)),   # long free text (threat list)
    make_order(shipping_address=make_address(note="call me")),     # unknown field
    make_order(shipping_address="Hauptstr. 5, Deggendorf"),
    {"order_id": "ORD-1", "shipping_method": "STANDARD"},          # method without address
])
def test_validate_shipping_invalid_raises(order):
    with pytest.raises(ValueError):
        validate_shipping(order)


# AC-7: the request has exactly the fields Logistics asked for, in their names
def test_build_shipment_request_uses_logistics_field_names():
    body = build_shipment_request("O-100001", "CUS-1", validate_shipping(make_order()), "PAY-100001")
    assert body == {
        "orderId": "O-100001", "customerId": "CUS-1", "paymentStatus": "PAID",
        "shippingAddress": {"recipientName": "Lea Hoffmann", "street": "Hauptstr. 5",
                            "postalCode": "94469", "city": "Deggendorf", "country": "DE"},
        "shippingMethod": "EXPRESS", "paymentReference": "PAY-100001",
    }


def test_build_shipment_request_without_payment_reference_omits_it():
    body = build_shipment_request("ORD-100001", "CUS-1", validate_shipping(make_order()), None)
    assert "paymentReference" not in body


def test_build_shipment_request_without_customer_raises():
    with pytest.raises(ValueError):
        build_shipment_request("ORD-100001", None, validate_shipping(make_order()), "PAY-1")


# AC-11: Storefront's order ID, same number as ours
def test_storefront_order_id_derived_from_our_id():
    assert storefront_order_id("ORD-123456") == "O-123456"


def test_storefront_order_id_given_is_kept():
    assert storefront_order_id("ORD-123456", "O-123456") == "O-123456"


@pytest.mark.parametrize("order_id, given", [
    ("ORD-123456", "O-654321"),   # different number
    ("ORD-123456", "ORD-123456"),  # not Storefront's format
    ("INV-123456", None),
])
def test_storefront_order_id_invalid_raises(order_id, given):
    with pytest.raises(ValueError):
        storefront_order_id(order_id, given)


def test_classify_response_reads_logistics_error_format():
    _, _, error = classify_response(422, {"error": {"code": "VALIDATION_ERROR", "message": "bad postalCode"}})
    assert "VALIDATION_ERROR" in error and "bad postalCode" in error


# AC-1, AC-2, AC-3, AC-4, AC-10: what each Logistics answer means for us
@pytest.mark.parametrize("status_code, body, expected", [
    (201, {"shipmentId": "SHP-1"}, ("created", "SHP-1", None)),
    (409, {"shipmentId": "SHP-1"}, ("created", "SHP-1", None)),
    (409, {"detail": "exists"}, ("created", None, None)),
    (409, {"error": {"code": "ORDER_ALREADY_HAS_SHIPMENT"}}, ("created", None, None)),
    (201, {}, ("pending", None, "Logistics answered 201 without shipmentId")),
    (0, None, ("pending", None, "Logistics not reachable; will retry")),
    (500, "Internal Server Error", ("pending", None, "Logistics answered 500; will retry")),
    (404, {"detail": "Not Found"}, ("pending", None, "Logistics answered 404; will retry")),
    (503, None, ("pending", None, "Logistics answered 503; will retry")),
])
def test_classify_response(status_code, body, expected):
    assert classify_response(status_code, body) == expected


def test_classify_response_422_is_rejected_with_reason():
    status, shipment_id, error = classify_response(422, {"detail": "postalCode is required"})
    assert (status, shipment_id) == ("rejected", None)
    assert "postalCode is required" in error


@pytest.mark.parametrize("status_code", [401, 403])
def test_classify_response_token_refused_is_rejected(status_code):
    status, _, error = classify_response(status_code, {"detail": "nope"})
    assert status == "rejected" and "LOGISTICS_API_TOKEN" in error


def test_classify_response_shortens_foreign_error_text():
    # Text from another module is untrusted: one line, at most ~200 characters.
    _, _, error = classify_response(422, {"detail": "a\nb " + "x" * 500})
    assert "\n" not in error and len(error) < 300
