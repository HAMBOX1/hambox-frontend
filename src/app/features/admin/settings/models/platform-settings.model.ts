export interface PlatformSettingsCategoryDto {
  key: string;
  label: string;
  group: string;
  payload: Record<string, unknown>;
  modifiedOnUtc?: string | null;
  hasPersistedOverride: boolean;
}

export interface PlatformSettingsAuditEntryDto {
  id: string;
  categoryKey: string;
  action: string;
  actorDisplayName?: string | null;
  details?: string | null;
  occurredOnUtc: string;
}

export type SettingsFieldControl =
  | 'text'
  | 'textarea'
  | 'number'
  | 'email'
  | 'url'
  | 'color'
  | 'toggle'
  | 'select'
  | 'radio'
  | 'multiselect'
  | 'slider'
  | 'stepper'
  | 'autocomplete'
  | 'route'
  | 'media'
  | 'icon';

export interface SettingsFieldOption {
  label: string;
  value: string;
}

/** Fixed list, or a marker resolved to a live list by the page (roles/themes come from other admin facades; timezones from the platform's Intl data). */
export type SettingsFieldOptions = SettingsFieldOption[] | 'roles' | 'themes' | 'timezones';

export interface SettingsFieldValidators {
  required?: boolean;
  min?: number;
  max?: number;
  minLength?: number;
  maxLength?: number;
  format?: 'email' | 'url' | 'hex';
}

export interface SettingsFieldConfig {
  key: string;
  control: SettingsFieldControl;
  labelKey: string;
  helperKey?: string;
  tooltipKey?: string;
  exampleKey?: string;
  /** Sub-section within the category card. Fields sharing a group render together under one heading. */
  group?: string;
  /** Renders the field's group collapsed by default (progressive disclosure for technical fields). */
  advanced?: boolean;
  /** Requires confirmation before the change is applied. */
  dangerous?: boolean;
  options?: SettingsFieldOptions;
  validators?: SettingsFieldValidators;
  min?: number;
  max?: number;
  step?: number;
  /** Display unit shown next to slider/stepper values, e.g. 'minutes', '%'. */
  unit?: string;
  /** When set, the control displays value/scale (e.g. bytes -> MB) but the stored value stays unscaled. */
  scale?: number;
  rows?: number;
  /** 'media' control only: recommended dimensions/format shown under the field, e.g. "1920×800px". */
  recommendedSize?: string;
}

export function fieldKeys(path: string): { labelKey: string; helperKey: string; tooltipKey: string } {
  const base = `ADMIN.SETTINGS.FIELDS.${path}`;
  return { labelKey: `${base}.LABEL`, helperKey: `${base}.HELP`, tooltipKey: `${base}.TOOLTIP` };
}

const HEX_PATTERN = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const URL_PATTERN = /^https?:\/\/[^\s]+$/i;
/** A "route" field accepts either an app-relative path (`/products`) or a full external URL. */
const ROUTE_VALUE_PATTERN = /^(\/[^\s]*|https?:\/\/[^\s]+)$/i;

/** Runs the field's declared validators against a value. Returns an i18n error code (resolved by the caller), or null when valid. No server-side validators exist for these payloads — this is a new client-side guardrail layer, not a mirror of pre-existing backend rules. */
export function validateFieldValue(field: SettingsFieldConfig, value: unknown): string | null {
  const v = field.validators;
  if (!v) {
    return null;
  }

  const isEmpty = value === null || value === undefined || value === '';

  if (v.required && isEmpty) {
    return 'REQUIRED';
  }
  if (isEmpty) {
    return null;
  }

  if (typeof value === 'string') {
    if (v.minLength !== undefined && value.length < v.minLength) {
      return 'MIN_LENGTH';
    }
    if (v.maxLength !== undefined && value.length > v.maxLength) {
      return 'MAX_LENGTH';
    }
    if (v.format === 'email' && !EMAIL_PATTERN.test(value)) {
      return 'INVALID_EMAIL';
    }
    if (v.format === 'url' && !URL_PATTERN.test(value)) {
      return 'INVALID_URL';
    }
    if (v.format === 'hex' && !HEX_PATTERN.test(value)) {
      return 'INVALID_HEX';
    }
    if (field.control === 'route' && !ROUTE_VALUE_PATTERN.test(value)) {
      return 'INVALID_ROUTE';
    }
  }

  if (typeof value === 'number') {
    if (v.min !== undefined && value < v.min) {
      return 'MIN_VALUE';
    }
    if (v.max !== undefined && value > v.max) {
      return 'MAX_VALUE';
    }
  }

  return null;
}

// ---- Curated option sets -------------------------------------------------
// Where the backend enforces a set (confirmed by reading the consumer), the options match it exactly
// (e.g. CURRENCY_PROVIDER_OPTIONS). Where a string field has no backend enforcement at all (confirmed —
// no FluentValidation, no branching consumer), the options are a curated, sensible set anchored on the
// real default value from PlatformSettingsDefaultsFactory.cs, replacing an unconstrained free-text input
// with a constrained one for UX purposes.

// Option `label`s are i18n keys under ADMIN.SETTINGS.OPTIONS.* — SettingsFieldComponent resolves them
// (reactively, re-running on language switch) before handing the list to PrimeNG's select/multiselect/
// radio controls, none of which translate `optionLabel` themselves.
const OPT = (path: string) => `ADMIN.SETTINGS.OPTIONS.${path}`;

