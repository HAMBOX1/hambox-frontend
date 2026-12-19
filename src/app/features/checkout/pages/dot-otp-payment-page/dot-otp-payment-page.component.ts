import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { parseApiError } from '../../../../core/models/api-error.model';
import { StorefrontFooterComponent } from '../../../../shared/components/storefront-footer/storefront-footer.component';
import { StorefrontNavComponent } from '../../../../shared/components/storefront-nav/storefront-nav.component';
import { StorefrontNavLinksService } from '../../../home/services/storefront-nav-links.service';
import { currencyDecimals, DotOtpPaymentStatusDto } from '../../models/checkout';
import { CheckoutFacade } from '../../services/checkout.facade';

/** Backend error code → `CHECKOUT.DOT_OTP.ERRORS.*` key. */
const ERROR_KEYS: Record<string, string> = {
  'DotOtp.InvalidPin': 'INVALID_PIN',
  'DotOtp.OtpExpired': 'OTP_EXPIRED',
  'DotOtp.TooManyAttempts': 'TOO_MANY_ATTEMPTS',
  'DotOtp.InsufficientBalance': 'INSUFFICIENT_BALANCE',
  'DotOtp.Blacklisted': 'BLACKLISTED',
  'DotOtp.InvalidMsisdn': 'INVALID_MSISDN',
  'DotOtp.BelowMinimumAmount': 'BELOW_MINIMUM_AMOUNT',
  'DotOtp.ResendTooSoon': 'RESEND_TOO_SOON',
  'DotOtp.OperatorError': 'OPERATOR_ERROR',
  'DotOtp.ProviderUnavailable': 'PROVIDER_UNAVAILABLE',
};

const VERIFYING_POLL_MS = 5000;

/** Where the customer types the SMS PIN for a DOT OTP wallet payment (Zain Cash, Orange Money, UWallet, …). */
@Component({
  selector: 'app-dot-otp-payment-page',
  standalone: true,
  imports: [StorefrontNavComponent, StorefrontFooterComponent, RouterLink, TranslatePipe, DecimalPipe],
  templateUrl: './dot-otp-payment-page.component.html',
  styleUrls: [
    '../payment-processing-page/payment-processing-page.component.scss',
    './dot-otp-payment-page.component.scss',
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DotOtpPaymentPageComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly checkout = inject(CheckoutFacade);

  private readonly attemptId = this.route.snapshot.paramMap.get('paymentAttemptId') ?? '';
  private readonly now = signal(Date.now());
  /** The server said the code is dead, whatever this device's clock thinks. */
  private readonly serverSaysExpired = signal(false);
  private pollId?: ReturnType<typeof setTimeout>;
  private destroyed = false;

  protected readonly navLinks = inject(StorefrontNavLinksService).links;
  protected readonly phoneNumber: string | null =
    (window.history.state as { phoneNumber?: string } | null)?.phoneNumber || null;

  protected readonly payment = signal<DotOtpPaymentStatusDto | null>(null);
  protected readonly errorKey = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly pin = signal('');
  protected readonly pinValid = computed(() => /^\d{4,8}$/.test(this.pin()));

  /** Isolated left-to-right, so the masked number reads correctly inside Arabic text. */
  protected readonly maskedPhone = computed(() => `\u2066${this.payment()?.maskedMsisdn ?? ''}\u2069`);

  protected readonly amountFormat = computed(() => {
    const decimals = currencyDecimals(this.payment()?.currency ?? '');
    return `1.${decimals}-${decimals}`;
  });

  protected readonly secondsLeft = computed(() => {
    const expires = this.payment()?.otpExpiresOnUtc;
    if (!expires || this.serverSaysExpired()) {
      return 0;
    }
    return Math.max(0, Math.ceil((new Date(expires).getTime() - this.now()) / 1000));
  });

  protected readonly countdown = computed(() => {
    const left = this.secondsLeft();
    return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  });

  protected readonly canOfferResend = computed(
    () => this.phoneNumber !== null && (this.payment()?.sendsRemaining ?? 0) > 0,
  );

  constructor() {
    const ticker = setInterval(() => this.now.set(Date.now()), 1000);
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      clearInterval(ticker);
      clearTimeout(this.pollId);
    });
  }

  ngOnInit(): void {
    void this.refresh();
  }

  protected updatePin(event: Event): void {
    const field = event.target as HTMLInputElement;
    // Arabic keyboards type ٠-٩ / ۰-۹; the wallet expects 0-9.
    const digits = field.value
      .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
      .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
      .replace(/\D/g, '')
      .slice(0, 8);
    field.value = digits;
    this.pin.set(digits);
  }

  protected async confirm(event: Event): Promise<void> {
    event.preventDefault();
    if (this.pinValid()) {
      await this.run(() => this.checkout.confirmDotOtpPin(this.attemptId, this.pin()));
    }
  }

  protected async resend(): Promise<void> {
    if (this.phoneNumber) {
      await this.run(() => this.checkout.resendDotOtpPin(this.attemptId, this.phoneNumber!));
    }
  }

  private async run(action: () => Promise<DotOtpPaymentStatusDto>): Promise<void> {
    if (this.busy()) {
      return;
    }

    this.busy.set(true);
    this.errorKey.set(null);
    try {
      const result = await action();
      this.serverSaysExpired.set(false);
      await this.apply(result);
    } catch (error) {
      const code = parseApiError(error).code;
      this.errorKey.set(ERROR_KEYS[code] ?? 'GENERIC');
      if (code === 'DotOtp.OtpExpired') {
        this.serverSaysExpired.set(true);
      }
      // The error alone does not say whether the payment is still open, finished or unknown (e.g. the
      // connection dropped after the wallet was charged): the server's status decides what to show.
      await this.refresh();
    } finally {
      this.pin.set('');
      this.busy.set(false);
    }
  }

  private async refresh(): Promise<void> {
    try {
      await this.apply(await this.checkout.getDotOtpPaymentStatus(this.attemptId));
    } catch {
      if (!this.errorKey()) {
        this.errorKey.set('GENERIC');
      }
    }
  }

  private async apply(payment: DotOtpPaymentStatusDto): Promise<void> {
    if (this.destroyed) {
      return;
    }

    this.now.set(Date.now());
    this.payment.set(payment);
    clearTimeout(this.pollId);

    if (payment.status === 'Succeeded' && payment.completedOrderId) {
      await this.router.navigate(['/checkout/success', payment.completedOrderId], { replaceUrl: true });
    } else if (payment.status === 'Verifying') {
      // Another tab may be confirming right now, or support may resolve it while this page is open.
      this.pollId = setTimeout(() => void this.refresh(), VERIFYING_POLL_MS);
    } else if (payment.status === 'Expired') {
      this.errorKey.set('PAYMENT_EXPIRED');
    } else if (payment.status === 'Failed' && !this.errorKey()) {
      this.errorKey.set('GENERIC');
    }
  }
}
