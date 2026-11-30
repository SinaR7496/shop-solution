const formatters = new Map<string, Intl.NumberFormat>();

/** 5391 -> "€53.91". Amounts are int cents; never computed with floats here. */
export function formatMinor(amountMinor: number, currency = "EUR"): string {
  let formatter = formatters.get(currency);
  if (!formatter) {
    formatter = new Intl.NumberFormat("en-GB", {
      style: "currency",
      currency,
    });
    formatters.set(currency, formatter);
  }
  return formatter.format(amountMinor / 100);
}
