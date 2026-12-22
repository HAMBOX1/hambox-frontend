import { StorefrontProductConfigurationDto } from '../../catalog/models/inventory-api.model';
import { StoreProduct } from '../models/product';
import {
  productRequiresOptionSelection,
  resolveDirectCartVariantId,
} from './storefront-add-to-cart.util';
import { lowestPurchasablePrice, lowestPurchasableVariant } from './storefront-filter.util';
import { computeProductStockStatus, hasPurchasableInventory } from './storefront-product-stock.util';

/**
 * Applies real per-variant inventory to a raw {@link StoreProduct} guess (which only knows the
 * product's publish status, not its stock) — the same enrichment `ProductsFacade.items`
 * applies to the main storefront grid. Any card-rendering surface that skips this call falls back to
 * the raw guess, which can show "Add to Cart" on an out-of-stock product or vice versa.
 */
export function applyStorefrontEnrichment(
  product: StoreProduct,
  configuration: StorefrontProductConfigurationDto | null | undefined,
  matchingVariantIds?: readonly string[] | null,
): StoreProduct {
  // Under a filter the price is that of what was asked for: "12 months" never quotes the one-month variant.
  const asked = configuration && matchingVariantIds?.length
    ? { ...configuration, variants: configuration.variants.filter((variant) => matchingVariantIds.includes(variant.id)) }
    : configuration;
  // A parent product is only a doorway to its variants: it never shows a price, stock state or Add to cart of its own. The
  // card quotes the lowest variant price and sends the shopper to the options; its variants are left exactly as they are.
  if (product.isParent) {
    return {
      ...product,
      priceUsd: asked ? lowestPurchasablePrice(asked, product.priceUsd) : product.priceUsd,
      originalPriceUsd: undefined,
      discountPercent: undefined,
      stockStatus: 'unknown',
      outOfStock: false,
      cta: 'explore',
      requiresOptionSelection: true,
      directVariantId: null,
    };
  }

  const stockStatus = computeProductStockStatus(configuration, !product.outOfStock);
  const inStock = hasPurchasableInventory(configuration, !product.outOfStock);

  // The old price comes from the same variant the card's price comes from, so the two always belong together.
  const cheapest = lowestPurchasableVariant(asked);
  const oldPrice = cheapest?.comparePrice && cheapest.comparePrice > cheapest.price ? cheapest.comparePrice : undefined;

  return {
    ...product,
    priceUsd: asked ? lowestPurchasablePrice(asked, product.priceUsd) : product.priceUsd,
    originalPriceUsd: oldPrice,
    discountPercent: oldPrice && cheapest ? Math.max(1, Math.round((1 - cheapest.price / oldPrice) * 100)) : undefined,
    stockStatus,
    outOfStock: stockStatus === 'out-of-stock',
    cta: inStock ? product.cta : 'notify-me',
    requiresOptionSelection: productRequiresOptionSelection(configuration),
    directVariantId: resolveDirectCartVariantId(configuration),
  };
}
