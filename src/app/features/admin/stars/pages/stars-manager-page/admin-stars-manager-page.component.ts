import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageService } from 'primeng/api';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { ToastModule } from 'primeng/toast';

import { PERMISSIONS } from '../../../../../core/permissions/permission.constants';
import {
  AdminConfirmDialogComponent,
  AdminEmptyStateComponent,
  AdminErrorAlertComponent,
  AdminPageHeaderComponent,
  AdminSectionCardComponent,
  AdminStatCardComponent,
  AdminStatGridComponent,
  AdminStatusBadgeComponent,
  CategoryPickerComponent,
  ProductPickerComponent,
} from '../../../../../shared/components/admin';
import { adminBreadcrumbs } from '../../../../../shared/components/admin/admin-breadcrumb.helpers';
import { HasPermissionDirective } from '../../../../../shared/directives/has-permission.directive';
import { HamboxDatePipe } from '../../../../../shared/pipes/hambox-date.pipe';
import {
  EMPTY_STARS_RULE,
  STARS_RULE_CONDITIONS,
  STARS_RULE_MODES,
  STARS_RULE_SCOPES,
  StarsEarnRule,
  StarsRuleInput,
} from '../../models/admin-stars.model';
import { AdminStarsFacade } from '../../services/admin-stars.facade';

@Component({
  selector: 'app-admin-stars-manager-page',
  standalone: true,
  imports: [
    FormsModule,
    TranslatePipe,
    ButtonModule,
    DialogModule,
    InputNumberModule,
    InputTextModule,
    SelectModule,
    TableModule,
    ToastModule,
    HasPermissionDirective,
    HamboxDatePipe,
    AdminPageHeaderComponent,
    AdminSectionCardComponent,
    AdminErrorAlertComponent,
    AdminEmptyStateComponent,
    AdminStatGridComponent,
    AdminStatCardComponent,
    AdminStatusBadgeComponent,
    AdminConfirmDialogComponent,
    CategoryPickerComponent,
    ProductPickerComponent,
  ],
  providers: [AdminStarsFacade, MessageService],
  templateUrl: './admin-stars-manager-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminStarsManagerPageComponent implements OnInit {
  private readonly facade = inject(AdminStarsFacade);
  private readonly messages = inject(MessageService);
  private readonly translate = inject(TranslateService);

  protected readonly permissions = PERMISSIONS;
  protected readonly breadcrumbs = adminBreadcrumbs({ label: 'ADMIN.STARS.TITLE' });
  protected readonly scopes = STARS_RULE_SCOPES.map((value) => ({ value, label: `ADMIN.STARS.SCOPE.${value}` }));
  protected readonly modes = STARS_RULE_MODES.map((value) => ({ value, label: `ADMIN.STARS.MODE.${value}` }));

  protected readonly conditions = STARS_RULE_CONDITIONS.map((value) => ({ value, label: `ADMIN.STARS.RULES.COND.${value}` }));

  protected readonly rules = this.facade.rules;
  protected readonly loading = this.facade.loading;
  protected readonly saving = this.facade.saving;
  protected readonly error = this.facade.error;
  protected readonly account = this.facade.account;
  protected readonly accountLoading = this.facade.accountLoading;

  protected readonly editorOpen = signal(false);
  protected readonly editingId = signal<string | null>(null);
  protected readonly draft = signal<StarsRuleInput>({ ...EMPTY_STARS_RULE });
  protected readonly deleting = signal<StarsEarnRule | null>(null);

  protected userId = '';
  protected adjustPoints: number | null = null;
  protected adjustReason = '';

  ngOnInit(): void {
    void this.facade.loadRules();
  }

  protected openCreate(): void {
    this.editingId.set(null);
    this.draft.set({ ...EMPTY_STARS_RULE });
    this.editorOpen.set(true);
  }

  protected openEdit(rule: StarsEarnRule): void {
    this.editingId.set(rule.id);
    const { awardedStars: _awarded, ...input } = rule;
    this.draft.set(input);
    this.editorOpen.set(true);
  }

  protected patch(partial: Partial<StarsRuleInput>): void {
    this.draft.update((current) => ({ ...current, ...partial }));
  }

  protected onScopeChange(scope: StarsRuleInput['scope']): void {
    this.patch({ scope, scopeId: null });
  }

  protected scopeIds(): string[] {
    const id = this.draft().scopeId;
    return id ? [id] : [];
  }

  protected canSaveDraft(): boolean {
    const d = this.draft();
    return (
      d.name.trim().length > 0 &&
      (d.scope === 'Store' || !!d.scopeId) &&
      (d.condition !== 'ContainsAllProducts' || d.conditionProductIds.length > 0)
    );
  }

  protected async saveRule(): Promise<void> {
    if (!this.canSaveDraft() || (await this.facade.saveRule(this.editingId(), this.draft())) === false) {
      return;
    }

    this.editorOpen.set(false);
    this.toast('success', 'ADMIN.STARS.TOAST.RULE_SAVED');
  }

  protected async toggle(rule: StarsEarnRule): Promise<void> {
    if (await this.facade.setActive(rule.id, !rule.isActive)) {
      this.toast('success', 'ADMIN.STARS.TOAST.RULE_SAVED');
    }
  }

  protected async confirmDelete(): Promise<void> {
    const rule = this.deleting();
    if (rule && (await this.facade.deleteRule(rule.id))) {
      this.toast('success', 'ADMIN.STARS.TOAST.RULE_DELETED');
    }

    this.deleting.set(null);
  }

  protected async lookup(): Promise<void> {
    if (this.userId.trim()) {
      await this.facade.loadAccount(this.userId);
    }
  }

  protected canAdjust(): boolean {
    return !!this.adjustPoints && this.adjustPoints !== 0 && this.adjustReason.trim().length > 0;
  }

  protected async applyAdjustment(): Promise<void> {
    const account = this.account();
    if (!account || !this.canAdjust()) {
      return;
    }

    if (await this.facade.adjust(account.userId, this.adjustPoints!, this.adjustReason.trim())) {
      this.adjustPoints = null;
      this.adjustReason = '';
      this.toast('success', 'ADMIN.STARS.TOAST.ADJUSTED');
    }
  }

  protected statusTone(status: string): 'success' | 'warning' | 'danger' | 'neutral' {
    switch (status) {
      case 'Available':
        return 'success';
      case 'Pending':
      case 'Reserved':
        return 'warning';
      case 'Cancelled':
        return 'danger';
      default:
        return 'neutral';
    }
  }

  private toast(severity: 'success' | 'error', key: string): void {
    this.messages.add({ severity, summary: this.translate.instant(key), life: 3000 });
  }
}
