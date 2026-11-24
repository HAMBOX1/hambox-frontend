import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { firstValueFrom } from 'rxjs';

import { ApiClientService } from '../../../../../core/api/api-client.service';
import { ADMIN_STARS_API } from '../../../../../core/api/api-endpoints';
import { ApiError } from '../../../../../core/models/api-error.model';
import { PERMISSIONS } from '../../../../../core/permissions/permission.constants';
import { PermissionService } from '../../../../../core/permissions/permission.service';
import { AdminPageHeaderComponent } from '../../../../../shared/components/admin';
import { adminBreadcrumbs } from '../../../../../shared/components/admin/admin-breadcrumb.helpers';

interface Mission {
  readonly id: string;
  readonly nameEn: string;
  readonly nameAr: string;
  readonly descriptionEn: string | null;
  readonly descriptionAr: string | null;
  readonly kind: 'CompletedOrders' | 'SpendUsd';
  readonly target: number;
  readonly rewardStars: number;
  readonly badgeKey: string | null;
  readonly isActive: boolean;
  readonly startsOnUtc: string | null;
  readonly endsOnUtc: string | null;
  readonly sortOrder: number;
  readonly completions: number;
}

interface MissionDraft {
  nameEn: string;
  nameAr: string;
  descriptionEn: string;
  descriptionAr: string;
  kind: 'CompletedOrders' | 'SpendUsd';
  target: number;
  rewardStars: number;
  badgeKey: string;
  isActive: boolean;
  startsOn: string;
  endsOn: string;
  sortOrder: number;
}

const EMPTY: MissionDraft = {
  nameEn: '', nameAr: '', descriptionEn: '', descriptionAr: '', kind: 'CompletedOrders', target: 5, rewardStars: 100,
  badgeKey: '', isActive: true, startsOn: '', endsOn: '', sortOrder: 0,
};

