import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { COMMERCE_API } from '../../../core/api/api-endpoints';
import { ApiClientService } from '../../../core/api/api-client.service';
import { CartTotalsApiDto, CheckoutRequest, OrderApiDto } from '../../cart/models/cart-api.model';
import {
  CheckoutConfigurationDto,
  CryptomusCheckoutInitiationDto,
  CryptomusPaymentStatusDto,
  DotCheckoutInitiationDto,
  DotFawryCheckoutInitiationDto,
  DotFawryPaymentStatusDto,
  DotOtpPaymentStatusDto,
  DotPaymentStatusDto,
  OxaPayCheckoutInitiationDto,
  OxaPayPaymentStatusDto,
} from '../models/checkout';

interface InitiateDotCheckoutRequest {
  email: string;
  country: string;
  wallet: string;
}

interface InitiateCryptomusCheckoutRequest {
  email: string;
  country: string;
}

interface InitiateOxaPayCheckoutRequest {
  email: string;
  country: string;
}

interface InitiateDotFawryCheckoutRequest {
  email: string;
  country: string;
  phoneNumber: string;
  customerName: string | null;
  wallet: string;
}

interface InitiateDotOtpCheckoutRequest {
  email: string;
  country: string;
  phoneNumber: string;
  customerName: string | null;
  wallet: string;
}

@Injectable({
  providedIn: 'root',
})
export class CheckoutService {
  private readonly api = inject(ApiClientService);

  checkout(request: CheckoutRequest, idempotencyKey: string): Observable<OrderApiDto> {
    return this.api.post<OrderApiDto>(COMMERCE_API.checkout, request, {
      headers: { 'Idempotency-Key': idempotencyKey },
    });
  }

  getConfiguration(): Observable<CheckoutConfigurationDto> {
    return this.api.get<CheckoutConfigurationDto>(COMMERCE_API.checkoutConfiguration);
  }

  getTotalsPreview(paymentMethod: string, country: string): Observable<CartTotalsApiDto> {
    return this.api.get<CartTotalsApiDto>(COMMERCE_API.checkoutTotalsPreview, {
      params: { paymentMethod, country },
    });
  }

  setStars(stars: number): Observable<void> {
    return this.api.put<void>(COMMERCE_API.cartStars, { stars });
  }

  getOrder(orderId: string): Observable<OrderApiDto> {
    return this.api.get<OrderApiDto>(COMMERCE_API.order(orderId));
  }

  initiateDotCheckout(
    request: InitiateDotCheckoutRequest,
    idempotencyKey: string,
  ): Observable<DotCheckoutInitiationDto> {
    return this.api.post<DotCheckoutInitiationDto>(COMMERCE_API.checkoutDot, request, {
      headers: { 'Idempotency-Key': idempotencyKey },
    });
  }

  getDotPaymentStatus(paymentAttemptId: string): Observable<DotPaymentStatusDto> {
    return this.api.get<DotPaymentStatusDto>(COMMERCE_API.dotPaymentStatus(paymentAttemptId));
  }

  initiateDotOtpCheckout(request: InitiateDotOtpCheckoutRequest, idempotencyKey: string): Observable<DotOtpPaymentStatusDto> {
    return this.api.post<DotOtpPaymentStatusDto>(COMMERCE_API.checkoutDotOtp, request, {
      headers: { 'Idempotency-Key': idempotencyKey },
    });
  }

  confirmDotOtpPin(paymentAttemptId: string, pin: string): Observable<DotOtpPaymentStatusDto> {
    return this.api.post<DotOtpPaymentStatusDto>(COMMERCE_API.dotOtpConfirm(paymentAttemptId), { pin });
  }

  resendDotOtpPin(paymentAttemptId: string, phoneNumber: string): Observable<DotOtpPaymentStatusDto> {
    return this.api.post<DotOtpPaymentStatusDto>(COMMERCE_API.dotOtpResend(paymentAttemptId), { phoneNumber });
  }

  cancelDotOtpPayment(paymentAttemptId: string): Observable<DotOtpPaymentStatusDto> {
    return this.api.post<DotOtpPaymentStatusDto>(COMMERCE_API.dotOtpCancel(paymentAttemptId), {});
  }

  getDotOtpPaymentStatus(paymentAttemptId: string): Observable<DotOtpPaymentStatusDto> {
    return this.api.get<DotOtpPaymentStatusDto>(COMMERCE_API.dotOtpStatus(paymentAttemptId));
  }

  initiateDotFawryCheckout(
    request: InitiateDotFawryCheckoutRequest,
    idempotencyKey: string,
  ): Observable<DotFawryCheckoutInitiationDto> {
    return this.api.post<DotFawryCheckoutInitiationDto>(COMMERCE_API.checkoutDotFawry, request, {
      headers: { 'Idempotency-Key': idempotencyKey },
    });
  }

  getDotFawryPaymentStatus(paymentAttemptId: string): Observable<DotFawryPaymentStatusDto> {
    return this.api.get<DotFawryPaymentStatusDto>(COMMERCE_API.dotFawryPaymentStatus(paymentAttemptId));
  }

  initiateCryptomusCheckout(
    request: InitiateCryptomusCheckoutRequest,
    idempotencyKey: string,
  ): Observable<CryptomusCheckoutInitiationDto> {
    return this.api.post<CryptomusCheckoutInitiationDto>(COMMERCE_API.checkoutCryptomus, request, {
      headers: { 'Idempotency-Key': idempotencyKey },
    });
  }

  getCryptomusPaymentStatus(paymentAttemptId: string): Observable<CryptomusPaymentStatusDto> {
    return this.api.get<CryptomusPaymentStatusDto>(COMMERCE_API.cryptomusPaymentStatus(paymentAttemptId));
  }

  initiateOxaPayCheckout(
    request: InitiateOxaPayCheckoutRequest,
    idempotencyKey: string,
  ): Observable<OxaPayCheckoutInitiationDto> {
    return this.api.post<OxaPayCheckoutInitiationDto>(COMMERCE_API.checkoutOxaPay, request, {
      headers: { 'Idempotency-Key': idempotencyKey },
    });
  }

  getOxaPayPaymentStatus(paymentAttemptId: string): Observable<OxaPayPaymentStatusDto> {
    return this.api.get<OxaPayPaymentStatusDto>(COMMERCE_API.oxaPayPaymentStatus(paymentAttemptId));
  }
}
