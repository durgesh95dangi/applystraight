import english from "i18n-iso-countries/langs/en.json";
import type { PreferredLocationInput } from "../../shared/customer";

/** Every country, by name, as the server knows them. */
export const COUNTRIES: { code: string; name: string }[] = Object.entries(
  english.countries as Record<string, string | string[]>,
)
  .filter(([code]) => code !== "XK")
  .map(([code, names]) => ({
    code,
    name: Array.isArray(names) ? names[0] : names,
  }))
  .sort((a, b) => a.name.localeCompare(b.name));

const US_ZONES =
  /^(US\/|America\/(New_York|Detroit|Chicago|Denver|Boise|Phoenix|Los_Angeles|Anchorage|Juneau|Indiana|Kentucky|North_Dakota|Menominee)|Pacific\/Honolulu)/;

/**
 * A first guess from the browser's own clock setting, for the person to
 * change. Nothing is sent anywhere.
 */
export function guessCountry(): string | null {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (/^Asia\/(Kolkata|Calcutta)$/.test(zone)) return "IN";
    if (US_ZONES.test(zone)) return "US";
    if (zone === "Europe/London") return "GB";
  } catch {
    // No guess.
  }
  return null;
}

/** The answer to "Where do you live?" as a saved location. */
export function placeAnswer(
  code: string,
  city: string,
): PreferredLocationInput | null {
  const country = COUNTRIES.find((item) => item.code === code);
  if (!country) return null;
  return {
    country_code: country.code,
    country_name: country.name,
    city: city || null,
    location_type: city ? "city" : "country",
  };
}
