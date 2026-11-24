import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { ToastModule } from 'primeng/toast';
import { firstValueFrom } from 'rxjs';

import { ApiClientService } from '../../../../../core/api/api-client.service';
import { ADMIN_LOYALTY_API, ADMIN_STARS_API } from '../../../../../core/api/api-endpoints';
import { ApiError } from '../../../../../core/models/api-error.model';
import { PERMISSIONS } from '../../../../../core/permissions/permission.constants';
import {
  AdminConfirmDialogComponent,
  AdminEmptyStateComponent,
  AdminErrorAlertComponent,
  AdminPageHeaderComponent,
  AdminSectionCardComponent,
  AdminStatusBadgeComponent,
} from '../../../../../shared/components/admin';
import { adminBreadcrumbs } from '../../../../../shared/components/admin/admin-breadcrumb.helpers';
import { HasPermissionDirective } from '../../../../../shared/directives/has-permission.directive';
import { LoyaltyRank } from '../../../loyalty/models/admin-loyalty.model';
import { AdminCosmetic, AdminCosmeticInput, COSMETIC_KINDS, COSMETIC_UNLOCKS, EMPTY_COSMETIC } from '../../models/admin-cosmetics.model';

@Component({
  selector: 'app-admin-cosmetics-page',
  standalone: true,
  imports: [
    FormsModule,
    TranslatePipe,
    ButtonModule,
    CheckboxModule,
    DialogModule,
    InputNumberModule,
    InputTextModule,
    SelectModule,
    TableModule,
    ToastModule,
    HasPermissionDirective,
    AdminPageHeaderComponent,
    AdminSectionCardComponent,
    AdminErrorAlertComponent,
    AdminEmptyStateComponent,
    AdminStatusBadgeComponent,
    AdminConfirmDialogComponent,
  ],
  providers: [MessageService],
  templateUrl: './admin-cosmetics-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminCosmeticsPageComponent implements OnInit {
  private readonly api = inject(ApiClientService);
  private readonly messages = inject(MessageService);
  private readonly translate = inject(TranslateService);

  protected readonly permissions = PERMISSIONS;
  protected readonly breadcrumbs = adminBreadcrumbs({ label: 'ADMIN.COSMETICS.TITLE' });
  protected readonly kinds = COSMETIC_KINDS.map((value) => ({ value, label: `ADMIN.COSMETICS.KIND.${value}` }));
  protected readonly unlocks = COSMETIC_UNLOCKS.map((value) => ({ value, label: `ADMIN.COSMETICS.UNLOCK.${value}` }));

  protected readonly items = signal<readonly AdminCosmetic[]>([]);
  protected readonly ranks = signal<readonly LoyaltyRank[]>([]);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly editorOpen = signal(false);
  protected readonly editingId = signal<string | null>(null);
  protected readonly draft = signal<AdminCosmeticInput>({ ...EMPTY_COSMETIC });
  protected readonly deleting = signal<AdminCosmetic | null>(null);

  ngOnInit(): void {
    void this.load();
  }

  protected openCreate(): void {
    this.editingId.set(null);
    this.draft.set({ ...EMPTY_COSMETIC });
    this.editorOpen.set(true);
  }

  protected openEdit(item: AdminCosmetic): void {
    this.editingId.set(item.id);
    this.draft.set({ ...item });
    this.editorOpen.set(true);
  }

  protected patch(partial: Partial<AdminCosmeticInput>): void {
    this.draft.update((current) => ({ ...current, ...partial }));
  }

  protected canSave(): boolean {
    const d = this.draft();
    return (
      !!d.key.trim() &&
      !!d.nameEn.trim() &&
      !!d.nameAr.trim() &&
      (d.unlock !== 'Rank' || !!d.unlockRankKey) &&
      (d.unlock !== 'Stars' || (d.starsPrice ?? 0) > 0)
    );
  }

  protected async save(): Promise<void> {
    if (!this.canSave()) {
      return;
    }

    this.saving.set(true);
    this.error.set(null);
    try {
      const id = this.editingId();
      await firstValueFrom(id ? this.api.put<string>(ADMIN_STARS_API.cosmetic(id), this.draft()) : this.api.post<string>(ADMIN_STARS_API.cosmetics, this.draft()));
      this.editorOpen.set(false);
      this.toast('ADMIN.COSMETICS.SAVED');
      await this.load();
    } catch (error) {
      this.error.set(this.message(error));
    } finally {
      this.saving.set(false);
    }
  }

  protected async confirmDelete(): Promise<void> {
    const item = this.deleting();
    this.deleting.set(null);
    if (!item) {
      return;
    }

    try {
      await firstValueFrom(this.api.delete<void>(ADMIN_STARS_API.cosmetic(item.id)));
      this.toast('ADMIN.COSMETICS.DELETED');
      await this.load();
    } catch (error) {
      this.error.set(this.message(error));
    }
  }

  private async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const [items, ranks] = await Promise.all([
        firstValueFrom(this.api.get<AdminCosmetic[]>(ADMIN_STARS_API.cosmetics)),
        firstValueFrom(this.api.get<LoyaltyRank[]>(ADMIN_LOYALTY_API.ranks)).catch(() => [] as LoyaltyRank[]),
      ]);
      this.items.set(items);
      this.ranks.set(ranks);
    } catch (error) {
      this.error.set(this.message(error));
    } finally {
      this.loading.set(false);
    }
  }

  private toast(key: string): void {
    this.messages.add({ severity: 'success', summary: this.translate.instant(key), life: 3000 });
  }

  private message(error: unknown): string {
    return error instanceof ApiError ? error.message : this.translate.instant('ADMIN.REWARDS.GENERIC_ERROR');
  }
}
