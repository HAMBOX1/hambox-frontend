import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { provideApiTestBed } from '../../../../testing/common-test.providers';
import { ApiError } from '../../../../core/models/api-error.model';
import { CartFacade } from '../../../cart/services/cart.facade';
import { CheckoutFacade } from '../../services/checkout.facade';
import { PaymentProcessingPageComponent } from './payment-processing-page.component';

describe('PaymentProcessingPageComponent', () => {
  let component: PaymentProcessingPageComponent;
  let fixture: ComponentFixture<PaymentProcessingPageComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PaymentProcessingPageComponent],
      providers: [provideRouter([{ path: '**', children: [] }]), provideApiTestBed()],
    }).compileComponents();

    fixture = TestBed.createComponent(PaymentProcessingPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should render the processing card', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('app-payment-processing-card')).toBeTruthy();
  });
});

describe('PaymentProcessingPageComponent — DOT OTP wallet refused while sending the code', () => {
  it('shows the translated reason, not the server text', async () => {
    await TestBed.configureTestingModule({
      imports: [PaymentProcessingPageComponent],
      providers: [provideRouter([{ path: '**', children: [] }]), provideApiTestBed()],
    })
      .overrideProvider(ActivatedRoute, { useValue: { snapshot: { queryParamMap: convertToParamMap({ mode: 'checkout' }) } } })
      .compileComponents();
    const checkout = TestBed.inject(CheckoutFacade);
    Object.assign(checkout, {
      paymentMethod: () => 'dototp:orangemoney-jo',
      initiateDotOtpCheckout: () =>
        Promise.reject(new ApiError('server text', { status: 400, code: 'DotOtp.InsufficientBalance' })),
    });
    Object.assign(TestBed.inject(CartFacade), { isEmpty: () => false });

    const fixture = TestBed.createComponent(PaymentProcessingPageComponent);
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    const alert = (fixture.nativeElement as HTMLElement).querySelector('[role=alert]')!;
    expect(alert.textContent).toContain('CHECKOUT.DOT_OTP.ERRORS.INSUFFICIENT_BALANCE');
    expect(alert.textContent).not.toContain('server text');
  });
});
