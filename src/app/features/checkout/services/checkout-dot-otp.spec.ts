import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { of } from 'rxjs';
import { vi } from 'vitest';

import { AuthSessionService } from '../../../core/auth/auth-session.service';
import { CartFacade } from '../../cart/services/cart.facade';
import { CheckoutFacade } from './checkout.facade';
import { CheckoutService } from './checkout.service';
import { DotOtpWalletOption, dotOtpChargePreview, isDotOtpMethod } from '../models/checkout';

const JORDAN_WALLETS: DotOtpWalletOption[] = [
  { key: 'zaincash-jo', nameEn: 'Zain Cash', nameAr: 'زين كاش', country: 'JO', currency: 'JOD', currencyPerUsd: 0.709, minAmount: null, msisdnPrefix: '962' },
  { key: 'orangemoney-jo', nameEn: 'Orange Money', nameAr: 'أورنج موني', country: 'JO', currency: 'JOD', currencyPerUsd: 0.709, minAmount: 1, msisdnPrefix: '962' },
  { key: 'uwallet-jo', nameEn: 'UWallet', nameAr: 'يو والت', country: 'JO', currency: 'JOD', currencyPerUsd: 0.709, minAmount: null, msisdnPrefix: '962' },
];

const TOTALS = (total: number) => ({
  subtotal: total, totalDiscount: 0, tax: 0, total, itemCount: 1,
  appliedPromotions: [], validationErrors: [], appliedCouponCode: null,
});

describe('CheckoutFacade — DOT OTP wallets', () => {
  let facade: CheckoutFacade;
  let loadCart: ReturnType<typeof vi.fn>;
  let service: { getConfiguration: ReturnType<typeof vi.fn>; getTotalsPreview: ReturnType<typeof vi.fn>; confirmDotOtpPin: ReturnType<typeof vi.fn> };

  function setup(cartTotal = 10): void {
    loadCart = vi.fn().mockResolvedValue(undefined);
    const cartFacade = {
      items: signal([]),
      summary: signal({
        subtotal: cartTotal, totalDiscount: 0, tax: 0, total: cartTotal, itemCount: 1,
        appliedPromotions: [], validationErrors: [], appliedCouponCode: null,
      }),
      load: loadCart,
      isEmpty: () => false,
    };
    service = {
      getConfiguration: vi.fn().mockReturnValue(of({
        developmentCheckoutEnabled: false,
        dotCheckoutEnabled: false,
        dotFawryCheckoutEnabled: false,
        cryptomusCheckoutEnabled: true,
        oxaPayCheckoutEnabled: false,
        dotOtpWallets: JORDAN_WALLETS,
      })),
      getTotalsPreview: vi.fn().mockReturnValue(of(TOTALS(cartTotal))),
      confirmDotOtpPin: vi.fn(),
    };

    TestBed.configureTestingModule({
      providers: [
        CheckoutFacade,
        AuthSessionService,
        { provide: CartFacade, useValue: cartFacade },
        { provide: CheckoutService, useValue: service },
      ],
    });
    facade = TestBed.inject(CheckoutFacade);
  }

  it('lists Jordan wallets only when billing country is JO', async () => {
    setup();
    await facade.loadConfiguration();

    facade.updateBillingField('country', 'US');
    expect(facade.availablePaymentMethods().filter(isDotOtpMethod)).toEqual([]);

    facade.updateBillingField('country', 'JO');
    expect(facade.availablePaymentMethods().filter(isDotOtpMethod)).toEqual([
      'dototp:zaincash-jo', 'dototp:orangemoney-jo', 'dototp:uwallet-jo',
    ]);
  });

  it('offers a wallet country in the billing country list even though it is not a built-in one', async () => {
    setup();
    expect(facade.billingCountries().some((c) => c.value === 'JO')).toBe(false);

    await facade.loadConfiguration();

    expect(facade.billingCountries().filter((c) => c.value === 'JO')).toEqual([{ value: 'JO', label: 'Jordan' }]);
    expect(facade.billingCountries()[0].value).toBe('US');
  });

  it('charge preview is 7.09 JOD for $10', async () => {
    setup(10);
    await facade.loadConfiguration();
    facade.updateBillingField('country', 'JO');
    facade.selectPaymentMethod('dototp:zaincash-jo');
    await Promise.resolve();

    expect(facade.dotOtpChargePreview()).toEqual({ amount: 7.09, currency: 'JOD', decimals: 2, belowMinimum: false, minAmount: null });
  });

  it('flags orange money below 1 JOD as belowMinimum', async () => {
    setup(1);
    await facade.loadConfiguration();
    facade.updateBillingField('country', 'JO');
    facade.selectPaymentMethod('dototp:orangemoney-jo');
    await Promise.resolve();

    expect(facade.dotOtpChargePreview()?.belowMinimum).toBe(true);
  });

  it('previews totals with the dototp gateway key, not the wallet key', async () => {
    setup();
    await facade.loadConfiguration();
    facade.updateBillingField('country', 'JO');
    facade.selectPaymentMethod('dototp:uwallet-jo');

    expect(service.getTotalsPreview).toHaveBeenLastCalledWith('dototp', 'JO');
  });

  it('reloads the cart once the wallet payment succeeds, so paid items do not linger in it', async () => {
    setup();
    service.confirmDotOtpPin.mockReturnValue(of({ status: 'Succeeded' }));

    await facade.confirmDotOtpPin('a1', '1234');

    expect(loadCart).toHaveBeenCalledTimes(1);
  });

  it('membership checkout offers no wallets and drops a wallet left selected from the cart', async () => {
    setup();
    await facade.loadConfiguration();
    facade.updateBillingField('country', 'JO');
    facade.selectPaymentMethod('dototp:zaincash-jo');

    facade.initialize({ membership: true });
    await Promise.resolve();

    expect(facade.availablePaymentMethods()).toEqual(['crypto']);
    expect(facade.paymentMethod()).toBe('crypto');
    expect(facade.dotOtpChargePreview()).toBeNull();

    facade.initialize();
    expect(facade.availablePaymentMethods().filter(isDotOtpMethod)).toHaveLength(3);
  });

  it('switching country away from JO clears a dototp selection', async () => {
    setup();
    await facade.loadConfiguration();
    facade.updateBillingField('country', 'JO');
    facade.selectPaymentMethod('dototp:zaincash-jo');

    facade.updateBillingField('country', 'EG');

    expect(isDotOtpMethod(facade.paymentMethod())).toBe(false);
  });
});

describe('dotOtpChargePreview', () => {
  // DOT (Dec 2026): amounts are sent with 2 decimals, JOD included.
  it('rounds JOD to 2 decimals away from zero', () => {
    expect(dotOtpChargePreview(5, JORDAN_WALLETS[0]).amount).toBe(3.55); // 3.545
    expect(dotOtpChargePreview(1.25, JORDAN_WALLETS[0]).amount).toBe(0.89); // 0.88625
  });

  it('rounds 2-decimal currencies to 2', () => {
    expect(dotOtpChargePreview(10, { ...JORDAN_WALLETS[0], currency: 'EGP', currencyPerUsd: 48.123 }).amount).toBe(481.23);
  });
});
