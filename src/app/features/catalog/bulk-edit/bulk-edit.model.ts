import { CatalogOperationDto } from '../history/catalog-history.model';
import { ProductBulkSelection } from '../models/product.model';

export type BulkEditScope = 'Products' | 'Variants' | 'Both';
export type BulkEditAction =
  | 'Set' | 'Clear' | 'Add' | 'Remove' | 'Replace' | 'IncreasePercent' | 'DecreasePercent' | 'IncreaseAmount' | 'DecreaseAmount'
  | 'PercentOff' | 'Inherit' | 'Activate' | 'Deactivate' | 'Archive' | 'Restore';
export type BulkEditRounding = 'Cents' | 'Whole' | 'Ends99';
export type BulkEditRowState = 'Blocked' | 'Changed' | 'Skipped' | 'Unchanged';

export interface BulkEditSelection extends ProductBulkSelection {
  readonly variantIds?: readonly string[];
}

export interface BulkEditChange {
  readonly field: string;
  readonly action: BulkEditAction;
  readonly amount?: number;
  readonly text?: string;
  readonly key?: string;
  readonly values?: readonly string[];
  readonly startsOn?: string;
  readonly endsOn?: string;
  readonly rounding?: BulkEditRounding;
}

export interface BulkEditRequest {
  readonly selection: BulkEditSelection;
  readonly scope: BulkEditScope;
  readonly changes: readonly BulkEditChange[];
  readonly includeArchived: boolean;
  readonly skipBlocked: boolean;
}

export interface BulkEditRow {
  readonly kind: 'Product' | 'ProductVariant';
  readonly id: string;
  readonly productId: string;
  readonly name: string;
  readonly sku: string | null;
  readonly status: string;
  readonly state: BulkEditRowState;
  readonly dependent: boolean;
  readonly notes: readonly { readonly code: string; readonly text: string; readonly args: readonly string[] }[];
  readonly fields: readonly { readonly name: string; readonly before: string | null; readonly after: string | null }[];
}

export interface BulkEditPlan {
  readonly fingerprint: string;
  readonly productCount: number;
  readonly variantCount: number;
  readonly liveCount: number;
  readonly changedCount: number;
  readonly dependentCount: number;
  readonly unchangedCount: number;
  readonly skippedCount: number;
  readonly blockedCount: number;
  readonly notApplicable: readonly { readonly field: string; readonly kind: string; readonly count: number }[];
  readonly rows: readonly BulkEditRow[];
}

export interface BulkEditRun {
  readonly id: string;
  readonly status: 'Queued' | 'Running' | 'Completed' | 'Failed';
  readonly error: string | null;
  readonly changedCount: number;
  readonly unchangedCount: number;
  readonly skippedCount: number;
  readonly operationId: CatalogOperationDto['id'] | null;
}

type Control = 'none' | 'money' | 'number' | 'percent' | 'text' | 'html' | 'badge' | 'category' | 'categories' | 'collections' | 'filter' | 'mode' | 'yesNo' | 'rename';

interface FieldRule {
  readonly id: string;
  readonly group: 'STATUS' | 'PRICES' | 'DELIVERY' | 'DETAILS' | 'ORGANIZE' | 'LIMITS';
  readonly control: Control;
  readonly products?: readonly BulkEditAction[];
  readonly variants?: readonly BulkEditAction[];
  readonly costs?: boolean;
  /** Can be added more than once, each time for another filter or another word. */
  readonly repeats?: boolean;
}

const SET: readonly BulkEditAction[] = ['Set'];
const SET_CLEAR: readonly BulkEditAction[] = ['Set', 'Clear'];
const LINKS: readonly BulkEditAction[] = ['Add', 'Remove', 'Replace'];
/** What a variant follows its product for until it is given a value of its own. */
const OWN: readonly BulkEditAction[] = ['Set', 'Inherit'];
const OWN_LINKS: readonly BulkEditAction[] = [...LINKS, 'Inherit'];
const OWN_LIMIT: readonly BulkEditAction[] = [...SET_CLEAR, 'Inherit'];
const MOVES: readonly BulkEditAction[] = ['IncreasePercent', 'DecreasePercent', 'IncreaseAmount', 'DecreaseAmount', 'Set'];
const FROM_PRICE: readonly BulkEditAction[] = ['PercentOff', 'Set', 'Clear'];

