import { Component, input } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { vi } from 'vitest';

import { ApiError } from '../../../../core/models/api-error.model';
import { StorefrontFooterComponent } from '../../../../shared/components/storefront-footer/storefront-footer.component';
import { StorefrontNavComponent } from '../../../../shared/components/storefront-nav/storefront-nav.component';
import { StorefrontNavLinksService } from '../../../home/services/storefront-nav-links.service';
import { DotOtpPaymentStatusDto } from '../../models/checkout';
import { CheckoutFacade } from '../../services/checkout.facade';
import { DotOtpPaymentPageComponent } from './dot-otp-payment-page.component';

@Component({ selector: 'app-storefront-nav', template: '' })
class NavStubComponent {
  readonly links = input<unknown>();
  readonly mode = input<string>();
}

@Component({ selector: 'app-storefront-footer', template: '' })
class FooterStubComponent {}

const ATTEMPT_ID = 'a1';

function status(overrides: Partial<DotOtpPaymentStatusDto> = {}): DotOtpPaymentStatusDto {
  return {
    paymentAttemptId: ATTEMPT_ID,
    orderId: 'o1',
    status: 'AwaitingPin',
    walletKey: 'zaincash-jo',
    maskedMsisdn: '9627*****567',
    chargeAmount: 7.09,
    currency: 'JOD',
    otpExpiresOnUtc: new Date(Date.now() + 60_000).toISOString(),
    sendsRemaining: 2,
    failureCode: null,
    completedOrderId: null,
    ...overrides,
  };
}

const apiError = (code: string, httpStatus = 400) => new ApiError('server text', { status: httpStatus, code });

