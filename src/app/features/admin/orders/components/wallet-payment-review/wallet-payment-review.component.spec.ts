import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';

import { WalletPaymentReviewComponent, WalletPaymentSettlement } from './wallet-payment-review.component';

describe('WalletPaymentReviewComponent', () => {
  let fixture: ComponentFixture<WalletPaymentReviewComponent>;
  let settled: WalletPaymentSettlement[];

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [WalletPaymentReviewComponent],
      providers: [provideTranslateService({ lang: 'en', fallbackLang: 'en' })],
    });
    fixture = TestBed.createComponent(WalletPaymentReviewComponent);
    fixture.componentRef.setInput('review', {
      amount: 7.09, currency: 'JOD', maskedMsisdn: '********4567', otpId: 'otp-1', partnerTransactionId: 'p1', otpExpiredOnUtc: null,
    });
    settled = [];
    fixture.componentInstance.settled.subscribe((value) => settled.push(value));
    fixture.detectChanges();
  });

  const el = <T extends HTMLElement>(id: string) => (fixture.nativeElement as HTMLElement).querySelector<T>(`[data-testid="${id}"]`)!;

  it('shows what DOT needs to find the payment', () => {
    const text = (fixture.nativeElement as HTMLElement).textContent!;
    for (const value of ['7.09 JOD', 'JOD', '4567', 'otp-1', 'p1']) {
      expect(text).toContain(value);
    }
  });

  it('charged needs the DOT reference', () => {
    expect(el<HTMLButtonElement>('charged').disabled).toBe(true);

    const reference = el<HTMLInputElement>('reference');
    reference.value = '  DOT-7 ';
    reference.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    el('charged').click();

    expect(settled).toEqual([{ charged: true, reference: 'DOT-7' }]);
  });

  it('not charged asks once more before failing the order', () => {
    el('not-charged').click();
    fixture.detectChanges();
    expect(settled).toEqual([]);

    el('not-charged-confirm').click();

    expect(settled).toEqual([{ charged: false, reference: null }]);
  });
});
