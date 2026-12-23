import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { CheckboxModule } from 'primeng/checkbox';
import { MessageService } from 'primeng/api';
import { InputTextModule } from 'primeng/inputtext';
import { PasswordModule } from 'primeng/password';
import { RadioButtonModule } from 'primeng/radiobutton';
import { ToastModule } from 'primeng/toast';

import {
  AdminPageHeaderComponent,
  AdminProgressBarComponent,
  AdminSectionCardComponent,
} from '../../../../../shared/components/admin';
import { adminBreadcrumbs } from '../../../../../shared/components/admin/admin-breadcrumb.helpers';
import { CatalogExportScope, CatalogPackageFormat, CatalogPackageOptions, defaultCatalogPackageOptions } from '../../models/import-export.model';
import { CatalogImportExportFacade } from '../../services/catalog-import-export.facade';


import { TranslatePipe, TranslateService } from '@ngx-translate/core';
type ExportScopeMode = 'entire' | 'filtered' | 'selected';

@Component({
  selector: 'app-catalog-export-page',
  standalone: true,
  imports: [
    FormsModule,
    CheckboxModule,
    InputTextModule,
    PasswordModule,
    RadioButtonModule,
    ToastModule,
    AdminPageHeaderComponent,
    AdminSectionCardComponent,
    AdminProgressBarComponent,
    TranslatePipe,
  ],
  providers: [CatalogImportExportFacade, MessageService],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p-toast />
    <app-admin-page-header
      [title]="'ADMIN.CATALOG_EXPORT.TITLE' | translate"
      [subtitle]="'ADMIN.CATALOG_EXPORT.SUBTITLE' | translate"
      [breadcrumbs]="breadcrumbs"
    />

    <app-admin-section-card [title]="'ADMIN.CATALOG_EXPORT.SCOPE' | translate" [description]="'ADMIN.CATALOG_EXPORT.SCOPE_TEXT' | translate">
      <div class="export-page__radio-group">
        <p-radiobutton name="scope" inputId="scope-entire" value="entire" [ngModel]="scopeMode()" (ngModelChange)="scopeMode.set($event)" />
        <label for="scope-entire">{{ 'ADMIN.CATALOG_EXPORT.ENTIRE' | translate }}</label>
      </div>
      <div class="export-page__radio-group">
        <p-radiobutton name="scope" inputId="scope-filtered" value="filtered" [ngModel]="scopeMode()" (ngModelChange)="scopeMode.set($event)" />
        <label for="scope-filtered">{{ 'ADMIN.CATALOG_EXPORT.FILTERED' | translate }}{{ listScope() ? ' (' + listCount() + ')' : '' }}</label>
      </div>
      @if (scopeMode() === 'selected' || selectedProductIds().length > 0) {
        <div class="export-page__radio-group">
          <p-radiobutton name="scope" inputId="scope-selected" value="selected" [ngModel]="scopeMode()" (ngModelChange)="scopeMode.set($event)" />
          <label for="scope-selected">{{ 'ADMIN.CATALOG_EXPORT.SELECTED' | translate: { count: selectedProductIds().length } }}</label>
        </div>
      }

      @if (scopeMode() === 'filtered' && !listScope()) {
        <div class="export-page__filter-row">
          <input pInputText type="text" [placeholder]="'ADMIN.CATALOG_EXPORT.SEARCH' | translate" [ngModel]="searchTerm()" (ngModelChange)="searchTerm.set($event)" />
        </div>
      }
    </app-admin-section-card>

    <app-admin-section-card [title]="'ADMIN.CATALOG_EXPORT.FORMAT' | translate" [description]="'ADMIN.CATALOG_EXPORT.FORMAT_TEXT' | translate">
      <div class="export-page__radio-group">
        <p-radiobutton name="format" inputId="format-hambox" value="Hambox" [ngModel]="format()" (ngModelChange)="format.set($event)" />
        <label for="format-hambox">{{ 'ADMIN.CATALOG_EXPORT.HAMBOX' | translate }}</label>
      </div>
      <div class="export-page__radio-group">
        <p-radiobutton name="format" inputId="format-xlsx" value="Xlsx" [ngModel]="format()" (ngModelChange)="format.set($event)" />
        <label for="format-xlsx">{{ 'ADMIN.CATALOG_EXPORT.XLSX' | translate }}</label>
      </div>
      <div class="export-page__radio-group">
        <p-radiobutton name="format" inputId="format-csv" value="Csv" [ngModel]="format()" (ngModelChange)="format.set($event)" />
        <label for="format-csv">{{ 'ADMIN.CATALOG_EXPORT.CSV' | translate }}</label>
      </div>
    </app-admin-section-card>

    @if (format() === 'Hambox') {
      <app-admin-section-card [title]="'ADMIN.CATALOG_EXPORT.INCLUDE' | translate" [description]="'ADMIN.CATALOG_EXPORT.INCLUDE_TEXT' | translate">
        <div class="export-page__checkbox-grid">
          <div class="export-page__checkbox-item">
            <p-checkbox [binary]="true" inputId="opt-categories" [ngModel]="options().includeCategories" (ngModelChange)="patchOption('includeCategories', $event)" /> <label for="opt-categories">{{ 'ADMIN.CATALOG_EXPORT.CATEGORIES' | translate }}</label>
            <p class="export-page__checkbox-hint">{{ 'ADMIN.CATALOG_EXPORT.CATEGORIES_HINT' | translate }}</p>
          </div>
          <div class="export-page__checkbox-item">
            <p-checkbox [binary]="true" inputId="opt-variants" [ngModel]="options().includeVariants" (ngModelChange)="patchOption('includeVariants', $event)" /> <label for="opt-variants">{{ 'ADMIN.CATALOG_EXPORT.VARIANTS' | translate }}</label>
            <p class="export-page__checkbox-hint">{{ 'ADMIN.CATALOG_EXPORT.VARIANTS_HINT' | translate }}</p>
          </div>
          <div class="export-page__checkbox-item">
            <p-checkbox [binary]="true" inputId="opt-inventory" [ngModel]="options().includeInventory" [disabled]="options().includeDigitalCodes" (ngModelChange)="patchOption('includeInventory', $event)" /> <label for="opt-inventory">{{ 'ADMIN.CATALOG_EXPORT.INVENTORY' | translate }}</label>
            <p class="export-page__checkbox-hint">{{ 'ADMIN.CATALOG_EXPORT.INVENTORY_HINT' | translate }}</p>
          </div>
          <div class="export-page__checkbox-item">
            <p-checkbox [binary]="true" inputId="opt-codes" [ngModel]="options().includeDigitalCodes" (ngModelChange)="onDigitalCodesChange($event)" /> <label for="opt-codes">{{ 'ADMIN.CATALOG_EXPORT.CODES' | translate }}</label>
            <p class="export-page__checkbox-hint">{{ 'ADMIN.CATALOG_EXPORT.CODES_HINT' | translate }}</p>
          </div>
          <div class="export-page__checkbox-item">
            <p-checkbox [binary]="true" inputId="opt-images" [ngModel]="options().includeImages" (ngModelChange)="patchOption('includeImages', $event)" /> <label for="opt-images">{{ 'ADMIN.CATALOG_EXPORT.IMAGES' | translate }}</label>
            <p class="export-page__checkbox-hint">{{ 'ADMIN.CATALOG_EXPORT.IMAGES_HINT' | translate }}</p>
          </div>
          <div class="export-page__checkbox-item">
            <p-checkbox [binary]="true" inputId="opt-localization" [ngModel]="options().includeLocalization" (ngModelChange)="patchOption('includeLocalization', $event)" /> <label for="opt-localization">{{ 'ADMIN.CATALOG_EXPORT.LOCALIZATION' | translate }}</label>
            <p class="export-page__checkbox-hint">{{ 'ADMIN.CATALOG_EXPORT.LOCALIZATION_HINT' | translate }}</p>
          </div>
          <div class="export-page__checkbox-item">
            <p-checkbox [binary]="true" inputId="opt-suppliers" [ngModel]="options().includeSuppliers" (ngModelChange)="patchOption('includeSuppliers', $event)" /> <label for="opt-suppliers">{{ 'ADMIN.CATALOG_EXPORT.SUPPLIERS' | translate }}</label>
            <p class="export-page__checkbox-hint">{{ 'ADMIN.CATALOG_EXPORT.SUPPLIERS_HINT' | translate }}</p>
          </div>
          <div class="export-page__checkbox-item">
            <p-checkbox [binary]="true" inputId="opt-collections" [ngModel]="options().includeCollections" (ngModelChange)="patchOption('includeCollections', $event)" /> <label for="opt-collections">{{ 'ADMIN.CATALOG_EXPORT.COLLECTIONS' | translate }}</label>
            <p class="export-page__checkbox-hint">{{ 'ADMIN.CATALOG_EXPORT.COLLECTIONS_HINT' | translate }}</p>
          </div>
        </div>
      </app-admin-section-card>

      <app-admin-section-card [title]="'ADMIN.CATALOG_EXPORT.SECURITY' | translate" [description]="'ADMIN.CATALOG_EXPORT.SECURITY_TEXT' | translate">
        <div class="export-page__checkbox-grid">
          <div class="export-page__checkbox-item">
            <p-checkbox [binary]="true" inputId="opt-encrypt" [ngModel]="encryptCodes()" [disabled]="!options().includeDigitalCodes" (ngModelChange)="encryptCodes.set($event)" /> <label for="opt-encrypt">{{ 'ADMIN.CATALOG_EXPORT.ENCRYPT' | translate }}</label>
            <p class="export-page__checkbox-hint">{{ 'ADMIN.CATALOG_EXPORT.ENCRYPT_HINT' | translate }}
              @if (!options().includeDigitalCodes) {
                {{ 'ADMIN.CATALOG_EXPORT.ENCRYPT_OFF' | translate }}
              }
            </p>
          </div>
          <div class="export-page__checkbox-item">
            <p-checkbox [binary]="true" inputId="opt-password" [ngModel]="passwordProtect()" (ngModelChange)="passwordProtect.set($event)" /> <label for="opt-password">{{ 'ADMIN.CATALOG_EXPORT.PROTECT' | translate }}</label>
            <p class="export-page__checkbox-hint">{{ 'ADMIN.CATALOG_EXPORT.PROTECT_HINT' | translate }}</p>
          </div>
        </div>
        @if (encryptCodes() || passwordProtect()) {
          <div class="export-page__filter-row">
            <p-password [ngModel]="packagePassword()" (ngModelChange)="packagePassword.set($event)" [feedback]="false" [toggleMask]="true" [placeholder]="'ADMIN.CATALOG_EXPORT.PASSWORD' | translate" />
          </div>
        }
      </app-admin-section-card>
    }

    <div class="export-page__actions">
      <button type="button" class="export-page__primary-button" [disabled]="exportState().status === 'running'" (click)="startExport()">
        @if (exportState().status === 'running') {
          {{ 'ADMIN.CATALOG_EXPORT.EXPORTING' | translate }}
        } @else {
          {{ 'ADMIN.CATALOG_EXPORT.START' | translate }}
        }
      </button>

      @if (canDownload()) {
        <button type="button" class="export-page__secondary-button" (click)="download()">{{ 'ADMIN.CATALOG_EXPORT.DOWNLOAD' | translate }}</button>
      }
    </div>

    @if (exportState().status === 'running' || exportState().status === 'done') {
      @if (exportState().job; as job) {
        <app-admin-progress-bar
          [percent]="job.progressPercent"
          [label]="(exportState().status === 'done' ? 'ADMIN.CATALOG_EXPORT.COMPLETE' : 'ADMIN.CATALOG_EXPORT.BUILDING') | translate"
        />
      } @else {
        <app-admin-progress-bar [indeterminate]="true" [label]="'ADMIN.CATALOG_EXPORT.STARTING' | translate" />
      }
    }

    @if (exportState().status === 'error') {
      <p class="export-page__error">{{ exportState().error }}</p>
    }
  `,
  styles: `
    .export-page__radio-group {
      display: flex;
      align-items: center;
      gap: 0.625rem;
      margin-bottom: 0.75rem;
    }
    .export-page__filter-row {
      margin: 0.75rem 0;
    }
    .export-page__checkbox-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
      gap: 1rem 1.5rem;
    }
    .export-page__checkbox-item {
      display: grid;
      grid-template-columns: auto 1fr;
      align-content: start;
      align-items: center;
      gap: 0.25rem 0.5rem;
    }
    .export-page__checkbox-hint {
      grid-column: 2;
      margin: 0;
      font-size: 0.8125rem;
      color: var(--admin-text-secondary, var(--admin-text-muted));
    }
    .export-page__actions {
      display: flex;
      gap: 0.75rem;
      margin: 1.5rem 0;
    }
    .export-page__primary-button,
    .export-page__secondary-button {
      padding: 0.625rem 1.5rem;
      border: none;
      border-radius: var(--admin-radius-sm, 8px);
      font-weight: 600;
      cursor: pointer;
    }
    .export-page__primary-button {
      background: var(--admin-accent-green);
      color: var(--color-primary-text-on);
    }
    .export-page__primary-button:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }
    .export-page__secondary-button {
      background: var(--admin-bg-elevated);
      color: var(--admin-text-primary);
      border: 1px solid var(--admin-border-default);
    }
    .export-page__error {
      color: var(--admin-danger, #dc2626);
    }
  `,
})
export class CatalogExportPageComponent implements OnInit {
  private readonly translate = inject(TranslateService);
  private readonly facade = inject(CatalogImportExportFacade);
  private readonly route = inject(ActivatedRoute);
  private readonly messageService = inject(MessageService);

  protected readonly breadcrumbs = adminBreadcrumbs({ label: 'ADMIN.NAV.PRODUCTS', route: '/admin/products' }, { label: 'ADMIN.NAV.PRODUCTS_EXPORT', route: null });

  protected readonly scopeMode = signal<ExportScopeMode>('entire');
  protected readonly searchTerm = signal('');
  protected readonly format = signal<CatalogPackageFormat>('Hambox');
  protected readonly options = signal<CatalogPackageOptions>(defaultCatalogPackageOptions());
  protected readonly encryptCodes = signal(false);
  protected readonly passwordProtect = signal(false);
  protected readonly packagePassword = signal('');
  protected readonly selectedProductIds = signal<readonly string[]>([]);
  /** The filters the products list was showing when Export was pressed. */
  protected readonly listScope = signal<CatalogExportScope | null>(null);
  protected readonly listCount = signal(0);

  protected readonly exportState = this.facade.exportState;
  protected readonly canDownload = computed(() => this.facade.canDownloadExport());

  ngOnInit(): void {
    const { exportScope, exportCount } = (history.state ?? {}) as { exportScope?: CatalogExportScope; exportCount?: number };
    if (exportScope && !exportScope.exportEntireCatalog) {
      if (exportScope.selectAllMatching) {
        this.listScope.set(exportScope);
        this.listCount.set(exportCount ?? 0);
        this.scopeMode.set('filtered');
      } else {
        this.selectedProductIds.set(exportScope.productIds ?? []);
        this.scopeMode.set('selected');
      }
      return;
    }

    const idsParam = this.route.snapshot.queryParamMap.get('productIds');
    if (idsParam) {
      this.selectedProductIds.set(idsParam.split(',').filter(Boolean));
      this.scopeMode.set('selected');
    }
  }

  protected patchOption(key: keyof CatalogPackageOptions, value: boolean): void {
    this.options.update((current) => ({ ...current, [key]: value }));
  }

  protected onDigitalCodesChange(value: boolean): void {
    this.options.update((current) => ({ ...current, includeDigitalCodes: value, includeInventory: value ? true : current.includeInventory }));
    if (!value) {
      this.encryptCodes.set(false);
    }
  }

  protected async startExport(): Promise<void> {
    if ((this.encryptCodes() || this.passwordProtect()) && this.packagePassword().length < 6) {
      this.messageService.add({
        severity: 'error',
        summary: this.translate.instant('ADMIN.CATALOG_TOASTS.PASSWORD_REQUIRED'),
        detail: this.translate.instant('ADMIN.CATALOG_TOASTS.PACKAGE_PASSWORD_HINT'),
        life: 4000,
      });
      return;
    }

    await this.facade.startExport({
      ...(this.scopeMode() === 'filtered' ? (this.listScope() ?? { searchTerm: this.searchTerm() }) : {}),
      productIds: this.scopeMode() === 'selected' ? this.selectedProductIds() : undefined,
      selectAllMatching: this.scopeMode() === 'filtered',
      exportEntireCatalog: this.scopeMode() === 'entire',
      format: this.format(),
      options: this.options(),
      encryptCodes: this.encryptCodes(),
      passwordProtectPackage: this.passwordProtect(),
      packagePassword: this.packagePassword() || undefined,
    });

    if (this.exportState().status === 'error') {
      this.messageService.add({ severity: 'error', summary: this.translate.instant('ADMIN.CATALOG_TOASTS.EXPORT_FAILED'), detail: this.exportState().error ?? '', life: 5000 });
    }
  }

  protected async download(): Promise<void> {
    await this.facade.downloadExport();
  }
}
