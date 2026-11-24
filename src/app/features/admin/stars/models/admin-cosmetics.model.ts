export type CosmeticKind = 'Frame' | 'Badge' | 'ProgressAnimation';
export type CosmeticUnlock = 'Free' | 'Rank' | 'Mission' | 'Elite' | 'Stars';

export const COSMETIC_KINDS: readonly CosmeticKind[] = ['Frame', 'Badge', 'ProgressAnimation'];
export const COSMETIC_UNLOCKS: readonly CosmeticUnlock[] = ['Free', 'Rank', 'Mission', 'Elite', 'Stars'];

export interface AdminCosmetic {
  readonly id: string;
  readonly kind: CosmeticKind;
  readonly key: string;
  readonly nameEn: string;
  readonly nameAr: string;
  readonly imageUrl: string | null;
  readonly accentColor: string | null;
  readonly unlock: CosmeticUnlock;
  readonly unlockRankKey: string | null;
  readonly unlockMissionId: string | null;
  readonly starsPrice: number | null;
  readonly isActive: boolean;
  readonly sortOrder: number;
}

export type AdminCosmeticInput = Omit<AdminCosmetic, 'id'>;

export const EMPTY_COSMETIC: AdminCosmeticInput = {
  kind: 'Frame',
  key: '',
  nameEn: '',
  nameAr: '',
  imageUrl: null,
  accentColor: null,
  unlock: 'Free',
  unlockRankKey: null,
  unlockMissionId: null,
  starsPrice: null,
  isActive: true,
  sortOrder: 0,
};
