import {
  AppliedPromotionApiDto,
  CartApiDto,
  CartItemApiDto,
  CartTotalsApiDto,
} from '../models/cart-api.model';
import { AppliedPromotion, CartLineItem, CartSummary } from '../models/cart';
import { resolveProductImageUrl } from '../../catalog/utils/product-image.utils';

export function mapAppliedPromotion(dto: AppliedPromotionApiDto): AppliedPromotion {
  return {
    promotionId: dto.promotionId,
    name: dto.name,
    type: dto.type,
    couponCode: dto.couponCode,
    discountAmount: dto.discountAmount,
    isAutomatic: dto.isAutomatic,
    description: dto.description,
  };
}

export function mapCartLineItem(item: CartItemApiDto): CartLineItem {
  const lineId = item.productVariantId
    ? `${item.productId}:${item.productVariantId}`
    : item.productId;

  const variantSummary =
    item.variantSummary?.trim() ||
    [item.platform, item.region, item.edition, item.variantSku].filter(Boolean).join(' · ') ||
    null;

  return {
    id: lineId,
    productId: item.productId,
    productVariantId: item.productVariantId,
    variantSku: item.variantSku,
    title: item.productNameEn,
    imageUrl: resolveProductImageUrl(item.imageUrl ?? '') || 'assets/images/placeholders/product.svg',
    platform: item.platform ?? null,
    region: item.region ?? null,
    edition: item.edition ?? null,
    variantSummary,
    price: item.unitPrice,
    quantity: item.quantity,
    instantDelivery: true,
  };
}

export function mapCartSummary(totals: CartTotalsApiDto): CartSummary {
  return {
    subtotal: totals.subtotal,
    totalDiscount: totals.totalDiscount,
    tax: totals.tax,
    total: totals.total,
    itemCount: totals.itemCount,
    appliedPromotions: (totals.appliedPromotions ?? []).map(mapAppliedPromotion),
    validationErrors: totals.validationErrors ?? [],
    appliedCouponCode: totals.appliedCouponCode,
    starsRedeemed: totals.starsRedeemed ?? 0,
    starsDiscount: totals.starsDiscount ?? 0,
    starsAvailable: totals.starsAvailable ?? 0,
    starsRequested: totals.starsRequested ?? 0,
  };
}

export function mapCartResponse(cart: CartApiDto): {
  readonly items: readonly CartLineItem[];
  readonly summary: CartSummary;
} {
  return {
    items: cart.items.map((item) => mapCartLineItem(item)),
    summary: mapCartSummary(cart.totals),
  };
}
