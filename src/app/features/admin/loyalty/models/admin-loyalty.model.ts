export interface LoyaltyRank {
  readonly id: string;
  readonly key: string;
  readonly nameEn: string;
  readonly nameAr: string;
  readonly sortOrder: number;
  readonly threshold: number;
  readonly isVisible: boolean;
  readonly accentColor: string | null;
}

export type LoyaltyRankInput = Omit<LoyaltyRank, 'id' | 'key'>;

export interface LoyaltyStatus {
  readonly enabled: boolean;
  readonly criterion: 'SpendUsd' | 'CompletedOrders';
  readonly current: LoyaltyRank;
  readonly achievedOnUtc: string;
  readonly isManual: boolean;
  readonly next: LoyaltyRank | null;
  readonly metric: number;
  readonly remaining: number;
  readonly progressPercent: number;
}

export interface LoyaltyRankHistoryEntry {
  readonly from: string | null;
  readonly to: string;
  readonly reason: string;
  readonly actorUserId: string | null;
  readonly occurredOnUtc: string;
}

export interface AdminLoyaltyCustomer {
  readonly userId: string;
  readonly displayName: string | null;
  readonly status: LoyaltyStatus;
  readonly history: readonly LoyaltyRankHistoryEntry[];
}
