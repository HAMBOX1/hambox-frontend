import { HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';

import { provideApiTestBed } from '../../../../../testing/common-test.providers';
import { PaymentGatewayDetailDto } from '../../models/payment-gateway.model';
import { PaymentGatewayDetailPageComponent } from './payment-gateway-detail-page.component';

const WALLET = {
  key: 'zaincash-jo', nameEn: 'Zain Cash', nameAr: 'زين كاش', opId: 215, country: 'JO', currency: 'JOD',
  currencyPerUsd: 0.709, minAmount: null, otpValiditySeconds: 60, msisdnPrefix: '962', serviceId: null, enabled: true,
};
const CONFIG = { otpMessage: 'Code ##', otpMessageAr: 'رمز ##', wallets: [WALLET] };

describe('PaymentGatewayDetailPageComponent', () => {
  let fixture: ComponentFixture<PaymentGatewayDetailPageComponent>;
  let http: HttpTestingController;

  const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
  const url = (key: string) => `/api/v1/admin/payment-gateways/${key}`;
  const element = () => fixture.nativeElement as HTMLElement;

  async function render(gatewayKey: string, additionalConfigJson: string | null): Promise<void> {
    TestBed.configureTestingModule({
      imports: [PaymentGatewayDetailPageComponent],
      providers: [
        provideApiTestBed(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ gatewayKey }) } } },
      ],
    });
    fixture = TestBed.createComponent(PaymentGatewayDetailPageComponent);
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    const detail: PaymentGatewayDetailDto = {
      gatewayKey, displayName: 'Gateway', isEnabled: false, isTestMode: true, feePercent: null, baseUrl: null,
      accountId: null, secondaryId: null, hasApiKey: false, hasApiSecret: false, webhookUrl: null,
      frontendResultUrl: null, additionalConfigJson, modifiedOnUtc: '2026-12-19T00:00:00Z',
    };
    http.expectOne(url(gatewayKey)).flush(detail);
    await flush();
    fixture.detectChanges();
  }

  async function save(): Promise<void> {
    element().querySelector('form')!.dispatchEvent(new Event('submit'));
    await flush();
    fixture.detectChanges();
  }

  function type(testId: string, value: string): void {
    const field = element().querySelector<HTMLInputElement>(`[data-testid="${testId}"]`)!;
    field.value = value;
    field.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  const savedConfig = (key: string) =>
    http.expectOne((r) => r.method === 'PUT' && r.url === url(key)).request.body.additionalConfigJson;

  it('saveGeneral preserves additionalConfigJson for non-dototp gateways', async () => {
    await render('cryptomus', '{"lifetime":5}');

    await save();

    expect(savedConfig('cryptomus')).toBe('{"lifetime":5}');
    expect(element().querySelector('app-dot-otp-config-editor')).toBeNull();
    expect(element().querySelector('#pg-test-mode')).not.toBeNull();
  });

  it('dototp has no test-mode toggle: DOT wallets run on production only', async () => {
    await render('dototp', JSON.stringify(CONFIG));
    expect(element().querySelector('#pg-test-mode')).toBeNull();
  });

  it('dototp wallet edits serialize into additionalConfigJson', async () => {
    await render('dototp', JSON.stringify(CONFIG));

    type('wallet-0-currencyPerUsd', '0.71');
    type('wallet-0-minAmount', '1');
    await save();

    expect(JSON.parse(savedConfig('dototp'))).toEqual({
      ...CONFIG,
      wallets: [{ ...WALLET, currencyPerUsd: 0.71, minAmount: 1 }],
    });
  });

  it('a wallet for a new country can be added', async () => {
    await render('dototp', JSON.stringify(CONFIG));

    element().querySelector<HTMLButtonElement>('[data-testid="add-wallet"]')!.click();
    fixture.detectChanges();
    const values: Record<string, string> = {
      key: 'wallet-kw', nameEn: 'KW Wallet', opId: '300', country: 'kw', currency: 'kwd', currencyPerUsd: '0.31', msisdnPrefix: '965',
    };
    for (const [field, value] of Object.entries(values)) {
      type(`wallet-1-${field}`, value);
    }
    await save();

    expect(JSON.parse(savedConfig('dototp')).wallets[1]).toEqual({
      key: 'wallet-kw', nameEn: 'KW Wallet', nameAr: '', opId: 300, country: 'KW', currency: 'KWD',
      currencyPerUsd: 0.31, minAmount: null, otpValiditySeconds: 60, msisdnPrefix: '965', serviceId: null, enabled: true,
    });
  });

  it('template without ## blocks save', async () => {
    await render('dototp', JSON.stringify(CONFIG));

    type('otp-message', 'Your code');
    await save();

    http.expectNone((r) => r.method === 'PUT');
    expect(element().querySelector('[data-testid="config-invalid"]')).not.toBeNull();
  });
});