/** What can be changed in bulk. The server has the same list and the last word. */
export const BULK_EDIT_FIELDS: readonly FieldRule[] = [
  { id: 'status', group: 'STATUS', control: 'none', products: ['Activate', 'Deactivate', 'Archive', 'Restore'], variants: ['Activate', 'Deactivate', 'Archive'] },
  { id: 'price', group: 'PRICES', control: 'money', products: MOVES, variants: [...MOVES, 'Inherit'] },
  { id: 'salePrice', group: 'PRICES', control: 'money', variants: FROM_PRICE },
  { id: 'comparePrice', group: 'PRICES', control: 'money', variants: FROM_PRICE },
  { id: 'elitePrice', group: 'PRICES', control: 'money', variants: FROM_PRICE },
  { id: 'costPrice', group: 'PRICES', control: 'money', variants: [...MOVES, 'Clear'], costs: true },
  { id: 'margin', group: 'PRICES', control: 'percent', variants: SET, costs: true },
  { id: 'fulfillment', group: 'DELIVERY', control: 'mode', variants: SET },
  { id: 'deliveryCapacity', group: 'DELIVERY', control: 'number', variants: SET },
  { id: 'lowStockThreshold', group: 'DELIVERY', control: 'number', variants: SET },
  { id: 'name', group: 'DETAILS', control: 'rename', products: ['Replace'], variants: ['Replace', 'Inherit'], repeats: true },
  { id: 'descriptionEn', group: 'DETAILS', control: 'text', products: SET, variants: OWN },
  { id: 'descriptionAr', group: 'DETAILS', control: 'text', products: SET, variants: OWN },
  { id: 'additionalDescriptionEn', group: 'DETAILS', control: 'text', products: SET_CLEAR },
  { id: 'additionalDescriptionAr', group: 'DETAILS', control: 'text', products: SET_CLEAR },
  { id: 'usageInstructions', group: 'DETAILS', control: 'html', products: SET_CLEAR },
  { id: 'variantDescription', group: 'DETAILS', control: 'html', variants: SET_CLEAR },
  { id: 'variantDescriptionAr', group: 'DETAILS', control: 'html', variants: SET_CLEAR },
  { id: 'badge', group: 'DETAILS', control: 'badge', products: SET_CLEAR },
  { id: 'category', group: 'ORGANIZE', control: 'category', products: SET, variants: OWN },
  { id: 'additionalCategories', group: 'ORGANIZE', control: 'categories', products: LINKS, variants: OWN_LINKS },
  { id: 'internalCategories', group: 'ORGANIZE', control: 'collections', products: LINKS, variants: OWN_LINKS },
  { id: 'filter', group: 'ORGANIZE', control: 'filter', products: LINKS, variants: OWN_LINKS, repeats: true },
  { id: 'sortOrder', group: 'ORGANIZE', control: 'number', products: SET, variants: SET },
  { id: 'maxPerOrder', group: 'LIMITS', control: 'number', products: SET_CLEAR, variants: OWN_LIMIT },
  { id: 'maxPerDay', group: 'LIMITS', control: 'number', products: SET_CLEAR, variants: OWN_LIMIT },
  { id: 'manualReview', group: 'LIMITS', control: 'yesNo', products: SET, variants: OWN },
  { id: 'eliteExempt', group: 'LIMITS', control: 'yesNo', products: SET, variants: OWN },
];

