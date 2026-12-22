import { ProductFacetGroup } from '../../catalog/models/product.model';
import { StorefrontProductConfigurationDto } from '../../catalog/models/inventory-api.model';
import { isPurchasableVariant } from './storefront-product-stock.util';

export interface DynamicFilterGroup {
  readonly id: string;
  readonly label: string;
  readonly options: readonly DynamicFilterOption[];
  /** False for a filter that allows one value at a time (ticking another replaces the first). */
  readonly multiSelect: boolean;
  /** The admin asked for a search box inside this filter. */
  readonly searchable: boolean;
}

export interface DynamicFilterOption {
  /** Lower case, like the choices it is compared with. */
  readonly id: string;
  readonly label: string;
  readonly count: number;
}

/** The cheapest variant a customer can buy right now (the one the card's "from" price comes from), if there is one. */
export function lowestPurchasableVariant(
  configuration: StorefrontProductConfigurationDto | null | undefined,
): StorefrontProductConfigurationDto['variants'][number] | null {
  const purchasable = configuration?.variants.filter(isPurchasableVariant) ?? [];
  return purchasable.length ? purchasable.reduce((lowest, variant) => (variant.price < lowest.price ? variant : lowest)) : null;
}

export function lowestPurchasablePrice(
  configuration: StorefrontProductConfigurationDto | null | undefined,
  basePrice: number,
): number {
  if (!configuration?.variants.length) {
    return basePrice;
  }

  const prices = configuration.variants
    .filter(isPurchasableVariant)
    .map((variant) => variant.price);

  if (prices.length) {
    return Math.min(...prices);
  }

  // Nothing can be bought right now (or every combination is incomplete): still quote the lowest real price of its variants
  // rather than the parent product's own 0, so a card never shows "$0.00" for a product that has priced variants.
  const listed = configuration.variants.map((variant) => variant.price).filter((price) => price > 0);
  return listed.length ? Math.min(...listed) : basePrice;
}

/** The panel's filters in the language of the store. */
export function mapFacetGroups(groups: readonly ProductFacetGroup[], language: string): readonly DynamicFilterGroup[] {
  const name = (en: string, ar: string | null | undefined) => (language === 'ar' && ar?.trim() ? ar : en);
  return groups.map((group) => ({
    id: group.key,
    label: name(group.displayName, group.displayNameAr),
    multiSelect: group.isMultiSelect !== false,
    searchable: group.isSearchable === true,
    options: group.options.map((option) => ({ id: option.value.toLowerCase(), label: name(option.label, option.labelAr), count: option.count })),
  }));
}
