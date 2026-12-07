"""Logistics' steps of the demo story. Level 2: one test per step, each with its own reset and setup.
Level 3: test_story_in_order runs the same steps in order from one reset and checks after every step.

Steps covered: b (dimensions usable by Logistics), c (stock is held in Logistics), f (stock goes down),
g (shipping order with tracking), l (too many items). Other teams' steps need their own APIs.
"""

import os
from datetime import datetime, timedelta, timezone

import pytest

from story_data import AA, ADDRESS, CUSTOMER, M1, ORDER_F, ORDER_K, ORDER_L, PACK_OF_4_QUANTITY



def _at(minutes: int) -> str:
    """Carrier times must not be older than the shipment (created at the service's real clock), so count from now."""
    t = datetime.now(timezone.utc) + timedelta(minutes=minutes)
    return t.strftime("%Y-%m-%dT%H:%M:%S.") + f"{t.microsecond // 1000:03d}Z"


T = [_at(1), _at(2), _at(3)]


def set_story_stock(logistics) -> None:
    """Step c as staff do it: Logistics holds the stock, the catalog does not."""
    for p in (M1, AA):
        assert logistics.put(f"/stock/{p['productId']}", {"onHand": p["onHand"]}).status_code == 200


def reserve_f(logistics):
    return logistics.post("/stock/reservations", {
        "orderId": ORDER_F,
        "lines": [{"productId": "M1", "quantity": 1}, {"productId": "AA", "quantity": PACK_OF_4_QUANTITY}],
    })


def create_shipment(logistics, order_id=ORDER_F, items=None):
    body = {"orderId": order_id, "customerId": CUSTOMER, "paymentStatus": "PAID", "shippingAddress": ADDRESS, "shippingMethod": "STANDARD"}
    if items is not None:
        body["items"] = items
    return logistics.post("/shipments", body)


def advance(logistics, shipment_id, status, at):
    r = logistics.post(f"/shipments/{shipment_id}/status-updates", {"status": status, "occurredAt": at})
    assert r.status_code == 200, r.text
    return r.json()


def test_step_b_product_dimensions_are_usable_by_logistics(logistics):
    logistics.reset("empty")
    items = [{"productId": "M1", "quantity": 2, **{k: M1[k] for k in ("lengthMm", "widthMm", "heightMm", "weightG")}}]
    shipment = create_shipment(logistics, items=items)
    assert shipment.status_code == 201
    stored = logistics.get(f"/shipments/{shipment.json()['shipmentId']}").json()
    assert stored["items"] == items and stored["parcelWeightG"] == 2 * M1["weightG"]


def test_step_c_stock_is_held_in_logistics(logistics):
    logistics.reset("empty")
    assert logistics.get("/stock/M1").status_code == 404  # not known before staff create it
    set_story_stock(logistics)
    assert logistics.stock("M1") == {"productId": "M1", "onHand": 10, "reserved": 0, "available": 10}
    assert logistics.stock("AA") == {"productId": "AA", "onHand": 50, "reserved": 0, "available": 50}


def test_step_f_purchase_reserves_stock_and_shipping_reduces_it(logistics):
    logistics.reset("story")
    assert reserve_f(logistics).status_code == 201
    assert logistics.stock("M1")["available"] == 9
    assert logistics.stock("AA")["available"] == 46  # pack of 4 = 4 single units, not more
    shipment = create_shipment(logistics).json()
    advance(logistics, shipment["shipmentId"], "LABEL_CREATED", T[0])
    assert logistics.stock("M1")["onHand"] == 10  # not shipped yet: still in the warehouse
    advance(logistics, shipment["shipmentId"], "IN_TRANSIT", T[1])
    assert logistics.stock("M1") == {"productId": "M1", "onHand": 9, "reserved": 0, "available": 9}
    assert logistics.stock("AA") == {"productId": "AA", "onHand": 46, "reserved": 0, "available": 46}