// Deliberately broader than the storefront's own currency switcher (AVAILABLE_CURRENCIES in
// core/currency/currency.model.ts, which customers pick a display currency from — USD/EUR/EGP/SAR
// only, by design). This list instead feeds "Base Currency"/"Supported Currencies"/the static
// exchange-rate table — an admin needs a rate registered here for ANY currency a supplier quotes
// costs in (see SupplierRoutingEngine.NormalizeToBaseCurrency), even one no customer ever sees,
// or that mapping silently gets rejected from order routing with "No exchange rate is configured
// for currency 'X'".
export const CURRENCY_OPTIONS: SettingsFieldOption[] = [
  { label: OPT('CURRENCY.USD'), value: 'USD' },
  { label: OPT('CURRENCY.EUR'), value: 'EUR' },
  { label: OPT('CURRENCY.GBP'), value: 'GBP' },
  { label: OPT('CURRENCY.EGP'), value: 'EGP' },
  { label: OPT('CURRENCY.SAR'), value: 'SAR' },
  { label: OPT('CURRENCY.AED'), value: 'AED' },
  { label: OPT('CURRENCY.QAR'), value: 'QAR' },
  { label: OPT('CURRENCY.KWD'), value: 'KWD' },
  { label: OPT('CURRENCY.BHD'), value: 'BHD' },
  { label: OPT('CURRENCY.OMR'), value: 'OMR' },
  { label: OPT('CURRENCY.JOD'), value: 'JOD' },
  { label: OPT('CURRENCY.MAD'), value: 'MAD' },
  { label: OPT('CURRENCY.DZD'), value: 'DZD' },
  { label: OPT('CURRENCY.TND'), value: 'TND' },
  { label: OPT('CURRENCY.CAD'), value: 'CAD' },
  { label: OPT('CURRENCY.AUD'), value: 'AUD' },
  { label: OPT('CURRENCY.NZD'), value: 'NZD' },
  { label: OPT('CURRENCY.INR'), value: 'INR' },
  { label: OPT('CURRENCY.PKR'), value: 'PKR' },
  { label: OPT('CURRENCY.JPY'), value: 'JPY' },
  { label: OPT('CURRENCY.CNY'), value: 'CNY' },
  { label: OPT('CURRENCY.KRW'), value: 'KRW' },
  { label: OPT('CURRENCY.HKD'), value: 'HKD' },
  { label: OPT('CURRENCY.SGD'), value: 'SGD' },
  { label: OPT('CURRENCY.MYR'), value: 'MYR' },
  { label: OPT('CURRENCY.THB'), value: 'THB' },
  { label: OPT('CURRENCY.IDR'), value: 'IDR' },
  { label: OPT('CURRENCY.PHP'), value: 'PHP' },
  { label: OPT('CURRENCY.VND'), value: 'VND' },
  { label: OPT('CURRENCY.TRY'), value: 'TRY' },
  { label: OPT('CURRENCY.BRL'), value: 'BRL' },
  { label: OPT('CURRENCY.MXN'), value: 'MXN' },
  { label: OPT('CURRENCY.ZAR'), value: 'ZAR' },
  { label: OPT('CURRENCY.NGN'), value: 'NGN' },
  { label: OPT('CURRENCY.KES'), value: 'KES' },
  { label: OPT('CURRENCY.CHF'), value: 'CHF' },
  { label: OPT('CURRENCY.NOK'), value: 'NOK' },
  { label: OPT('CURRENCY.SEK'), value: 'SEK' },
  { label: OPT('CURRENCY.DKK'), value: 'DKK' },
  { label: OPT('CURRENCY.PLN'), value: 'PLN' },
];

/** How the products page can be laid out; values match the storefront's view modes. */
export const PRODUCT_VIEW_OPTIONS: SettingsFieldOption[] = [
  { label: OPT('PRODUCT_VIEW.COMFORTABLE'), value: 'comfortable' },
  { label: OPT('PRODUCT_VIEW.COMPACT'), value: 'compact' },
  { label: OPT('PRODUCT_VIEW.DENSE'), value: 'dense' },
  { label: OPT('PRODUCT_VIEW.LIST'), value: 'list' },
];

export const STORE_STATUS_OPTIONS: SettingsFieldOption[] = [
  { label: OPT('STORE_STATUS.OPEN'), value: 'Open' },
  { label: OPT('STORE_STATUS.COMING_SOON'), value: 'ComingSoon' },
  { label: OPT('STORE_STATUS.CLOSED'), value: 'Closed' },
];

/** Values match PurchasePointsAmountBasis in PlatformSettingsContracts.cs. */
export const PURCHASE_POINTS_AMOUNT_BASIS_OPTIONS: SettingsFieldOption[] = [
  { label: OPT('PURCHASE_POINTS_AMOUNT_BASIS.NET_OF_TAX'), value: 'NetOfTax' },
  { label: OPT('PURCHASE_POINTS_AMOUNT_BASIS.TOTAL'), value: 'Total' },
];

export const STARS_STACKING_MODE_OPTIONS: SettingsFieldOption[] = [
  { label: OPT('STARS_STACKING_MODE.HIGHEST_OFFER'), value: 'HighestOffer' },
  { label: OPT('STARS_STACKING_MODE.COMBINE'), value: 'Combine' },
];

/** Values match LoyaltyCriterion in PlatformSettingsContracts.cs. */
export const LOYALTY_CRITERION_OPTIONS: SettingsFieldOption[] = [
  { label: OPT('LOYALTY_CRITERION.SPEND_USD'), value: 'SpendUsd' },
  { label: OPT('LOYALTY_CRITERION.COMPLETED_ORDERS'), value: 'CompletedOrders' },
];

