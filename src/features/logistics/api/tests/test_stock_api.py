"""Level 1 API tests of contract 1.4.0: stock, reset and parcel items. Responses are checked against openapi.yaml."""

import pytest
from fastapi.testclient import TestClient
from jsonschema import Draft202012Validator

import erp_logistics_api as api
from tests.test_api import ORDER, at, conforms


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setenv("LOGISTICS_ALLOW_RESET", "1")
    monkeypatch.setattr(api, "now", lambda: "2026-11-01T00:00:00.000Z")
    c = TestClient(api.app)
    assert c.post("/reset", json={"dataset": "story"}).status_code == 200
    return c


def reserve(client, order_id="O-1001", lines=None):
    return client.post("/stock/reservations", json={"orderId": order_id, "lines": lines or [{"productId": "M1", "quantity": 1}]})


def error_code(r) -> str:
    conforms(r.json(), "Error")
    return r.json()["error"]["code"]


def test_story_dataset_loads_the_agreed_stock(client):
    r = client.get("/stock")
    assert r.status_code == 200
    conforms(r.json(), "StockLevelList")
    assert r.json()["data"] == [
        {"productId": "AA", "onHand": 50, "reserved": 0, "available": 50},
        {"productId": "M1", "onHand": 10, "reserved": 0, "available": 10},
    ]


def test_reset_is_refused_unless_enabled(client, monkeypatch):
    monkeypatch.delenv("LOGISTICS_ALLOW_RESET")
    r = client.post("/reset")
    assert (r.status_code, error_code(r)) == (403, "RESET_DISABLED")


def test_reset_empty_removes_stock_shipments_and_reservations(client):
    reserve(client)
    client.post("/shipments", json=ORDER)
    assert client.post("/reset").json() == {"dataset": "empty"}
    assert client.get("/stock").json() == {"data": []}
    assert client.get("/shipments").json()["data"] == []


def test_reset_rejects_an_unknown_dataset(client):
    r = client.post("/reset", json={"dataset": "everything"})
    assert (r.status_code, error_code(r)) == (422, "VALIDATION_ERROR")


def test_pack_of_four_batteries_and_a_mouse_are_reserved_in_one_call(client):
    r = reserve(client, lines=[{"productId": "M1", "quantity": 1}, {"productId": "AA", "quantity": 4}])
    assert r.status_code == 201
    conforms(r.json(), "Reservation")
    assert client.get("/stock/AA").json() == {"productId": "AA", "onHand": 50, "reserved": 4, "available": 46}
    conforms(client.get("/stock/M1").json(), "StockLevel")


def test_step_l_too_many_items_gives_409_and_changes_nothing(client):
    r = reserve(client, lines=[{"productId": "AA", "quantity": 1}, {"productId": "M1", "quantity": 11}])
    assert (r.status_code, error_code(r)) == (409, "INSUFFICIENT_STOCK")
    assert "M1" in r.json()["error"]["message"]
    assert client.get("/stock/M1").json()["reserved"] == 0
    assert client.get("/stock/AA").json()["reserved"] == 0  # the line that would have fitted is not kept either
    assert reserve(client).status_code == 201  # no stale reservation blocks the next attempt for the same order


def test_unknown_product_in_a_reservation_is_404(client):
    r = reserve(client, lines=[{"productId": "ZZ", "quantity": 1}])
    assert (r.status_code, error_code(r)) == (404, "PRODUCT_NOT_FOUND")


def test_unknown_product_stock_read_is_404_and_bad_id_is_422(client):
    assert error_code(client.get("/stock/ZZ")) == "PRODUCT_NOT_FOUND"
    r = client.get("/stock/bad id!")
    assert (r.status_code, error_code(r)) == (422, "VALIDATION_ERROR")


@pytest.mark.parametrize(
    "body",
    [{}, {"orderId": "O-1"}, {"orderId": "O-1", "lines": []}, {"orderId": "O-1", "lines": [{"productId": "M1", "quantity": 0}]},
     {"orderId": "X-1", "lines": [{"productId": "M1", "quantity": 1}]}, {"orderId": "O-1", "lines": [{"productId": "M1"}]}],
)
def test_invalid_reservation_bodies_are_422(client, body):
    r = client.post("/stock/reservations", json=body)
    assert (r.status_code, error_code(r)) == (422, "VALIDATION_ERROR")


def test_same_order_cannot_reserve_twice(client):
    reserve(client)
    r = reserve(client)
    assert (r.status_code, error_code(r)) == (409, "RESERVATION_ALREADY_EXISTS")


def test_release_gives_stock_back_and_can_be_repeated(client):
    reserve(client, lines=[{"productId": "M1", "quantity": 4}])
    r = client.post("/stock/reservations/O-1001/release")
    assert r.status_code == 200 and r.json()["status"] == "RELEASED"
    conforms(r.json(), "Reservation")
    assert client.get("/stock/M1").json()["available"] == 10
    assert client.post("/stock/reservations/O-1001/release").status_code == 200


