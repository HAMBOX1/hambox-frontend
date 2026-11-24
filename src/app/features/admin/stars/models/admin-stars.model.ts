import { PagedResult } from '../../../catalog/models/category.model';

export type StarsRuleScope = 'Store' | 'Product' | 'Category';
export type StarsRuleMode = 'Multiplier' | 'FixedPerUnit' | 'Exclude' | 'FlatBonus';
export type StarsRuleCondition =
  | 'None'
  | 'FirstOrder'
  | 'SpendThreshold'
  | 'Comeback'
  | 'NthOrder'
  | 'Anniversary'
  | 'MinItems'
  | 'ContainsAllProducts';

export const STARS_RULE_SCOPES: readonly StarsRuleScope[] = ['Store', 'Product', 'Category'];
export const STARS_RULE_MODES: readonly StarsRuleMode[] = ['Multiplier', 'FixedPerUnit', 'Exclude', 'FlatBonus'];
export const STARS_RULE_CONDITIONS: readonly StarsRuleCondition[] = [
  'None',
  'FirstOrder',
  'SpendThreshold',
  'Comeback',
  'NthOrder',
  'Anniversary',
  'MinItems',
  'ContainsAllProducts',
];

export interface StarsEarnRule {
  readonly id: string;
  readonly name: string;
  readonly scope: StarsRuleScope;
  readonly scopeId: string | null;
  readonly mode: StarsRuleMode;
  readonly value: number;
  readonly priority: number;
  readonly isActive: boolean;
  readonly startsOnUtc: string | null;
  readonly endsOnUtc: string | null;
  readonly condition: StarsRuleCondition;
  readonly conditionValue: number;
  readonly conditionProductIds: readonly string[];
  readonly budgetStars: number | null;
  readonly maxStarsPerCustomer: number | null;
  readonly awardedStars: number;
}

export type StarsRuleInput = Omit<StarsEarnRule, 'id' | 'awardedStars'>;

export interface StarsLedgerEntry {
  readonly id: string;
  readonly type: string;
  readonly points: number;
  readonly orderId: string | null;
  readonly orderNumber: string | null;
  readonly description: string;
  readonly occurredOnUtc: string;
  readonly status: string;
  readonly availableOnUtc: string | null;
  readonly expiresOnUtc: string | null;
}

export interface AdminStarsAccount {
  readonly userId: string;
  readonly displayName: string | null;
  readonly available: number;
  readonly pending: number;
  readonly reserved: number;
  readonly lifetimeEarned: number;
  readonly ledger: PagedResult<StarsLedgerEntry>;
}

export const EMPTY_STARS_RULE: StarsRuleInput = {
  name: '',
  scope: 'Store',
  scopeId: null,
  mode: 'Multiplier',
  value: 2,
  priority: 0,
  isActive: true,
  startsOnUtc: null,
  endsOnUtc: null,
  condition: 'None',
  conditionValue: 0,
  conditionProductIds: [],
  budgetStars: null,
  maxStarsPerCustomer: null,
};
