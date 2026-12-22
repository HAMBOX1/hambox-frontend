export type CatalogOperationSource = 'Manual' | 'Bulk' | 'Import' | 'Restore' | 'System';
export type CatalogChangeKind = 'Created' | 'Updated' | 'Deleted';
export type CatalogRestoreAction = 'Update' | 'Remove' | 'BringBack' | 'Nothing' | 'Blocked';
export type CatalogRestoreScope = 'Operation' | 'BackToBefore';

export interface CatalogOperationDto {
  readonly id: string;
  readonly source: CatalogOperationSource;
  readonly name: string;
  readonly userName: string | null;
  readonly occurredOnUtc: string;
  readonly packageJobId: string | null;
  readonly fileName: string | null;
  readonly restoredOperationId: string | null;
  readonly wasRestored: boolean;
  readonly createdCount: number;
  readonly updatedCount: number;
  readonly deletedCount: number;
  readonly recordCount: number;
  readonly records: readonly string[];
}

export interface CatalogChangeDto {
  readonly id: number;
  readonly rootType: string;
  readonly rootId: string;
  readonly rootLabel: string;
  readonly entityType: string;
  readonly label: string;
  readonly kind: CatalogChangeKind;
  readonly fields: readonly { readonly name: string; readonly before: string | null; readonly after: string | null }[];
}

export interface CatalogRestoreRowDto {
  readonly rootType: string;
  readonly rootId: string;
  readonly rootLabel: string;
  readonly entityType: string;
  readonly entityKey: string;
  readonly label: string;
  readonly action: CatalogRestoreAction;
  readonly reason: string | null;
  readonly fields: readonly { readonly name: string; readonly current: string | null; readonly restored: string | null }[];
}

export interface CatalogRestorePlanDto {
  readonly fingerprint: string;
  readonly updateCount: number;
  readonly removeCount: number;
  readonly bringBackCount: number;
  readonly nothingCount: number;
  readonly blockedCount: number;
  readonly restoreCount: number;
  readonly rows: readonly CatalogRestoreRowDto[];
}

export interface CatalogRestoreRunDto {
  readonly id: string;
  readonly status: 'Queued' | 'Running' | 'Completed' | 'Failed';
  readonly error: string | null;
  readonly restoredCount: number;
  readonly skippedCount: number;
  readonly resultOperationId: string | null;
}

export interface CatalogRestoreBody {
  readonly scope: CatalogRestoreScope;
  readonly roots?: readonly string[];
  readonly skipBlocked: boolean;
  readonly fingerprint?: string;
}

export interface CatalogHistoryParams {
  readonly source?: string;
  readonly search?: string;
  readonly packageJobId?: string;
  readonly rootId?: string;
  readonly from?: string;
  readonly to?: string;
  readonly page: number;
  readonly pageSize: number;
}

/** `ProductVariant` and `PriceOverride` read as "Product variant" and "Price override" where no translation exists. */
export function humanize(name: string): string {
  const words = name.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/**
 * The server explains a blocked record in English. Each explanation has one shape, so other languages get their own
 * sentence with the same details in it; an explanation without a match is shown as it came.
 */
const REASONS: readonly (readonly [RegExp, string])[] = [
  [/^It was edited later \((?<fields>.+)\)\.$/, 'EDITED_LATER'],
  [/^It was deleted later\.$/, 'DELETED_LATER'],
  [/^Another part of this variant can't be restored: (?<reason>.+)$/, 'VARIANT_PART'],
  [/^The .+ it was created with stays: (?<reason>.+)$/, 'OWNER_STAYS'],
  [/^Something was added to it later \((?<what>.+)\)\.$/, 'ADDED_LATER'],
  [/^It is still used by (?<what>.+)\.$/, 'STILL_USED'],
  [/^The .+ it belongs to no longer exists\.$/, 'OWNER_GONE'],
  [/^Its (?<fields>.+) is now used by another record(?<what>.*)\.$/, 'VALUE_TAKEN'],
  [/^It would become its own parent\.$/, 'OWN_PARENT'],
  [/^It would be on sale without a price\.$/, 'NO_PRICE'],
  [/^It would be on sale without an active, priced variant\.$/, 'NO_VARIANT'],
  [/^It has stock codes\..+$/, 'HAS_CODES'],
  [/^Customers have ordered it\..+$/, 'ORDERED'],
  [/^The catalog changed after this restore was checked.+$/, 'CHANGED_SINCE'],
  [/^\d+ records? can't be restored, so nothing was\. (?<what>.+?): (?<reason>It.+|The.+|Another.+|Something.+|Customers.+)$/, 'SOME_BLOCKED'],
  [/^The restore could not be completed.+$/, 'FAILED'],
];

export type TranslateFn = (key: string, params?: Record<string, string>) => string;

export function explainReason(reason: string, translate: TranslateFn): string {
  for (const [pattern, key] of REASONS) {
    const match = pattern.exec(reason);
    if (match) {
      const { fields, reason: inner, what } = match.groups ?? {};
      return translate(`ADMIN.CATALOG_HISTORY.REASONS.${key}`, {
        fields: (fields ?? '')
          .split(/, | \+ /)
          .map((f) => nameOf('FIELDS', f, translate))
          .join(', '),
        reason: inner ? explainReason(inner, translate) : '',
        what: (what ?? '').trim(),
      });
    }
  }
  return reason;
}

/** The translated name of an operation, record type or field, or its own name made readable. */
export function nameOf(group: 'NAMES' | 'RECORDS' | 'FIELDS', name: string, translate: TranslateFn): string {
  const key = `ADMIN.CATALOG_HISTORY.${group}.${name}`;
  const text = translate(key);
  return text === key ? humanize(name) : text;
}