def test_release_of_unknown_order_is_404(client):
    r = client.post("/stock/reservations/O-9/release")
    assert (r.status_code, error_code(r)) == (404, "RESERVATION_NOT_FOUND")


def test_set_stock_creates_updates_and_refuses_below_reserved(client):
    r = client.put("/stock/MP1", json={"onHand": 7})
    assert r.status_code == 200 and r.json()["onHand"] == 7
    reserve(client, lines=[{"productId": "M1", "quantity": 4}])
    r = client.put("/stock/M1", json={"onHand": 3})
    assert (r.status_code, error_code(r)) == (409, "STOCK_BELOW_RESERVED")
    assert client.put("/stock/M1", json={"onHand": -1}).status_code == 422
    assert client.put("/stock/M1", json={}).status_code == 422


def test_list_stock_takes_no_query_parameters(client):
    r = client.get("/stock?x=1")
    assert (r.status_code, error_code(r)) == (422, "VALIDATION_ERROR")


def test_stock_goes_down_when_the_shipment_is_handed_to_the_carrier(client):
    reserve(client, lines=[{"productId": "M1", "quantity": 2}])
    shipment = client.post("/shipments", json=ORDER).json()
    sid = shipment["shipmentId"]
    client.post(f"/shipments/{sid}/status-updates", json={"status": "LABEL_CREATED", "occurredAt": at(9)})
    assert client.get("/stock/M1").json() == {"productId": "M1", "onHand": 10, "reserved": 2, "available": 8}
    client.post(f"/shipments/{sid}/status-updates", json={"status": "IN_TRANSIT", "occurredAt": at(10)})
    assert client.get("/stock/M1").json() == {"productId": "M1", "onHand": 8, "reserved": 0, "available": 8}
    client.post(f"/shipments/{sid}/status-updates", json={"status": "IN_TRANSIT", "occurredAt": at(10)})  # re-delivered webhook
    assert client.get("/stock/M1").json()["onHand"] == 8
    r = client.post("/stock/reservations/O-1001/release")
    assert (r.status_code, error_code(r)) == (409, "RESERVATION_NOT_RELEASABLE")


def test_cancelled_shipment_gives_the_reserved_stock_back(client):
    reserve(client, lines=[{"productId": "M1", "quantity": 2}])
    sid = client.post("/shipments", json=ORDER).json()["shipmentId"]
    client.post(f"/shipments/{sid}/status-updates", json={"status": "CANCELLED", "occurredAt": at(9)})
    assert client.get("/stock/M1").json() == {"productId": "M1", "onHand": 10, "reserved": 0, "available": 10}


def test_shipment_without_a_reservation_still_works_and_touches_no_stock(client):
    sid = client.post("/shipments", json=ORDER).json()["shipmentId"]
    for hour, status in [(9, "LABEL_CREATED"), (10, "IN_TRANSIT")]:
        assert client.post(f"/shipments/{sid}/status-updates", json={"status": status, "occurredAt": at(hour)}).status_code == 200
    assert client.get("/stock/M1").json()["onHand"] == 10


def test_step_b_items_with_dimensions_are_stored_and_the_parcel_weight_is_summed(client):
    items = [
        {"productId": "M1", "quantity": 2, "lengthMm": 120, "widthMm": 70, "heightMm": 40, "weightG": 90},
        {"productId": "AA", "quantity": 4, "weightG": 23},
    ]
    r = client.post("/shipments", json={**ORDER, "items": items})
    assert r.status_code == 201
    conforms(r.json(), "Shipment")
    assert r.json()["items"] == items and r.json()["parcelWeightG"] == 2 * 90 + 4 * 23
    again = client.get(f"/shipments/{r.json()['shipmentId']}").json()
    assert again["parcelWeightG"] == 272


def test_shipment_without_items_has_neither_items_nor_weight(client):
    body = client.post("/shipments", json=ORDER).json()
    assert "items" not in body and "parcelWeightG" not in body


@pytest.mark.parametrize("bad", [[], [{"productId": "M1"}], [{"productId": "M1", "quantity": 1, "weightG": 0}],
                                 [{"productId": "M1", "quantity": 1, "colour": "red"}]])
def test_invalid_items_are_422(client, bad):
    assert client.post("/shipments", json={**ORDER, "items": bad}).status_code == 422


def test_every_new_operation_is_in_the_contract_with_a_4xx_case():
    wanted = {"listStock", "getStock", "setStock", "reserveStock", "releaseReservation", "resetLogistics"}
    ops = {op["operationId"]: op for path in api.SPEC["paths"].values() for op in path.values()}
    assert wanted <= ops.keys()
    for name in wanted:
        assert any(code.startswith("4") for code in ops[name]["responses"]), name
    codes = set(api.SPEC["components"]["schemas"]["Error"]["properties"]["error"]["properties"]["code"]["enum"])
    assert {"INSUFFICIENT_STOCK", "PRODUCT_NOT_FOUND", "RESET_DISABLED"} <= codes
    Draft202012Validator.check_schema({"components": api.SPEC["components"]})
