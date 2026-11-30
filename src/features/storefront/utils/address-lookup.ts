/**
 * Online Address Lookup
 * Searches for real-time address suggestions online as the user types.
 * Once a suggestion is selected, it auto-fills street, house number, postcode, city, and country.
 * If the user/browser is offline, no lookup is performed and no suggestions are shown.
 */

import { REGION_TO_COUNTRY } from "./countries";

export interface AddressSuggestion {
  id: string;
  label: string;
  street: string;
  houseNumber: string;
  postcode: string;
  city: string;
  country: string;
}

/**
 * Checks whether the browser is currently online.
 */
export function isOnline(): boolean {
  if (
    typeof navigator !== "undefined" &&
    typeof navigator.onLine === "boolean"
  ) {
    return navigator.onLine;
  }
  return true;
}

/**
 * Queries online geocoding service (Photon / OpenStreetMap) for address suggestions.
 * Returns an empty array if the browser is offline, query is too short, or network fails.
 */
export async function lookupAddressOnline(
  query: string,
  signal?: AbortSignal,
): Promise<AddressSuggestion[]> {
  // If offline, do not perform any lookup
  if (!isOnline()) {
    return [];
  }

  const trimmed = query.trim();
  if (trimmed.length < 3) return [];

  try {
    const url = new URL("https://photon.komoot.io/api/");
    url.searchParams.set("q", trimmed);
    url.searchParams.set("limit", "5");

    const res = await fetch(url.toString(), {
      signal,
      headers: {
        Accept: "application/json",
      },
    });

    if (!res.ok) {
      return [];
    }

    const data = await res.json();
    if (!data || !Array.isArray(data.features)) {
      return [];
    }

    const suggestions: AddressSuggestion[] = [];

    for (const feature of data.features) {
      const p = feature.properties || {};
      const street = p.street || p.name || "";
      if (!street) continue;

      const houseNumber = p.housenumber || "";
      const postcode = p.postcode || "";
      const city = p.city || p.town || p.district || "";
      const countryCode = (p.countrycode || "").toUpperCase();
      const country = REGION_TO_COUNTRY[countryCode] || p.country || "";

      const parts: string[] = [];
      if (street) parts.push(houseNumber ? `${street} ${houseNumber}` : street);
      if (postcode && city) parts.push(`${postcode} ${city}`);
      else if (city) parts.push(city);
      if (country) parts.push(country);

      suggestions.push({
        id: `photon-${p.osm_id || Math.random()}`,
        label: parts.join(", "),
        street,
        houseNumber,
        postcode,
        city,
        country,
      });
    }

    return suggestions;
  } catch {
    // If request was aborted or network failed, return empty list (no offline lookup)
    return [];
  }
}
