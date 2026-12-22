import { ChangeDetectionStrategy, Component, effect, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MultiSelectModule } from 'primeng/multiselect';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';
import { firstValueFrom } from 'rxjs';

import { CategoryPickerComponent, MediaPickerComponent } from '../../../../shared/components/admin';
import { extractErrorDetail } from '../../import-export/services/catalog-import-export.facade';
import { CollectionApiService } from '../../services/collection-api.service';
import { FilterDefinition, FilterLibraryApiService } from '../../services/filter-library-api.service';
import { InventoryApiService } from '../../services/inventory-api.service';
import { VariantContent, VariantContentDto, VariantContentField, VariantLimits, setFilter, toggleOwn } from './variant-content.model';

/** What one variant says about itself. Each field either follows the product or is the variant's own. */
@Component({
  selector: 'app-variant-content-dialog',
  standalone: true,
  imports: [
    FormsModule,
    TranslatePipe,
    ButtonModule,
    DialogModule,
    InputNumberModule,
    InputTextModule,
    MultiSelectModule,
    SelectModule,
    TextareaModule,
    CategoryPickerComponent,
    MediaPickerComponent,
  ],
  templateUrl: './variant-content-dialog.component.html',
  styleUrl: './variant-content-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VariantContentDialogComponent {
  private readonly api = inject(InventoryApiService);
  private readonly collectionApi = inject(CollectionApiService);
  private readonly filterApi = inject(FilterLibraryApiService);
  private readonly translate = inject(TranslateService);

  readonly variantId = input<string | null>(null);
  readonly closed = output<void>();
  readonly saved = output<void>();

  protected readonly names = ['nameEn', 'nameAr'] as const;
  protected readonly texts = ['descriptionEn', 'descriptionAr', 'additionalDescriptionAr'] as const;
  protected readonly data = signal<VariantContentDto | null>(null);
  protected readonly own = signal<VariantContent | null>(null);
  protected readonly collections = signal<readonly { id: string; name: string }[]>([]);
  protected readonly filters = signal<readonly FilterDefinition[]>([]);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  constructor() {
    effect(() => {
      const id = this.variantId();
      this.data.set(null);
      this.own.set(null);
      this.error.set(null);
      if (id) {
        void this.load(id);
      }
    });
  }

  private async load(id: string): Promise<void> {
    try {
      const [data, collections, filters] = await Promise.all([
        firstValueFrom(this.api.getVariantContent(id)),
        firstValueFrom(this.collectionApi.getCollections({ pageNumber: 1, pageSize: 200 })),
        firstValueFrom(this.filterApi.list()),
      ]);
      if (this.variantId() === id) {
        this.collections.set(collections.items ?? []);
        this.filters.set(filters);
        this.data.set(data);
        this.own.set(data.own);
      }
    } catch (error) {
      if (this.variantId() === id) {
        this.error.set(extractErrorDetail(error, this.translate.instant('ADMIN.VARIANT_CONTENT.LOAD_FAILED')));
      }
    }
  }

  protected toggle(field: VariantContentField, isOwn: boolean): void {
    this.own.update((own) => toggleOwn(own!, this.data()!.inherited, field, isOwn));
  }

  protected set(change: Partial<VariantContent>): void {
    this.own.update((own) => ({ ...own!, ...change }));
  }

  protected setField(field: VariantContentField, value: string): void {
    this.set({ [field]: value });
  }

  protected setLimits(change: Partial<VariantLimits>): void {
    this.set({ limits: { ...this.own()!.limits!, ...change } });
  }

  protected setFilter(key: string, values: readonly string[] | null): void {
    this.own.update((own) => setFilter(own!, key, values));
  }

  protected toggleFilter(key: string, isOwn: boolean): void {
    this.setFilter(key, isOwn ? (this.data()!.inherited.filters?.[key] ?? []) : null);
  }

  /** What a list field says when it follows the product. */
  protected filterText(filter: FilterDefinition): string {
    const values = this.data()?.inherited.filters?.[filter.key] ?? [];
    return filter.values.filter((v) => values.includes(v.value)).map((v) => v.labelEn).join(', ') || '—';
  }

  protected collectionText(): string {
    const ids = this.data()?.inherited.collectionIds ?? [];
    return this.collections().filter((c) => ids.includes(c.id)).map((c) => c.name).join(', ') || '—';
  }

  protected async save(): Promise<void> {
    const id = this.variantId();
    const own = this.own();
    if (!id || !own || this.saving()) {
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    try {
      await firstValueFrom(this.api.setVariantContent(id, own));
      this.saved.emit();
    } catch (error) {
      this.error.set(extractErrorDetail(error, this.translate.instant('ADMIN.VARIANT_CONTENT.SAVE_FAILED')));
    } finally {
      this.saving.set(false);
    }
  }
}
