// Variant options (for example Size × Color) and the combinations they make.
// Pure and client-safe; the product form and the server mappers both use it.
// A variant's options are stored in `ProductVariant.attributes`.

export const MAX_OPTIONS = 3;
export const MAX_COMBINATIONS = 100;

export type OptionDef = { name: string; values: string[] };
export type Options = Record<string, string>;

/** "S, M,  L, m" → ["S", "M", "L"] (trimmed, empty and repeated values dropped). */
export function parseValues(text: string): string[] {
  const seen = new Set<string>();
  const values: string[] = [];
  for (const part of text.split(",")) {
    const value = part.trim();
    if (value && !seen.has(value.toLowerCase())) {
      seen.add(value.toLowerCase());
      values.push(value);
    }
  }
  return values;
}

/** Every combination of the options' values, first option varying slowest. */
export function combinations(options: readonly OptionDef[]): Options[] {
  const used = options.filter((o) => o.name && o.values.length > 0);
  if (used.length === 0) return [];
  return used.reduce<Options[]>(
    (combos, option) =>
      combos.flatMap((combo) =>
        option.values.map((value) => ({ ...combo, [option.name]: value })),
      ),
    [{}],
  );
}

/** How many combinations the options make, without building them. */
export const combinationCount = (options: readonly OptionDef[]) => {
  const used = options.filter((o) => o.name && o.values.length > 0);
  return used.length ? used.reduce((n, o) => n * o.values.length, 1) : 0;
};

/** Stable key of one combination, by its values in option order. */
export const comboKey = (combo: Options, names: readonly string[]) =>
  JSON.stringify(names.map((name) => combo[name] ?? ""));

/** "M / Blue" for { Size: "M", Color: "Blue" } and names [Size, Color]. */
export const labelOf = (combo: Options, names: readonly string[]) =>
  names
    .map((name) => combo[name])
    .filter(Boolean)
    .join(" / ");

/**
 * The option names in display order. The database does not keep the key
 * order of a JSON object, so the order is read from the first label
 * (labels are built in option order); names not in it go last.
 */
export function orderedNames(
  items: readonly { label: string; options: Options }[],
): string[] {
  const first = items.find((item) => Object.keys(item.options).length > 0);
  if (!first) return [];
  const position = (name: string) => {
    const index = first.label.indexOf(first.options[name]);
    return index < 0 ? Number.MAX_SAFE_INTEGER : index;
  };
  return Object.keys(first.options).sort((a, b) => position(a) - position(b));
}

/** The options and values the items use, in display order. */
export function optionsOf(
  items: readonly { label: string; options: Options }[],
): OptionDef[] {
  return orderedNames(items).map((name) => ({
    name,
    values: [
      ...new Set(
        items.map((item) => item.options[name]).filter((v): v is string => !!v),
      ),
    ],
  }));
}
