import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';

import { HamboxDatePipe } from '../../../../../shared/pipes/hambox-date.pipe';
import { AdminOrderWalletReviewDto } from '../../models/order-api.model';

export interface WalletPaymentSettlement {
  readonly charged: boolean;
  readonly reference: string | null;
}

/** A wallet payment whose outcome never reached us: staff ask DOT, then record the answer here. */
@Component({
  selector: 'app-wallet-payment-review',
  standalone: true,
  imports: [ButtonModule, DecimalPipe, HamboxDatePipe, InputTextModule, TranslatePipe],
  templateUrl: './wallet-payment-review.component.html',
  styleUrl: './wallet-payment-review.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WalletPaymentReviewComponent {
  readonly review = input.required<AdminOrderWalletReviewDto>();
  readonly loading = input(false);
  readonly settled = output<WalletPaymentSettlement>();

  protected readonly typedReference = signal('');
  protected readonly reference = computed(() => this.typedReference().trim());
  protected readonly confirmingNotCharged = signal(false);

  protected updateReference(event: Event): void {
    this.typedReference.set((event.target as HTMLInputElement).value);
  }
}
