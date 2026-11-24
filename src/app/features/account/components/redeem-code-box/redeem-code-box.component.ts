import { ChangeDetectionStrategy, Component, inject, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';

import { ApiClientService } from '../../../../core/api/api-client.service';
import { ACCOUNT_API } from '../../../../core/api/api-endpoints';
import { ApiError } from '../../../../core/models/api-error.model';

@Component({
  selector: 'app-redeem-code-box',
  standalone: true,
  imports: [FormsModule, TranslatePipe],
  template: `
    <form class="redeem-box" (ngSubmit)="redeem()">
      <label class="redeem-box__label" for="redeem-code">{{ 'ACCOUNT.REDEEM_CODE.LABEL' | translate }}</label>
      <div class="redeem-box__row">
        <input
          id="redeem-code"
          class="redeem-box__input"
          name="code"
          maxlength="64"
          autocomplete="off"
          [(ngModel)]="code"
          [placeholder]="'ACCOUNT.REDEEM_CODE.PLACEHOLDER' | translate"
        />
        <button type="submit" class="redeem-box__btn" [disabled]="busy() || !code.trim()">
          {{ 'ACCOUNT.REDEEM_CODE.SUBMIT' | translate }}
        </button>
      </div>
      @if (message(); as text) {
        <p class="redeem-box__msg" [class.redeem-box__msg--error]="failed()" [attr.role]="failed() ? 'alert' : 'status'">{{ text }}</p>
      }
    </form>
  `,
  styles: `
    .redeem-box { display: grid; gap: 0.5rem; margin-bottom: 1.5rem; padding: 1.25rem; border: 1px solid var(--color-panel-border); border-radius: var(--sf-radius-lg); background: var(--color-panel-bg); }
    .redeem-box__label { color: var(--color-text-primary); font-weight: 600; }
    .redeem-box__row { display: flex; gap: 0.5rem; }
    .redeem-box__input { flex: 1; min-width: 0; padding: 0.625rem 0.875rem; border: 1px solid var(--color-input-border); border-radius: var(--sf-radius-sm); background: var(--color-input-bg); color: var(--color-text-primary); text-transform: uppercase; }
    .redeem-box__btn { padding: 0.625rem 1rem; border: 0; border-radius: var(--sf-radius-sm); background: var(--color-primary); color: var(--color-primary-text-on); font-weight: 600; cursor: pointer; }
    .redeem-box__btn:disabled { opacity: 0.55; cursor: not-allowed; }
    .redeem-box__msg { margin: 0; color: var(--color-success); }
    .redeem-box__msg--error { color: var(--color-danger); }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RedeemCodeBoxComponent {
  private readonly api = inject(ApiClientService);

  readonly redeemed = output<void>();

  protected code = '';
  protected readonly busy = signal(false);
  protected readonly message = signal<string | null>(null);
  protected readonly failed = signal(false);

  protected async redeem(): Promise<void> {
    this.busy.set(true);
    this.message.set(null);
    try {
      const result = await firstValueFrom(
        this.api.post<{ planName: string; expiresOnUtc: string }>(ACCOUNT_API.redeemMembershipCode, { code: this.code.trim() }),
      );
      this.failed.set(false);
      this.message.set(`${result.planName} — ${new Date(result.expiresOnUtc).toLocaleDateString()}`);
      this.code = '';
      this.redeemed.emit();
    } catch (error) {
      this.failed.set(true);
      this.message.set(error instanceof ApiError ? error.message : '…');
    } finally {
      this.busy.set(false);
    }
  }
}
