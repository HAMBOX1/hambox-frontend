import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { DialogModule } from 'primeng/dialog';
import { PasswordModule } from 'primeng/password';
import { RadioButtonModule } from 'primeng/radiobutton';
import { TableModule } from 'primeng/table';
import { ToastModule } from 'primeng/toast';
import { firstValueFrom, startWith } from 'rxjs';

import { PERMISSIONS } from '../../../../../core/permissions/permission.constants';
import {
  AdminConfirmDialogComponent,
  AdminFileDropzoneComponent,
  AdminPageHeaderComponent,
  AdminProgressBarComponent,
  AdminSectionCardComponent,
  AdminStatusBadgeComponent,
  AdminStepperComponent,
  AdminStepperStep,
} from '../../../../../shared/components/admin';
import { adminBreadcrumbs } from '../../../../../shared/components/admin/admin-breadcrumb.helpers';
import { HasPermissionDirective } from '../../../../../shared/directives/has-permission.directive';
import { CategoryCreateFormComponent } from '../../../components/category-create-form/category-create-form.component';
import { CategoryOption, CreateCategoryRequest } from '../../../models/category.model';
import { CategoryApiService, createCategoryWithHierarchy } from '../../../services/category-api.service';
import { ImportRowResultsComponent } from '../../components/import-row-results/import-row-results.component';
import {
  CatalogDuplicateStrategy,
  CatalogImportEntityType,
  CatalogImportFieldIssue,
  CatalogImportMode,
  CatalogImportRowResult,
  CatalogImportRowStatus,
  IMPORT_WIZARD_STEPS,
  ImportWizardStep,
} from '../../models/import-export.model';
import { CatalogImportExportApiService } from '../../services/catalog-import-export-api.service';
import { CatalogImportExportFacade, extractErrorDetail } from '../../services/catalog-import-export.facade';


import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
interface CorrectionGroup {
  readonly issueType: string;
  readonly entityType: string;
  readonly column: string;
  readonly value: string;
  readonly count: number;
}

const STEPS = [
  { key: 'UPLOAD', icon: 'pi-upload' },
  { key: 'VALIDATE', icon: 'pi-search' },
  { key: 'STRATEGY', icon: 'pi-sliders-h' },
  { key: 'EXECUTE', icon: 'pi-cog' },
  { key: 'SUMMARY', icon: 'pi-check-circle' },
];

// The sheets match the client's files: Categories, Products (parent and variant rows), Pricing and Stock
// (the 'Codes' entity), and the filter lists. The values products have for each filter have their own import under Filters.
const ENTITY_TYPE_OPTIONS: readonly { value: CatalogImportEntityType; hint?: boolean }[] = [
  { value: 'FullPackage' },
  { value: 'Products' },
  { value: 'Categories' },
  { value: 'Pricing' },
  { value: 'Codes' },
  { value: 'Collections', hint: true },
  { value: 'FilterLists', hint: true },
];

/** The fields the server can replace in the uploaded rows ("Map to existing"); any other problem is fixed in the file. */
const CORRECTABLE: ReadonlySet<string> = new Set([
  'Category.ParentSlug', 'Category.Slug', 'Collection.ParentName',
  'Product.CategorySlug', 'Product.AdditionalCategorySlugs', 'Product.CollectionNames', 'Product.SKU',
  'VariantGroup.ProductImportKey', 'VariantGroup.ParentKey', 'VariantGroup.GroupKey',
  'VariantOption.ProductImportKey', 'VariantOption.GroupKey', 'VariantOption.Value',
  'Variant.ProductImportKey', 'Variant.SelectedOptionPairs', 'Variant.SelectedOptionValues', 'Variant.Sku',
  'Code.VariantSku', 'Price.SKU', 'SupplierMapping.ProductImportKey', 'SupplierMapping.SupplierCode',
]);