def test_step_g_shipping_order_with_tracking_is_visible_to_storefront(logistics):
    logistics.reset("story")
    reserve_f(logistics)
    created = create_shipment(logistics)
    assert created.status_code == 201
    shipment = created.json()
    assert shipment["status"] == "CREATED" and shipment["trackingNumber"].startswith("TRK-")
    advance(logistics, shipment["shipmentId"], "LABEL_CREATED", T[0])
    seen = logistics.get("/shipments", orderId=ORDER_F).json()["data"]  # how Storefront finds it from the order
    assert [s["status"] for s in seen] == ["LABEL_CREATED"] and seen[0]["trackingNumber"] == shipment["trackingNumber"]
    events = logistics.get(f"/shipments/{shipment['shipmentId']}/events").json()["data"]
    assert [e["status"] for e in events] == ["LABEL_CREATED"]


def test_step_l_too_many_items_gives_a_clear_error_and_leaves_nothing_behind(logistics):
    logistics.reset("story")
    r = logistics.post("/stock/reservations", {"orderId": ORDER_L, "lines": [{"productId": "M1", "quantity": 11}]})
    assert r.status_code == 409
    error = r.json()["error"]
    assert error["code"] == "INSUFFICIENT_STOCK" and "M1" in error["message"]
    assert logistics.stock("M1") == {"productId": "M1", "onHand": 10, "reserved": 0, "available": 10}
    assert logistics.get("/shipments", orderId=ORDER_L).json()["data"] == []
    release = logistics.post(f"/stock/reservations/{ORDER_L}/release")
    assert release.status_code == 404  # no reservation exists for the failed order


def test_negative_cases_unknown_ids_missing_fields_and_no_login(logistics):
    logistics.reset("story")
    assert logistics.get("/stock/ZZ").status_code == 404
    assert logistics.get("/shipments/S-9999").status_code == 404
    assert logistics.post("/stock/reservations", {"orderId": ORDER_F}).status_code == 422
    assert logistics.post("/shipments", {"orderId": ORDER_F}).status_code == 422
    if not os.environ.get("LOGISTICS_API_TOKEN"):
        pytest.skip("step a (no session): set LOGISTICS_API_TOKEN and run against demo_api.py to test the 401 case")
    import httpx

    assert httpx.get(f"{logistics.http.base_url}/stock").status_code == 401


def test_story_in_order(logistics):
    """Level 3: Logistics' steps b, c, f, g, l from one reset, checked after every step."""
    logistics.reset("empty")
    # b: shipment with product dimensions
    items = [{"productId": "M1", "quantity": 1, **{k: M1[k] for k in ("lengthMm", "widthMm", "heightMm", "weightG")}}]
    assert create_shipment(logistics, order_id="O-0999", items=items).json()["parcelWeightG"] == M1["weightG"]
    # c: staff set the stock
    set_story_stock(logistics)
    assert logistics.stock("AA")["available"] == 50
    # f: purchase of M1 and a pack of 4 batteries
    assert reserve_f(logistics).status_code == 201
    assert (logistics.stock("M1")["available"], logistics.stock("AA")["available"]) == (9, 46)
    # g: shipping order with tracking, handed to the carrier
    shipment = create_shipment(logistics).json()
    advance(logistics, shipment["shipmentId"], "LABEL_CREATED", T[0])
    advance(logistics, shipment["shipmentId"], "IN_TRANSIT", T[1])
    assert logistics.get("/shipments", orderId=ORDER_F).json()["data"][0]["status"] == "IN_TRANSIT"
    assert (logistics.stock("M1")["onHand"], logistics.stock("AA")["onHand"]) == (9, 46)
    # k (stock side): a second M1
    assert logistics.post("/stock/reservations", {"orderId": ORDER_K, "lines": [{"productId": "M1", "quantity": 1}]}).status_code == 201
    assert logistics.stock("M1")["available"] == 8
    # l: more M1 than are in stock
    r = logistics.post("/stock/reservations", {"orderId": ORDER_L, "lines": [{"productId": "M1", "quantity": 9}]})
    assert r.status_code == 409 and r.json()["error"]["code"] == "INSUFFICIENT_STOCK"
    assert logistics.stock("M1") == {"productId": "M1", "onHand": 9, "reserved": 1, "available": 8}
    assert [s["orderId"] for s in logistics.get("/shipments").json()["data"]] == ["O-0999", ORDER_F]
