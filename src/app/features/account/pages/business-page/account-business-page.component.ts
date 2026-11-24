import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';

import { ApiClientService } from '../../../../core/api/api-client.service';
import { BUSINESS_API } from '../../../../core/api/api-endpoints';
import { ApiError } from '../../../../core/models/api-error.model';
import { HamboxTranslateRefreshDirective } from '../../../../shared/directives/hambox-translate-refresh.directive';
import { HamboxDatePipe } from '../../../../shared/pipes/hambox-date.pipe';

interface BusinessAccount {
  readonly companyName: string;
  readonly status: 'Pending' | 'Approved' | 'Rejected' | 'Suspended';
  readonly decisionReason: string | null;
}

interface MyBusiness {
  readonly enabled: boolean;
  readonly account: BusinessAccount | null;
  readonly prices: readonly { id: string; productName: string; minQuantity: number; unitPriceUsd: number }[];
  readonly quotes: readonly {
    id: string;
    quoteNumber: string;
    status: string;
    validUntilUtc: string;
    total: number;
    terms: string | null;
    lines: readonly { productName: string; quantity: number; unitPriceUsd: number; lineTotal: number }[];
  }[];
}

/** ELITE Business: apply for a business account; once approved, see wholesale prices and answer quotes. */
@Component({
  selector: 'app-account-business-page',
  standalone: true,
  imports: [FormsModule, DecimalPipe, HamboxDatePipe, TranslatePipe, HamboxTranslateRefreshDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="biz-page" hamboxTranslateRefresh>
      <header>
        <h1>{{ 'ACCOUNT.BUSINESS_UI.TITLE' | translate }}</h1>
        <p>{{ 'ACCOUNT.BUSINESS_UI.SUBTITLE' | translate }}</p>
      </header>

      @if (error(); as message) {
        <p class="biz-page__alert" role="alert">{{ message }}</p>
      }

      @if (loading()) {
        <p class="biz-page__muted" role="status">{{ 'ACCOUNT.BUSINESS_UI.LOADING' | translate }}</p>
      } @else if (data(); as d) {
        @if (!d.enabled) {
          <p class="biz-page__muted">{{ 'ACCOUNT.BUSINESS_UI.UNAVAILABLE' | translate }}</p>
        } @else if (d.account?.status === 'Approved') {
          <h2>{{ d.account!.companyName }}</h2>
          <h3>{{ 'ACCOUNT.BUSINESS_UI.PRICES' | translate }}</h3>
          @if (d.prices.length === 0) {
            <p class="biz-page__muted">{{ 'ACCOUNT.BUSINESS_UI.NO_PRICES' | translate }}</p>
          } @else {
            <table class="biz-page__table">
              <thead><tr><th>{{ 'ACCOUNT.BUSINESS_UI.PRODUCT' | translate }}</th><th>{{ 'ACCOUNT.BUSINESS_UI.FROM_QTY' | translate }}</th><th>{{ 'ACCOUNT.BUSINESS_UI.UNIT_PRICE' | translate }}</th></tr></thead>
              <tbody>
                @for (p of d.prices; track p.id) {
                  <tr><td>{{ p.productName }}</td><td>{{ p.minQuantity }}</td><td>{{ p.unitPriceUsd | number: '1.2-2' }} USD</td></tr>
                }
              </tbody>
            </table>
          }

          <h3>{{ 'ACCOUNT.BUSINESS_UI.QUOTES' | translate }}</h3>
          @for (q of d.quotes; track q.id) {
            <article class="biz-page__quote">
              <header>
                <strong>{{ q.quoteNumber }}</strong> · {{ 'ACCOUNT.BUSINESS_UI.STATUS_' + q.status.toUpperCase() | translate }} ·
                {{ 'ACCOUNT.BUSINESS_UI.VALID_UNTIL' | translate }} {{ q.validUntilUtc | hamboxDate: 'mediumDate' }}
              </header>
              <ul>
                @for (l of q.lines; track $index) {
                  <li>{{ l.quantity }} × {{ l.productName }} — {{ l.unitPriceUsd | number: '1.2-2' }} USD</li>
                }
              </ul>
              <p><strong>{{ q.total | number: '1.2-2' }} USD</strong></p>
              @if (q.terms) { <p class="biz-page__muted">{{ q.terms }}</p> }
              <p class="biz-page__muted">{{ 'ACCOUNT.BUSINESS_UI.QUOTE_NOTE' | translate }}</p>
              @if (q.status === 'Sent') {
                <div class="biz-page__actions">
                  <button type="button" class="biz-page__btn" [disabled]="busy()" (click)="respond(q.id, true)">{{ 'ACCOUNT.BUSINESS_UI.ACCEPT' | translate }}</button>
                  <button type="button" class="biz-page__btn biz-page__btn--ghost" [disabled]="busy()" (click)="respond(q.id, false)">{{ 'ACCOUNT.BUSINESS_UI.DECLINE' | translate }}</button>
                </div>
              }
            </article>
          } @empty {
            <p class="biz-page__muted">{{ 'ACCOUNT.BUSINESS_UI.NO_QUOTES' | translate }}</p>
          }
        } @else if (d.account?.status === 'Pending') {
          <p class="biz-page__notice" role="status">{{ 'ACCOUNT.BUSINESS_UI.PENDING' | translate }}</p>
        } @else {
          @if (d.account?.status === 'Rejected' || d.account?.status === 'Suspended') {
            <p class="biz-page__alert" role="status">
              {{ 'ACCOUNT.BUSINESS_UI.STATUS_' + d.account!.status.toUpperCase() | translate }}
              @if (d.account!.decisionReason) { — {{ d.account!.decisionReason }} }
            </p>
          }
          <form class="biz-page__form" (ngSubmit)="apply()">
            <h2>{{ 'ACCOUNT.BUSINESS_UI.APPLY_TITLE' | translate }}</h2>
            <label>{{ 'ACCOUNT.BUSINESS_UI.COMPANY' | translate }}<input name="company" [(ngModel)]="form.companyName" maxlength="200" required /></label>
            <label>{{ 'ACCOUNT.BUSINESS_UI.TAX_ID' | translate }}<input name="tax" [(ngModel)]="form.taxId" maxlength="100" /></label>
            <label>{{ 'ACCOUNT.BUSINESS_UI.COUNTRY' | translate }}<input name="country" [(ngModel)]="form.country" maxlength="10" required /></label>
            <label>{{ 'ACCOUNT.BUSINESS_UI.WEBSITE' | translate }}<input name="web" [(ngModel)]="form.website" maxlength="300" /></label>
            <label>{{ 'ACCOUNT.BUSINESS_UI.PHONE' | translate }}<input name="phone" [(ngModel)]="form.contactPhone" maxlength="50" /></label>
            <label>{{ 'ACCOUNT.BUSINESS_UI.NOTES' | translate }}<textarea name="notes" rows="3" [(ngModel)]="form.notes" maxlength="2000"></textarea></label>
            <button type="submit" class="biz-page__btn" [disabled]="busy() || !form.companyName.trim() || !form.country.trim()">{{ 'ACCOUNT.BUSINESS_UI.SUBMIT' | translate }}</button>
          </form>
        }
      }
    </section>
  `,
  styles: `
    .biz-page header h1 { margin: 0 0 0.5rem; color: var(--color-text-primary); font-family: var(--sf-font-heading); }
    .biz-page header p, .biz-page__muted { margin: 0 0 0.75rem; color: var(--color-text-secondary); }
    .biz-page__notice, .biz-page__alert { padding: 1rem 1.25rem; border: 1px solid var(--color-border); border-radius: var(--sf-radius-lg); background: var(--color-section); }
    .biz-page__alert { color: var(--color-danger); }
    .biz-page__form { display: grid; gap: 0.75rem; max-width: 34rem; }
    .biz-page__form label { display: grid; gap: 0.25rem; color: var(--color-text-secondary); font-size: 0.9rem; }
    .biz-page__form input, .biz-page__form textarea { padding: 0.625rem 0.875rem; border: 1px solid var(--color-input-border); border-radius: var(--sf-radius-sm); background: var(--color-input-bg); color: var(--color-text-primary); }
    .biz-page__table { width: 100%; border-collapse: collapse; color: var(--color-text-primary); }
    .biz-page__table th, .biz-page__table td { padding: 0.6rem; border-bottom: 1px solid var(--color-border); text-align: start; }
    .biz-page__quote { margin-bottom: 1rem; padding: 1rem 1.25rem; border: 1px solid var(--color-panel-border); border-radius: var(--sf-radius-lg); background: var(--color-panel-bg); color: var(--color-text-primary); }
    .biz-page__actions { display: flex; gap: 0.5rem; }
    .biz-page__btn { padding: 0.5rem 1rem; border: 1px solid var(--color-primary); border-radius: var(--sf-radius-sm); background: var(--color-primary); color: var(--color-primary-text-on); font-weight: 600; cursor: pointer; }
    .biz-page__btn--ghost { background: transparent; color: var(--color-text-primary); border-color: var(--color-border); }
    .biz-page__btn:disabled { opacity: 0.55; cursor: not-allowed; }
  `,
})
export class AccountBusinessPageComponent implements OnInit {
  private readonly api = inject(ApiClientService);

  protected readonly data = signal<MyBusiness | null>(null);
  protected readonly loading = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected form = { companyName: '', taxId: '', country: '', website: '', contactPhone: '', notes: '' };

  ngOnInit(): void {
    void this.load();
  }

  protected async apply(): Promise<void> {
    await this.act(async () => {
      await firstValueFrom(this.api.post(BUSINESS_API.mine, this.form));
      await this.load();
    });
  }

  protected async respond(quoteId: string, accept: boolean): Promise<void> {
    await this.act(async () => {
      await firstValueFrom(this.api.post(BUSINESS_API.respond(quoteId), { accept }));
      await this.load();
    });
  }

  private async load(): Promise<void> {
    this.loading.set(true);
    try {
      this.data.set(await firstValueFrom(this.api.get<MyBusiness>(BUSINESS_API.mine)));
    } catch (error) {
      this.error.set(this.message(error));
    } finally {
      this.loading.set(false);
    }
  }

  private async act(action: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await action();
    } catch (error) {
      this.error.set(this.message(error));
    } finally {
      this.busy.set(false);
    }
  }

  private message(error: unknown): string {
    return error instanceof ApiError && error.message ? error.message : 'Something went wrong. Please try again.';
  }
}