describe('DotOtpPaymentPageComponent', () => {
  let fixture: ComponentFixture<DotOtpPaymentPageComponent>;
  let facade: Record<'getDotOtpPaymentStatus' | 'confirmDotOtpPin' | 'resendDotOtpPin' | 'cancelDotOtpPayment', ReturnType<typeof vi.fn>>;
  let navigate: ReturnType<typeof vi.spyOn>;

  async function render(initial: DotOtpPaymentStatusDto, phoneNumber: string | null = '0791234567'): Promise<void> {
    window.history.replaceState(phoneNumber ? { phoneNumber } : {}, '');
    facade = {
      getDotOtpPaymentStatus: vi.fn().mockResolvedValue(initial),
      confirmDotOtpPin: vi.fn(),
      resendDotOtpPin: vi.fn(),
      cancelDotOtpPayment: vi.fn(),
    };
    TestBed.configureTestingModule({
      imports: [DotOtpPaymentPageComponent],
      providers: [
        provideRouter([]),
        provideTranslateService({ lang: 'en', fallbackLang: 'en' }),
        { provide: CheckoutFacade, useValue: facade },
        { provide: StorefrontNavLinksService, useValue: { links: () => [] } },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ paymentAttemptId: ATTEMPT_ID }) } } },
      ],
    });
    TestBed.overrideComponent(DotOtpPaymentPageComponent, {
      remove: { imports: [StorefrontNavComponent, StorefrontFooterComponent] },
      add: { imports: [NavStubComponent, FooterStubComponent] },
    });
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(DotOtpPaymentPageComponent);
    fixture.detectChanges();
    await settle();
  }

  async function settle(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
  }

  const el = <T extends HTMLElement>(testId: string): T | null =>
    (fixture.nativeElement as HTMLElement).querySelector<T>(`[data-testid="${testId}"]`);

  async function submitPin(pin: string): Promise<void> {
    const field = el<HTMLInputElement>('pin')!;
    field.value = pin;
    field.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    el<HTMLButtonElement>('confirm')!.click();
    await settle();
  }

  afterEach(() => fixture.destroy());

  it('shows PIN form for AwaitingPin', async () => {
    await render(status());

    expect(el('pin')).not.toBeNull();
    expect(el('pin-form')!.textContent).toContain('CHECKOUT.DOT_OTP.CODE_SENT');
  });

  it('invalid PIN error keeps form and shows INVALID_PIN', async () => {
    await render(status());
    facade.confirmDotOtpPin.mockRejectedValue(apiError('DotOtp.InvalidPin'));

    await submitPin('1234');

    expect(el('pin')).not.toBeNull();
    expect(el('error')!.textContent).toContain('CHECKOUT.DOT_OTP.ERRORS.INVALID_PIN');
  });

  it('sends Arabic-Indic digits as ASCII', async () => {
    await render(status());
    facade.confirmDotOtpPin.mockRejectedValue(apiError('DotOtp.InvalidPin'));

    await submitPin('١٢٣٤');

    expect(facade.confirmDotOtpPin).toHaveBeenCalledWith(ATTEMPT_ID, '1234');
  });

  it('succeeded navigates to order success', async () => {
    await render(status());
    facade.confirmDotOtpPin.mockResolvedValue(status({ status: 'Succeeded', completedOrderId: 'o1' }));

    await submitPin('1234');

    expect(navigate).toHaveBeenCalledWith(['/checkout/success', 'o1'], expect.anything());
  });

  it('verifying shows do-not-pay-again notice and no form', async () => {
    await render(status({ status: 'Verifying' }));

    expect(el('pin')).toBeNull();
    expect(el('verifying')!.textContent).toContain('CHECKOUT.DOT_OTP.VERIFYING');
  });

  it('a dropped connection while confirming re-reads the status instead of inviting a second payment', async () => {
    await render(status());
    facade.confirmDotOtpPin.mockRejectedValue(apiError('Http.0', 0));
    facade.getDotOtpPaymentStatus.mockResolvedValue(status({ status: 'Verifying' }));

    await submitPin('1234');

    expect(el('pin')).toBeNull();
    expect(el('verifying')).not.toBeNull();
    expect(el('error')).toBeNull();
  });

  it('a final wallet rejection shows its reason and no form', async () => {
    await render(status());
    facade.confirmDotOtpPin.mockRejectedValue(apiError('DotOtp.InsufficientBalance'));
    facade.getDotOtpPaymentStatus.mockResolvedValue(status({ status: 'Failed', failureCode: '1004' }));

    await submitPin('1234');

    expect(el('pin')).toBeNull();
    expect(el('error')!.textContent).toContain('CHECKOUT.DOT_OTP.ERRORS.INSUFFICIENT_BALANCE');
  });

  it('resend disabled before expiry', async () => {
    await render(status());

    expect(el<HTMLButtonElement>('resend')!.disabled).toBe(true);
  });

  it('resend after expiry sends the phone number and goes back to counting down', async () => {
    await render(status({ otpExpiresOnUtc: new Date(Date.now() - 1000).toISOString() }));
    facade.resendDotOtpPin.mockResolvedValue(status({ sendsRemaining: 1 }));

    el<HTMLButtonElement>('resend')!.click();
    await settle();

    expect(facade.resendDotOtpPin).toHaveBeenCalledWith(ATTEMPT_ID, '0791234567');
    expect(el<HTMLButtonElement>('resend')!.disabled).toBe(true);
  });

  it('offers no resend when the phone number is unknown or no sends remain', async () => {
    await render(status(), null);
    expect(el('resend')).toBeNull();
    expect(el('change-number')).not.toBeNull();
  });

  it('a failed status poll while verifying shows no error and keeps polling', async () => {
    await render(status({ status: 'Verifying' }));
    vi.useFakeTimers();
    try {
      facade.getDotOtpPaymentStatus.mockResolvedValue(status({ status: 'Verifying' }));
      await (fixture.componentInstance as unknown as { refresh(): Promise<void> }).refresh();
      facade.getDotOtpPaymentStatus.mockClear().mockRejectedValue(apiError('Http.0', 0));

      await vi.advanceTimersByTimeAsync(5000);
      await vi.advanceTimersByTimeAsync(5000);
      fixture.detectChanges();

      expect(facade.getDotOtpPaymentStatus).toHaveBeenCalledTimes(2);
      expect(el('error')).toBeNull();
      expect(el('verifying')).not.toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('change number cancels the payment before going back to checkout', async () => {
    await render(status());
    facade.cancelDotOtpPayment.mockResolvedValue(status({ status: 'Expired' }));

    el('change-number')!.click();
    await settle();

    expect(facade.cancelDotOtpPayment).toHaveBeenCalledWith(ATTEMPT_ID);
    expect(navigate).toHaveBeenCalledWith(['/checkout']);
  });

  it('change number stays here when the wallet is already being charged', async () => {
    await render(status());
    facade.cancelDotOtpPayment.mockResolvedValue(status({ status: 'Verifying' }));

    el('change-number')!.click();
    await settle();

    expect(navigate).not.toHaveBeenCalled();
    expect(el('verifying')).not.toBeNull();
  });

  it('reopening a refused payment still says why', async () => {
    await render(status({ status: 'Failed', failureCode: '1004' }));

    expect(el('error')!.textContent).toContain('CHECKOUT.DOT_OTP.ERRORS.INSUFFICIENT_BALANCE');
  });

  it('an expired code that cannot be resent points to starting again', async () => {
    await render(status({ otpExpiresOnUtc: new Date(Date.now() - 1000).toISOString(), sendsRemaining: 0 }));

    expect(el('pin-form')!.textContent).toContain('CHECKOUT.DOT_OTP.EXPIRED_START_AGAIN');
  });
});
