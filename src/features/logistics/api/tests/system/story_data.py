"""Shared example data of the demo story (exercise "The Finished, Tested ERP", Part 2).

All teams use the same ids and numbers so that every module's tests and the final demo match.
Stock is counted in SINGLE units: the pack of 4 batteries is quantity 4 of AA.
"""

M1 = {"productId": "M1", "name": "Wireless mouse M1", "onHand": 10, "lengthMm": 120, "widthMm": 70, "heightMm": 40, "weightG": 90}
AA = {"productId": "AA", "name": "AA battery (single)", "onHand": 50, "weightG": 23}
PACK_OF_4_QUANTITY = 4  # the pack of 4 AA batteries uses 4 single units of AA

ORDER_F = "O-1001"  # step f: M1 plus a pack of 4 batteries
ORDER_K = "O-1002"  # step k: second M1 with the promotion
ORDER_L = "O-1003"  # step l: more M1 than in stock, must fail

CUSTOMER = "C-501"
ADDRESS = {
    "recipientName": "Erika Mustermann",
    "street": "Hauptstrasse 1",
    "postalCode": "94469",
    "city": "Deggendorf",
    "country": "DE",
}