@Component({
  selector: 'app-catalog-import-wizard-page',
  standalone: true,
  imports: [
    FormsModule,
    DialogModule,
    PasswordModule,
    RadioButtonModule,
    TableModule,
    ToastModule,
    AdminConfirmDialogComponent,
    AdminFileDropzoneComponent,
    AdminPageHeaderComponent,
    AdminProgressBarComponent,
    AdminSectionCardComponent,
    AdminStatusBadgeComponent,
    AdminStepperComponent,
    CategoryCreateFormComponent,
    HasPermissionDirective,
    ImportRowResultsComponent,
    RouterLink,
    TranslatePipe,
  ],
  providers: [CatalogImportExportFacade, MessageService],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p-toast />
    <app-admin-page-header
      [title]="'ADMIN.CATALOG_IMPORT.TITLE' | translate"
      [subtitle]="'ADMIN.CATALOG_IMPORT.SUBTITLE' | translate"
      [breadcrumbs]="breadcrumbs"
    />

    <app-admin-section-card [padded]="true">
      <app-admin-stepper [steps]="stepLabels()" [activeIndex]="activeIndex()" />
    </app-admin-section-card>

    @switch (state().step) {
      @case ('upload') {
        <app-admin-section-card [title]="'ADMIN.CATALOG_IMPORT.UPLOAD_TITLE' | translate" [description]="'ADMIN.CATALOG_IMPORT.UPLOAD_TEXT' | translate">
          <div class="wizard__entity-picker">
            @for (option of entityTypeOptions; track option.value) {
              <div class="wizard__radio-group">
                <p-radiobutton
                  name="entityType"
                  [inputId]="'entity-' + option.value"
                  [value]="option.value"
                  [ngModel]="state().entityType"
                  (ngModelChange)="facade.setEntityType($event)"
                />
                <label [for]="'entity-' + option.value">
                  {{ 'ADMIN.CATALOG_IMPORT.KIND.' + option.value | translate }}
                  @if (option.hint) {
                    <span class="wizard__entity-hint">{{ 'ADMIN.CATALOG_IMPORT.KIND_HINT.' + option.value | translate }}</span>
                  }
                </label>
              </div>
            }
          </div>

          @if (state().entityType !== 'FullPackage') {
            <button type="button" class="wizard__link-button" (click)="downloadTemplate()">
              {{ 'ADMIN.CATALOG_IMPORT.TEMPLATE' | translate: { kind: ('ADMIN.CATALOG_IMPORT.KIND.' + state().entityType | translate) } }}
            </button>
          }

          <div class="wizard__password-row">
            <p-password
              [ngModel]="state().packagePassword"
              (ngModelChange)="facade.setPackagePassword($event)"
              [feedback]="false"
              [toggleMask]="true"
              [placeholder]="'ADMIN.CATALOG_IMPORT.PASSWORD' | translate"
            />
          </div>

          <app-admin-file-dropzone
            [accept]="acceptFor(state().entityType)"
            [hint]="'ADMIN.CATALOG_IMPORT.ACCEPTS' | translate"
            [disabled]="state().loading"
            (fileSelected)="onFileSelected($event)"
          />

          @if (state().loading) {
            <app-admin-progress-bar [indeterminate]="true" [label]="'ADMIN.CATALOG_IMPORT.UPLOADING' | translate" />
          }
        </app-admin-section-card>
      }

      @case ('validate') {
        <app-admin-section-card [title]="'ADMIN.CATALOG_IMPORT.VALIDATE_TITLE' | translate" [description]="'ADMIN.CATALOG_IMPORT.VALIDATE_TEXT' | translate">
          @if (state().validation; as report) {
            <div class="wizard__summary-counts">
              <span class="wizard__count wizard__count--new">{{ 'ADMIN.CATALOG_IMPORT.COUNT.NEW' | translate: { count: report.newCount } }}</span>
              <span class="wizard__count wizard__count--updated">{{ 'ADMIN.CATALOG_IMPORT.COUNT.UPDATED' | translate: { count: report.updatedCount } }}</span>
              <span class="wizard__count wizard__count--duplicate">{{ 'ADMIN.CATALOG_IMPORT.COUNT.UNCHANGED' | translate: { count: report.duplicateCount } }}</span>
              <span class="wizard__count wizard__count--invalid">{{ 'ADMIN.CATALOG_IMPORT.COUNT.INVALID' | translate: { count: report.invalidCount } }}</span>
              @if (report.moveCount != null) {
                <span class="wizard__count wizard__count--move">{{ 'ADMIN.CATALOG_IMPORT.COUNT.MOVE' | translate: { count: report.moveCount } }}</span>
              }
              @if (report.replaceCount != null) {
                <span class="wizard__count wizard__count--replace">{{ 'ADMIN.CATALOG_IMPORT.COUNT.REPLACE' | translate: { count: report.replaceCount } }}</span>
              }
              @if (report.skipCount != null) {
                <span class="wizard__count wizard__count--skip">{{ 'ADMIN.CATALOG_IMPORT.COUNT.SKIP' | translate: { count: report.skipCount } }}</span>
              }
              @if (report.removedCount) {
                <span class="wizard__count wizard__count--invalid">{{ 'ADMIN.CATALOG_IMPORT.COUNT.REMOVED' | translate: { count: report.removedCount } }}</span>
              }
            </div>

            @if (report.warnings.length > 0) {
              <ul class="wizard__warnings">
                @for (warning of report.warnings; track warning) {
                  <li dir="auto">{{ warning }}</li>
                }
              </ul>
            }

            @if (correctionGroups().length > 0) {
              <div class="wizard__corrections">
                <h4>{{ 'ADMIN.CATALOG_IMPORT.CORRECTIONS' | translate }}</h4>
                <p class="wizard__corrections-hint">
                  {{ 'ADMIN.CATALOG_IMPORT.CORRECTIONS_TEXT' | translate }}
                </p>
                @for (group of correctionGroups(); track group.issueType + group.column + group.value) {
                  <div class="wizard__correction-row">
                    <span class="wizard__correction-label">
                      {{ 'ADMIN.CATALOG_IMPORT.ISSUE.' + group.issueType | translate }}: <strong><bdi>{{ group.value }}</bdi></strong>
                      {{ 'ADMIN.CATALOG_IMPORT.TIMES' | translate: { count: group.count } }}
                    </span>
                    <input
                      type="text"
                      class="wizard__correction-input"
                      [attr.list]="listIdFor(group.issueType)"
                      [(ngModel)]="correctionInputs[group.issueType + '|' + group.column + '|' + group.value]"
                      [placeholder]="group.value"
                    />
                    @if (listIdFor(group.issueType); as listId) {
                      <datalist [id]="listId">
                        @for (option of lookupOptionsFor(group.issueType); track option.value) {
                          <option [value]="option.value">{{ option.label }}</option>
                        }
                      </datalist>
                    }
                    @if (group.issueType === 'UnknownCollection') {
                      <label class="wizard__correction-create-new">
                        <input
                          type="checkbox"
                          [(ngModel)]="correctionCreateNew[group.issueType + '|' + group.column + '|' + group.value]"
                        />
                        {{ 'ADMIN.CATALOG_IMPORT.CREATE_NEW' | translate }}
                      </label>
                    }
                    <button
                      type="button"
                      class="wizard__secondary-button"
                      (click)="applyCorrection(group)"
                    >
                      {{ 'ADMIN.CATALOG_IMPORT.MAP' | translate: { count: group.count } }}
                    </button>
                    @if (group.issueType === 'UnknownCategory' && group.value.includes('>')) {
                      <button type="button" class="wizard__secondary-button" (click)="createPath(group)">{{ 'ADMIN.CATALOG_IMPORT.CREATE_LEVELS' | translate }}</button>
                    } @else if (group.issueType === 'UnknownCategory') {
                      <button
                        type="button"
                        class="wizard__secondary-button"
                        (click)="openCategoryCreateDialog(group)"
                      >
                        {{ 'ADMIN.CATALOG_IMPORT.CREATE_CATEGORY' | translate }}
                      </button>
                    }
                  </div>
                }
              </div>
            }

            <div class="wizard__row-filters">
              <button type="button" class="wizard__filter-chip" [class.wizard__filter-chip--active]="rowFilter() === 'all'" (click)="rowFilter.set('all')">
                {{ 'ADMIN.CATALOG_IMPORT.SHOW.ALL' | translate: { count: report.rows.length } }}
              </button>
              <button type="button" class="wizard__filter-chip" [class.wizard__filter-chip--active]="rowFilter() === 'errors'" (click)="rowFilter.set('errors')">
                {{ 'ADMIN.CATALOG_IMPORT.SHOW.ERRORS' | translate: { count: report.invalidCount } }}
              </button>
              <button type="button" class="wizard__filter-chip" [class.wizard__filter-chip--active]="rowFilter() === 'unchanged'" (click)="rowFilter.set('unchanged')">
                {{ 'ADMIN.CATALOG_IMPORT.SHOW.UNCHANGED' | translate: { count: report.duplicateCount } }}
              </button>
            </div>

            <p-table [value]="[...filteredRows()]" [paginator]="true" [rows]="20" [scrollable]="true">
              <ng-template #header>
                <tr>
                  <th>{{ 'ADMIN.CATALOG_IMPORT.COL.ROW' | translate }}</th>
                  <th>{{ 'ADMIN.CATALOG_IMPORT.COL.ENTITY' | translate }}</th>
                  <th>{{ 'ADMIN.CATALOG_IMPORT.COL.LABEL' | translate }}</th>
                  <th>{{ 'ADMIN.CATALOG_IMPORT.COL.STATUS' | translate }}</th>
                  <th>{{ 'ADMIN.CATALOG_IMPORT.COL.CHANGES' | translate }}</th>
                  <th>{{ 'ADMIN.CATALOG_IMPORT.COL.ERRORS' | translate }}</th>
                  <th>{{ 'ADMIN.CATALOG_IMPORT.COL.DUPLICATE' | translate }}</th>
                </tr>
              </ng-template>
              <ng-template #body let-row>
                <tr>
                  <td>{{ row.rowNumber }}</td>
                  <td>{{ 'ADMIN.CATALOG_IMPORT.ENTITY.' + row.entityType | translate }}</td>
                  <td><bdi>{{ row.label }}</bdi></td>
                  <td><app-admin-status-badge [label]="'ADMIN.CATALOG_IMPORT.STATUS.' + row.status | translate" [tone]="toneFor(row.status)" /></td>
                  <td>
                    @let changes = row.changes;
                    @if (changes?.length) {
                      <div class="wizard__changes">
                        @for (change of changes ?? []; track $index) {
                          <span class="wizard__change">
                            <strong><bdi>{{ change.field }}</bdi></strong>
                            <bdi>{{ change.before || '—' }}</bdi> {{ 'ADMIN.CATALOG_IMPORT.ARROW' | translate }} <bdi>{{ change.after || '—' }}</bdi>
                          </span>
                        }
                      </div>
                    } @else {
                      <span class="wizard__muted">—</span>
                    }
                  </td>
                  <td><span dir="auto">{{ row.errors.join(' ') }}</span></td>
                  <td>
                    @if (hasDuplicateSku(row)) {
                      <div class="wizard__row-override">
                        <button type="button" class="wizard__chip-button" [class.wizard__chip-button--active]="rowOverrideFor(row) === 'Update'" (click)="setRowOverride(row, 'Update')">{{ 'ADMIN.CATALOG_IMPORT.DUPLICATE_UPDATE' | translate }}</button>
                        <button type="button" class="wizard__chip-button" [class.wizard__chip-button--active]="rowOverrideFor(row) === 'Rename'" (click)="setRowOverride(row, 'Rename')">{{ 'ADMIN.CATALOG_IMPORT.DUPLICATE_RENAME' | translate }}</button>
                        <button type="button" class="wizard__chip-button" [class.wizard__chip-button--active]="rowOverrideFor(row) === 'Skip'" (click)="setRowOverride(row, 'Skip')">{{ 'ADMIN.CATALOG_IMPORT.DUPLICATE_SKIP' | translate }}</button>
                      </div>
                    }
                  </td>
                </tr>
              </ng-template>
            </p-table>

            <div class="wizard__actions">
              <button type="button" class="wizard__secondary-button" (click)="backToUpload()">{{ 'ADMIN.CATALOG_IMPORT.BACK' | translate }}</button>
              <button type="button" class="wizard__primary-button" (click)="facade.goToStep('strategy')">{{ 'ADMIN.CATALOG_IMPORT.NEXT' | translate }}</button>
            </div>
          } @else {
            <div class="wizard__actions">
              <button type="button" class="wizard__secondary-button" (click)="backToUpload()">{{ 'ADMIN.CATALOG_IMPORT.BACK' | translate }}</button>
              <button type="button" class="wizard__primary-button" (click)="facade.runValidation()">{{ 'ADMIN.CATALOG_IMPORT.RETRY' | translate }}</button>
            </div>
          }
        </app-admin-section-card>
      }

      @case ('strategy') {
        @if (!wholeFileOnly()) {
        <app-admin-section-card [title]="'ADMIN.CATALOG_IMPORT.MODE_TITLE' | translate" [description]="'ADMIN.CATALOG_IMPORT.MODE_TEXT' | translate">
          @for (option of modeOptions; track option) {
            <div class="wizard__radio-group">
              <p-radiobutton
                name="mode"
                [inputId]="'mode-' + option"
                [value]="option"
                [ngModel]="state().mode"
                (ngModelChange)="facade.setMode($event)"
              />
              <label [for]="'mode-' + option"><strong>{{ 'ADMIN.CATALOG_IMPORT.MODE.' + option | translate }}</strong> — {{ 'ADMIN.CATALOG_IMPORT.MODE_HINT.' + option | translate }}</label>
            </div>
          }
        </app-admin-section-card>

        <app-admin-section-card [title]="'ADMIN.CATALOG_IMPORT.STRATEGY_TITLE' | translate" [description]="'ADMIN.CATALOG_IMPORT.STRATEGY_TEXT' | translate">
          @for (option of strategyOptions; track option) {
            <div class="wizard__radio-group">
              <p-radiobutton
                name="strategy"
                [inputId]="'strategy-' + option"
                [value]="option"
                [ngModel]="state().strategy"
                (ngModelChange)="facade.setStrategy($event)"
              />
              <label [for]="'strategy-' + option">
                <strong>{{ 'ADMIN.CATALOG_IMPORT.STRATEGY.' + option | translate }}</strong> — {{ 'ADMIN.CATALOG_IMPORT.STRATEGY_HINT.' + option | translate }}
              </label>
            </div>
          }
        </app-admin-section-card>
        }

        <app-admin-section-card [padded]="true">
          @if (state().loading) {
            <app-admin-progress-bar [indeterminate]="true" [label]="'ADMIN.CATALOG_IMPORT.CHECKING' | translate" />
          } @else if (state().validation; as report) {
            <p class="wizard__plan" data-testid="import-plan">{{ 'ADMIN.CATALOG_IMPORT.PLAN' | translate: { plan: planText() } }}</p>
            @if (report.invalidCount > 0) {
              <p class="wizard__error">
                {{ 'ADMIN.CATALOG_IMPORT.HAS_ERRORS' | translate: { count: report.invalidCount } }}
                {{ (wholeFileOnly() ? 'ADMIN.CATALOG_IMPORT.WHOLE_ONLY' : 'ADMIN.CATALOG_IMPORT.FIX_OR_PARTIAL') | translate }}
              </p>
              @if (!wholeFileOnly()) {
              <label class="wizard__correction-create-new">
                <input
                  type="checkbox"
                  data-testid="allow-partial"
                  [ngModel]="state().allowPartial"
                  (ngModelChange)="facade.setAllowPartial($event)"
                />
                {{ 'ADMIN.CATALOG_IMPORT.ALLOW_PARTIAL' | translate: { count: report.invalidCount } }}
              </label>
              }
            }
          }
          <div class="wizard__actions">
            <button type="button" class="wizard__secondary-button" (click)="facade.goToStep('validate')">{{ 'ADMIN.CATALOG_IMPORT.BACK' | translate }}</button>
            <button
              type="button"
              class="wizard__primary-button"
              data-testid="execute-import"
              [disabled]="!canExecute()"
              (click)="confirmExecuteDialogOpen.set(true)"
            >
              {{ 'ADMIN.CATALOG_IMPORT.EXECUTE' | translate }}
            </button>
          </div>
        </app-admin-section-card>
      }

      @case ('execute') {
        <app-admin-section-card [title]="'ADMIN.CATALOG_IMPORT.EXECUTE_TITLE' | translate" [description]="'ADMIN.CATALOG_IMPORT.EXECUTE_TEXT' | translate">
          @if (state().executeJob; as job) {
            <app-admin-progress-bar [percent]="job.progressPercent" [label]="'ADMIN.CATALOG_IMPORT.IMPORTING' | translate" />
          } @else {
            <app-admin-progress-bar [indeterminate]="true" [label]="'ADMIN.CATALOG_IMPORT.IMPORTING' | translate" />
          }
        </app-admin-section-card>
      }

      @case ('summary') {
        <app-admin-section-card [title]="'ADMIN.CATALOG_IMPORT.SUMMARY_TITLE' | translate" [description]="'ADMIN.CATALOG_IMPORT.SUMMARY_TEXT' | translate">
          @if (state().executeJob; as job) {
            @if (job.status === 'Completed' && job.summary; as summary) {
              <div class="wizard__summary-counts">
                <span class="wizard__count wizard__count--new">{{ 'ADMIN.CATALOG_IMPORT.DONE.CREATED' | translate: { count: summary.createdCount } }}</span>
                <span class="wizard__count wizard__count--updated">{{ 'ADMIN.CATALOG_IMPORT.DONE.UPDATED' | translate: { count: summary.updatedCount } }}</span>
                @if (summary.movedCount) {
                  <span class="wizard__count wizard__count--move">{{ 'ADMIN.CATALOG_IMPORT.DONE.MOVED' | translate: { count: summary.movedCount } }}</span>
                }
                @if (summary.replacedCount) {
                  <span class="wizard__count wizard__count--replace">{{ 'ADMIN.CATALOG_IMPORT.DONE.REPLACED' | translate: { count: summary.replacedCount } }}</span>
                }
                @if (summary.removedCount) {
                  <span class="wizard__count wizard__count--invalid">{{ 'ADMIN.CATALOG_IMPORT.DONE.REMOVED' | translate: { count: summary.removedCount } }}</span>
                }
                <span class="wizard__count wizard__count--duplicate">{{ 'ADMIN.CATALOG_IMPORT.DONE.SKIPPED' | translate: { count: summary.skippedCount } }}</span>
                <span class="wizard__count wizard__count--invalid">{{ 'ADMIN.CATALOG_IMPORT.DONE.FAILED' | translate: { count: summary.failedCount } }}</span>
              </div>

              @if (summary.newVariantGroups && summary.newVariantGroups.length > 0) {
                <p class="wizard__summary-subheading">{{ 'ADMIN.CATALOG_IMPORT.NEW_GROUPS' | translate }}</p>
                <ul class="wizard__warnings">
                  @for (group of summary.newVariantGroups; track group) {
                    <li>{{ group }}</li>
                  }
                </ul>
              }

              @if (job.resultFileName) {
                <app-import-row-results [jobId]="job.id" />
              } @else if (summary.errors.length > 0) {
                <ul class="wizard__warnings">
                  @for (error of summary.errors; track $index) {
                    <li dir="auto">{{ error }}</li>
                  }
                </ul>
              }
            } @else {
              <p class="wizard__error">{{ 'ADMIN.CATALOG_IMPORT.FAILED' | translate: { message: job.errorMessage } }}</p>
            }
          }

          <div class="wizard__actions">
            <button type="button" class="wizard__primary-button" (click)="startOver()">{{ 'ADMIN.CATALOG_IMPORT.ANOTHER' | translate }}</button>
            @if (state().executeJob?.resultFileName) {
              <button type="button" class="wizard__secondary-button" (click)="facade.downloadImportReport()">{{ 'ADMIN.CATALOG_IMPORT.DOWNLOAD_RESULT' | translate }}</button>
            }
            @if (state().executeJob; as job) {
              @if (job.status === 'Completed') {
                <a *hamboxHasPermission="permissions.Catalog.History.View" class="wizard__secondary-button" [routerLink]="['/admin/catalog-history']" [queryParams]="{ job: job.id }">{{ 'ADMIN.CATALOG_IMPORT.OPEN_HISTORY' | translate }}</a>
              }
            }
          </div>
        </app-admin-section-card>
      }
    }

    @if (state().error) {
      <p class="wizard__error">{{ state().error }}</p>
    }

    <app-admin-confirm-dialog
      [visible]="confirmExecuteDialogOpen()"
      [title]="'ADMIN.CATALOG_IMPORT.CONFIRM_TITLE' | translate"
      [message]="confirmMessage()"
      confirmLabel="ADMIN.CATALOG_IMPORT.EXECUTE"
      (visibleChange)="confirmExecuteDialogOpen.set($event)"
      (confirmed)="onConfirmExecute()"
    />

    <p-dialog
      [header]="'ADMIN.CATALOG_IMPORT.CREATE_CATEGORY' | translate"
      [visible]="categoryDialogOpen()"
      (visibleChange)="onCategoryDialogVisibleChange($event)"
      [modal]="true"
      [style]="{ width: '32rem' }"
      [dismissableMask]="false"
    >
      <app-category-create-form
        mode="create"
        [submitting]="categoryDialogSubmitting()"
        [serverError]="categoryDialogError()"
        [resetToken]="categoryDialogResetToken()"
        [parentOptions]="categoryParentOptions()"
        [initialNameEn]="categoryDialogInitialName()"
        (submitted)="onCategoryCreateSubmit($event)"
        (cancelled)="closeCategoryDialog()"
      />
      <div class="wizard__category-image-picker">
        <span class="wizard__category-image-label">{{ 'ADMIN.CATALOG_IMPORT.CATEGORY_IMAGE' | translate }}</span>
        <app-admin-file-dropzone accept="image/*" [hint]="'ADMIN.CATALOG_IMPORT.CATEGORY_IMAGE_HINT' | translate" (fileSelected)="onCategoryImageSelected($event)" />
        @if (categoryDialogImageFile(); as file) {
          <span class="wizard__category-image-name">{{ file.name }}</span>
        }
      </div>
    </p-dialog>
  `,
  styles: `
    .wizard__entity-picker,
    .wizard__radio-group {
      margin-bottom: 0.75rem;
    }
    .wizard__radio-group {
      display: flex;
      align-items: flex-start;
      gap: 0.625rem;
    }
    .wizard__entity-hint {
      display: block;
      font-size: var(--admin-type-caption, 0.75rem);
      color: var(--admin-text-secondary);
    }
    .wizard__password-row {
      margin-bottom: 1rem;
    }
    .wizard__link-button {
      display: inline-block;
      margin: 0.5rem 0 1.25rem;
      padding: 0;
      border: none;
      background: none;
      color: var(--admin-accent-green);
      font-weight: 600;
      text-decoration: underline;
      cursor: pointer;
    }
    .wizard__summary-counts {
      display: flex;
      flex-wrap: wrap;
      gap: 0.75rem;
      margin-bottom: 1rem;
    }
    .wizard__count {
      padding: 0.375rem 0.875rem;
      border-radius: 9999px;
      background: var(--admin-bg-elevated);
      font-weight: 600;
      font-size: var(--admin-type-caption, 0.8125rem);
    }
    .wizard__count--new { color: var(--admin-success, #16a34a); }
    .wizard__count--updated { color: var(--admin-info, #2563eb); }
    .wizard__count--duplicate { color: var(--admin-text-secondary); }
    .wizard__count--invalid { color: var(--admin-danger, #dc2626); }
    .wizard__count--move { color: var(--admin-info, #2563eb); }
    .wizard__count--replace { color: var(--admin-warning, #d97706); }
    .wizard__count--skip { color: var(--admin-text-secondary); }
    .wizard__changes {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
    }
    .wizard__change {
      font-size: var(--admin-type-caption, 0.75rem);
      color: var(--admin-text-secondary);
      white-space: nowrap;
    }
    .wizard__change strong {
      margin-inline-end: 0.375rem;
      color: var(--admin-text-primary);
    }
    .wizard__muted {
      color: var(--admin-text-secondary);
    }
    .wizard__warnings {
      margin: 0 0 1rem;
      padding-inline-start: 1.25rem;
      color: var(--admin-text-secondary);
    }
    .wizard__summary-subheading {
      margin: 0 0 0.375rem;
      font-weight: 600;
      font-size: var(--admin-type-caption, 0.8125rem);
      color: var(--admin-text-secondary);
    }
    .wizard__row-filters {
      display: flex;
      gap: 0.5rem;
      margin-bottom: 0.75rem;
    }
    .wizard__filter-chip {
      padding: 0.375rem 0.875rem;
      border-radius: 9999px;
      border: 1px solid var(--admin-border-default);
      background: var(--admin-bg-elevated);
      color: var(--admin-text-secondary);
      font-weight: 600;
      font-size: var(--admin-type-caption, 0.8125rem);
      cursor: pointer;
    }
    .wizard__filter-chip--active {
      background: var(--admin-accent-green);
      border-color: var(--admin-accent-green);
      color: #fff;
    }
    .wizard__actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.75rem;
      margin-top: 1.25rem;
    }
    .wizard__primary-button,
    .wizard__secondary-button {
      padding: 0.625rem 1.5rem;
      border: none;
      font: inherit;
      font-size: 0.875rem;
      border-radius: var(--admin-radius-sm, 8px);
      font-weight: 600;
      cursor: pointer;
      text-decoration: none;
    }
    .wizard__primary-button {
      background: var(--admin-accent-green);
      color: var(--color-primary-text-on);
    }
    .wizard__secondary-button {
      background: var(--admin-bg-elevated);
      color: var(--admin-text-primary);
      border: 1px solid var(--admin-border-default);
    }
    .wizard__primary-button:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
    .wizard__error {
      color: var(--admin-danger, #dc2626);
    }
    .wizard__corrections {
      margin-bottom: 1rem;
      padding: 1rem;
      border: 1px solid var(--admin-border-default);
      border-radius: var(--admin-radius-sm, 8px);
      background: var(--admin-bg-elevated);
    }
    .wizard__corrections h4 {
      margin: 0 0 0.75rem;
    }
    .wizard__corrections-hint {
      margin: 0 0 0.875rem;
      color: var(--admin-text-secondary);
      font-size: var(--admin-type-caption, 0.8125rem);
    }
    .wizard__correction-row {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      margin-bottom: 0.5rem;
      flex-wrap: wrap;
    }
    .wizard__correction-label {
      flex: 1 1 auto;
      min-width: 12rem;
    }
    .wizard__correction-input {
      padding: 0.375rem 0.625rem;
      border-radius: var(--admin-radius-sm, 6px);
      border: 1px solid var(--admin-border-default);
      background: var(--admin-bg-elevated);
      color: var(--admin-text-primary);
    }
    .wizard__correction-create-new {
      display: flex;
      align-items: center;
      gap: 0.375rem;
      font-size: var(--admin-type-caption, 0.8125rem);
      color: var(--admin-text-secondary);
      cursor: pointer;
      white-space: nowrap;
    }
    .wizard__row-override {
      display: flex;
      gap: 0.375rem;
      flex-wrap: wrap;
    }
    .wizard__chip-button {
      padding: 0.25rem 0.625rem;
      border-radius: 9999px;
      border: 1px solid var(--admin-border-default);
      background: var(--admin-bg-elevated);
      color: var(--admin-text-secondary);
      font-size: var(--admin-type-caption, 0.75rem);
      cursor: pointer;
    }
    .wizard__chip-button--active {
      background: var(--admin-accent-green);
      border-color: var(--admin-accent-green);
      color: #fff;
    }
    .wizard__category-image-picker {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      margin-top: 1rem;
      padding-top: 1rem;
      border-top: 1px solid var(--admin-border-default);
    }
    .wizard__category-image-label {
      font-weight: 600;
      font-size: var(--admin-type-caption, 0.8125rem);
      color: var(--admin-text-secondary);
    }
    .wizard__category-image-name {
      font-size: var(--admin-type-caption, 0.8125rem);
      color: var(--admin-text-secondary);
    }
  `,
})
export class CatalogImportWizardPageComponent {
  private readonly translate = inject(TranslateService);
  protected readonly facade = inject(CatalogImportExportFacade);
  private readonly api = inject(CatalogImportExportApiService);
  private readonly categoryApi = inject(CategoryApiService);
  private readonly messageService = inject(MessageService);

  protected readonly breadcrumbs = adminBreadcrumbs({ label: 'ADMIN.NAV.PRODUCTS', route: '/admin/products' }, { label: 'ADMIN.NAV.PRODUCTS_IMPORT', route: null });
  protected readonly permissions = PERMISSIONS;
  // Re-evaluates the texts put together here whenever the language changes.
  private readonly language = toSignal(this.translate.onLangChange.pipe(startWith(null)));
  protected readonly stepLabels = computed<readonly AdminStepperStep[]>(() => STEPS.map(({ key, icon }) => ({ label: this.text(`STEPS.${key}`), icon })));
  protected readonly entityTypeOptions = ENTITY_TYPE_OPTIONS;
  protected readonly strategyOptions: readonly CatalogDuplicateStrategy[] = ['Skip', 'Update', 'Rename'];
  protected readonly modeOptions: readonly CatalogImportMode[] = ['Upsert', 'UpdateOnly', 'CreateOnly'];
  protected readonly state = this.facade.importState;

  /** What pressing Execute does, in the counts of the current preview. */
  protected readonly planText = computed(() => {
    const report = this.state().validation;
    const list = (counts: readonly (readonly [string, number | undefined])[]) =>
      counts.filter(([, count]) => !!count).map(([key, count]) => this.text(`DO.${key}`, { count })).join(this.text('COMMA'));
    const parts = list([
      ['CREATE', report?.newCount],
      ['UPDATE', report?.updatedCount],
      ['MOVE', report?.moveCount],
      ['REPLACE', report?.replaceCount],
      ['REMOVE', report?.removedCount],
    ]);
    const left = list([
      ['UNCHANGED', (report?.duplicateCount ?? 0) + (report?.skipCount ?? 0)],
      ['LEFT_OUT', report?.invalidCount],
    ]);
    return (parts || this.text('DO.NOTHING')) + (left ? ` (${left})` : '');
  });

  protected readonly confirmMessage = computed(() =>
    `${this.text('PLAN', { plan: this.planText() })} ${this.text(this.state().entityType === 'Codes' ? 'UNDO_CODES_NOTE' : 'UNDO_NOTE')}`);

  protected readonly canExecute = computed(() => {
    const { loading, validation, allowPartial } = this.state();
    return !loading && !!validation && (validation.invalidCount === 0 || (allowPartial && !this.wholeFileOnly()));
  });

  /** Filter lists follow the operation of each row and run whole or not at all, so the choices of the other sheets do not apply. */
  protected readonly wholeFileOnly = computed(() => this.state().entityType === 'FilterLists');
  protected readonly lookups = this.facade.lookups;
  protected readonly activeIndex = computed(() => IMPORT_WIZARD_STEPS.indexOf(this.state().step as ImportWizardStep));

  protected readonly rowFilter = signal<'all' | 'errors' | 'unchanged'>('all');
  protected readonly filteredRows = computed(() => {
    const rows = this.state().validation?.rows ?? [];
    switch (this.rowFilter()) {
      case 'errors':
        return rows.filter((row) => row.status === 'Invalid');
      case 'unchanged':
        return rows.filter((row) => row.status === 'Duplicate');
      default:
        return rows;
    }
  });

  /** Bad values sharing the same (entityType, column, value) collapsed into one "apply to all" action instead of one control per row. */
  protected readonly correctionGroups = computed<CorrectionGroup[]>(() => {
    const rows = this.state().validation?.rows ?? [];
    const groups = new Map<string, CorrectionGroup>();
    for (const row of rows) {
      for (const issue of row.fieldIssues) {
        if (!CORRECTABLE.has(`${row.entityType}.${issue.column}`) || issue.issueType.startsWith('Duplicate')) {
          continue;
        }

        const key = `${issue.issueType}|${row.entityType}|${issue.column}|${issue.value}`;
        const existing = groups.get(key);
        if (existing) {
          groups.set(key, { ...existing, count: existing.count + 1 });
        } else {
          groups.set(key, { issueType: issue.issueType, entityType: row.entityType, column: issue.column, value: issue.value, count: 1 });
        }
      }
    }

    return [...groups.values()];
  });

  /** Keyed by `${issueType}|${column}|${value}` — holds the admin's typed replacement before "Apply to all" is clicked. */
  protected readonly correctionInputs: Record<string, string> = {};

  protected readonly confirmExecuteDialogOpen = signal(false);

  constructor() {
    void this.facade.loadLookups();

    // A link such as /admin/products/import?entity=Categories opens the wizard with that kind of file already chosen.
    const requested = inject(ActivatedRoute).snapshot.queryParamMap.get('entity');
    const known = ENTITY_TYPE_OPTIONS.find((option) => option.value === requested);
    if (known) {
      this.facade.setEntityType(known.value);
    }
  }

  protected acceptFor(entityType: CatalogImportEntityType): string {
    return entityType === 'FullPackage' ? '.hambox' : '.xlsx,.xlsm,.csv';
  }

  private text(key: string, params?: object): string {
    this.language();
    return this.translate.instant(`ADMIN.CATALOG_IMPORT.${key}`, params) as string;
  }

  protected toneFor(status: CatalogImportRowStatus): 'success' | 'info' | 'neutral' | 'danger' | 'warning' {
    switch (status) {
      case 'New':
        return 'success';
      case 'Updated':
      case 'Move':
        return 'info';
      case 'Replace':
        return 'warning';
      case 'Invalid':
      case 'Removed':
        return 'danger';
      default:
        return 'neutral';
    }
  }

  /** Category/Collection/Variant Group all have a DB-backed lookup list — everything else is free text. */
  protected listIdFor(issueType: string): string | null {
    if (issueType === 'UnknownCategory' || issueType === 'UnknownCollection' || issueType === 'UnknownVariantGroup') {
      return `wizard-datalist-${issueType}`;
    }

    return null;
  }

  protected lookupOptionsFor(issueType: string): readonly { value: string; label: string }[] {
    const lookups = this.lookups();
    if (!lookups) {
      return [];
    }

    if (issueType === 'UnknownCategory') {
      return lookups.categories;
    }

    if (issueType === 'UnknownCollection') {
      return lookups.collections;
    }

    if (issueType === 'UnknownVariantGroup') {
      return lookups.variantGroups;
    }

    return [];
  }

  /** Categories/Collections are real global entities a "Create new" checkbox can spin up on the fly — variant groups/options are always created implicitly by adding a row to their sheet, so they don't need this. */
  protected supportsCreateNew(issueType: string): boolean {
    return issueType === 'UnknownCategory' || issueType === 'UnknownCollection';
  }

  /** Keyed the same as `correctionInputs` — whether "Create new" is checked for a given correction group. */
  protected readonly correctionCreateNew: Record<string, boolean> = {};

  protected async applyCorrection(group: CorrectionGroup): Promise<void> {
    const key = `${group.issueType}|${group.column}|${group.value}`;
    const toValue = this.correctionInputs[key]?.trim();
    if (!toValue || toValue === group.value) {
      return;
    }

    const createNew = this.supportsCreateNew(group.issueType) && !!this.correctionCreateNew[key];
    await this.facade.applyCorrection(group.entityType, group.column, group.value, toValue, createNew);
    delete this.correctionInputs[key];
    delete this.correctionCreateNew[key];
  }

  /** Approves creating every missing level of a "Parent > Child" path; the new categories stay hidden until activated. */
  protected async createPath(group: CorrectionGroup): Promise<void> {
    await this.facade.applyCorrection(group.entityType, group.column, group.value, group.value, true);
  }

  // ---------- Create New Category dialog ----------

  protected readonly categoryDialogOpen = signal(false);
  protected readonly categoryDialogGroup = signal<CorrectionGroup | null>(null);
  protected readonly categoryDialogInitialName = signal('');
  protected readonly categoryDialogImageFile = signal<File | null>(null);
  protected readonly categoryDialogSubmitting = signal(false);
  protected readonly categoryDialogError = signal<string | null>(null);
  protected readonly categoryDialogResetToken = signal(0);
  protected readonly categoryParentOptions = signal<readonly CategoryOption[]>([]);
  private categoryParentOptionsLoaded = false;

  protected async openCategoryCreateDialog(group: CorrectionGroup): Promise<void> {
    this.categoryDialogGroup.set(group);
    this.categoryDialogInitialName.set(group.value);
    this.categoryDialogImageFile.set(null);
    this.categoryDialogError.set(null);
    this.categoryDialogResetToken.update((token) => token + 1);
    this.categoryDialogOpen.set(true);

    if (this.categoryParentOptionsLoaded) {
      return;
    }
    this.categoryParentOptionsLoaded = true;

    try {
      const result = await firstValueFrom(this.categoryApi.getCategories({ pageNumber: 1, pageSize: 500 }));
      this.categoryParentOptions.set(
        result.items.map((category) => ({ id: category.id, label: category.nameEn, parentId: category.parentId })),
      );
    } catch {
      // Non-fatal — the dialog still works, just without a parent category to pick from.
    }
  }

  protected closeCategoryDialog(): void {
    this.categoryDialogOpen.set(false);
    this.categoryDialogGroup.set(null);
  }

  protected onCategoryDialogVisibleChange(visible: boolean): void {
    this.categoryDialogOpen.set(visible);
    if (!visible) {
      this.categoryDialogGroup.set(null);
    }
  }

  protected onCategoryImageSelected(file: File): void {
    this.categoryDialogImageFile.set(file);
  }

  protected async onCategoryCreateSubmit(request: CreateCategoryRequest): Promise<void> {
    const group = this.categoryDialogGroup();
    if (!group) {
      return;
    }

    this.categoryDialogSubmitting.set(true);
    this.categoryDialogError.set(null);

    try {
      const newCategoryId = await createCategoryWithHierarchy(this.categoryApi, request);

      const imageFile = this.categoryDialogImageFile();
      if (imageFile) {
        try {
          await firstValueFrom(this.categoryApi.uploadCategoryImage(newCategoryId, imageFile));
        } catch {
          this.messageService.add({
            severity: 'warn',
            summary: this.translate.instant('ADMIN.CATALOG_TOASTS.CATEGORY_CREATED'),
            detail: this.translate.instant('ADMIN.CATALOG_TOASTS.CATEGORY_IMAGE_FAILED'),
            life: 6000,
          });
        }
      }

      this.facade.addCategoryLookup({ value: request.slug, label: request.nameEn });
      this.closeCategoryDialog();
      await this.facade.applyCorrection(group.entityType, group.column, group.value, request.slug, false);
      this.messageService.add({
        severity: 'success',
        summary: this.translate.instant('ADMIN.CATALOG_TOASTS.CATEGORY_CREATED'),
        detail: this.translate.instant('ADMIN.CATALOG_TOASTS.IMPORT_ROWS_APPLIED', { p0: request.nameEn, p1: group.count }),
        life: 5000,
      });
    } catch (error) {
      this.categoryDialogError.set(extractErrorDetail(error, this.translate.instant('ADMIN.CATALOG_IMPORT.ERROR.CATEGORY')));
    } finally {
      this.categoryDialogSubmitting.set(false);
    }
  }

  protected hasDuplicateSku(row: CatalogImportRowResult): boolean {
    return row.fieldIssues.some((issue: CatalogImportFieldIssue) => issue.issueType === 'DuplicateSku');
  }

  protected rowOverrideFor(row: CatalogImportRowResult): CatalogDuplicateStrategy | null {
    const override = this.state().rowOverrides.find((o) => o.rowNumber === row.rowNumber && o.entityType === row.entityType);
    return override?.strategy ?? null;
  }

  protected async setRowOverride(row: CatalogImportRowResult, strategy: CatalogDuplicateStrategy): Promise<void> {
    await this.facade.applyRowOverride(row.rowNumber, row.entityType, strategy);
  }

  protected async onFileSelected(file: File): Promise<void> {
    await this.facade.uploadAndValidate(file);

    if (this.state().error) {
      this.messageService.add({ severity: 'error', summary: this.translate.instant('ADMIN.CATALOG_TOASTS.UPLOAD_FAILED'), detail: this.state().error ?? '', life: 5000 });
    }
  }

  protected async downloadTemplate(): Promise<void> {
    const entityType = this.state().entityType;
    const blob = await firstValueFrom(this.api.downloadTemplate(entityType));
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${entityType.toLowerCase()}-template.xlsx`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  protected backToUpload(): void {
    this.facade.goToStep('upload');
  }

  protected onConfirmExecute(): void {
    this.confirmExecuteDialogOpen.set(false);
    void this.facade.executeImport();
  }

  protected startOver(): void {
    this.facade.resetImportWizard();
  }
}
