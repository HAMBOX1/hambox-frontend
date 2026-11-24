export interface AdminReward {
  readonly id: string;
  readonly productId: string;
  readonly productVariantId: string;
  readonly productName: string;
  readonly variantSku: string;
  readonly starsPrice: number;
  readonly remainingQuantity: number | null;
  readonly maxPerUser: number | null;
  readonly minRankKey: string | null;
  readonly requiresElite: boolean;
  readonly sortOrder: number;
  readonly isActive: boolean;
  readonly startsOnUtc: string | null;
  readonly endsOnUtc: string | null;
  readonly fulfillmentMode: string;
  readonly isGiftOption: boolean;
  readonly couponPromotionId: string | null;
  readonly couponValidDays: number;
  readonly titleEn: string | null;
  readonly titleAr: string | null;
  readonly saleStarsPrice: number | null;
  readonly saleStartsOnUtc: string | null;
  readonly saleEndsOnUtc: string | null;
}

export type AdminRewardInput = Omit<AdminReward, 'id' | 'productName' | 'variantSku' | 'fulfillmentMode'>;

export interface AdminRedemption {
  readonly id: string;
  readonly rewardItemId: string;
  readonly productName: string;
  readonly orderId: string;
  readonly orderNumber: string | null;
  readonly starsSpent: number;
  readonly source: string;
  readonly status: string;
  readonly orderStatus: string;
  readonly redeemedOnUtc: string;
  readonly couponCode: string | null;
}

export const EMPTY_REWARD: AdminRewardInput = {
  productId: '',
  productVariantId: '',
  starsPrice: 500,
  remainingQuantity: null,
  maxPerUser: null,
  minRankKey: null,
  requiresElite: false,
  sortOrder: 0,
  isActive: true,
  startsOnUtc: null,
  endsOnUtc: null,
  isGiftOption: false,
  couponPromotionId: null,
  couponValidDays: 30,
  titleEn: null,
  titleAr: null,
  saleStarsPrice: null,
  saleStartsOnUtc: null,
  saleEndsOnUtc: null,
};
