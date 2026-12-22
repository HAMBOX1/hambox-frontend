import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { firstValueFrom } from 'rxjs';

import { PERMISSIONS } from '../../../core/permissions/permission.constants';
import { PermissionService } from '../../../core/permissions/permission.service';
import {
  AdminConfirmDialogComponent,
  AdminEmptyStateComponent,
  AdminErrorAlertComponent,
  AdminPageHeaderComponent,
  AdminSectionCardComponent,
  AdminStatusBadgeComponent,
  CategoryPickerComponent,
  ProductPickerComponent,
} from '../../../shared/components/admin';
import { adminBreadcrumbs } from '../../../shared/components/admin/admin-breadcrumb.helpers';
import { errorCode, extractErrorDetail } from '../import-export/services/catalog-import-export.facade';
import {
  StructureEdit,
  StructureForm,
  StructureNote,
  StructurePlan,
  StructureRequest,
  StructureResult,
  StructureRow,
  StructureTargetKind,
  isFormComplete,
  rowOptions,
  toRequest,
} from './structure.model';
import { StructureService } from './structure.service';

const KEY = 'ADMIN.CATALOG_STRUCTURE';
const PAGE = 100;

/** Detach variants into products of their own, move them under another product, or group products as variants of one. */
@Component({
  selector: 'app-structure-page',
  standalone: true,
  imports: [
    FormsModule,
    RouterLink,
    TranslatePipe,
    ButtonModule,
    InputTextModule,
    SelectModule,
    AdminConfirmDialogComponent,
    AdminEmptyStateComponent,
    AdminErrorAlertComponent,
    AdminPageHeaderComponent,
    AdminSectionCardComponent,
    AdminStatusBadgeComponent,
    CategoryPickerComponent,
    ProductPickerComponent,
  ],
  templateUrl: './structure-page.component.html',
  styleUrls: ['../bulk-edit/bulk-edit-page.component.scss', './structure-page.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StructurePageComponent {
  private readonly api = inject(StructureService);
  private readonly permissionService = inject(PermissionService);
  private readonly translate = inject(TranslateService);
  private readonly router = inject(Router);
  private request = 0;
  /** What the preview on screen was asked for: the run has to be that same request. */
  private previewed: StructureRequest | null = null;

  protected readonly target = this.api.target;
  protected readonly breadcrumbs = adminBreadcrumbs({ label: 'ADMIN.NAV.PRODUCTS', route: '/admin/products' }, { label: `${KEY}.TITLE` });
  protected readonly allowed =
    this.permissionService.hasPermission(PERMISSIONS.Catalog.Products.Edit) && this.permissionService.hasPermission(PERMISSIONS.Catalog.Inventory.Edit);
  protected readonly canSeeHistory = this.permissionService.hasPermission(PERMISSIONS.Catalog.History.View);
  /** Products are grouped; variants can also each become a product. */
  protected readonly kinds: readonly StructureTargetKind[] = this.target?.productIds?.length ? ['Existing', 'New'] : ['Separate', 'New', 'Existing'];
  protected readonly count = this.target?.variantIds?.length ?? this.target?.productIds?.length ?? 0;

  protected readonly form = signal<StructureForm>({
    kind: this.kinds[0], targetProductId: null, nameEn: '', nameAr: '', categoryId: null, keepContent: true, archiveEmptied: false, keepLive: false,
  });
  protected readonly edits = signal<Readonly<Record<string, StructureEdit>>>({});
  protected readonly extraGroups = signal<readonly string[]>([]);
  protected readonly newGroup = signal('');

  protected readonly plan = signal<StructurePlan | null>(null);
  /** Something changed since the preview, so it can be read and filled in but not run. */
  protected readonly stale = signal(false);
  protected readonly shown = signal(PAGE);
  protected readonly checking = signal(false);
  protected readonly running = signal(false);
  protected readonly confirming = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly result = signal<StructureResult | null>(null);

  protected readonly canCheck = computed(() => isFormComplete(this.form()) && !this.checking() && !this.running());
  protected readonly canRun = computed(() => {
    const plan = this.plan();
    return !!plan && !this.stale() && plan.blockedCount === 0 && plan.rows.length > 0 && !this.checking() && !this.running();
  });
  protected readonly liveCount = computed(() => this.plan()?.rows.filter((r) => r.liveBefore).length ?? 0);
  protected readonly rows = computed(() => [...(this.plan()?.rows ?? [])].sort((a, b) => Number(b.blocked) - Number(a.blocked)).slice(0, this.shown()));
  protected readonly groups = computed(() => [...(this.plan()?.groups ?? []), ...this.extraGroups().map((name) => ({ key: name, name, options: [] }))]);

  protected readonly t = (key: string, params?: Record<string, string | number>): string => this.translate.instant(key, params);

  // ---------- the form ----------

  /** Another destination is another plan: what was typed for the old one doesn't fit it. */
  protected setForm(change: Partial<StructureForm>): void {
    this.form.update((form) => ({ ...form, ...change }));
    if ('kind' in change || 'targetProductId' in change) {
      this.edits.set({});
      this.extraGroups.set([]);
      this.plan.set(null);
    }
    this.outdated();
  }

  protected isSelectedProduct(id: string): boolean {
    return !!this.target?.products?.some((p) => p.id === id);
  }

  protected option(row: StructureRow, group: string): string {
    return rowOptions(row, this.edits()[row.variantId])[group] ?? '';
  }

  protected setOption(row: StructureRow, group: string, value: string): void {
    this.setEdit(row.variantId, { options: { ...this.edits()[row.variantId]?.options, [group]: value } });
  }

  protected setEdit(variantId: string, change: StructureEdit): void {
    this.edits.update((edits) => ({ ...edits, [variantId]: { ...edits[variantId], ...change } }));
    this.outdated();
  }

  protected addGroup(): void {
    const name = this.newGroup().trim();
    if (name && !this.groups().some((g) => [g.name, g.key].some((known) => known.toLowerCase() === name.toLowerCase()))) {
      this.extraGroups.update((groups) => [...groups, name]);
      this.outdated();
    }
    this.newGroup.set('');
  }

  private outdated(): void {
    this.request++;
    this.checking.set(false);
    this.stale.set(true);
    this.error.set(null);
  }

  // ---------- check, then do it ----------

  /** Asks the server what would happen. Nothing is changed. */
  protected async check(): Promise<void> {
    if (!this.canCheck()) {
      return;
    }
    this.outdated();
    const request = this.request;
    this.checking.set(true);
    const body = toRequest(this.form(), this.target!, this.edits(), this.plan());
    try {
      const plan = await firstValueFrom(this.api.preview(body));
      if (request === this.request) {
        this.previewed = body;
        this.useServerKeys(plan);
        this.plan.set(plan);
        this.stale.set(false);
      }
    } catch (error) {
      if (request === this.request) {
        this.error.set(this.explain(error, `${KEY}.CHECK_FAILED`));
      }
    } finally {
      if (request === this.request) {
        this.checking.set(false);
      }
    }
  }

  /** A group typed as "Region" exists as "region" from now on; keeping both would give a variant two regions. */
  private useServerKeys(plan: StructurePlan): void {
    const known = (name: string) => plan.groups.find((g) => [g.key, g.name].some((n) => n.toLowerCase() === name.toLowerCase()))?.key;
    this.extraGroups.update((names) => names.filter((name) => !known(name)));
    this.edits.update((edits) =>
      Object.fromEntries(
        Object.entries(edits).map(([id, edit]) => [
          id,
          edit.options ? { ...edit, options: Object.fromEntries(Object.entries(edit.options).map(([group, value]) => [known(group) ?? group, value])) } : edit,
        ]),
      ),
    );
  }

  protected ask(): void {
    if (this.canRun()) {
      this.confirming.set(true);
    }
  }

  protected async run(): Promise<void> {
    this.confirming.set(false);
    if (!this.canRun()) {
      return;
    }
    this.running.set(true);
    this.error.set(null);
    try {
      this.result.set(await firstValueFrom(this.api.run(this.previewed!, this.plan()!.fingerprint)));
    } catch (error) {
      this.stale.set(true);
      // Without an answer it may still have finished on the server, so this does not say that nothing happened.
      this.error.set(this.answered(error) ? this.explain(error, `${KEY}.FAILED`) : this.t(`${KEY}.UNKNOWN`));
    } finally {
      this.running.set(false);
    }
  }

  protected back(): void {
    void this.router.navigateByUrl(this.target?.returnUrl ?? '/admin/products');
  }

  // ---------- words ----------

  protected note(note: StructureNote): string {
    const key = `${KEY}.NOTES.${note.code}`;
    const text = this.t(key, Object.fromEntries(note.args.map((value, i) => [`p${i}`, value])));
    return text === key ? note.text : text;
  }

  protected kept(row: StructureRow): string {
    return row.keptFields.map((f) => this.t(`${KEY}.KEPT.${f}`)).join(this.t(`${KEY}.COMMA`));
  }

  private answered(error: unknown): boolean {
    const status = (error as { status?: number })?.status ?? 0;
    return status >= 400 && status < 500;
  }

  private explain(error: unknown, fallback: string): string {
    const code = errorCode(error).replace('Structure.', '');
    const key = `${KEY}.ERRORS.${code}`;
    const text = code ? this.t(key) : key;
    return text === key ? extractErrorDetail(error, this.t(fallback)) : text;
  }
}
