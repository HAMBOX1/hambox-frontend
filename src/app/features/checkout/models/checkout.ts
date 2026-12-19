import type { AppliedPromotion } from '../../cart/models/cart';

export type PaymentMethodId =
  | 'card'
  | 'paypal'
  | 'crypto'
  | 'oxapay'
  | 'apple-pay'
  | 'development'
  | 'dot'
  | 'fawry'
  | 'orange-cash'
  | 'vodafone-cash'
  | DotOtpMethodId;

/**
 * A wallet served by DOT's OTP API (gateway `dototp`): the customer enters their number, receives an
 * SMS PIN and confirms it in-app. Wallets are data from the checkout configuration, not code, so the
 * method id carries the wallet key: `dototp:<key>` (e.g. `dototp:zaincash-jo`).
 */
export type DotOtpMethodId = `dototp:${string}`;

export const DOT_OTP_GATEWAY_KEY = 'dototp';

export function isDotOtpMethod(method: PaymentMethodId): method is DotOtpMethodId {
  return method.startsWith('dototp:');
}

export function dotOtpWalletKey(method: DotOtpMethodId): string {
  return method.slice('dototp:'.length);
}

export function dotOtpMethodId(walletKey: string): DotOtpMethodId {
  return `dototp:${walletKey}`;
}

export interface DotOtpWalletOption {
  readonly key: string;
  readonly nameEn: string;
  readonly nameAr: string;
  readonly country: string;
  readonly currency: string;
  readonly currencyPerUsd: number;
  readonly minAmount: number | null;
  readonly msisdnPrefix: string;
}

export interface DotOtpChargePreview {
  readonly amount: number;
  readonly currency: string;
  readonly decimals: number;
  readonly belowMinimum: boolean;
  readonly minAmount: number | null;
}

const THREE_DECIMAL_CURRENCIES = new Set(['JOD', 'KWD', 'BHD', 'OMR']);

export function currencyDecimals(currency: string): number {
  return THREE_DECIMAL_CURRENCIES.has(currency.toUpperCase()) ? 3 : 2;
}

/** Mirrors the backend's DotOtpAmount: USD total × wallet rate, rounded half away from zero (3 decimals for JOD/KWD/BHD/OMR). */
export function dotOtpChargePreview(totalUsd: number, wallet: DotOtpWalletOption): DotOtpChargePreview {
  const decimals = currencyDecimals(wallet.currency);
  const factor = 10 ** decimals;
  // Integer maths on a pre-rounded product avoids 0.3545 * 1000 = 354.49999… float drift.
  const scaled = Number((totalUsd * wallet.currencyPerUsd * factor).toFixed(6));
  const amount = (Math.sign(scaled) * Math.round(Math.abs(scaled))) / factor;
  return {
    amount,
    currency: wallet.currency,
    decimals,
    belowMinimum: wallet.minAmount !== null && amount < wallet.minAmount,
    minAmount: wallet.minAmount,
  };
}

export type DotOtpPaymentStatus = 'AwaitingPin' | 'Verifying' | 'Succeeded' | 'Failed' | 'Expired';

export interface DotOtpPaymentStatusDto {
  readonly paymentAttemptId: string;
  readonly orderId: string;
  readonly status: DotOtpPaymentStatus;
  readonly walletKey: string;
  readonly maskedMsisdn: string;
  readonly chargeAmount: number;
  readonly currency: string;
  readonly otpExpiresOnUtc: string | null;
  readonly sendsRemaining: number;
  readonly failureCode: string | null;
  readonly completedOrderId: string | null;
}

/**
 * The Fawry wallet, served by the DOT Fawry Direct Billing checkout flow (in-app, server-to-server —
 * no browser redirect). Confirmed working directly against DOT. Orange Cash and Vodafone Cash are
 * NOT part of this product — DOT confirmed they go through the separate OTP redirect flow instead,
 * see {@link DotWalletId} below.
 */
export type DotFawryWalletId = 'fawry';

export const DOT_FAWRY_WALLET_IDS: readonly DotFawryWalletId[] = ['fawry'];

export function isDotFawryWallet(method: PaymentMethodId): method is DotFawryWalletId {
  return (DOT_FAWRY_WALLET_IDS as readonly PaymentMethodId[]).includes(method);
}

/** Maps a frontend wallet id to the backend's `DotFawryWalletOperator` member name, sent as `wallet` on initiate. */
export const DOT_FAWRY_WALLET_OPERATOR: Record<DotFawryWalletId, string> = {
  fawry: 'Fawry',
};

/**
 * Orange Cash and Vodafone Cash — served by DOT's Partners OTP Landing Page API (browser redirect;
 * the customer enters their MSISDN and an SMS OTP on DOT's own page), a different DOT product from
 * DotFawry's Direct Billing. Same in-app flow shape as the generic 'dot' carrier-billing method.
 */
export type DotWalletId = 'orange-cash' | 'vodafone-cash';

export const DOT_WALLET_IDS: readonly DotWalletId[] = ['orange-cash', 'vodafone-cash'];

export function isDotWallet(method: PaymentMethodId): method is DotWalletId {
  return (DOT_WALLET_IDS as readonly PaymentMethodId[]).includes(method);
}

/** Maps a frontend wallet id to the backend's `DotWalletOperator` member name, sent as `wallet` on initiate. */
export const DOT_WALLET_OPERATOR: Record<DotWalletId, string> = {
  'orange-cash': 'OrangeCash',
  'vodafone-cash': 'VodafoneCash',
};