export const CUSTOMER_REVEAL_OTP_OPTIONS: SettingsFieldOption[] = [
  { label: OPT('CUSTOMER_REVEAL_OTP.OFF'), value: 'Off' },
  { label: OPT('CUSTOMER_REVEAL_OTP.FIRST_REVEAL'), value: 'FirstReveal' },
  { label: OPT('CUSTOMER_REVEAL_OTP.EVERY_REVEAL'), value: 'EveryReveal' },
];

/** Matches CurrencyServiceCollectionExtensions.cs:25 exactly — "Http" (case-insensitive) selects the live provider, anything else falls back to configured static rates. */
export const CURRENCY_PROVIDER_OPTIONS: SettingsFieldOption[] = [
  { label: OPT('CURRENCY_PROVIDER.CONFIGURATION'), value: 'Configuration' },
  { label: OPT('CURRENCY_PROVIDER.HTTP'), value: 'Http' },
];

export const FLASH_DEALS_SORT_OPTIONS: SettingsFieldOption[] = [
  { label: OPT('FLASH_DEALS_SORT.PRICE_DESC'), value: 'PriceDesc' },
  { label: OPT('FLASH_DEALS_SORT.PRICE_ASC'), value: 'PriceAsc' },
  { label: OPT('FLASH_DEALS_SORT.NEWEST'), value: 'Newest' },
  { label: OPT('FLASH_DEALS_SORT.ENDING_SOON'), value: 'EndingSoon' },
];

export const DISPLAY_STYLE_OPTIONS: SettingsFieldOption[] = [
  { label: OPT('DISPLAY_STYLE.GRID'), value: 'grid' },
  { label: OPT('DISPLAY_STYLE.CAROUSEL'), value: 'carousel' },
];

export const CATEGORY_SORT_OPTIONS: SettingsFieldOption[] = [
  { label: OPT('CATEGORY_SORT.NAME_ASC'), value: 'NameAsc' },
  { label: OPT('CATEGORY_SORT.NAME_DESC'), value: 'NameDesc' },
  { label: OPT('CATEGORY_SORT.MOST_POPULAR'), value: 'MostPopular' },
];

export const TWITTER_CARD_OPTIONS: SettingsFieldOption[] = [
  { label: OPT('TWITTER_CARD.SUMMARY'), value: 'summary' },
  { label: OPT('TWITTER_CARD.SUMMARY_LARGE_IMAGE'), value: 'summary_large_image' },
];

export const ALLOWED_CONTENT_TYPE_OPTIONS: SettingsFieldOption[] = [
  { label: OPT('CONTENT_TYPE.JPEG'), value: 'image/jpeg' },
  { label: OPT('CONTENT_TYPE.PNG'), value: 'image/png' },
  { label: OPT('CONTENT_TYPE.WEBP'), value: 'image/webp' },
  { label: OPT('CONTENT_TYPE.GIF'), value: 'image/gif' },
  { label: OPT('CONTENT_TYPE.SVG'), value: 'image/svg+xml' },
  { label: OPT('CONTENT_TYPE.PDF'), value: 'application/pdf' },
];

