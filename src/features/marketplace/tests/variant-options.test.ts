import { describe, expect, it } from "vitest";
import {
  combinationCount,
  combinations,
  comboKey,
  labelOf,
  optionsOf,
  parseValues,
} from "../utils/variant-options";
import { presetFor } from "../utils/category-presets";
import {
  attributesFrom,
  detailsOf,
  detailsProblem,
  withPreset,
} from "../components/details-editor";

describe("variant options", () => {
  it("parses comma-separated values without blanks or repeats", () => {
    expect(parseValues(" S, M,, m ,L ")).toEqual(["S", "M", "L"]);
  });
  it("builds every combination, first option varying slowest", () => {
    const options = [
      { name: "Size", values: ["S", "M"] },
      { name: "Color", values: ["Blue", "Red"] },
    ];
    const names = ["Size", "Color"];
    const combos = combinations(options);
    expect(combos.map((c) => labelOf(c, names))).toEqual([
      "S / Blue",
      "S / Red",
      "M / Blue",
      "M / Red",
    ]);
    expect(combinationCount(options)).toBe(4);
    expect(comboKey({ Color: "Red", Size: "M" }, names)).toBe(
      comboKey(combos[3], names),
    );
    expect(combinations([{ name: "Size", values: [] }])).toEqual([]);
  });
  it("recovers option order from labels, since jsonb reorders keys", () => {
    expect(
      optionsOf([
        { label: "S / Blue", options: { Color: "Blue", Size: "S" } },
        { label: "M / Blue", options: { Color: "Blue", Size: "M" } },
      ]),
    ).toEqual([
      { name: "Size", values: ["S", "M"] },
      { name: "Color", values: ["Blue"] },
    ]);
    expect(optionsOf([{ label: "Standard", options: {} }])).toEqual([]);
  });
});

describe("category presets and product details", () => {
  it("suggests clothing options and details, and a generic preset otherwise", () => {
    expect(presetFor("clothing").options.map((o) => o.name)).toEqual([
      "Size",
      "Color",
    ]);
    expect(presetFor("clothing").details).toContain("Material");
    expect(presetFor("unknown-category").options.length).toBeGreaterThan(0);
  });
  it("keeps typed details and swaps empty suggestions on a category change", () => {
    const rows = detailsOf({ Material: "Cotton" }, presetFor("clothing"));
    expect(rows.map((r) => r.name)).toEqual([
      "Material",
      "Fit",
      "Care instructions",
      "Brand",
    ]);
    const switched = withPreset(rows, presetFor("electronics"));
    expect(switched.map((r) => r.name)).toEqual([
      "Material",
      "Brand",
      "Model",
      "Warranty",
      "Connectivity",
    ]);
    expect(attributesFrom(switched)).toEqual({ Material: "Cotton" });
  });
  it("flags unnamed, empty custom and duplicate details", () => {
    const row = (name: string, value: string, suggested = false) => ({
      key: name + value,
      name,
      value,
      suggested,
    });
    expect(detailsProblem([row("Brand", "", true)])).toBeNull();
    expect(detailsProblem([row("", "x")])).toMatch(/name each/);
    expect(detailsProblem([row("Origin", "")])).toMatch(/fill in/);
    expect(detailsProblem([row("Brand", "a"), row("brand", "b")])).toMatch(
      /twice/,
    );
  });
});
