import { computed, inject, Injectable, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { AuthSessionService } from '../../../core/auth/auth-session.service';
import { ApiError } from '../../../core/models/api-error.model';
import { clearIdempotencyKey, getOrCreateIdempotencyKey } from '../../../shared/utils/idempotency-key.util';
import { CartFacade } from '../../cart/services/cart.facade';
import { CartSummary } from '../../cart/models/cart';
import { OrderApiDto } from '../../cart/models/cart-api.model';
import { mapCartSummary } from '../../cart/utils/cart.mapper';
import { CheckoutService } from './checkout.service';
import {
  BillingDetails,
  CheckoutOrderItem,
  CheckoutSummary,
  CountryOption,
  CryptomusCheckoutInitiationDto,
  CryptomusPaymentStatusDto,
  DOT_FAWRY_WALLET_IDS,
  DOT_FAWRY_WALLET_OPERATOR,
  DOT_WALLET_IDS,
  DOT_WALLET_OPERATOR,
  DotCheckoutInitiationDto,
  DotFawryCheckoutInitiationDto,
  DotFawryPaymentStatusDto,
  DOT_OTP_GATEWAY_KEY,
  DotOtpChargePreview,
  DotOtpPaymentStatusDto,
  DotOtpWalletOption,
  dotOtpChargePreview,
  dotOtpMethodId,
  dotOtpWalletKey,
  DotPaymentStatusDto,
  isDotOtpMethod,
  isDotFawryWallet,
  isDotWallet,
  OxaPayCheckoutInitiationDto,
  OxaPayPaymentStatusDto,
  PaymentMethodId,
} from '../models/checkout';
import { CHECKOUT_COUNTRIES } from './checkout.constants';
import { mapOrderToSuccessDetails } from '../utils/checkout.mapper';

const INITIAL_BILLING: BillingDetails = {
  email: '',
  country: 'US',
  phoneNumber: '',
  customerName: '',
};

const IDEMPOTENCY_SCOPE = 'checkout';
const DOT_IDEMPOTENCY_SCOPE = 'checkout-dot';
const DOT_FAWRY_IDEMPOTENCY_SCOPE = 'checkout-dot-fawry';
const CRYPTOMUS_IDEMPOTENCY_SCOPE = 'checkout-cryptomus';
const OXAPAY_IDEMPOTENCY_SCOPE = 'checkout-oxapay';
const DOT_OTP_IDEMPOTENCY_SCOPE = 'checkout-dot-otp';

@Injectable({
  providedIn: 'root',
})
export class CheckoutFacade {
  private readonly cartFacade = inject(CartFacade);
  private readonly checkoutService = inject(CheckoutService);
  private readonly authSession = inject(AuthSessionService);

  private readonly paymentMethodState = signal<PaymentMethodId>('card');
  private readonly billingDetailsState = signal<BillingDetails>({ ...INITIAL_BILLING });
  private readonly discountCodeState = signal('');
  private readonly discountErrorState = signal<string | null>(null);
  private readonly discountApplyingState = signal(false);
  private readonly submittingState = signal(false);
  private readonly errorState = signal<string | null>(null);
  private readonly lastOrderState = signal<OrderApiDto | null>(null);
  private readonly developmentCheckoutEnabledState = signal(false);
  private readonly dotCheckoutEnabledState = signal(false);
  private readonly dotFawryCheckoutEnabledState = signal(false);
  private readonly cryptomusCheckoutEnabledState = signal(false);
  private readonly oxapayCheckoutEnabledState = signal(false);
  private readonly dotOtpWalletsState = signal<readonly DotOtpWalletOption[]>([]);
  /** DOT OTP wallets pay for carts only; the server refuses them for memberships. */
  private readonly dotOtpAllowedState = signal(true);
  private readonly configurationLoadingState = signal(false);
  private readonly gatewayPreviewState = signal<CartSummary | null>(null);
  private previewRequestToken = 0;
  private readonly starsChosenState = signal(false);
  private readonly starsBusyState = signal(false);
  readonly starsBusy = this.starsBusyState.asReadonly();

  readonly paymentMethod = this.paymentMethodState.asReadonly();
  readonly billingDetails = this.billingDetailsState.asReadonly();
  readonly discountCode = this.discountCodeState.asReadonly();
  readonly discountError = this.discountErrorState.asReadonly();
  readonly discountApplying = this.discountApplyingState.asReadonly();
  readonly submitting = this.submittingState.asReadonly();
  readonly error = this.errorState.asReadonly();
  readonly lastOrder = this.lastOrderState.asReadonly();
  readonly developmentCheckoutEnabled = this.developmentCheckoutEnabledState.asReadonly();
  readonly configurationLoading = this.configurationLoadingState.asReadonly();

  /**
   * "card" is hidden — it has no real backend integration and silently falls through to the no-op
   * ImmediatePaymentProvider, collecting no real payment. Do not re-add it (or PayPal/Apple Pay,
   * same problem) until a real card processor is wired up. Fawry (Direct Billing, in-app, gated by
   * dotFawryCheckoutEnabled) is confirmed working directly against DOT. Orange Cash and Vodafone
   * Cash go through a different DOT product — the OTP redirect flow, same shape as the generic
   * "dot" carrier-billing option — gated by dotCheckoutEnabled instead, since that's the flag for
   * that product's own price-point/credential configuration. "crypto" (Cryptomus) is gated by
   * cryptomusCheckoutEnabled — verified end-to-end against the live Cryptomus API. "oxapay" is a
   * second, independent crypto gateway alongside Cryptomus, gated by oxapayCheckoutEnabled.
   */
  /** DOT OTP wallets offered for the current billing country (wallets are per-country data from the server). */
  readonly dotOtpWallets = computed<readonly DotOtpWalletOption[]>(() => {
    if (!this.dotOtpAllowedState()) {
      return [];
    }
    const country = this.billingDetailsState().country.toUpperCase();
    return this.dotOtpWalletsState().filter((wallet) => wallet.country.toUpperCase() === country);
  });

  /** The built-in billing countries plus every country that has an enabled wallet, so a new wallet country needs no code change. */
  readonly billingCountries = computed<readonly CountryOption[]>(() => {
    const known = new Set(CHECKOUT_COUNTRIES.map((country) => country.value));
    const extra = [...new Set(this.dotOtpWalletsState().map((wallet) => wallet.country.toUpperCase()))]
      .filter((code) => !known.has(code));
    const names = new Intl.DisplayNames(['en'], { type: 'region' });
    return [...CHECKOUT_COUNTRIES, ...extra.map((code) => ({ value: code, label: names.of(code) ?? code }))];
  });

  readonly selectedDotOtpWallet = computed<DotOtpWalletOption | null>(() => {
    const method = this.paymentMethodState();
    if (!isDotOtpMethod(method)) {
      return null;
    }
    const key = dotOtpWalletKey(method);
    return this.dotOtpWallets().find((wallet) => wallet.key === key) ?? null;
  });

  /** What the selected DOT OTP wallet will actually be charged, in its own currency (display only — the server prices it). */
  readonly dotOtpChargePreview = computed<DotOtpChargePreview | null>(() => {
    const wallet = this.selectedDotOtpWallet();
    return wallet ? dotOtpChargePreview(this.summary().total, wallet) : null;
  });

  readonly availablePaymentMethods = computed<readonly PaymentMethodId[]>(() => {
    const methods: PaymentMethodId[] = [];
    if (this.dotCheckoutEnabledState()) {
      methods.push('dot', ...DOT_WALLET_IDS);
    }
    if (this.dotFawryCheckoutEnabledState()) {
      methods.push(...DOT_FAWRY_WALLET_IDS);
    }
    methods.push(...this.dotOtpWallets().map((wallet) => dotOtpMethodId(wallet.key)));
    if (this.cryptomusCheckoutEnabledState()) {
      methods.push('crypto');
    }
    if (this.oxapayCheckoutEnabledState()) {
      methods.push('oxapay');
    }
    if (this.developmentCheckoutEnabledState()) {
      return ['development', ...methods];
    }
    return methods;
  });

  readonly isDevelopmentCheckout = computed(
    () => this.paymentMethodState() === 'development' && this.developmentCheckoutEnabledState(),
  );

  readonly orderItems = computed<readonly CheckoutOrderItem[]>(() =>
    this.cartFacade.items().map((item) => ({
      id: item.id,
      title: item.title,
      subtitle: `Qty ${item.quantity}`,
      imageUrl: item.imageUrl,
      deliveryBadge: item.instantDelivery ? 'Instant Digital' : 'Digital Delivery',
      price: item.price * item.quantity,
    })),
  );

  /**
   * Prefers the gateway-specific preview (fetched whenever the selected payment method or the cart's
   * discount changes — see {@link refreshGatewayPreview}) since gateways can carry their own fee
   * percent that overrides the platform default; falls back to the cart's own totals (platform
   * default rate) while a preview hasn't resolved yet or for the 'card'/'development' placeholders,
   * which have no gateway row to preview.
   */
  readonly summary = computed<CheckoutSummary>(() => {
    const cartSummary = this.gatewayPreviewState() ?? this.cartFacade.summary();
    return {
      subtotal: cartSummary.subtotal,
      totalDiscount: cartSummary.totalDiscount,
      tax: cartSummary.tax,
      total: cartSummary.total,
      appliedPromotions: cartSummary.appliedPromotions,
      validationErrors: cartSummary.validationErrors,
      appliedCouponCode: cartSummary.appliedCouponCode,
      starsRedeemed: cartSummary.starsRedeemed ?? 0,
      starsDiscount: cartSummary.starsDiscount ?? 0,
      starsAvailable: cartSummary.starsAvailable ?? 0,
      starsRequested: cartSummary.starsRequested ?? 0,
    };
  });

  initialize({ membership = false }: { membership?: boolean } = {}): void {
    this.dotOtpAllowedState.set(!membership);
    if (membership && isDotOtpMethod(this.paymentMethodState())) {
      this.paymentMethodState.set('card'); // replaced by a real method once the configuration loads
    }

    const userEmail = this.authSession.user()?.email;
    if (userEmail) {
      this.billingDetailsState.update((details) =>
        details.email ? details : { ...details, email: userEmail },
      );
    }

    const appliedCoupon = this.cartFacade.summary().appliedCouponCode;
    if (appliedCoupon) {
      this.discountCodeState.set(appliedCoupon);
    }

    void this.loadConfiguration();
  }

  /**
   * Discards any idempotency key left over from a previous visit. `reset()` never runs on a plain
   * checkout page load (only on an explicit full reset), so without this a key that outlived its
   * attempt — the customer navigated away before retrying, or came back much later in the same
   * tab/session — sits in sessionStorage indefinitely. Reusing it on the next attempt either throws
   * "already used with a different request" (if anything changed) or silently replays the old
   * cached response (if nothing did) instead of actually submitting. A fresh page visit is always
   * the start of a new attempt, so it's safe to discard here.
   */
  clearStaleIdempotencyKeys(): void {
    clearIdempotencyKey(IDEMPOTENCY_SCOPE);
    clearIdempotencyKey(DOT_IDEMPOTENCY_SCOPE);
    clearIdempotencyKey(DOT_FAWRY_IDEMPOTENCY_SCOPE);
    clearIdempotencyKey(CRYPTOMUS_IDEMPOTENCY_SCOPE);
    clearIdempotencyKey(OXAPAY_IDEMPOTENCY_SCOPE);
    clearIdempotencyKey(DOT_OTP_IDEMPOTENCY_SCOPE);
  }

  async loadConfiguration(): Promise<void> {
    this.configurationLoadingState.set(true);

    try {
      const configuration = await firstValueFrom(this.checkoutService.getConfiguration());
      this.developmentCheckoutEnabledState.set(configuration.developmentCheckoutEnabled);
      this.dotCheckoutEnabledState.set(configuration.dotCheckoutEnabled);
      this.dotFawryCheckoutEnabledState.set(configuration.dotFawryCheckoutEnabled);
      this.cryptomusCheckoutEnabledState.set(configuration.cryptomusCheckoutEnabled);
      this.oxapayCheckoutEnabledState.set(configuration.oxaPayCheckoutEnabled);
      this.dotOtpWalletsState.set(configuration.dotOtpWallets ?? []);
      if (configuration.developmentCheckoutEnabled) {
        this.paymentMethodState.set('development');
      } else if (!this.availablePaymentMethods().includes(this.paymentMethodState())) {
        // "card" (the default before configuration loads) is no longer a real option — fall back
        // to whichever real gateway is actually enabled, if any.
        const [first] = this.availablePaymentMethods();
        if (first) {
          this.paymentMethodState.set(first);
        }
      }
      void this.refreshGatewayPreview();
    } catch {
      this.developmentCheckoutEnabledState.set(false);
      this.dotCheckoutEnabledState.set(false);
      this.dotFawryCheckoutEnabledState.set(false);
      this.cryptomusCheckoutEnabledState.set(false);
      this.oxapayCheckoutEnabledState.set(false);
      this.dotOtpWalletsState.set([]);
    } finally {
      this.configurationLoadingState.set(false);
    }
  }

  selectPaymentMethod(method: PaymentMethodId): void {
    this.paymentMethodState.set(method);
    void this.refreshGatewayPreview();
  }

  /**
   * Re-previews Subtotal/Tax/Total for the currently selected payment method — gateways can carry
   * their own fee percent (see the Payment Gateways admin dashboard) that replaces the platform
   * default rate, so the total shown must depend on which gateway is selected. Called whenever the
   * selection or the cart's discount changes. A request token guards against an older, slower
   * response overwriting a newer one if the customer switches methods again before the first reply
   * lands.
   */
  private async refreshGatewayPreview(): Promise<void> {
    const method = this.paymentMethodState();
    // The placeholder methods normally use the cart's own totals, but a Stars discount only exists in the server preview.
    if ((method === 'card' || method === 'development') && !this.starsChosenState()) {
      this.gatewayPreviewState.set(null);
      return;
    }

    const token = ++this.previewRequestToken;
    try {
      const country = this.billingDetailsState().country;
      // DOT OTP wallets share one gateway row (and fee): preview with the gateway key, as checkout does.
      const previewKey = isDotOtpMethod(method) ? DOT_OTP_GATEWAY_KEY : method;
      const totals = await firstValueFrom(this.checkoutService.getTotalsPreview(previewKey, country));
      if (token === this.previewRequestToken) {
        this.gatewayPreviewState.set(mapCartSummary(totals));
      }
    } catch {
      if (token === this.previewRequestToken) {
        this.gatewayPreviewState.set(null);
      }
    }
  }

  updateBillingField<K extends keyof BillingDetails>(
    field: K,
    value: BillingDetails[K],
  ): void {
    this.billingDetailsState.update((details) => ({ ...details, [field]: value }));

    // DOT OTP wallets are per country: a wallet that no longer applies must not stay selected.
    if (field === 'country' && isDotOtpMethod(this.paymentMethodState())
      && !this.availablePaymentMethods().includes(this.paymentMethodState())) {
      const [first] = this.availablePaymentMethods();
      this.paymentMethodState.set(first ?? 'card');
      void this.refreshGatewayPreview();
    }
  }

  /** Chooses how many Stars to spend on this checkout (0 clears it); the server quotes what is actually usable. */
  async setStars(stars: number): Promise<void> {
    this.starsBusyState.set(true);
    try {
      await firstValueFrom(this.checkoutService.setStars(Math.max(Math.floor(stars), 0)));
      this.starsChosenState.set(stars > 0);
      await this.refreshGatewayPreview();
    } finally {
      this.starsBusyState.set(false);
    }
  }

  setDiscountCode(code: string): void {
    this.discountCodeState.set(code);
    this.discountErrorState.set(null);
  }

  async applyDiscount(): Promise<void> {
    const code = this.discountCodeState().trim();
    if (!code) {
      this.discountErrorState.set('Enter a coupon code.');
      return;
    }

    this.discountApplyingState.set(true);
    this.discountErrorState.set(null);

    try {
      const country = this.billingDetailsState().country;
      await this.cartFacade.applyCoupon(code, country);
      const validationErrors = this.cartFacade.summary().validationErrors;
      if (validationErrors.length > 0) {
        this.discountErrorState.set(validationErrors.join(' '));
      }
      await this.refreshGatewayPreview();
    } catch (error) {
      this.discountErrorState.set(this.toErrorMessage(error, 'Unable to apply coupon.'));
    } finally {
      this.discountApplyingState.set(false);
    }
  }

  async removeDiscount(): Promise<void> {
    this.discountApplyingState.set(true);
    this.discountErrorState.set(null);

    try {
      const country = this.billingDetailsState().country;
      await this.cartFacade.removeCoupon(country);
      this.discountCodeState.set('');
      await this.refreshGatewayPreview();
    } catch (error) {
      this.discountErrorState.set(this.toErrorMessage(error, 'Unable to remove coupon.'));
    } finally {
      this.discountApplyingState.set(false);
    }
  }

  async submitOrder(): Promise<OrderApiDto> {
    const billing = this.billingDetailsState();
    if (!billing.email.trim()) {
      throw new Error('Email is required to complete checkout.');
    }

    this.submittingState.set(true);
    this.errorState.set(null);

    try {
      const idempotencyKey = getOrCreateIdempotencyKey(IDEMPOTENCY_SCOPE);
      const order = await firstValueFrom(
        this.checkoutService.checkout(
          {
            email: billing.email.trim(),
            country: billing.country,
            paymentMethod: this.paymentMethodState(),
          },
          idempotencyKey,
        ),
      );

      clearIdempotencyKey(IDEMPOTENCY_SCOPE);
      this.lastOrderState.set(order);
      await this.cartFacade.load();
      return order;
    } catch (error) {
      // A failed attempt (validation, out of stock, etc.) must not leave a stale key behind —
      // otherwise retrying with any changed field (coupon, cart) gets rejected as a payload
      // mismatch instead of actually retrying.
      clearIdempotencyKey(IDEMPOTENCY_SCOPE);
      this.errorState.set(this.toErrorMessage(error, 'Checkout failed. Please try again.'));
      throw error;
    } finally {
      this.submittingState.set(false);
    }
  }

  /**
   * Initiates DOT checkout and returns the redirect target — callers must navigate the browser to
   * `otpLandingPageUrl` themselves (a full page navigation, not an in-app route). Unlike
   * {@link submitOrder}, this never resolves to a finished order: the order stays Pending until the
   * customer completes OTP with DOT and HAMBOX verifies the charge server-to-server.
   */
  async initiateDotCheckout(): Promise<DotCheckoutInitiationDto> {
    const billing = this.billingDetailsState();
    if (!billing.email.trim()) {
      throw new Error('Email is required to complete checkout.');
    }

    this.submittingState.set(true);
    this.errorState.set(null);

    try {
      const method = this.paymentMethodState();
      const wallet = isDotWallet(method) ? DOT_WALLET_OPERATOR[method] : 'OrangeCash';
      const idempotencyKey = getOrCreateIdempotencyKey(DOT_IDEMPOTENCY_SCOPE);
      const initiation = await firstValueFrom(
        this.checkoutService.initiateDotCheckout(
          { email: billing.email.trim(), country: billing.country, wallet },
          idempotencyKey,
        ),
      );

      clearIdempotencyKey(DOT_IDEMPOTENCY_SCOPE);
      return initiation;
    } catch (error) {
      clearIdempotencyKey(DOT_IDEMPOTENCY_SCOPE);
      this.errorState.set(this.toErrorMessage(error, 'Checkout failed. Please try again.'));
      throw error;
    } finally {
      this.submittingState.set(false);
    }
  }

  async getDotPaymentStatus(paymentAttemptId: string): Promise<DotPaymentStatusDto> {
    return firstValueFrom(this.checkoutService.getDotPaymentStatus(paymentAttemptId));
  }

  /**
   * Initiates a DOT Fawry Direct Billing checkout for whichever of the three mobile wallets
   * (Fawry/Orange Cash/Vodafone Cash) is currently selected in {@link paymentMethod}. Unlike
   * {@link initiateDotCheckout}, there is no browser redirect — the returned
   * {@link DotFawryCheckoutInitiationDto.fawryReferenceNumber} is shown directly to the customer to
   * complete payment in their wallet, and the caller navigates to the in-app result page to poll
   * status.
   */
  async initiateDotFawryCheckout(): Promise<DotFawryCheckoutInitiationDto> {
    const billing = this.billingDetailsState();
    if (!billing.email.trim()) {
      throw new Error('Email is required to complete checkout.');
    }
    if (!billing.phoneNumber.trim()) {
      throw new Error('A mobile number is required to pay with Fawry.');
    }

    this.submittingState.set(true);
    this.errorState.set(null);

    try {
      const method = this.paymentMethodState();
      const wallet = isDotFawryWallet(method) ? DOT_FAWRY_WALLET_OPERATOR[method] : 'Fawry';
      const idempotencyKey = getOrCreateIdempotencyKey(DOT_FAWRY_IDEMPOTENCY_SCOPE);
      const initiation = await firstValueFrom(
        this.checkoutService.initiateDotFawryCheckout(
          {
            email: billing.email.trim(),
            country: billing.country,
            phoneNumber: billing.phoneNumber.trim(),
            customerName: billing.customerName.trim() || null,
            wallet,
          },
          idempotencyKey,
        ),
      );

      clearIdempotencyKey(DOT_FAWRY_IDEMPOTENCY_SCOPE);
      return initiation;
    } catch (error) {
      clearIdempotencyKey(DOT_FAWRY_IDEMPOTENCY_SCOPE);
      this.errorState.set(this.toErrorMessage(error, 'Checkout failed. Please try again.'));
      throw error;
    } finally {
      this.submittingState.set(false);
    }
  }

  /**
   * Starts a DOT OTP wallet checkout for the selected `dototp:<key>` method: the server prices the
   * order and DOT SMSes a PIN to the customer's number. The caller then opens the PIN page.
   */
  async initiateDotOtpCheckout(): Promise<DotOtpPaymentStatusDto> {
    const billing = this.billingDetailsState();
    const method = this.paymentMethodState();
    if (!isDotOtpMethod(method)) {
      throw new Error('Select a wallet to continue.');
    }
    if (!billing.email.trim()) {
      throw new Error('Email is required to complete checkout.');
    }
    if (!billing.phoneNumber.trim()) {
      throw new Error('A mobile number is required to pay with this wallet.');
    }

    this.submittingState.set(true);
    this.errorState.set(null);
    try {
      const idempotencyKey = getOrCreateIdempotencyKey(DOT_OTP_IDEMPOTENCY_SCOPE);
      const status = await firstValueFrom(
        this.checkoutService.initiateDotOtpCheckout(
          {
            email: billing.email.trim(),
            country: billing.country,
            phoneNumber: billing.phoneNumber.trim(),
            customerName: billing.customerName.trim() || null,
            wallet: dotOtpWalletKey(method),
          },
          idempotencyKey,
        ),
      );
      clearIdempotencyKey(DOT_OTP_IDEMPOTENCY_SCOPE);
      return status;
    } catch (error) {
      clearIdempotencyKey(DOT_OTP_IDEMPOTENCY_SCOPE);
      this.errorState.set(this.toErrorMessage(error, 'Checkout failed. Please try again.'));
      throw error;
    } finally {
      this.submittingState.set(false);
    }
  }

  async confirmDotOtpPin(paymentAttemptId: string, pin: string): Promise<DotOtpPaymentStatusDto> {
    const payment = await firstValueFrom(this.checkoutService.confirmDotOtpPin(paymentAttemptId, pin));
    if (payment.status === 'Succeeded') {
      // The server emptied the cart; a failure to refresh it must not look like a failed payment.
      await this.cartFacade.load().catch(() => undefined);
    }
    return payment;
  }

  resendDotOtpPin(paymentAttemptId: string, phoneNumber: string): Promise<DotOtpPaymentStatusDto> {
    return firstValueFrom(this.checkoutService.resendDotOtpPin(paymentAttemptId, phoneNumber));
  }

  /** Closes a payment that was not charged yet, so its order stops holding stock and purchase limits. */
  cancelDotOtpPayment(paymentAttemptId: string): Promise<DotOtpPaymentStatusDto> {
    return firstValueFrom(this.checkoutService.cancelDotOtpPayment(paymentAttemptId));
  }

  getDotOtpPaymentStatus(paymentAttemptId: string): Promise<DotOtpPaymentStatusDto> {
    return firstValueFrom(this.checkoutService.getDotOtpPaymentStatus(paymentAttemptId));
  }

  async getDotFawryPaymentStatus(paymentAttemptId: string): Promise<DotFawryPaymentStatusDto> {
    return firstValueFrom(this.checkoutService.getDotFawryPaymentStatus(paymentAttemptId));
  }

  /**
   * Initiates a Cryptomus (crypto/USDT) checkout and returns the redirect target — callers must
   * navigate the browser to `paymentUrl` themselves (a full page navigation), same shape as
   * {@link initiateDotCheckout}. The order stays Pending until Cryptomus confirms the payment
   * server-to-server.
   */
  async initiateCryptomusCheckout(): Promise<CryptomusCheckoutInitiationDto> {
    const billing = this.billingDetailsState();
    if (!billing.email.trim()) {
      throw new Error('Email is required to complete checkout.');
    }

    this.submittingState.set(true);
    this.errorState.set(null);

    try {
      const idempotencyKey = getOrCreateIdempotencyKey(CRYPTOMUS_IDEMPOTENCY_SCOPE);
      const initiation = await firstValueFrom(
        this.checkoutService.initiateCryptomusCheckout(
          { email: billing.email.trim(), country: billing.country },
          idempotencyKey,
        ),
      );

      clearIdempotencyKey(CRYPTOMUS_IDEMPOTENCY_SCOPE);
      return initiation;
    } catch (error) {
      clearIdempotencyKey(CRYPTOMUS_IDEMPOTENCY_SCOPE);
      this.errorState.set(this.toErrorMessage(error, 'Checkout failed. Please try again.'));
      throw error;
    } finally {
      this.submittingState.set(false);
    }
  }

  async getCryptomusPaymentStatus(paymentAttemptId: string): Promise<CryptomusPaymentStatusDto> {
    return firstValueFrom(this.checkoutService.getCryptomusPaymentStatus(paymentAttemptId));
  }

  /**
   * Initiates an OxaPay (crypto) checkout and returns the redirect target — callers must navigate
   * the browser to `paymentUrl` themselves (a full page navigation), same shape as
   * {@link initiateCryptomusCheckout}. A second, independent crypto gateway alongside Cryptomus. The
   * order stays Pending until OxaPay confirms the payment server-to-server.
   */
  async initiateOxaPayCheckout(): Promise<OxaPayCheckoutInitiationDto> {
    const billing = this.billingDetailsState();
    if (!billing.email.trim()) {
      throw new Error('Email is required to complete checkout.');
    }

    this.submittingState.set(true);
    this.errorState.set(null);

    try {
      const idempotencyKey = getOrCreateIdempotencyKey(OXAPAY_IDEMPOTENCY_SCOPE);
      const initiation = await firstValueFrom(
        this.checkoutService.initiateOxaPayCheckout(
          { email: billing.email.trim(), country: billing.country },
          idempotencyKey,
        ),
      );

      clearIdempotencyKey(OXAPAY_IDEMPOTENCY_SCOPE);
      return initiation;
    } catch (error) {
      clearIdempotencyKey(OXAPAY_IDEMPOTENCY_SCOPE);
      this.errorState.set(this.toErrorMessage(error, 'Checkout failed. Please try again.'));
      throw error;
    } finally {
      this.submittingState.set(false);
    }
  }

  async getOxaPayPaymentStatus(paymentAttemptId: string): Promise<OxaPayPaymentStatusDto> {
    return firstValueFrom(this.checkoutService.getOxaPayPaymentStatus(paymentAttemptId));
  }

  async loadOrder(orderId: string): Promise<ReturnType<typeof mapOrderToSuccessDetails>> {
    const order = await firstValueFrom(this.checkoutService.getOrder(orderId));
    return mapOrderToSuccessDetails(order);
  }

  reset(): void {
    this.paymentMethodState.set('card');
    this.billingDetailsState.set({ ...INITIAL_BILLING });
    this.discountCodeState.set('');
    this.discountErrorState.set(null);
    this.errorState.set(null);
    this.lastOrderState.set(null);
    this.gatewayPreviewState.set(null);
    clearIdempotencyKey(IDEMPOTENCY_SCOPE);
    clearIdempotencyKey(DOT_IDEMPOTENCY_SCOPE);
    clearIdempotencyKey(DOT_FAWRY_IDEMPOTENCY_SCOPE);
    clearIdempotencyKey(CRYPTOMUS_IDEMPOTENCY_SCOPE);
    clearIdempotencyKey(OXAPAY_IDEMPOTENCY_SCOPE);
    this.initialize();
  }

  private toErrorMessage(error: unknown, fallback: string): string {
    if (error instanceof ApiError) {
      return error.message;
    }

    if (error instanceof Error && error.message) {
      return error.message;
    }

    return fallback;
  }
}
