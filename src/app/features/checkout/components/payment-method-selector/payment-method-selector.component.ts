import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { DotOtpMethodId, dotOtpWalletKey, isDotOtpMethod, PaymentMethodId } from '../../models/checkout';
import { CheckoutFacade } from '../../services/checkout.facade';

const PAYMENT_LABELS: Record<Exclude<PaymentMethodId, DotOtpMethodId>, string> = {
  card: 'CHECKOUT.METHOD_CARD',
  paypal: 'CHECKOUT.METHOD_PAYPAL',
  crypto: 'CHECKOUT.METHOD_CRYPTO',
  oxapay: 'CHECKOUT.METHOD_OXAPAY',
  'apple-pay': 'CHECKOUT.METHOD_APPLE_PAY',
  development: 'CHECKOUT.METHOD_DEVELOPMENT',
  dot: 'CHECKOUT.METHOD_DOT',
  fawry: 'CHECKOUT.METHOD_FAWRY',
  'orange-cash': 'CHECKOUT.METHOD_ORANGE_CASH',
  'vodafone-cash': 'CHECKOUT.METHOD_VODAFONE_CASH',
};

@Component({
  selector: 'app-payment-method-selector',
  standalone: true,
  imports: [TranslatePipe, DecimalPipe],
  templateUrl: './payment-method-selector.component.html',
  styleUrl: './payment-method-selector.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PaymentMethodSelectorComponent {
  private readonly checkout = inject(CheckoutFacade);
  private readonly translate = inject(TranslateService);

  protected readonly selectedMethod = this.checkout.paymentMethod;
  protected readonly dotOtpPreview = this.checkout.dotOtpChargePreview;
  protected readonly isDotOtpMethod = isDotOtpMethod;

  /** `label` is a translation key; DOT OTP wallets are data, so they carry their own name (`name`) instead. */
  protected readonly methods = computed(() => {
    const arabic = this.translate.currentLang() === 'ar';
    const wallets = this.checkout.dotOtpWallets();
    return this.checkout.availablePaymentMethods().map((id) => {
      if (isDotOtpMethod(id)) {
        const wallet = wallets.find((w) => w.key === dotOtpWalletKey(id));
        return { id, label: null, name: wallet ? (arabic ? wallet.nameAr : wallet.nameEn) : id };
      }
      return { id, label: PAYMENT_LABELS[id], name: null };
    });
  });

  protected selectMethod(method: PaymentMethodId): void {
    this.checkout.selectPaymentMethod(method);
  }

  protected isSelected(method: PaymentMethodId): boolean {
    return this.selectedMethod() === method;
  }
}
