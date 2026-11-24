import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { ToastModule } from 'primeng/toast';
import { firstValueFrom } from 'rxjs';

import { ApiClientService } from '../../../../../core/api/api-client.service';
import { MEMBERSHIPS_API } from '../../../../../core/api/api-endpoints';
import { ApiError } from '../../../../../core/models/api-error.model';
import { PERMISSIONS } from '../../../../../core/permissions/permission.constants';
import {
  AdminEmptyStateComponent,
  AdminErrorAlertComponent,
  AdminPageHeaderComponent,
  AdminSectionCardComponent,
  AdminStatusBadgeComponent,
} from '../../../../../shared/components/admin';
import { adminBreadcrumbs } from '../../../../../shared/components/admin/admin-breadcrumb.helpers';
import { HasPermissionDirective } from '../../../../../shared/directives/has-permission.directive';
import { HamboxDatePipe } from '../../../../../shared/pipes/hambox-date.pipe';
import { MembershipPlanListItemDto } from '../../models/membership-api.model';

interface MembershipCode {
  readonly id: string;
  readonly code: string;
  readonly kind: string;
  readonly planId: string;
  readonly planName: string;
  readonly grantDays: number | null;
  readonly maxRedemptions: number;
  readonly redeemedCount: number;
  readonly expiresOnUtc: string | null;
  readonly isActive: boolean;
  readonly note: string | null;
}

interface CodeDraft {
  code: string;
  kind: 'Gift' | 'Trial' | 'Offer' | 'AdminGrant';
  planId: string;
  grantDays: number | null;
  maxRedemptions: number;
  expiresOnUtc: string | null;
  note: string;
}

const KINDS = ['Gift', 'Trial', 'Offer', 'AdminGrant'] as const;

@Component({
  selector: 'app-membership-codes-page',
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
    AdminStatusBadgeComponent,
  ],
  providers: [MessageService],
  templateUrl: './membership-codes-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MembershipCodesPageComponent implements OnInit {
  private readonly api = inject(ApiClientService);
  private readonly messages = inject(MessageService);
  private readonly translate = inject(TranslateService);

  protected readonly permissions = PERMISSIONS;
  protected readonly breadcrumbs = adminBreadcrumbs({ label: 'ADMIN.MEMBERSHIP_CODES.TITLE' });
  protected readonly kinds = KINDS.map((value) => ({ value, label: `ADMIN.MEMBERSHIP_CODES.KIND.${value}` }));

  protected readonly codes = signal<readonly MembershipCode[]>([]);
  protected readonly plans = signal<readonly MembershipPlanListItemDto[]>([]);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly dialogOpen = signal(false);
  protected readonly draft = signal<CodeDraft>(this.emptyDraft());

  ngOnInit(): void {
    void this.load();
  }

  protected patch(partial: Partial<CodeDraft>): void {
    this.draft.update((current) => ({ ...current, ...partial }));
  }

  protected openCreate(): void {
    this.draft.set(this.emptyDraft());
    this.dialogOpen.set(true);
  }

  protected canSave(): boolean {
    const d = this.draft();
    return !!d.planId && d.maxRedemptions >= 1;
  }

  protected async create(): Promise<void> {
    if (!this.canSave()) {
      return;
    }

    const d = this.draft();
    this.saving.set(true);
    this.error.set(null);
    try {
      await firstValueFrom(
        this.api.post(MEMBERSHIPS_API.codes, {
          code: d.code.trim() || null,
          kind: d.kind,
          planId: d.planId,
          grantDays: d.grantDays,
          maxRedemptions: d.maxRedemptions,
          expiresOnUtc: d.expiresOnUtc ? new Date(d.expiresOnUtc).toISOString() : null,
          note: d.note.trim() || null,
        }),
      );
      this.dialogOpen.set(false);
      this.toast('ADMIN.MEMBERSHIP_CODES.TOAST.CREATED');
      await this.load();
    } catch (error) {
      this.error.set(this.message(error));
    } finally {
      this.saving.set(false);
    }
  }

  protected async toggle(code: MembershipCode): Promise<void> {
    try {
      await firstValueFrom(this.api.post(MEMBERSHIPS_API.code(code.id), { isActive: !code.isActive }));
      await this.load();
    } catch (error) {
      this.error.set(this.message(error));
    }
  }

  private async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const [codes, plans] = await Promise.all([
        firstValueFrom(this.api.get<MembershipCode[]>(MEMBERSHIPS_API.codes)),
        firstValueFrom(
          this.api.get<{ items: MembershipPlanListItemDto[] } | MembershipPlanListItemDto[]>(MEMBERSHIPS_API.plans, {
            params: { pageNumber: 1, pageSize: 100 },
          }),
        ),
      ]);
      this.codes.set(codes);
      this.plans.set(Array.isArray(plans) ? plans : plans.items);
    } catch (error) {
      this.error.set(this.message(error));
    } finally {
      this.loading.set(false);
    }
  }

  private emptyDraft(): CodeDraft {
    return { code: '', kind: 'Gift', planId: '', grantDays: null, maxRedemptions: 1, expiresOnUtc: null, note: '' };
  }

  private toast(key: string): void {
    this.messages.add({ severity: 'success', summary: this.translate.instant(key), life: 3000 });
  }

  private message(error: unknown): string {
    return error instanceof ApiError ? error.message : this.translate.instant('ADMIN.MEMBERSHIP_CODES.GENERIC_ERROR');
  }
}
