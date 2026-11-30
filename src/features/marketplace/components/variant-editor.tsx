"use client";
import { useId, useState } from "react";
import { Plus, X } from "lucide-react";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";
import type { Offer } from "../types/marketplace";
import type { CategoryPreset } from "../utils/category-presets";
import { priceText } from "../utils/money";
import {
  MAX_COMBINATIONS,
  MAX_OPTIONS,
  combinationCount,
  combinations,
  comboKey,
  labelOf,
  parseValues,
  type OptionDef,
} from "../utils/variant-options";
import { ImagePicker, itemKey, type ImageItem } from "./form-parts";

export type OptionRow = { key: string; name: string; values: string };
export type VariantRow = {
  offerItemId?: string;
  included: boolean;
  price: string;
  stock: string;
  images: ImageItem[];
};
/** Options as typed, and the price/stock/images of each combination by key. */
export type VariantState = {
  options: OptionRow[];
  rows: Record<string, VariantRow>;
};

export const emptyRow = (): VariantRow => ({
  included: true,
  price: "",
  stock: "",
  images: [],
});

export const parsedOptions = (state: VariantState): OptionDef[] =>
  state.options.map((o) => ({
    name: o.name.trim(),
    values: parseValues(o.values),
  }));

/** One entry per combination, in display order, with its saved row data. */
export function variantsOf(state: VariantState) {
  const options = parsedOptions(state).filter((o) => o.name && o.values.length);
  const names = options.map((o) => o.name);
  return combinations(options).map((combo) => {
    const key = comboKey(combo, names);
    return {
      key,
      options: combo,
      label: labelOf(combo, names),
      row: state.rows[key] ?? emptyRow(),
    };
  });
}

/** The editor state of an existing offer's variations. */
export function variantStateOf(
  offer: Offer | undefined,
  imagesOf: (images: Offer["images"]) => ImageItem[],
): VariantState {
  if (!offer?.hasVariations) return { options: [], rows: {} };
  // Variations saved before options existed only have a label.
  const legacy = offer.variationOptions.length === 0;
  const defs = legacy
    ? [{ name: "Variant", values: offer.items.map((item) => item.label) }]
    : offer.variationOptions;
  const names = defs.map((d) => d.name);
  const rows: Record<string, VariantRow> = {};
  for (const item of offer.items) {
    const combo = legacy ? { Variant: item.label } : item.options;
    rows[comboKey(combo, names)] = {
      offerItemId: item.offerItemId,
      included: true,
      price: priceText(item.priceMinor),
      stock: String(item.stock),
      images: item.inheritsImages ? [] : imagesOf(item.images),
    };
  }
  return {
    options: defs.map((d) => ({
      key: itemKey(),
      name: d.name,
      values: d.values.join(", "),
    })),
    rows,
  };
}

/** Problems that block saving, or null. */
export function variantProblem(state: VariantState): string | null {
  const options = parsedOptions(state);
  if (options.length === 0)
    return "Error: Add an option such as Size or Color, or turn variations off.";
  const names = new Set<string>();
  for (const [index, option] of options.entries()) {
    const where = `option ${index + 1}`;
    if (!option.name) return `Error: Please name ${where} (for example Size).`;
    if (option.name.length > 30)
      return `Error: The name of ${where} is longer than 30 characters.`;
    if (names.has(option.name.toLowerCase()))
      return `Error: The option "${option.name}" is listed twice.`;
    names.add(option.name.toLowerCase());
    if (option.values.length === 0)
      return `Error: Please add values for ${option.name}, separated by commas.`;
    if (option.values.some((v) => v.length > 40))
      return `Error: A value of ${option.name} is longer than 40 characters.`;
  }
  if (combinationCount(options) > MAX_COMBINATIONS)
    return `Error: These options make ${combinationCount(options)} variants; the limit is ${MAX_COMBINATIONS}.`;
  const variants = variantsOf(state).filter((v) => v.row.included);
  if (variants.length === 0)
    return "Error: Select at least one variant to sell.";
  return null;
}

function ValueChips({
  suggestions,
  values,
  onAdd,
  optionName,
}: {
  suggestions: string[];
  values: string;
  onAdd: (value: string) => void;
  optionName: string;
}) {
  const used = new Set(parseValues(values).map((v) => v.toLowerCase()));
  const open = suggestions.filter((s) => !used.has(s.toLowerCase()));
  if (open.length === 0) return null;
  return (
    <div
      className="flex flex-wrap gap-1.5"
      aria-label={`Suggested ${optionName} values`}
    >
      {open.map((value) => (
        <Button
          key={value}
          type="button"
          size="sm"
          variant="outline"
          className="h-7 rounded-full px-2.5"
          onClick={() => onAdd(value)}
          aria-label={`Add ${optionName} ${value}`}
        >
          <Plus aria-hidden="true" />
          {value}
        </Button>
      ))}
    </div>
  );
}

