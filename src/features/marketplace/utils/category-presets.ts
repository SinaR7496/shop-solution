// Suggested variant options and product details per category slug.
// Suggestions only: the shared `Category` table has no template column, so
// nothing here is enforced on the server. A category without a preset gets
// the generic one. Client-safe.

export type OptionPreset = { name: string; suggestions: string[] };
export type CategoryPreset = {
  /** Options sellers usually vary in this category. */
  options: OptionPreset[];
  /** Product details (stored in `Product.attributes`) worth filling in. */
  details: string[];
};

const COLORS = ["Black", "White", "Grey", "Blue", "Red", "Green", "Beige"];

const PRESETS: Record<string, CategoryPreset> = {
  clothing: {
    options: [
      { name: "Size", suggestions: ["XS", "S", "M", "L", "XL", "XXL"] },
      { name: "Color", suggestions: COLORS },
    ],
    details: ["Material", "Fit", "Care instructions", "Brand"],
  },
  shoes: {
    options: [
      {
        name: "Size (EU)",
        suggestions: [
          "36",
          "37",
          "38",
          "39",
          "40",
          "41",
          "42",
          "43",
          "44",
          "45",
        ],
      },
      { name: "Color", suggestions: COLORS },
    ],
    details: ["Upper material", "Sole", "Brand"],
  },
  electronics: {
    options: [
      {
        name: "Storage",
        suggestions: ["64 GB", "128 GB", "256 GB", "512 GB", "1 TB"],
      },
      { name: "Color", suggestions: ["Black", "White", "Silver", "Blue"] },
    ],
    details: ["Brand", "Model", "Warranty", "Connectivity"],
  },
  "home-kitchen": {
    options: [
      { name: "Size", suggestions: ["Small", "Medium", "Large"] },
      { name: "Color", suggestions: COLORS },
    ],
    details: ["Material", "Capacity", "Dishwasher safe", "Brand"],
  },
  "books-stationery": {
    options: [
      { name: "Format", suggestions: ["Hardcover", "Paperback", "E-book"] },
    ],
    details: ["Author", "Publisher", "Language", "ISBN", "Pages"],
  },
  "sports-outdoors": {
    options: [
      { name: "Size", suggestions: ["S", "M", "L", "XL"] },
      { name: "Color", suggestions: COLORS },
    ],
    details: ["Material", "Sport", "Brand"],
  },
  "beauty-personal-care": {
    options: [
      { name: "Volume", suggestions: ["30 ml", "50 ml", "100 ml", "250 ml"] },
      { name: "Shade", suggestions: [] },
    ],
    details: ["Skin type", "Ingredients", "Brand"],
  },
  "toys-games": {
    options: [{ name: "Color", suggestions: COLORS }],
    details: ["Age range", "Number of players", "Brand"],
  },
};

const GENERIC: CategoryPreset = {
  options: [
    { name: "Size", suggestions: ["S", "M", "L"] },
    { name: "Color", suggestions: COLORS },
  ],
  details: ["Brand", "Material"],
};

export const presetFor = (categorySlug: string): CategoryPreset =>
  PRESETS[categorySlug] ?? GENERIC;
