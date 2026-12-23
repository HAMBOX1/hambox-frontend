import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { MenuItem, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { MultiSelectModule } from 'primeng/multiselect';
import { firstValueFrom } from 'rxjs';

import { PERMISSIONS } from '../../../../core/permissions/permission.constants';
import { PermissionService } from '../../../../core/permissions/permission.service';
import { AdminActionMenuComponent, AdminIconButtonComponent } from '../../../../shared/components/admin';
import { downloadBlob } from '../../../admin/reports/utils/reports-download.util';
import { CatalogExportScope, defaultCatalogPackageOptions } from '../../import-export/models/import-export.model';
import { CatalogImportExportApiService } from '../../import-export/services/catalog-import-export-api.service';
import { CatalogImportExportFacade } from '../../import-export/services/catalog-import-export.facade';

interface SheetAction {
  readonly id: 'template' | 'export' | 'selected' | 'import';
  readonly icon: string;
  readonly labelKey: string;
  readonly run: () => Promise<void> | void;
}

/**
 * Download template / Export / Import for one kind of Excel sheet, for the page that manages those records. The three go through
 * the shared import/export: the template and the export have the same columns, and Import opens the wizard on that sheet.
 */
@Component({
  selector: 'app-catalog-sheet-actions',
  standalone: true,
  imports: [FormsModule, ButtonModule, DialogModule, MultiSelectModule, TranslatePipe, AdminActionMenuComponent, AdminIconButtonComponent],
  providers: [CatalogImportExportFacade],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (menu()) {
      @if (actions().length) {
        <app-admin-action-menu icon="pi pi-file-excel" [items]="menuItems()" [label]="menuLabelKey() | translate" [disabled]="busy()" />
      }
    } @else {
      @for (action of actions(); track action.id) {
        <app-admin-icon-button
          [icon]="action.icon"
          [label]="action.labelKey | translate"
          [loading]="action.id === 'export' && busy()"
          [disabled]="busy()"
          (pressed)="run(action)"
        />
      }
    }
    @if (pickFrom(); as options) {
      <p-dialog
        [header]="'ADMIN.CATALOG_SHEETS.' + entityType().toUpperCase() + '_EXPORT_SELECTED' | translate"
        [visible]="picking()"
        (visibleChange)="picking.set($event)"
        [modal]="true"
        [draggable]="false"
        appendTo="body"
        [style]="{ width: 'min(30rem, 92vw)' }"
      >
        <p-multiselect
          [options]="[...options]"
          optionLabel="label"
          optionValue="id"
          [filter]="true"
          appendTo="body"
          [style]="{ width: '100%' }"
          [placeholder]="'ADMIN.CATALOG_SHEETS.PICK' | translate"
          [ariaLabel]="'ADMIN.CATALOG_SHEETS.PICK' | translate"
          [ngModel]="picked()"
          (ngModelChange)="picked.set($event ?? [])"
        />
        <ng-template #footer>
          <button pButton type="button" icon="pi pi-download" [label]="'ADMIN.CATALOG_SHEETS.PICK_BUTTON' | translate: { count: picked().length }" [disabled]="!picked().length" (click)="exportPicked()"></button>
        </ng-template>
      </p-dialog>
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      gap: inherit;
    }
  `,
})
export class CatalogSheetActionsComponent {
  private readonly facade = inject(CatalogImportExportFacade);
  private readonly api = inject(CatalogImportExportApiService);
  private readonly permissions = inject(PermissionService);
  private readonly messages = inject(MessageService);
  private readonly translate = inject(TranslateService);
  private readonly router = inject(Router);

  readonly entityType = input.required<'Categories' | 'Collections' | 'Pricing' | 'FilterLists'>();
  /** Which products the export covers. Left out for sheets that are not picked through products: all their rows. */
  readonly scope = input<(() => Promise<CatalogExportScope>) | null>(null);
  /** The records an export can be limited to. Left out: only the whole sheet can be exported. */
  readonly pickFrom = input<readonly { readonly id: string; readonly label: string }[] | null>(null);
  /** One button that opens a menu, for a header that is already full. */
  readonly menu = input(false);
  readonly menuLabelKey = input('ADMIN.CATALOG_SHEETS.EXCEL');

  protected readonly picking = signal(false);
  protected readonly picked = signal<string[]>([]);
  protected readonly busy = computed(() => this.facade.exportState().status === 'running');

  protected readonly actions = computed<readonly SheetAction[]>(() => {
    const sheet = this.entityType().toUpperCase();
    const all: readonly SheetAction[] = [
      { id: 'template', icon: 'pi pi-file', labelKey: `ADMIN.CATALOG_SHEETS.${sheet}_TEMPLATE`, run: () => this.downloadTemplate() },
      { id: 'export', icon: 'pi pi-download', labelKey: `ADMIN.CATALOG_SHEETS.${sheet}_EXPORT`, run: () => this.export() },
      ...(this.pickFrom()?.length ? [{ id: 'selected' as const, icon: 'pi pi-list-check', labelKey: `ADMIN.CATALOG_SHEETS.${sheet}_EXPORT_SELECTED`, run: () => this.openPicker() }] : []),
      { id: 'import', icon: 'pi pi-upload', labelKey: `ADMIN.CATALOG_SHEETS.${sheet}_IMPORT`, run: () => this.openImport() },
    ];
    const { Products: products, Categories: categories } = PERMISSIONS.Catalog;
    return all.filter((action) => this.permissions.hasPermission(action.id === 'export' || action.id === 'selected' ? products.Export : products.Import)
      && (action.id !== 'import' || this.entityType() !== 'FilterLists' || this.permissions.hasPermission(categories.Edit)));
  });

  protected readonly menuItems = computed<MenuItem[]>(() =>
    this.actions().map((action) => ({
      label: this.translate.instant(action.labelKey),
      icon: action.icon,
      command: () => this.run(action),
    })),
  );

  constructor() {
    effect(() => {
      const { status, error } = this.facade.exportState();
      if (status === 'done') {
        void this.facade.downloadExport().catch(() => this.fail());
      } else if (status === 'error') {
        this.fail(error);
      }
    });
  }

  protected run(action: SheetAction): void {
    void action.run();
  }

  private openPicker(): void {
    this.picked.set([]);
    this.picking.set(true);
  }

  protected async exportPicked(): Promise<void> {
    this.picking.set(false);
    await this.startExport({ selectAllMatching: false, exportEntireCatalog: false, recordIds: this.picked() });
  }

  private async downloadTemplate(): Promise<void> {
    try {
      downloadBlob(await firstValueFrom(this.api.downloadTemplate(this.entityType())), `${this.entityType().toLowerCase()}-template.xlsx`);
    } catch {
      this.fail();
    }
  }

  private async export(): Promise<void> {
    const pick = this.scope();
    let scope: CatalogExportScope = { selectAllMatching: false, exportEntireCatalog: true };
    try {
      scope = pick ? await pick() : scope;
    } catch {
      this.fail();
      return;
    }

    await this.startExport(scope);
  }

  private async startExport(scope: CatalogExportScope): Promise<void> {
    await this.facade.startExport({
      ...scope,
      entityType: this.entityType(),
      format: 'Xlsx',
      options: {
        ...defaultCatalogPackageOptions(),
        // Cost prices only go into the file for staff who may see them.
        includeSuppliers: this.entityType() === 'Pricing' && this.permissions.hasPermission(PERMISSIONS.Catalog.Inventory.ViewCosts),
      },
      encryptCodes: false,
      passwordProtectPackage: false,
    });
  }

  private openImport(): void {
    void this.router.navigate(['/admin/products/import'], { queryParams: { entity: this.entityType() } });
  }

  private fail(detail?: string | null): void {
    this.messages.add({
      severity: 'error',
      summary: this.translate.instant('ADMIN.CATALOG_SHEETS.FAILED'),
      detail: detail ?? this.translate.instant('ADMIN.CATALOG_TOASTS.TRY_AGAIN'),
      life: 6000,
    });
  }
}