/** One field on the form, with room for whatever its action needs. */
export interface BulkEditDraft {
  readonly uid: number;
  readonly field: string;
  readonly action: BulkEditAction;
  readonly amount: number | null;
  readonly text: string;
  readonly key: string;
  readonly values: readonly string[];
  readonly startsOn: string;
  readonly endsOn: string;
  readonly rounding: BulkEditRounding;
}

export const fieldRule = (id: string): FieldRule => BULK_EDIT_FIELDS.find((f) => f.id === id)!;

export function actionsFor(id: string, scope: BulkEditScope): BulkEditAction[] {
  const rule = fieldRule(id);
  return [...new Set([...(scope === 'Variants' ? [] : (rule.products ?? [])), ...(scope === 'Products' ? [] : (rule.variants ?? []))])];
}

const PERCENT: readonly BulkEditAction[] = ['IncreasePercent', 'DecreasePercent', 'PercentOff'];

/** What the admin has to fill in for this field and action. */
export function controlOf(draft: Pick<BulkEditDraft, 'field' | 'action'>): Control {
  // Following the product again still needs to say for which filter.
  if (['Clear', 'Inherit'].includes(draft.action) && draft.field !== 'filter') {
    return 'none';
  }
  return PERCENT.includes(draft.action) ? 'percent' : fieldRule(draft.field).control;
}

/** Whether a price is worked out, so it can be rounded. */
export const canRound = (draft: BulkEditDraft): boolean =>
  draft.field === 'margin' || PERCENT.includes(draft.action) || ['IncreaseAmount', 'DecreaseAmount'].includes(draft.action);

export function isComplete(draft: BulkEditDraft): boolean {
  const amount = draft.amount;
  switch (controlOf(draft)) {
    case 'none':
      return true;
    case 'percent':
      return draft.field === 'margin' ? amount !== null && amount >= 0 && amount < 100 : amount !== null && amount > 0;
    case 'money':
      return (
        amount !== null &&
        (amount > 0 || (amount === 0 && draft.action === 'Set' && ['comparePrice', 'costPrice'].includes(draft.field))) &&
        !(draft.startsOn && draft.endsOn && draft.endsOn <= draft.startsOn)
      );
    case 'number':
      return amount !== null && Number.isInteger(amount) && (draft.field === 'sortOrder' || amount >= (draft.field.startsWith('maxPer') ? 1 : 0));
    case 'text':
    case 'html':
    case 'mode':
    case 'yesNo':
      return draft.text.trim() !== '';
    case 'badge':
      return draft.values.some((v) => v.trim() !== '');
    case 'rename':
      return draft.key !== '';
    case 'category':
      return draft.values.length === 1;
    case 'filter':
      return draft.key !== '' && (draft.values.length > 0 || ['Replace', 'Inherit'].includes(draft.action));
    default:
      return draft.values.length > 0 || draft.action === 'Replace';
  }
}

export function toChange(draft: BulkEditDraft): BulkEditChange {
  const base = { field: draft.field, action: draft.action };
  switch (controlOf(draft)) {
    case 'none':
      return base;
    case 'money':
    case 'percent':
      return {
        ...base,
        amount: draft.amount!,
        ...(canRound(draft) ? { rounding: draft.rounding } : {}),
        ...(draft.field === 'salePrice' && draft.startsOn ? { startsOn: new Date(draft.startsOn).toISOString() } : {}),
        ...(draft.field === 'salePrice' && draft.endsOn ? { endsOn: new Date(draft.endsOn).toISOString() } : {}),
      };
    case 'number':
      return { ...base, amount: draft.amount! };
    case 'rename':
      return { ...base, key: draft.key, text: draft.text };
    case 'badge':
      return { ...base, values: draft.values, ...(draft.key ? { key: draft.key } : {}) };
    case 'filter':
      return { ...base, key: draft.key, ...(draft.action === 'Inherit' ? {} : { values: draft.values }) };
    case 'category':
    case 'categories':
    case 'collections':
      return { ...base, values: draft.values };
    default:
      return { ...base, text: draft.text };
  }
}
