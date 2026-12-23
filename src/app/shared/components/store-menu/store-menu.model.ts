/** One entry of the store's menu, as the server decided it may be shown. */
export interface StoreMenuNode {
  readonly id: string;
  readonly kind: 'link' | 'banner' | 'brands';
  readonly labelEn: string;
  readonly labelAr: string;
  readonly textEn: string | null;
  readonly textAr: string | null;
  readonly imageUrl: string | null;
  readonly backgroundColor: string | null;
  readonly textColor: string | null;
  readonly categoryId: string | null;
  readonly filters: Readonly<Record<string, readonly string[]>> | null;
  readonly url: string | null;
  readonly opensTab: string | null;
  readonly children: readonly StoreMenuNode[];
}

export interface StoreMenuTab {
  readonly key: string;
  readonly items: readonly StoreMenuNode[];
}

export interface StoreMenu {
  readonly tabs: readonly StoreMenuTab[];
  /** Shown under whichever tab is open. */
  readonly service: readonly StoreMenuNode[];
}
