/**
 * EU and European countries list and browser language country inference.
 */

export const EU_COUNTRIES = [
  "Austria",
  "Belgium",
  "Bulgaria",
  "Croatia",
  "Cyprus",
  "Czech Republic",
  "Denmark",
  "Estonia",
  "Finland",
  "France",
  "Germany",
  "Greece",
  "Hungary",
  "Ireland",
  "Italy",
  "Latvia",
  "Lithuania",
  "Luxembourg",
  "Malta",
  "Netherlands",
  "Poland",
  "Portugal",
  "Romania",
  "Slovakia",
  "Slovenia",
  "Spain",
  "Sweden",
] as const;

/**
 * All selectable countries in checkout (EU member states + Switzerland).
 * Sorted alphabetically for ease of navigation.
 */
export const COUNTRIES = [
  "Austria",
  "Belgium",
  "Bulgaria",
  "Croatia",
  "Cyprus",
  "Czech Republic",
  "Denmark",
  "Estonia",
  "Finland",
  "France",
  "Germany",
  "Greece",
  "Hungary",
  "Ireland",
  "Italy",
  "Latvia",
  "Lithuania",
  "Luxembourg",
  "Malta",
  "Netherlands",
  "Poland",
  "Portugal",
  "Romania",
  "Slovakia",
  "Slovenia",
  "Spain",
  "Sweden",
  "Switzerland",
] as const;

export type Country = (typeof COUNTRIES)[number];

export const DEFAULT_COUNTRY = "Germany";

/**
 * Maps ISO 3166-1 alpha-2 region / country codes to supported country names.
 */
export const REGION_TO_COUNTRY: Record<string, string> = {
  AT: "Austria",
  BE: "Belgium",
  BG: "Bulgaria",
  HR: "Croatia",
  CY: "Cyprus",
  CZ: "Czech Republic",
  DK: "Denmark",
  EE: "Estonia",
  FI: "Finland",
  FR: "France",
  DE: "Germany",
  GR: "Greece",
  EL: "Greece", // Alternative ISO code often used in EU for Greece
  HU: "Hungary",
  IE: "Ireland",
  IT: "Italy",
  LV: "Latvia",
  LT: "Lithuania",
  LU: "Luxembourg",
  MT: "Malta",
  NL: "Netherlands",
  PL: "Poland",
  PT: "Portugal",
  RO: "Romania",
  SK: "Slovakia",
  SI: "Slovenia",
  ES: "Spain",
  SE: "Sweden",
  CH: "Switzerland",
};

/**
 * Maps primary language subtag (ISO 639-1) to an EU country when region is absent or non-EU.
 */
export const LANGUAGE_TO_COUNTRY: Record<string, string> = {
  de: "Germany",
  fr: "France",
  it: "Italy",
  es: "Spain",
  nl: "Netherlands",
  pl: "Poland",
  pt: "Portugal",
  sv: "Sweden",
  da: "Denmark",
  fi: "Finland",
  el: "Greece",
  hu: "Hungary",
  cs: "Czech Republic",
  sk: "Slovakia",
  ro: "Romania",
  bg: "Bulgaria",
  hr: "Croatia",
  sl: "Slovenia",
  et: "Estonia",
  lv: "Latvia",
  lt: "Lithuania",
  ga: "Ireland",
  mt: "Malta",
  lb: "Luxembourg",
};

function parseLocaleTag(tag: string): { language: string; region?: string } {
  try {
    const locale = new Intl.Locale(tag);
    return {
      language: locale.language?.toLowerCase() ?? "",
      region: locale.region?.toUpperCase(),
    };
  } catch {
    const parts = tag.split(/[-_]/);
    const language = parts[0]?.toLowerCase() ?? "";
    const region =
      parts.length > 1 ? parts[parts.length - 1]?.toUpperCase() : undefined;
    return { language, region };
  }
}

/**
 * Infers an EU country from browser language preferences (`navigator.languages` / `navigator.language`).
 * Defaults to Germany if no EU country can be inferred or when running in SSR.
 */
export function inferCountryFromBrowser(
  customLocales?: readonly string[],
): string {
  let locales: string[] = [];

  if (customLocales && customLocales.length > 0) {
    locales = [...customLocales];
  } else if (typeof navigator !== "undefined") {
    if (Array.isArray(navigator.languages) && navigator.languages.length > 0) {
      locales.push(...navigator.languages);
    }
    if (navigator.language && !locales.includes(navigator.language)) {
      locales.push(navigator.language);
    }
  }

  if (locales.length === 0) {
    return DEFAULT_COUNTRY;
  }

  // Pass 1: Look for an explicit region subtag match (e.g. 'de-AT' -> Austria, 'fr-BE' -> Belgium)
  for (const tag of locales) {
    if (!tag || typeof tag !== "string") continue;
    const { region } = parseLocaleTag(tag);
    if (region && REGION_TO_COUNTRY[region]) {
      return REGION_TO_COUNTRY[region];
    }
  }

  // Pass 2: Look for primary language match (e.g. 'fr' -> France, 'pl' -> Poland)
  for (const tag of locales) {
    if (!tag || typeof tag !== "string") continue;
    const { language } = parseLocaleTag(tag);
    if (language && LANGUAGE_TO_COUNTRY[language]) {
      return LANGUAGE_TO_COUNTRY[language];
    }
  }

  // Default fallback
  return DEFAULT_COUNTRY;
}

/**
 * Maps country name to standard ISO 3166-1 alpha-2 code required by Logistics & Accounting.
 */
export const COUNTRY_TO_ISO: Record<string, string> = {
  Austria: "AT",
  Belgium: "BE",
  Bulgaria: "BG",
  Croatia: "HR",
  Cyprus: "CY",
  "Czech Republic": "CZ",
  Denmark: "DK",
  Estonia: "EE",
  Finland: "FI",
  France: "FR",
  Germany: "DE",
  Greece: "GR",
  Hungary: "HU",
  Ireland: "IE",
  Italy: "IT",
  Latvia: "LV",
  Lithuania: "LT",
  Luxembourg: "LU",
  Malta: "MT",
  Netherlands: "NL",
  Poland: "PL",
  Portugal: "PT",
  Romania: "RO",
  Slovakia: "SK",
  Slovenia: "SI",
  Spain: "ES",
  Sweden: "SE",
  Switzerland: "CH",
};

/**
 * Returns a 2-letter uppercase ISO 3166-1 code for a given country name or existing code.
 */
export function getCountryIsoCode(country?: string): string {
  if (!country) return "DE";
  const clean = country.trim();
  if (/^[A-Za-z]{2}$/.test(clean)) {
    return clean.toUpperCase();
  }
  return COUNTRY_TO_ISO[clean] || "DE";
}
