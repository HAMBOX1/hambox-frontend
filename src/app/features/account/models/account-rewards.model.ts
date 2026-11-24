export interface RewardCatalogItem {
  readonly id: string;
  readonly productId: string;
  readonly nameEn: string;
  readonly nameAr: string;
  readonly imageUrl: string | null;
  readonly starsPrice: number;
  readonly valueUsd: number;
  readonly inStock: boolean;
  readonly lockReason: 'Elite' | 'Rank' | null;
  readonly isGoal: boolean;
  readonly missingStars: number;
  readonly platform: string | null;
  readonly edition: string | null;
  readonly region: string | null;
  readonly summary: string | null;
  readonly deliveryMode: string;
  readonly requiresElite: boolean;
  readonly minRankKey: string | null;
  readonly isCoupon: boolean;
  readonly wasStarsPrice: number | null;
}

export interface RewardCatalog {
  readonly enabled: boolean;
  readonly available: number;
  readonly items: readonly RewardCatalogItem[];
}

export interface RewardRedemption {
  readonly id: string;
  readonly rewardItemId: string;
  readonly productName: string;
  readonly orderId: string;
  readonly orderNumber: string | null;
  readonly starsSpent: number;
  readonly source: 'StarsShop' | 'EliteMonthlyGift';
  readonly status: 'Processing' | 'Completed' | 'Failed';
  readonly orderStatus: string;
  readonly redeemedOnUtc: string;
  readonly couponCode: string | null;
}

export interface RewardRedemptionResult {
  readonly orderId: string;
  readonly orderNumber: string;
  readonly starsSpent: number;
  readonly status: string;
  readonly couponCode: string | null;
}

export interface GiftOption {
  readonly rewardId: string;
  readonly productId: string;
  readonly nameEn: string;
  readonly nameAr: string;
  readonly imageUrl: string | null;
  readonly inStock: boolean;
}

export interface MonthlyGift {
  readonly enabled: boolean;
  readonly isMember: boolean;
  readonly claimsAllowed: number;
  readonly claimsUsed: number;
  readonly periodKey: string;
  readonly options: readonly GiftOption[];
}

export interface VaultProduct {
  readonly productId: string;
  readonly nameEn: string;
  readonly nameAr: string;
  readonly price: number;
  readonly imageUrl: string | null;
}

export interface Vault {
  readonly products: readonly VaultProduct[];
}

export interface MissionProgress {
  readonly id: string;
  readonly nameEn: string;
  readonly nameAr: string;
  readonly descriptionEn: string | null;
  readonly descriptionAr: string | null;
  readonly kind: 'CompletedOrders' | 'SpendUsd';
  readonly target: number;
  readonly current: number;
  readonly rewardStars: number;
  readonly badgeKey: string | null;
  readonly completed: boolean;
  readonly completedOnUtc: string | null;
}

export type CosmeticKind = 'Frame' | 'Badge' | 'ProgressAnimation';

export interface ProfileCosmetic {
  readonly id: string;
  readonly kind: CosmeticKind;
  readonly key: string;
  readonly nameEn: string;
  readonly nameAr: string;
  readonly imageUrl: string | null;
  readonly accentColor: string | null;
  readonly unlock: 'Free' | 'Rank' | 'Mission' | 'Elite' | 'Stars';
  readonly starsPrice: number | null;
  readonly unlockRankKey: string | null;
  readonly owned: boolean;
  readonly equipped: boolean;
}

export interface ProfileStyle {
  readonly enabled: boolean;
  readonly items: readonly ProfileCosmetic[];
}
