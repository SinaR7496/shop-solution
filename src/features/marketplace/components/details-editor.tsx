"use client";
import { Plus, X } from "lucide-react";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";
import type { CategoryPreset } from "../utils/category-presets";
import { itemKey } from "./form-parts";

export const MAX_DETAILS = 10;

/** One product detail (`Product.attributes` entry). Suggested rows come from the category. */
export type DetailRow = {
  key: string;
  name: string;
  value: string;
  suggested: boolean;
};

const has = (rows: DetailRow[], name: string) =>
  rows.some((r) => r.name.trim().toLowerCase() === name.toLowerCase());

/** Rows for saved attributes plus the category's empty suggestions. */
export function detailsOf(
  attributes: Record<string, string>,
  preset: CategoryPreset,
): DetailRow[] {
  const rows: DetailRow[] = Object.entries(attributes).map(([name, value]) => ({
    key: itemKey(),
    name,
    value,
    suggested: preset.details.some(
      (d) => d.toLowerCase() === name.toLowerCase(),
    ),
  }));
  return withPreset(rows, preset);
}

/**
 * After a category change: keep everything the seller typed, drop the old
 * category's empty suggestions and add the new category's.
 */
export function withPreset(
  rows: DetailRow[],
  preset: CategoryPreset,
): DetailRow[] {
  const kept = rows.filter((r) => !r.suggested || r.value.trim());
  return [
    ...kept,
    ...preset.details
      .filter((name) => !has(kept, name))
      .map((name) => ({ key: itemKey(), name, value: "", suggested: true })),
  ];
}

/** Filled-in details as `Product.attributes`. */
export const attributesFrom = (rows: DetailRow[]): Record<string, string> =>
  Object.fromEntries(
    rows
      .filter((r) => r.name.trim() && r.value.trim())
      .map((r) => [r.name.trim(), r.value.trim()]),
  );

export function detailsProblem(rows: DetailRow[]): string | null {
  const filled = rows.filter(
    (r) => r.value.trim() || (!r.suggested && r.name.trim()),
  );
  const names = new Set<string>();
  for (const row of filled) {
    const name = row.name.trim();
    if (!name) return "Error: Please name each product detail you filled in.";
    if (!row.value.trim())
      return `Error: Please fill in "${name}" or remove it.`;
    if (name.length > 40)
      return `Error: The detail name "${name}" is too long.`;
    if (row.value.trim().length > 200)
      return `Error: "${name}" is longer than 200 characters.`;
    if (names.has(name.toLowerCase()))
      return `Error: The detail "${name}" is listed twice.`;
    names.add(name.toLowerCase());
  }
  if (names.size > MAX_DETAILS)
    return `Error: Use at most ${MAX_DETAILS} product details.`;
  return null;
}

export function DetailsEditor({
  rows,
  onChange,
}: {
  rows: DetailRow[];
  onChange: (rows: DetailRow[]) => void;
}) {
  const set = (key: string, patch: Partial<DetailRow>) =>
    onChange(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  return (
    <div className="space-y-3">
      <div className="grid gap-4 sm:grid-cols-2">
        {rows.map((row) =>
          row.suggested ? (
            <div key={row.key} className="space-y-1.5">
              <Label htmlFor={row.key}>{row.name}</Label>
              <Input
                id={row.key}
                value={row.value}
                maxLength={200}
                placeholder="Optional"
                onChange={(e) => set(row.key, { value: e.target.value })}
              />
            </div>
          ) : (
            <fieldset
              key={row.key}
              className="grid grid-cols-[1fr_1fr_auto] items-end gap-2"
            >
              <legend className="sr-only">Custom detail</legend>
              <div className="space-y-1.5">
                <Label htmlFor={`${row.key}-name`}>Detail</Label>
                <Input
                  id={`${row.key}-name`}
                  value={row.name}
                  maxLength={40}
                  placeholder="Origin"
                  onChange={(e) => set(row.key, { name: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor={`${row.key}-value`}>Value</Label>
                <Input
                  id={`${row.key}-value`}
                  value={row.value}
                  maxLength={200}
                  placeholder="Portugal"
                  onChange={(e) => set(row.key, { value: e.target.value })}
                />
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Remove detail ${row.name || ""}`.trim()}
                onClick={() => onChange(rows.filter((r) => r.key !== row.key))}
              >
                <X aria-hidden="true" />
              </Button>
            </fieldset>
          ),
        )}
      </div>
      {rows.length < MAX_DETAILS + 4 && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() =>
            onChange([
              ...rows,
              { key: itemKey(), name: "", value: "", suggested: false },
            ])
          }
        >
          <Plus aria-hidden="true" />
          Add a detail
        </Button>
      )}
    </div>
  );
}
