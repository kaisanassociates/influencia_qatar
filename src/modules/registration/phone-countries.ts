import { getCountries, getCountryCallingCode, type CountryCode } from "libphonenumber-js/min";

const countryNames = new Intl.DisplayNames(["en"], { type: "region" });

export const DEFAULT_PHONE_COUNTRY: CountryCode = "IN";
export const PHONE_COUNTRIES = getCountries()
  .map((country) => ({
    country,
    name: countryNames.of(country) ?? country,
    callingCode: `+${getCountryCallingCode(country)}`,
  }))
  .sort((left, right) => left.name.localeCompare(right.name));

const countryCodes = new Set<string>(PHONE_COUNTRIES.map(({ country }) => country));

export function isPhoneCountryCode(value: unknown): value is CountryCode {
  return typeof value === "string" && countryCodes.has(value);
}

export function phoneCallingCode(country: CountryCode): string {
  return `+${getCountryCallingCode(country)}`;
}