/** Missions and milestones: goals customers reach once (a number of delivered orders, or an amount spent) to earn Stars and an optional badge. */
@Component({
  selector: 'app-admin-missions-page',
  standalone: true,
  imports: [FormsModule, ButtonModule, DialogModule, AdminPageHeaderComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="admin-page missions">
      <app-admin-page-header
        title="Missions and milestones"
        subtitle="Goals that reward Stars once. Only delivered, paid orders count, so a late or cancelled order never completes a mission early. Turn the feature on in the Feature Center."
        [breadcrumbs]="breadcrumbs"
      />
      @if (error(); as message) {
        <p class="missions__error" role="alert">{{ message }}</p>
      }
      @if (canManage()) {
        <button pButton type="button" icon="pi pi-plus" label="New mission" (click)="open(null)"></button>
      }
      <table class="missions__table">
        <thead><tr><th>Mission</th><th>Goal</th><th>Reward</th><th>Completed by</th><th>Status</th><th></th></tr></thead>
        <tbody>
          @for (m of missions(); track m.id) {
            <tr>
              <td><strong>{{ m.nameEn }}</strong><span class="missions__sub">{{ m.nameAr }}</span></td>
              <td>{{ m.kind === 'CompletedOrders' ? m.target + ' delivered orders' : '$' + m.target + ' spent' }}</td>
              <td>{{ m.rewardStars }} Stars @if (m.badgeKey) { · badge {{ m.badgeKey }} }</td>
              <td>{{ m.completions }}</td>
              <td>{{ m.isActive ? 'Active' : 'Off' }}</td>
              <td class="missions__actions">
                @if (canManage()) {
                  <button pButton type="button" size="small" severity="secondary" [text]="true" icon="pi pi-pencil" aria-label="Edit mission" (click)="open(m)"></button>
                  <button pButton type="button" size="small" severity="danger" [text]="true" icon="pi pi-trash" aria-label="Delete mission" (click)="remove(m)"></button>
                }
              </td>
            </tr>
          } @empty {
            <tr><td colspan="6" class="missions__sub">No missions yet.</td></tr>
          }
        </tbody>
      </table>
    </section>

    <p-dialog [visible]="dialogOpen()" (visibleChange)="dialogOpen.set($event)" [modal]="true" [style]="{ width: '36rem', maxWidth: '95vw' }" header="Mission">
      <form class="missions__form" (submit)="$event.preventDefault(); save()">
        <label>Name (English) <input [(ngModel)]="draft.nameEn" name="nameEn" maxlength="150" required /></label>
        <label>Name (Arabic) <input [(ngModel)]="draft.nameAr" name="nameAr" maxlength="150" dir="rtl" required /></label>
        <label>Description (English) <input [(ngModel)]="draft.descriptionEn" name="descEn" maxlength="500" /></label>
        <label>Description (Arabic) <input [(ngModel)]="draft.descriptionAr" name="descAr" maxlength="500" dir="rtl" /></label>
        <label>Goal type
          <select [(ngModel)]="draft.kind" name="kind">
            <option value="CompletedOrders">Delivered orders</option>
            <option value="SpendUsd">Amount spent (USD)</option>
          </select>
        </label>
        <label>Target <input type="number" min="1" [(ngModel)]="draft.target" name="target" /></label>
        <label>Reward (Stars) <input type="number" min="0" [(ngModel)]="draft.rewardStars" name="reward" /></label>
        <label>Badge key (optional, e.g. founding-customer) <input [(ngModel)]="draft.badgeKey" name="badge" maxlength="60" /></label>
        <label>Starts (optional) <input type="datetime-local" [(ngModel)]="draft.startsOn" name="starts" /></label>
        <label>Ends (optional) <input type="datetime-local" [(ngModel)]="draft.endsOn" name="ends" /></label>
        <label class="missions__check"><input type="checkbox" [(ngModel)]="draft.isActive" name="active" /> Active</label>
        <button pButton type="submit" label="Save mission" [disabled]="!draft.nameEn.trim() || !draft.nameAr.trim() || draft.target < 1"></button>
      </form>
    </p-dialog>
  `,
  styles: `
    .missions__table { width: 100%; border-collapse: collapse; font-size: 0.875rem; margin-top: 1rem; }
    .missions__table th, .missions__table td { padding: 0.5rem 0.6rem; border-bottom: 1px solid var(--color-border); text-align: start; vertical-align: top; }
    .missions__sub { display: block; font-size: 0.75rem; color: var(--color-text-secondary); }
    .missions__form { display: grid; gap: 0.6rem; }
    .missions__form label { display: grid; gap: 0.2rem; font-size: 0.85rem; }
    .missions__form input, .missions__form select { min-height: 2.25rem; padding: 0 0.6rem; border: 1px solid var(--color-border); border-radius: 8px; background: transparent; color: inherit; }
    .missions__check { display: flex !important; align-items: center; gap: 0.5rem; }
    .missions__error { color: var(--color-danger); }
  `,
})
export class AdminMissionsPageComponent implements OnInit {
  private readonly api = inject(ApiClientService);
  private readonly permissions = inject(PermissionService);

  protected readonly breadcrumbs = adminBreadcrumbs({ label: 'ADMIN.NAV.MISSIONS' });
  protected readonly missions = signal<readonly Mission[]>([]);
  protected readonly error = signal<string | null>(null);
  protected readonly dialogOpen = signal(false);

  protected draft: MissionDraft = { ...EMPTY };
  private editingId: string | null = null;

  protected canManage = () => this.permissions.hasPermission(PERMISSIONS.Stars.ManageRules);

  ngOnInit(): void {
    void this.load();
  }

  protected open(mission: Mission | null): void {
    this.editingId = mission?.id ?? null;
    this.draft = mission
      ? {
          nameEn: mission.nameEn, nameAr: mission.nameAr, descriptionEn: mission.descriptionEn ?? '', descriptionAr: mission.descriptionAr ?? '',
          kind: mission.kind, target: mission.target, rewardStars: mission.rewardStars, badgeKey: mission.badgeKey ?? '', isActive: mission.isActive,
          startsOn: this.local(mission.startsOnUtc), endsOn: this.local(mission.endsOnUtc), sortOrder: mission.sortOrder,
        }
      : { ...EMPTY };
    this.dialogOpen.set(true);
  }

  protected async save(): Promise<void> {
    const d = this.draft;
    const body = {
      nameEn: d.nameEn.trim(), nameAr: d.nameAr.trim(), descriptionEn: d.descriptionEn.trim() || null, descriptionAr: d.descriptionAr.trim() || null,
      kind: d.kind, target: d.target, rewardStars: d.rewardStars, badgeKey: d.badgeKey.trim() || null, isActive: d.isActive,
      startsOnUtc: d.startsOn ? new Date(d.startsOn).toISOString() : null, endsOnUtc: d.endsOn ? new Date(d.endsOn).toISOString() : null, sortOrder: d.sortOrder,
    };
    await this.run(async () => {
      await firstValueFrom(this.editingId ? this.api.put(ADMIN_STARS_API.mission(this.editingId), body) : this.api.post(ADMIN_STARS_API.missions, body));
      this.dialogOpen.set(false);
      await this.load();
    });
  }

  protected async remove(mission: Mission): Promise<void> {
    await this.run(async () => {
      await firstValueFrom(this.api.delete(ADMIN_STARS_API.mission(mission.id)));
      await this.load();
    });
  }

  private async load(): Promise<void> {
    await this.run(async () => {
      this.missions.set(await firstValueFrom(this.api.get<Mission[]>(ADMIN_STARS_API.missions)));
    });
  }

  private local(utc: string | null): string {
    if (!utc) {
      return '';
    }

    const d = new Date(utc);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  }

  private async run(action: () => Promise<void>): Promise<void> {
    this.error.set(null);
    try {
      await action();
    } catch (error) {
      this.error.set(error instanceof ApiError && error.message ? error.message : 'Something went wrong. Please try again.');
    }
  }
}