export const SETTINGS_FIELD_CONFIGS: Record<string, SettingsFieldConfig[]> = {
  general: [
    { key: 'storeName', control: 'text', validators: { required: true }, ...fieldKeys('GENERAL.STORE_NAME') },
    // storeDescription/contactEmail/supportEmail/phone/address/timezone/defaultLanguage/defaultCurrency
    // removed — no backend consumer; contact/address info is actually served from the wired
    // Storefront → Footer fields instead, and defaultLanguage/defaultCurrency duplicate the
    // (also unwired) localization/currency category fields without either being read anywhere.
    { key: 'storeStatus', control: 'select', options: STORE_STATUS_OPTIONS, ...fieldKeys('GENERAL.STORE_STATUS') },
    // Which product layouts customers can use on the products page: regular customers get the ones picked here (one or
    // two keeps the page simple), Elite (membership) customers can switch between theirs.
    { key: 'regularProductViews', control: 'multiselect', options: PRODUCT_VIEW_OPTIONS, ...fieldKeys('GENERAL.REGULAR_PRODUCT_VIEWS') },
    { key: 'regularDefaultProductView', control: 'select', options: PRODUCT_VIEW_OPTIONS, ...fieldKeys('GENERAL.REGULAR_DEFAULT_PRODUCT_VIEW') },
    { key: 'eliteProductViews', control: 'multiselect', options: PRODUCT_VIEW_OPTIONS, ...fieldKeys('GENERAL.ELITE_PRODUCT_VIEWS') },
    { key: 'eliteDefaultProductView', control: 'select', options: PRODUCT_VIEW_OPTIONS, ...fieldKeys('GENERAL.ELITE_DEFAULT_PRODUCT_VIEW') },
  ],
  // Branding: only the header logo is wired (BrandLogoService). Leave it empty to keep the text wordmark.
  // The other branding fields (favicon, colours, footer/admin logo) still have no consumer, so they stay out.
  branding: [
    {
      key: 'logoUrl',
      control: 'media',
      recommendedSize: 'Transparent PNG or SVG, about 400×120px',
      ...fieldKeys('BRANDING.LOGO_URL'),
    },
  ],
  // `localization` category removed entirely — the frontend hardcodes AVAILABLE_LANGUAGES
  // (core/i18n/locale.model.ts) and no backend consumer reads DefaultLanguage/SupportedLanguages/
  // RtlEnabled beyond a discarded health-check probe. See HIDDEN_CATEGORY_KEYS.
  currency: [
    { key: 'baseCurrency', control: 'select', options: CURRENCY_OPTIONS, ...fieldKeys('CURRENCY.BASE_CURRENCY') },
    {
      key: 'supportedCurrencies',
      control: 'multiselect',
      options: CURRENCY_OPTIONS,
      ...fieldKeys('CURRENCY.SUPPORTED_CURRENCIES'),
    },
    {
      key: 'exchangeRateRefreshMinutes',
      control: 'stepper',
      min: 5,
      unit: 'minutes',
      validators: { min: 5 },
      ...fieldKeys('CURRENCY.EXCHANGE_RATE_REFRESH_MINUTES'),
    },
    {
      key: 'provider',
      control: 'radio',
      options: CURRENCY_PROVIDER_OPTIONS,
      ...fieldKeys('CURRENCY.PROVIDER'),
    },
    {
      key: 'externalApiUrl',
      control: 'url',
      validators: { format: 'url' },
      advanced: true,
      group: 'ADVANCED',
      ...fieldKeys('CURRENCY.EXTERNAL_API_URL'),
    },
    // `staticRates` (Dictionary<string,decimal>) is rendered by a dedicated rate-table block in the
    // settings page template, not through the generic field renderer — a key/value map doesn't fit the
    // flat field-list shape the other 25 categories use.
  ],
  // `theme` category removed entirely — defaultThemeId is superseded by the Themes module's own
  // IsDefault flag (set via the real theme editor, ThemeEngine.cs), and allowCustomerThemeSwitch
  // conflates the admin-curated store-theme concept with the unrelated light/dark ThemeService
  // toggle, which renders unconditionally everywhere already. See HIDDEN_CATEGORY_KEYS.
  email: [
    { key: 'enabled', control: 'toggle', ...fieldKeys('EMAIL.ENABLED') },
    { key: 'senderName', control: 'text', validators: { required: true }, ...fieldKeys('EMAIL.SENDER_NAME') },
    {
      key: 'senderEmail',
      control: 'email',
      validators: { required: true, format: 'email' },
      ...fieldKeys('EMAIL.SENDER_EMAIL'),
    },
    {
      key: 'smtpHost',
      control: 'text',
      group: 'ADVANCED',
      advanced: true,
      ...fieldKeys('EMAIL.SMTP_HOST'),
    },
    {
      key: 'smtpPort',
      control: 'stepper',
      min: 1,
      max: 65535,
      validators: { min: 1, max: 65535 },
      group: 'ADVANCED',
      advanced: true,
      ...fieldKeys('EMAIL.SMTP_PORT'),
    },
    { key: 'username', control: 'text', group: 'ADVANCED', advanced: true, ...fieldKeys('EMAIL.USERNAME') },
    {
      key: 'password',
      control: 'text',
      group: 'ADVANCED',
      advanced: true,
      ...fieldKeys('EMAIL.PASSWORD'),
    },
    { key: 'useSsl', control: 'toggle', group: 'ADVANCED', advanced: true, ...fieldKeys('EMAIL.USE_SSL') },
    {
      key: 'applicationBaseUrl',
      control: 'url',
      validators: { format: 'url' },
      group: 'ADVANCED',
      advanced: true,
      ...fieldKeys('EMAIL.APPLICATION_BASE_URL'),
    },
    {
      key: 'verificationPath',
      control: 'text',
      group: 'ADVANCED',
      advanced: true,
      ...fieldKeys('EMAIL.VERIFICATION_PATH'),
    },
    {
      key: 'resetPasswordPath',
      control: 'text',
      group: 'ADVANCED',
      advanced: true,
      ...fieldKeys('EMAIL.RESET_PASSWORD_PATH'),
    },
  ],
  authentication: [
    {
      key: 'minimumPasswordLength',
      control: 'slider',
      min: 6,
      max: 128,
      unit: 'characters',
      validators: { min: 6, max: 128 },
      ...fieldKeys('AUTHENTICATION.MINIMUM_PASSWORD_LENGTH'),
    },
    { key: 'requireNumbers', control: 'toggle', ...fieldKeys('AUTHENTICATION.REQUIRE_NUMBERS') },
    { key: 'requireSymbols', control: 'toggle', ...fieldKeys('AUTHENTICATION.REQUIRE_SYMBOLS') },
    { key: 'requireUppercase', control: 'toggle', ...fieldKeys('AUTHENTICATION.REQUIRE_UPPERCASE') },
    {
      key: 'sessionTimeoutMinutes',
      control: 'slider',
      min: 5,
      max: 1440,
      unit: 'minutes',
      validators: { min: 5, max: 1440 },
      ...fieldKeys('AUTHENTICATION.SESSION_TIMEOUT_MINUTES'),
    },
    {
      key: 'rememberMeDurationDays',
      control: 'stepper',
      min: 1,
      max: 365,
      unit: 'days',
      validators: { min: 1, max: 365 },
      ...fieldKeys('AUTHENTICATION.REMEMBER_ME_DURATION_DAYS'),
    },
    { key: 'adminOtpEnabled', control: 'toggle', ...fieldKeys('AUTHENTICATION.ADMIN_OTP_ENABLED') },
  ],
  security: [
    {
      key: 'maxFailedAccessAttempts',
      control: 'stepper',
      min: 1,
      max: 20,
      validators: { min: 1, max: 20 },
      ...fieldKeys('SECURITY.MAX_FAILED_ACCESS_ATTEMPTS'),
    },
    {
      key: 'lockoutDurationMinutes',
      control: 'slider',
      min: 1,
      max: 1440,
      unit: 'minutes',
      validators: { min: 1, max: 1440 },
      ...fieldKeys('SECURITY.LOCKOUT_DURATION_MINUTES'),
    },
    {
      key: 'requireEmailVerification',
      control: 'toggle',
      ...fieldKeys('SECURITY.REQUIRE_EMAIL_VERIFICATION'),
    },
    {
      key: 'customerRevealOtpMode',
      control: 'select',
      options: CUSTOMER_REVEAL_OTP_OPTIONS,
      ...fieldKeys('SECURITY.CUSTOMER_REVEAL_OTP_MODE'),
    },
    // `enforceHttps` removed — no backend consumer, HTTPS enforcement isn't conditional on it.
  ],
  otp: [
    {
      key: 'codeLength',
      control: 'stepper',
      min: 4,
      max: 8,
      validators: { min: 4, max: 8 },
      ...fieldKeys('OTP.CODE_LENGTH'),
    },
    {
      key: 'expirationMinutes',
      control: 'stepper',
      min: 1,
      max: 60,
      unit: 'minutes',
      validators: { min: 1, max: 60 },
      ...fieldKeys('OTP.EXPIRATION_MINUTES'),
    },
    {
      key: 'maxAttempts',
      control: 'stepper',
      min: 1,
      max: 10,
      validators: { min: 1, max: 10 },
      ...fieldKeys('OTP.MAX_ATTEMPTS'),
    },
    {
      key: 'resendCooldownSeconds',
      control: 'stepper',
      min: 10,
      max: 600,
      unit: 'seconds',
      validators: { min: 10, max: 600 },
      ...fieldKeys('OTP.RESEND_COOLDOWN_SECONDS'),
    },
    {
      key: 'lockoutMinutes',
      control: 'stepper',
      min: 1,
      max: 1440,
      unit: 'minutes',
      validators: { min: 1, max: 1440 },
      ...fieldKeys('OTP.LOCKOUT_MINUTES'),
    },
  ],
  // `totp` category removed entirely — the payload round-trips to storage but nothing in the
  // login/auth flow reads it; authenticator-app TOTP isn't actually wired up (email OTP is the
  // real second factor, see `otp` below).
  commerce: [
    {
      key: 'taxRatePercent',
      control: 'slider',
      min: 0,
      max: 100,
      step: 0.5,
      unit: '%',
      validators: { min: 0, max: 100 },
      ...fieldKeys('COMMERCE.TAX_RATE_PERCENT'),
    },
    {
      key: 'reservationTimeoutMinutes',
      control: 'stepper',
      min: 1,
      max: 120,
      unit: 'minutes',
      validators: { min: 1, max: 120 },
      ...fieldKeys('COMMERCE.RESERVATION_TIMEOUT_MINUTES'),
    },
    {
      key: 'orderExpirationHours',
      control: 'stepper',
      min: 1,
      max: 168,
      unit: 'hours',
      validators: { min: 1, max: 168 },
      ...fieldKeys('COMMERCE.ORDER_EXPIRATION_HOURS'),
    },
    {
      key: 'refundWindowDays',
      control: 'stepper',
      min: 0,
      max: 90,
      unit: 'days',
      validators: { min: 0, max: 90 },
      ...fieldKeys('COMMERCE.REFUND_WINDOW_DAYS'),
    },
    { key: 'invoicePrefix', control: 'text', ...fieldKeys('COMMERCE.INVOICE_PREFIX') },
    // Purchase limits (audit R57): per-product caps live on each product; these are the account-level risk gates.
    {
      key: 'velocityOrdersPerHour',
      control: 'stepper',
      min: 1,
      max: 100,
      validators: { min: 1, max: 100 },
      ...fieldKeys('COMMERCE.VELOCITY_ORDERS_PER_HOUR'),
    },
    {
      key: 'failedPaymentsPerDay',
      control: 'stepper',
      min: 1,
      max: 100,
      validators: { min: 1, max: 100 },
      ...fieldKeys('COMMERCE.FAILED_PAYMENTS_PER_DAY'),
    },
    {
      key: 'defaultSupplierMarginPercent',
      control: 'slider',
      min: 0,
      max: 200,
      step: 0.5,
      unit: '%',
      validators: { min: 0, max: 200 },
      ...fieldKeys('COMMERCE.DEFAULT_SUPPLIER_MARGIN_PERCENT'),
    },
  ],
  // `checkout` category removed entirely — guestCheckoutAllowed is directly contradicted by the
  // hardcoded authGuard on the storefront /checkout route (checkout always requires login);
  // requirePhoneNumber and cartAbandonmentMinutes have no backend consumer at all. See
  // HIDDEN_CATEGORY_KEYS.
  promotions: [
    {
      key: 'defaultMaxDiscountPercent',
      control: 'slider',
      min: 0,
      max: 100,
      unit: '%',
      validators: { min: 0, max: 100 },
      ...fieldKeys('PROMOTIONS.DEFAULT_MAX_DISCOUNT_PERCENT'),
    },
    { key: 'stackCouponsAllowed', control: 'toggle', ...fieldKeys('PROMOTIONS.STACK_COUPONS_ALLOWED') },
    {
      key: 'defaultCouponUsageLimit',
      control: 'stepper',
      min: 1,
      validators: { min: 1 },
      ...fieldKeys('PROMOTIONS.DEFAULT_COUPON_USAGE_LIMIT'),
    },
    {
      key: 'defaultPerUserLimit',
      control: 'stepper',
      min: 1,
      validators: { min: 1 },
      ...fieldKeys('PROMOTIONS.DEFAULT_PER_USER_LIMIT'),
    },
  ],
  // `memberships` category removed entirely — no consumer reads Enabled/DefaultTrialDays/
  // AutoRenewDefault; the purchase flow (MembershipCheckoutCommandHandler) always sets
  // autoRenew explicitly per-subscription from the customer's own choice, never from a global
  // default, and no trial concept exists in that flow. See HIDDEN_CATEGORY_KEYS.
  referral: [
    { key: 'enabled', control: 'toggle', ...fieldKeys('REFERRAL.ENABLED') },
    { key: 'inviteeStars', control: 'stepper', min: 0, unit: 'points', validators: { min: 0 }, ...fieldKeys('REFERRAL.INVITEE_STARS') },
    { key: 'minOrderUsd', control: 'number', min: 0, step: 0.01, unit: '$', validators: { min: 0 }, ...fieldKeys('REFERRAL.MIN_ORDER_USD') },
    { key: 'holdDays', control: 'stepper', min: 0, max: 365, unit: 'days', validators: { min: 0, max: 365 }, ...fieldKeys('REFERRAL.HOLD_DAYS') },
    { key: 'maxRewardedPerReferrer', control: 'stepper', min: 0, validators: { min: 0 }, ...fieldKeys('REFERRAL.MAX_REWARDED_PER_REFERRER') },
    { key: 'milestoneReferrals', control: 'stepper', min: 0, validators: { min: 0 }, ...fieldKeys('REFERRAL.MILESTONE_REFERRALS') },
    { key: 'milestoneBonusStars', control: 'stepper', min: 0, unit: 'points', validators: { min: 0 }, ...fieldKeys('REFERRAL.MILESTONE_BONUS_STARS') },
    {
      key: 'pointsPerReferral',
      control: 'stepper',
      min: 0,
      unit: 'points',
      validators: { min: 0 },
      ...fieldKeys('REFERRAL.POINTS_PER_REFERRAL'),
    },
    {
      key: 'pointValueUsd',
      control: 'number',
      min: 0,
      step: 0.01,
      unit: '$',
      validators: { min: 0 },
      ...fieldKeys('REFERRAL.POINT_VALUE_USD'),
    },
    {
      key: 'rewardExpiryDays',
      control: 'stepper',
      min: 1,
      unit: 'days',
      validators: { min: 1 },
      ...fieldKeys('REFERRAL.REWARD_EXPIRY_DAYS'),
    },
  ],
  purchasePoints: [
    { key: 'enabled', control: 'toggle', ...fieldKeys('PURCHASE_POINTS.ENABLED') },
    {
      key: 'pointsPerUsd',
      control: 'number',
      min: 0,
      max: 10000,
      step: 0.01,
      unit: 'points',
      validators: { min: 0, max: 10000 },
      ...fieldKeys('PURCHASE_POINTS.POINTS_PER_USD'),
    },
    {
      key: 'amountBasis',
      control: 'select',
      options: PURCHASE_POINTS_AMOUNT_BASIS_OPTIONS,
      ...fieldKeys('PURCHASE_POINTS.AMOUNT_BASIS'),
    },
    { key: 'holdDays', control: 'stepper', min: 0, max: 365, unit: 'days', validators: { min: 0, max: 365 }, ...fieldKeys('PURCHASE_POINTS.HOLD_DAYS') },
    { key: 'expiryDays', control: 'stepper', min: 0, max: 3650, unit: 'days', validators: { min: 0, max: 3650 }, ...fieldKeys('PURCHASE_POINTS.EXPIRY_DAYS') },
    { key: 'redeemStarsPerUsd', control: 'number', min: 1, max: 1000000, step: 1, validators: { min: 1, max: 1000000 }, ...fieldKeys('PURCHASE_POINTS.REDEEM_STARS_PER_USD') },
    { key: 'redeemMaxPercent', control: 'stepper', min: 0, max: 100, unit: '%', validators: { min: 0, max: 100 }, ...fieldKeys('PURCHASE_POINTS.REDEEM_MAX_PERCENT') },
    { key: 'stackingMode', control: 'select', options: STARS_STACKING_MODE_OPTIONS, ...fieldKeys('PURCHASE_POINTS.STACKING_MODE') },
    { key: 'maxMultiplier', control: 'number', min: 0, max: 100, step: 0.5, validators: { min: 0, max: 100 }, ...fieldKeys('PURCHASE_POINTS.MAX_MULTIPLIER') },
    { key: 'minRedeemStars', control: 'number', min: 0, max: 1000000, step: 1, validators: { min: 0, max: 1000000 }, ...fieldKeys('PURCHASE_POINTS.MIN_REDEEM_STARS') },
  ],
  inventory: [
    {
      key: 'lowStockThreshold',
      control: 'stepper',
      min: 0,
      max: 1000,
      validators: { min: 0, max: 1000 },
      ...fieldKeys('INVENTORY.LOW_STOCK_THRESHOLD'),
    },
    {
      key: 'reservationTimeoutMinutes',
      control: 'stepper',
      min: 1,
      max: 120,
      unit: 'minutes',
      validators: { min: 1, max: 120 },
      ...fieldKeys('INVENTORY.RESERVATION_TIMEOUT_MINUTES'),
    },
    { key: 'automaticReleaseEnabled', control: 'toggle', ...fieldKeys('INVENTORY.AUTOMATIC_RELEASE_ENABLED') },
    { key: 'showLowStockBadge', control: 'toggle', ...fieldKeys('INVENTORY.SHOW_LOW_STOCK_BADGE') },
    { key: 'showLowStockMessage', control: 'toggle', ...fieldKeys('INVENTORY.SHOW_LOW_STOCK_MESSAGE') },
    // `codeRevealPolicy` removed — reveal has no policy branching today (RevealCustomerLibraryKeyQuery
    // reveals whenever the key value is populated, which already behaves like AfterPayment for
    // manually-fulfilled orders and like OnFulfillment for supplier-fulfilled ones); implementing a
    // real "Manual" gate needs new admin-approval domain state, not a wiring fix.
  ],
  queue: [
    {
      key: 'workerIntervalSeconds',
      control: 'stepper',
      min: 5,
      unit: 'seconds',
      validators: { min: 5 },
      ...fieldKeys('QUEUE.WORKER_INTERVAL_SECONDS'),
    },
    {
      key: 'batchSize',
      control: 'stepper',
      min: 1,
      validators: { min: 1 },
      ...fieldKeys('QUEUE.BATCH_SIZE'),
    },
    // maxConcurrency/visibilityTimeoutSeconds removed — OperationalJobWorker processes its claimed
    // batch sequentially (no bounded-parallelism mechanism) and OperationalJobQueue has no
    // lease/reclaim concept, so neither field has anything to gate.
  ],
  retryPolicies: [
    {
      key: 'retryCount',
      control: 'stepper',
      min: 0,
      max: 10,
      validators: { min: 0, max: 10 },
      ...fieldKeys('RETRY_POLICIES.RETRY_COUNT'),
    },
    {
      key: 'retryDelaySeconds',
      control: 'stepper',
      min: 1,
      unit: 'seconds',
      validators: { min: 1 },
      ...fieldKeys('RETRY_POLICIES.RETRY_DELAY_SECONDS'),
    },
    {
      key: 'timeoutSeconds',
      control: 'stepper',
      min: 10,
      unit: 'seconds',
      validators: { min: 10 },
      ...fieldKeys('RETRY_POLICIES.TIMEOUT_SECONDS'),
    },
    {
      key: 'deadLetterThreshold',
      control: 'stepper',
      min: 1,
      validators: { min: 1 },
      ...fieldKeys('RETRY_POLICIES.DEAD_LETTER_THRESHOLD'),
    },
    { key: 'useExponentialBackoff', control: 'toggle', ...fieldKeys('RETRY_POLICIES.USE_EXPONENTIAL_BACKOFF') },
    { key: 'retryScheduleSeconds', control: 'text', ...fieldKeys('RETRY_POLICIES.RETRY_SCHEDULE_SECONDS') },
    { key: 'useJitter', control: 'toggle', ...fieldKeys('RETRY_POLICIES.USE_JITTER') },
    // Supplier rate limits (audit R57 / R41): how hard we may call a supplier and how long we stay silent after a 429.
    {
      key: 'supplierMaxRequestsPerSecond',
      control: 'number',
      min: 0,
      max: 100,
      step: 0.5,
      validators: { min: 0, max: 100 },
      ...fieldKeys('RETRY_POLICIES.SUPPLIER_MAX_REQUESTS_PER_SECOND'),
    },
    {
      key: 'supplierDefaultCooldownSeconds',
      control: 'stepper',
      min: 1,
      max: 3600,
      unit: 'seconds',
      validators: { min: 1, max: 3600 },
      ...fieldKeys('RETRY_POLICIES.SUPPLIER_DEFAULT_COOLDOWN_SECONDS'),
    },
    {
      key: 'supplierMaxCooldownSeconds',
      control: 'stepper',
      min: 1,
      max: 86400,
      unit: 'seconds',
      validators: { min: 1, max: 86400 },
      ...fieldKeys('RETRY_POLICIES.SUPPLIER_MAX_COOLDOWN_SECONDS'),
    },
  ],
  notifications: [
    { key: 'emailEnabled', control: 'toggle', ...fieldKeys('NOTIFICATIONS.EMAIL_ENABLED') },
    // smsEnabledFuture/pushEnabledFuture/adminAlertsEnabled/lowStockAlertsEnabled/workerAlertsEnabled
    // removed — none gate any actual alert-sending code path, only emailEnabled does.
  ],
  media: [
    {
      key: 'maxUploadSizeBytes',
      control: 'slider',
      min: 1,
      max: 50,
      unit: 'MB',
      scale: 1_048_576,
      validators: { min: 1024 },
      ...fieldKeys('MEDIA.MAX_UPLOAD_SIZE_BYTES'),
    },
    {
      key: 'allowedContentTypes',
      control: 'multiselect',
      options: ALLOWED_CONTENT_TYPE_OPTIONS,
      ...fieldKeys('MEDIA.ALLOWED_CONTENT_TYPES'),
    },
    // imageCompressionEnabled and thumbnailSmallPx/MediumPx/LargePx removed — no image
    // compression or thumbnail generation exists in the backend to read them.
  ],
  // `seo` and `analytics` are real again (audit R54/R55): SeoService writes the meta/OG/canonical tags from
  // publicSettings.seo, the backend serves robots.txt/sitemap.xml from it, and AnalyticsService injects the
  // GA4/GTM/Meta Pixel scripts (after the visitor consents) from publicSettings.analytics.
  seo: [
    { key: 'metaTitle', control: 'text', validators: { maxLength: 70 }, ...fieldKeys('SEO.META_TITLE') },
    { key: 'metaDescription', control: 'textarea', rows: 3, validators: { maxLength: 320 }, ...fieldKeys('SEO.META_DESCRIPTION') },
    { key: 'openGraphImageUrl', control: 'text', ...fieldKeys('SEO.OPEN_GRAPH_IMAGE_URL') },
    {
      key: 'twitterCardType',
      control: 'select',
      options: [
        { value: 'summary_large_image', label: 'summary_large_image' },
        { value: 'summary', label: 'summary' },
      ],
      ...fieldKeys('SEO.TWITTER_CARD_TYPE'),
    },
    {
      key: 'robotsDirective',
      control: 'select',
      dangerous: true,
      options: [
        { value: 'index,follow', label: 'index,follow' },
        { value: 'noindex,nofollow', label: 'noindex,nofollow' },
      ],
      ...fieldKeys('SEO.ROBOTS_DIRECTIVE'),
    },
    { key: 'canonicalBaseUrl', control: 'url', validators: { format: 'url' }, ...fieldKeys('SEO.CANONICAL_BASE_URL') },
  ],
  analytics: [
    { key: 'enableTracking', control: 'toggle', ...fieldKeys('ANALYTICS.ENABLE_TRACKING') },
    { key: 'googleAnalyticsId', control: 'text', validators: { maxLength: 40 }, ...fieldKeys('ANALYTICS.GOOGLE_ANALYTICS_ID') },
    { key: 'googleTagManagerId', control: 'text', validators: { maxLength: 40 }, ...fieldKeys('ANALYTICS.GOOGLE_TAG_MANAGER_ID') },
    { key: 'metaPixelId', control: 'text', validators: { maxLength: 40 }, ...fieldKeys('ANALYTICS.META_PIXEL_ID') },
  ],
  // `integrations` category removed entirely — Stripe/PayPal/webhooks have no real backend
  // implementation; the fields round-trip to storage only.
  // See HIDDEN_CATEGORY_KEYS.
  maintenance: [
    { key: 'enabled', control: 'toggle', dangerous: true, ...fieldKeys('MAINTENANCE.ENABLED') },
    { key: 'message', control: 'textarea', rows: 3, ...fieldKeys('MAINTENANCE.MESSAGE') },
    {
      key: 'allowedRoleNames',
      control: 'multiselect',
      options: 'roles',
      ...fieldKeys('MAINTENANCE.ALLOWED_ROLE_NAMES'),
    },
    { key: 'bypassPassword', control: 'text', ...fieldKeys('MAINTENANCE.BYPASS_PASSWORD') },
  ],
  loyalty: [
    { key: 'criterion', control: 'select', options: LOYALTY_CRITERION_OPTIONS, ...fieldKeys('LOYALTY.CRITERION') },
    { key: 'allowDowngrade', control: 'toggle', ...fieldKeys('LOYALTY.ALLOW_DOWNGRADE') },
  ],
  features: [
    { key: 'starsShop', control: 'toggle', ...fieldKeys('FEATURES.STARS_SHOP') },
    { key: 'loyaltyRanks', control: 'toggle', ...fieldKeys('FEATURES.LOYALTY_RANKS') },
    { key: 'rankThemes', control: 'toggle', ...fieldKeys('FEATURES.RANK_THEMES') },
    { key: 'eliteSubscription', control: 'toggle', ...fieldKeys('FEATURES.ELITE_SUBSCRIPTION') },
    { key: 'eliteVault', control: 'toggle', ...fieldKeys('FEATURES.ELITE_VAULT') },
    { key: 'giftPass', control: 'toggle', ...fieldKeys('FEATURES.GIFT_PASS') },
    { key: 'referralGiveAndGet', control: 'toggle', ...fieldKeys('FEATURES.REFERRAL_GIVE_AND_GET') },
    { key: 'starsCampaigns', control: 'toggle', ...fieldKeys('FEATURES.STARS_CAMPAIGNS') },
    { key: 'missions', control: 'toggle', ...fieldKeys('FEATURES.MISSIONS') },
    { key: 'watchlist', control: 'toggle', ...fieldKeys('FEATURES.WATCHLIST') },
    { key: 'eliteBusiness', control: 'toggle', ...fieldKeys('FEATURES.ELITE_BUSINESS') },
    { key: 'profileStyle', control: 'toggle', ...fieldKeys('FEATURES.PROFILE_STYLE') },
  ],
  // `legal` category removed entirely — superseded by the dedicated Legal module
  // (/api/v1/legal/public/documents/{slug}), which is what the real Terms/Privacy/Refund pages
  // actually fetch. Editing this category's HTML strings has no effect on what customers see;
  // use the Legal module's own admin UI instead. See HIDDEN_CATEGORY_KEYS.
};

/** Categories that are purely technical/operational — collapsed into an "Advanced" nav section by default rather than sitting alongside everyday settings. */
export const ADVANCED_CATEGORY_KEYS: readonly string[] = ['queue', 'retryPolicies', 'otp'];

/** Categories the backend still returns (default payload rows exist) but that have no real
 * consumer anywhere — hidden from the settings nav so admins can't "configure" something inert. */
export const HIDDEN_CATEGORY_KEYS: readonly string[] = [
  'totp',
  'integrations',
  'localization',
  'theme',
  'checkout',
  'memberships',
  'legal',
];
