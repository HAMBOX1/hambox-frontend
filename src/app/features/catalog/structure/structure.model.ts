export type StructureTargetKind = 'Existing' | 'New' | 'Separate';

export interface StructureItem {
  readonly variantId: string;
  readonly options?: readonly { readonly group: string; readonly value: string }[];
  readonly nameEn?: string;
  readonly nameAr?: string;
}

export interface StructureRequest {
  readonly target: StructureTargetKind;
  readonly items: readonly StructureItem[];
  readonly productIds?: readonly string[];
  readonly targetProductId?: string;
  readonly newParent?: { readonly nameEn: string; readonly nameAr?: string; readonly categoryId?: string };
  readonly keepContent: boolean;
  readonly archiveEmptied: boolean;
  readonly keepLive: boolean;
}

export interface StructureOptionView {
  readonly group: string;
  readonly groupName: string;
  readonly value: string;
  readonly label: string;
}

export interface StructureNote {
  readonly code: string;
  readonly text: string;
  readonly args: readonly string[];
}

export interface StructureRow {
  readonly variantId: string;
  readonly sku: string;
  readonly status: string;
  readonly fromProductId: string;
  readonly fromName: string;
  readonly toName: string;
  readonly nameEnBefore: string;
  readonly nameEnAfter: string;
  readonly nameArBefore: string;
  readonly nameArAfter: string;
  readonly priceBefore: number;
  readonly priceAfter: number;
  readonly optionsBefore: readonly StructureOptionView[];
  readonly optionsAfter: readonly StructureOptionView[];
  readonly keptFields: readonly string[];
  readonly liveBefore: boolean;
  readonly liveAfter: boolean;
  readonly blocked: boolean;
  readonly notes: readonly StructureNote[];
}

export interface StructureParent {
  /** Null for a product that doesn't exist yet. */
  readonly productId: string | null;
  readonly name: string;
  readonly statusBefore: string;
  readonly statusAfter: string;
  readonly variantsBefore: number;
  readonly variantsAfter: number;
  readonly blocked: boolean;
  readonly notes: readonly StructureNote[];
}

export interface StructurePlan {
  readonly fingerprint: string;
  readonly blockedCount: number;
  readonly rows: readonly StructureRow[];
  readonly parents: readonly StructureParent[];
  readonly groups: readonly { readonly key: string; readonly name: string; readonly options: readonly StructureOptionView[] }[];
}

export interface StructureResult {
  readonly productIds: readonly string[];
  readonly movedCount: number;
  readonly operationId: string | null;
}

/** What the admin typed over the preview for one variant. */
export interface StructureEdit {
  readonly options?: Readonly<Record<string, string>>;
  readonly nameEn?: string;
  readonly nameAr?: string;
}

export interface StructureForm {
  readonly kind: StructureTargetKind;
  readonly targetProductId: string | null;
  readonly nameEn: string;
  readonly nameAr: string;
  readonly categoryId: string | null;
  readonly keepContent: boolean;
  readonly archiveEmptied: boolean;
  readonly keepLive: boolean;
}

export function isFormComplete(form: StructureForm): boolean {
  return form.kind === 'Existing' ? form.targetProductId !== null : form.kind === 'New' ? form.nameEn.trim() !== '' : true;
}

/** The options as they stand for one variant: what the preview worked out, with what was typed on top. */
export function rowOptions(row: StructureRow, edit: StructureEdit | undefined): Record<string, string> {
  return { ...Object.fromEntries(row.optionsAfter.map((o) => [o.group, o.label])), ...edit?.options };
}

export function toRequest(
  form: StructureForm,
  selection: { readonly variantIds?: readonly string[]; readonly productIds?: readonly string[] },
  edits: Readonly<Record<string, StructureEdit>>,
  plan: StructurePlan | null,
): StructureRequest {
  const item = (variantId: string): StructureItem => {
    const edit = edits[variantId];
    const row = plan?.rows.find((r) => r.variantId === variantId);
    const separate = form.kind === 'Separate';
    return {
      variantId,
      // The server takes a variant's options as a whole, so one typed value brings the others along.
      ...(edit?.options && row && !separate
        ? { options: Object.entries(rowOptions(row, edit)).filter(([, v]) => v.trim()).map(([group, value]) => ({ group, value: value.trim() })) }
        : {}),
      ...(separate && edit?.nameEn?.trim() ? { nameEn: edit.nameEn.trim() } : {}),
      ...(separate && edit?.nameAr?.trim() ? { nameAr: edit.nameAr.trim() } : {}),
    };
  };
  const ids = selection.variantIds?.length ? selection.variantIds : Object.keys(edits);
  return {
    target: form.kind,
    items: ids.map(item),
    ...(selection.productIds?.length ? { productIds: selection.productIds } : {}),
    ...(form.kind === 'Existing' ? { targetProductId: form.targetProductId! } : {}),
    ...(form.kind === 'New'
      ? {
          newParent: {
            nameEn: form.nameEn.trim(),
            ...(form.nameAr.trim() ? { nameAr: form.nameAr.trim() } : {}),
            ...(form.categoryId ? { categoryId: form.categoryId } : {}),
          },
        }
      : {}),
    keepContent: form.keepContent,
    archiveEmptied: form.archiveEmptied,
    keepLive: form.kind !== 'Existing' && form.keepLive,
  };
}