/**
 * Options (up to 3, e.g. Size and Color) and the variants they make. Each
 * combination gets its own price, stock and optional images, and can be
 * left out when the seller does not sell it.
 */
export function VariantEditor({
  state,
  onChange,
  preset,
}: {
  state: VariantState;
  onChange: (state: VariantState) => void;
  preset: CategoryPreset;
}) {
  const id = useId();
  const [bulkPrice, setBulkPrice] = useState("");
  const [bulkStock, setBulkStock] = useState("");

  const setOption = (key: string, patch: Partial<OptionRow>) =>
    onChange({
      ...state,
      options: state.options.map((o) =>
        o.key === key ? { ...o, ...patch } : o,
      ),
    });
  const addOption = (name = "") =>
    onChange({
      ...state,
      options: [...state.options, { key: itemKey(), name, values: "" }],
    });
  const removeOption = (key: string) =>
    onChange({ ...state, options: state.options.filter((o) => o.key !== key) });
  const setRow = (key: string, patch: Partial<VariantRow>) =>
    onChange({
      ...state,
      rows: {
        ...state.rows,
        [key]: { ...(state.rows[key] ?? emptyRow()), ...patch },
      },
    });

  const usedNames = new Set(
    state.options.map((o) => o.name.trim().toLowerCase()),
  );
  const unusedPresets = preset.options.filter(
    (p) => !usedNames.has(p.name.toLowerCase()),
  );
  const suggestionsFor = (name: string) =>
    preset.options.find(
      (p) => p.name.toLowerCase() === name.trim().toLowerCase(),
    )?.suggestions ?? [];

  const count = combinationCount(parsedOptions(state));
  const variants = count <= MAX_COMBINATIONS ? variantsOf(state) : [];
  const selected = variants.filter((v) => v.row.included).length;

  function applyToAll() {
    const rows = { ...state.rows };
    for (const variant of variants) {
      if (!variant.row.included) continue;
      rows[variant.key] = {
        ...variant.row,
        ...(bulkPrice.trim() ? { price: bulkPrice.trim() } : {}),
        ...(bulkStock.trim() ? { stock: bulkStock.trim() } : {}),
      };
    }
    onChange({ ...state, rows });
  }

  return (
    <div className="space-y-5">
      <section aria-labelledby={`${id}-options`} className="space-y-3">
        <div>
          <h3 id={`${id}-options`} className="text-sm font-medium">
            Options
          </h3>
          <p className="text-xs text-muted-foreground">
            What customers choose between, such as Size or Color. Up to{" "}
            {MAX_OPTIONS} options.
          </p>
        </div>
        <datalist id={`${id}-names`}>
          {preset.options.map((p) => (
            <option key={p.name} value={p.name} />
          ))}
        </datalist>
        {state.options.map((option, index) => (
          <fieldset
            key={option.key}
            className="space-y-2 rounded-md border border-border bg-card p-3"
          >
            <legend className="sr-only">Option {index + 1}</legend>
            <div className="grid gap-3 sm:grid-cols-[12rem_1fr_auto] sm:items-end">
              <div className="space-y-1.5">
                <Label htmlFor={`${option.key}-name`}>Option name</Label>
                <Input
                  id={`${option.key}-name`}
                  list={`${id}-names`}
                  value={option.name}
                  maxLength={30}
                  placeholder="Size"
                  onChange={(e) =>
                    setOption(option.key, { name: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor={`${option.key}-values`}>Values</Label>
                <Input
                  id={`${option.key}-values`}
                  value={option.values}
                  placeholder="S, M, L"
                  aria-describedby={`${option.key}-hint`}
                  onChange={(e) =>
                    setOption(option.key, { values: e.target.value })
                  }
                />
              </div>
              <Button
                type="button"
                variant="ghost"
                onClick={() => removeOption(option.key)}
                aria-label={`Remove option ${option.name || index + 1}`}
              >
                <X aria-hidden="true" />
                Remove
              </Button>
            </div>
            <p
              id={`${option.key}-hint`}
              className="text-xs text-muted-foreground"
            >
              Separate values with commas.
            </p>
            <ValueChips
              optionName={option.name || `option ${index + 1}`}
              suggestions={suggestionsFor(option.name)}
              values={option.values}
              onAdd={(value) =>
                setOption(option.key, {
                  values: [...parseValues(option.values), value].join(", "),
                })
              }
            />
          </fieldset>
        ))}
        {state.options.length < MAX_OPTIONS && (
          <div className="flex flex-wrap gap-2">
            {unusedPresets.map((p) => (
              <Button
                key={p.name}
                type="button"
                variant="outline"
                size="sm"
                onClick={() => addOption(p.name)}
              >
                <Plus aria-hidden="true" />
                Add {p.name}
              </Button>
            ))}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => addOption()}
            >
              <Plus aria-hidden="true" />
              Custom option
            </Button>
          </div>
        )}
      </section>

      <section aria-labelledby={`${id}-variants`} className="space-y-3">
        <div>
          <h3 id={`${id}-variants`} className="text-sm font-medium">
            Variants{" "}
            {count > 0 && (
              <span className="font-normal text-muted-foreground">
                ({selected} of {count} selected)
              </span>
            )}
          </h3>
          <p className="text-xs text-muted-foreground">
            Every combination of the options. Untick the ones you don&apos;t
            sell. The product shows the cheapest price; stock is the total.
          </p>
        </div>
        {count === 0 ? (
          <p className="text-sm text-muted-foreground">
            Add an option with at least one value to see its variants.
          </p>
        ) : count > MAX_COMBINATIONS ? (
          <p role="alert" className="text-sm font-medium text-destructive">
            These options make {count} variants. The limit is {MAX_COMBINATIONS}
            ; remove some values.
          </p>
        ) : (
          <>
            <div className="flex flex-wrap items-end gap-3 rounded-md bg-muted p-3">
              <div className="space-y-1.5">
                <Label htmlFor={`${id}-bulk-price`}>Price for all (€)</Label>
                <Input
                  id={`${id}-bulk-price`}
                  inputMode="decimal"
                  className="w-32 bg-card"
                  placeholder="24.90"
                  value={bulkPrice}
                  onChange={(e) => setBulkPrice(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor={`${id}-bulk-stock`}>Stock for all</Label>
                <Input
                  id={`${id}-bulk-stock`}
                  inputMode="numeric"
                  className="w-28 bg-card"
                  placeholder="10"
                  value={bulkStock}
                  onChange={(e) => setBulkStock(e.target.value)}
                />
              </div>
              <Button
                type="button"
                variant="outline"
                className="bg-card"
                onClick={applyToAll}
                disabled={!bulkPrice.trim() && !bulkStock.trim()}
              >
                Apply to selected variants
              </Button>
            </div>
            <ul className="divide-y divide-border rounded-md border border-border bg-card">
              <li
                aria-hidden="true"
                className="hidden grid-cols-[1fr_8rem_7rem] gap-3 px-3 py-2 text-xs text-muted-foreground sm:grid"
              >
                <span>Variant</span>
                <span>Price incl. VAT (€)</span>
                <span>Stock</span>
              </li>
              {variants.map(({ key, label, row }) => (
                <li key={key} className="space-y-2 px-3 py-3">
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-[1fr_8rem_7rem] sm:items-center">
                    <label className="col-span-2 flex min-h-9 items-center gap-2 text-sm font-medium sm:col-span-1">
                      <input
                        type="checkbox"
                        className="size-4 accent-primary"
                        checked={row.included}
                        onChange={(e) =>
                          setRow(key, { included: e.target.checked })
                        }
                      />
                      <span
                        className={
                          row.included
                            ? ""
                            : "text-muted-foreground line-through"
                        }
                      >
                        {label}
                      </span>
                    </label>
                    <Input
                      aria-label={`Price of ${label} in euros`}
                      inputMode="decimal"
                      placeholder="Price"
                      disabled={!row.included}
                      className="tabular-nums"
                      value={row.price}
                      onChange={(e) => setRow(key, { price: e.target.value })}
                    />
                    <Input
                      aria-label={`Stock of ${label}`}
                      inputMode="numeric"
                      placeholder="Stock"
                      disabled={!row.included}
                      className="tabular-nums"
                      value={row.stock}
                      onChange={(e) => setRow(key, { stock: e.target.value })}
                    />
                  </div>
                  {row.included && (
                    <details className="text-sm">
                      <summary className="cursor-pointer text-link">
                        Images for {label}
                        {row.images.length > 0
                          ? ` (${row.images.length})`
                          : " (optional)"}
                      </summary>
                      <div className="pt-2">
                        <ImagePicker
                          label={`Images of ${label}`}
                          hint="Without images this variant shows the product images."
                          images={row.images}
                          onChange={(images) => setRow(key, { images })}
                        />
                      </div>
                    </details>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}
