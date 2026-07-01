import type { LocationSummary } from "./types";

type LocationSearchFields = Pick<
  LocationSummary,
  "id" | "name" | "externalIdentifier" | "tradePartnerName" | "gln" | "address"
>;

/** How Wholechain often displays a location: trade partner + site name. */
export function formatLocationDisplayLabel(location: {
  name: string;
  tradePartnerName?: string;
}): string {
  const name = location.name.trim();
  const tradePartner = location.tradePartnerName?.trim();
  if (!tradePartner) {
    return name;
  }
  if (!name || name.toLowerCase() === tradePartner.toLowerCase()) {
    return tradePartner;
  }
  if (name.toLowerCase().includes(tradePartner.toLowerCase())) {
    return name;
  }
  if (tradePartner.toLowerCase().includes(name.toLowerCase())) {
    return tradePartner;
  }
  return `${tradePartner} – ${name}`;
}

/** All text we search across for location typeahead (name, trade partner, address, combined label). */
export function buildLocationSearchText(location: LocationSearchFields): string {
  return [
    location.name,
    location.id,
    location.externalIdentifier,
    location.tradePartnerName,
    location.gln,
    formatLocationDisplayLabel(location),
    location.address?.displayAddress,
    location.address?.city,
    location.address?.state,
    location.address?.country,
  ]
    .filter(Boolean)
    .join(" ");
}

export function buildProductSearchText(product: {
  id: string;
  name: string;
  gtin?: string;
  externalIdentifier?: string;
  description?: string;
}): string {
  return [product.name, product.id, product.gtin, product.externalIdentifier, product.description]
    .filter(Boolean)
    .join(" ");
}
