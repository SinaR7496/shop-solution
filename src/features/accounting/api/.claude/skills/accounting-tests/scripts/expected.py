"""Print expected cent values for accounting tests (ROUND_HALF_UP, never float).

Usage:
    python expected.py percent <amount_minor> <percent>
        e.g. percent 50 19   -> 10   (50 * 19 % = 9.5 -> 10)
    python expected.py share <amount_minor> <part> <whole>
        e.g. share 1001 1 2  -> 501  (1001 * 1/2 = 500.5 -> 501)
"""
import sys
from decimal import ROUND_HALF_UP, Decimal


def half_up(value: Decimal) -> int:
    return int(value.quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def main(argv: list) -> int:
    if len(argv) == 3 and argv[0] == "percent":
        amount, percent = int(argv[1]), int(argv[2])
        print(half_up(Decimal(amount) * percent / 100))
        return 0
    if len(argv) == 4 and argv[0] == "share":
        amount, part, whole = int(argv[1]), int(argv[2]), int(argv[3])
        if whole <= 0 or not 0 <= part <= whole:
            raise ValueError("need 0 <= part <= whole and whole > 0")
        print(half_up(Decimal(amount) * part / whole))
        return 0
    print(__doc__)
    return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