export interface PaymentMethodOption {
  id: PaymentMethodId;
  label: string;
}

export interface CheckoutOrderItem {
  id: string;
  title: string;
  subtitle: string;
  imageUrl: string;
  deliveryBadge: string;
  price: number;
}

export interface CheckoutSummary {
  subtotal: number;
  totalDiscount: number;
  tax: number;
  total: number;
  appliedPromotions: readonly AppliedPromotion[];
  validationErrors: readonly string[];
  appliedCouponCode: string | null;
  starsRedeemed?: number;
  starsDiscount?: number;
  starsAvailable?: number;
  starsRequested?: number;
}

export interface BillingDetails {
  email: string;
  country: string;
  phoneNumber: string;
  customerName: string;
}

export interface CheckoutConfigurationDto {
  readonly developmentCheckoutEnabled: boolean;
  readonly dotCheckoutEnabled: boolean;
  readonly dotFawryCheckoutEnabled: boolean;
  readonly cryptomusCheckoutEnabled: boolean;
  readonly oxaPayCheckoutEnabled: boolean;
  readonly dotOtpWallets?: readonly DotOtpWalletOption[];
}

export interface DotCheckoutInitiationDto {
  readonly paymentAttemptId: string;
  readonly orderId: string;
  readonly otpLandingPageUrl: string;
  readonly expiresOnUtc: string;
}

export type DotPaymentStatus = 'Pending' | 'Succeeded' | 'Failed' | 'Expired';

export interface DotPaymentStatusDto {
  readonly paymentAttemptId: string;
  readonly orderId: string;
  readonly status: DotPaymentStatus;
  readonly completedOrderId: string | null;
}

export interface DotFawryCheckoutInitiationDto {
  readonly paymentAttemptId: string;
  readonly orderId: string;
  readonly fawryReferenceNumber: string | null;
  readonly expiresOnUtc: string;
  readonly operator: string;
}

export type DotFawryPaymentStatus = 'AwaitingPayment' | 'Succeeded' | 'Failed' | 'Expired';

export interface DotFawryPaymentStatusDto {
  readonly paymentAttemptId: string;
  readonly orderId: string;
  readonly status: DotFawryPaymentStatus;
  readonly fawryReferenceNumber: string | null;
  readonly completedOrderId: string | null;
  readonly operator: string;
}

/** Returned from initiating a Cryptomus (crypto/USDT) checkout — the customer's browser must be redirected to {@link CryptomusCheckoutInitiationDto.paymentUrl} next. */
export interface CryptomusCheckoutInitiationDto {
  readonly paymentAttemptId: string;
  readonly orderId: string;
  readonly paymentUrl: string;
  readonly expiresOnUtc: string;
}

export type CryptomusPaymentStatus = 'Pending' | 'Succeeded' | 'Failed' | 'Expired';

export interface CryptomusPaymentStatusDto {
  readonly paymentAttemptId: string;
  readonly orderId: string;
  readonly status: CryptomusPaymentStatus;
  readonly completedOrderId: string | null;
}

/** Returned from initiating an OxaPay (crypto) checkout — the customer's browser must be redirected to {@link OxaPayCheckoutInitiationDto.paymentUrl} next. A second, independent crypto gateway alongside Cryptomus. */
export interface OxaPayCheckoutInitiationDto {
  readonly paymentAttemptId: string;
  readonly orderId: string;
  readonly paymentUrl: string;
  readonly expiresOnUtc: string;
}

export type OxaPayPaymentStatus = 'Pending' | 'Succeeded' | 'Failed' | 'Expired';

export interface OxaPayPaymentStatusDto {
  readonly paymentAttemptId: string;
  readonly orderId: string;
  readonly status: OxaPayPaymentStatus;
  readonly completedOrderId: string | null;
}

export interface CountryOption {
  value: string;
  label: string;
}

/** Backend error code → `CHECKOUT.DOT_OTP.ERRORS.*` key. */
export const DOT_OTP_ERROR_KEYS: Record<string, string> = {
  'DotOtp.InvalidPin': 'INVALID_PIN',
  'DotOtp.OtpExpired': 'OTP_EXPIRED',
  'DotOtp.TooManyAttempts': 'TOO_MANY_ATTEMPTS',
  'DotOtp.InsufficientBalance': 'INSUFFICIENT_BALANCE',
  'DotOtp.Blacklisted': 'BLACKLISTED',
  'DotOtp.InvalidMsisdn': 'INVALID_MSISDN',
  'DotOtp.BelowMinimumAmount': 'BELOW_MINIMUM_AMOUNT',
  'DotOtp.ResendTooSoon': 'RESEND_TOO_SOON',
  'DotOtp.OperatorError': 'OPERATOR_ERROR',
  'DotOtp.WalletUnavailable': 'WALLET_UNAVAILABLE',
  'DotOtp.WalletNotAvailableInCountry': 'WALLET_UNAVAILABLE',
  'DotOtp.GatewayMisconfigured': 'WALLET_UNAVAILABLE',
  'DotOtp.ProviderUnavailable': 'PROVIDER_UNAVAILABLE',
};

/** DOT result code stored on a refused payment → `CHECKOUT.DOT_OTP.ERRORS.*` key. */
export const DOT_OTP_FAILURE_KEYS: Record<string, string> = {
  '1003': 'TOO_MANY_ATTEMPTS',
  '1004': 'INSUFFICIENT_BALANCE',
  '1005': 'OPERATOR_ERROR',
};
