export const CATALOG_API = {
  categories: '/api/v1/categories',
  categoriesTree: '/api/v1/categories/tree',
  categoryFilters: (categoryId: string) => `/api/v1/category-filters/${categoryId}`,
  categoriesReorder: '/api/v1/categories/reorder',
  category: (id: string) => `/api/v1/categories/${id}`,
  categoryBySlug: (slug: string) => `/api/v1/categories/by-slug/${slug}`,
  categoryRestore: (id: string) => `/api/v1/categories/${id}/restore`,
  categoryImage: (id: string) => `/api/v1/categories/${id}/image`,
  collections: '/api/v1/collections',
  collectionsTree: '/api/v1/collections/tree',
  collectionsReorder: '/api/v1/collections/reorder',
  collection: (id: string) => `/api/v1/collections/${id}`,
  collectionRestore: (id: string) => `/api/v1/collections/${id}/restore`,
  products: '/api/v1/products',
  productFilterPanel: '/api/v1/products/filter-panel',
  product: (id: string) => `/api/v1/products/${id}`,
  productPublish: (id: string) => `/api/v1/products/${id}/publish`,
  productDeactivate: (id: string) => `/api/v1/products/${id}/deactivate`,
  productArchive: (id: string) => `/api/v1/products/${id}/archive`,
  productRestore: (id: string) => `/api/v1/products/${id}/restore`,
  productDuplicate: (id: string) => `/api/v1/products/${id}/duplicate`,
  productCategory: (id: string) => `/api/v1/products/${id}/category`,
  productPrice: (id: string) => `/api/v1/products/${id}/price`,
  productsBulk: '/api/v1/products/bulk',
  productsBulkDelete: '/api/v1/products/bulk-delete',
  productsBulkDuplicate: '/api/v1/products/bulk-duplicate',
  productsBulkExport: '/api/v1/products/bulk-export',
  productsBulkMerge: '/api/v1/products/bulk-merge',
  productPendingMerge: (id: string) => `/api/v1/products/${id}/pending-merge`,
  productFavorite: (id: string) => `/api/v1/products/${id}/favorite`,
  productUsageInstructions: (id: string) => `/api/v1/products/${id}/usage-instructions`,
  productParent: (id: string) => `/api/v1/products/${id}/parent`,
  productPurchaseControls: (id: string) => `/api/v1/products/${id}/purchase-controls`,
  productStatusCounts: '/api/v1/products/status-counts',
  productImages: (productId: string) => `/api/v1/products/${productId}/images`,
  productImageFromUrl: (productId: string) => `/api/v1/products/${productId}/images/from-url`,
  productImageReplace: (productId: string, imageId: string) =>
    `/api/v1/products/${productId}/images/${imageId}/replace`,
  productImageLibrary: '/api/v1/product-images/library',
  productImagesApply: '/api/v1/product-images/apply',
  productImage: (productId: string, imageId: string) =>
    `/api/v1/products/${productId}/images/${imageId}`,
  productImagePrimary: (productId: string, imageId: string) =>
    `/api/v1/products/${productId}/images/${imageId}/primary`,
  productImagesReorder: (productId: string) => `/api/v1/products/${productId}/images/reorder`,
  productInstructions: (productId: string) => `/api/v1/products/${productId}/instructions`,
  productInstructionsPublish: (productId: string) =>
    `/api/v1/products/${productId}/instructions/publish`,
  productInstructionsUnpublish: (productId: string) =>
    `/api/v1/products/${productId}/instructions/unpublish`,
  productInstructionsImages: (productId: string) =>
    `/api/v1/products/${productId}/instructions/images`,
  storefrontContent: '/api/v1/storefront/content',
  storefrontProductConfiguration: (productId: string) =>
    `/api/v1/storefront/products/${productId}/configuration`,
  storefrontProductConfigurationPreview: (productId: string) =>
    `/api/v1/storefront/products/${productId}/configuration/preview`,
  storefrontProductConfigurations: '/api/v1/storefront/products/configuration',
} as const;

export const PAGE_BUILDER_API = {
  published: '/api/v1/page-builder/published',
  publishedFooter: '/api/v1/page-builder/published/footer',
  publishedForProduct: (productId: string) => `/api/v1/page-builder/published/product/${productId}`,
  publishedForCategory: (categoryId: string) =>
    `/api/v1/page-builder/published/category/${categoryId}`,
  productAvailability: '/api/v1/page-builder/published/product/availability',
  templates: '/api/v1/page-builder/templates',
  template: (id: string) => `/api/v1/page-builder/templates/${id}`,
  templateDraft: (id: string) => `/api/v1/page-builder/templates/${id}/draft`,
  templatePublish: (id: string) => `/api/v1/page-builder/templates/${id}/publish`,
  templateDiscardDraft: (id: string) => `/api/v1/page-builder/templates/${id}/discard-draft`,
  templateActivate: (id: string) => `/api/v1/page-builder/templates/${id}/activate`,
  templateImages: '/api/v1/page-builder/templates/images',
} as const;

export const FAQ_API = {
  faqs: '/api/v1/faqs',
  faq: (id: string) => `/api/v1/faqs/${id}`,
  publish: (id: string) => `/api/v1/faqs/${id}/publish`,
  unpublish: (id: string) => `/api/v1/faqs/${id}/unpublish`,
  duplicate: (id: string) => `/api/v1/faqs/${id}/duplicate`,
  reorder: '/api/v1/faqs/reorder',
  categories: '/api/v1/faqs/categories',
  published: '/api/v1/faq/published',
  publicCategories: '/api/v1/faq/categories',
} as const;

export const CATALOG_IMPORT_EXPORT_API = {
  export: '/api/v1/catalog/export',
  importTemplate: (entityType: string) => `/api/v1/catalog/import/templates/${entityType}`,
  importUpload: '/api/v1/catalog/import/upload',
  importValidate: (uploadId: string) => `/api/v1/catalog/import/${uploadId}/validate`,
  importExecute: (uploadId: string) => `/api/v1/catalog/import/${uploadId}/execute`,
  importLookups: '/api/v1/catalog/import/lookups',
  jobs: '/api/v1/catalog/import-export/jobs',
  job: (jobId: string) => `/api/v1/catalog/import-export/jobs/${jobId}`,
  jobRows: (jobId: string) => `/api/v1/catalog/import-export/jobs/${jobId}/rows`,
  jobDownload: (jobId: string) => `/api/v1/catalog/import-export/jobs/${jobId}/download`,
} as const;

export const CATALOG_HISTORY_API = {
  list: '/api/v1/catalog/history',
  operation: (id: string) => `/api/v1/catalog/history/${id}`,
  changes: (id: string) => `/api/v1/catalog/history/${id}/changes`,
  preview: (id: string) => `/api/v1/catalog/history/${id}/restore/preview`,
  restore: (id: string) => `/api/v1/catalog/history/${id}/restore`,
  run: (runId: string) => `/api/v1/catalog/history/restores/${runId}`,
} as const;

export const CATALOG_BULK_EDIT_API = {
  start: '/api/v1/catalog/bulk-edit',
  preview: '/api/v1/catalog/bulk-edit/preview',
  previewFile: '/api/v1/catalog/bulk-edit/preview/file',
  run: (runId: string) => `/api/v1/catalog/bulk-edit/${runId}`,
  report: (runId: string) => `/api/v1/catalog/bulk-edit/${runId}/file`,
} as const;

export const CATALOG_STRUCTURE_API = {
  preview: '/api/v1/catalog/structure/preview',
  run: '/api/v1/catalog/structure',
} as const;

export const INVENTORY_API = {
  statistics: '/api/v1/inventory/statistics',
  productVariants: (productId: string) => `/api/v1/inventory/products/${productId}/variants`,
  deletedCodes: '/api/v1/inventory/deleted-codes',
  restoreDeletedCode: (archiveId: string) => `/api/v1/inventory/deleted-codes/${archiveId}/restore`,
  productVariantPrices: (productId: string) => `/api/v1/inventory/products/${productId}/variant-prices`,
  quickSetChatDelivery: (productId: string) =>
    `/api/v1/inventory/products/${productId}/quick-chat-delivery`,
  productVariantCombinations: (productId: string) =>
    `/api/v1/inventory/products/${productId}/variants/combinations`,
  generateProductVariants: (productId: string) =>
    `/api/v1/inventory/products/${productId}/variants/generate`,
  bulkUpdateProductVariants: (productId: string) =>
    `/api/v1/inventory/products/${productId}/variants/bulk-update`,
  activateProductVariants: (productId: string) =>
    `/api/v1/inventory/products/${productId}/variants/activate`,
  bulkDeleteProductVariants: (productId: string) =>
    `/api/v1/inventory/products/${productId}/variants/bulk-delete`,
  bulkDuplicateProductVariants: (productId: string) =>
    `/api/v1/inventory/products/${productId}/variants/bulk-duplicate`,
  bulkExportProductVariantCodes: (productId: string) =>
    `/api/v1/inventory/products/${productId}/variants/codes/export`,
  variant: (variantId: string) => `/api/v1/inventory/variants/${variantId}`,
  variantDuplicate: (variantId: string) => `/api/v1/inventory/variants/${variantId}/duplicate`,
  variantActivate: (variantId: string) => `/api/v1/inventory/variants/${variantId}/activate`,
  variantDeactivate: (variantId: string) => `/api/v1/inventory/variants/${variantId}/deactivate`,
  variantArchive: (variantId: string) => `/api/v1/inventory/variants/${variantId}/archive`,
  variantUsage: (variantId: string) => `/api/v1/inventory/variants/${variantId}/usage`,
  variantFulfillmentMode: (variantId: string) => `/api/v1/inventory/variants/${variantId}/fulfillment-mode`,
  variantContent: (variantId: string) => `/api/v1/inventory/variants/${variantId}/content`,
  variantDescription: (variantId: string) => `/api/v1/inventory/variants/${variantId}/description`,
  variantCleanup: (variantId: string) => `/api/v1/inventory/variants/${variantId}/cleanup`,
  productOptionGroups: (productId: string) =>
    `/api/v1/inventory/products/${productId}/option-groups`,
  productOptionGroupsReorder: (productId: string) =>
    `/api/v1/inventory/products/${productId}/option-groups/reorder`,
  optionGroup: (groupId: string) => `/api/v1/inventory/option-groups/${groupId}`,
  optionGroupOptions: (groupId: string) => `/api/v1/inventory/option-groups/${groupId}/options`,
  optionGroupOptionsReorder: (groupId: string) =>
    `/api/v1/inventory/option-groups/${groupId}/options/reorder`,
  option: (optionId: string) => `/api/v1/inventory/options/${optionId}`,
  optionVisibility: (optionId: string) => `/api/v1/inventory/options/${optionId}/visibility`,
  optionGroupTemplates: '/api/v1/inventory/option-group-templates',
  optionGroupTemplate: (templateId: string) => `/api/v1/inventory/option-group-templates/${templateId}`,
  saveOptionGroupAsTemplate: (groupId: string) =>
    `/api/v1/inventory/option-groups/${groupId}/save-as-template`,
  importOptionGroupTemplate: (productId: string) =>
    `/api/v1/inventory/products/${productId}/option-groups/import-template`,
  optionDescriptionTemplates: '/api/v1/inventory/option-description-templates',
  optionDescriptionTemplate: (templateId: string) =>
    `/api/v1/inventory/option-description-templates/${templateId}`,
  suppliers: '/api/v1/inventory/suppliers',
  variantBatches: (variantId: string) => `/api/v1/inventory/variants/${variantId}/batches`,
  batchImport: (variantId: string, batchId: string) =>
    `/api/v1/inventory/variants/${variantId}/batches/${batchId}/import`,
  batchImportImages: (variantId: string, batchId: string) =>
    `/api/v1/inventory/variants/${variantId}/batches/${batchId}/import-images`,
  variantCodes: (variantId: string) => `/api/v1/inventory/variants/${variantId}/codes`,
  variantCodesExport: (variantId: string) => `/api/v1/inventory/variants/${variantId}/codes/export`,
  variantCodesExportText: (variantId: string) => `/api/v1/inventory/variants/${variantId}/codes/export-text`,
  variantCodesExportPictures: (variantId: string) => `/api/v1/inventory/variants/${variantId}/codes/export-pictures`,
  variantCodesBulkDisable: (variantId: string) =>
    `/api/v1/inventory/variants/${variantId}/codes/bulk-disable`,
  variantCodesBulkDelete: (variantId: string) =>
    `/api/v1/inventory/variants/${variantId}/codes/bulk-delete`,
  code: (codeId: string) => `/api/v1/inventory/codes/${codeId}`,
  codeDisable: (codeId: string) => `/api/v1/inventory/codes/${codeId}/disable`,
  codeEnable: (codeId: string) => `/api/v1/inventory/codes/${codeId}/enable`,
  codeReveal: (codeId: string) => `/api/v1/inventory/codes/${codeId}/reveal`,
  codeMarkFailed: (codeId: string) => `/api/v1/inventory/codes/${codeId}/mark-failed`,
  auditLogs: '/api/v1/inventory/audit-logs',
  reservations: '/api/v1/inventory/reservations',
  releaseReservation: (codeId: string) => `/api/v1/inventory/reservations/${codeId}/release`,
} as const;

export const COMMERCE_API = {
  cart: '/api/v1/cart',
  cartStars: '/api/v1/cart/stars',
  cartItems: '/api/v1/cart/items',
  cartItem: (productId: string, variantId?: string | null) =>
    variantId
      ? `/api/v1/cart/items/${productId}?variantId=${variantId}`
      : `/api/v1/cart/items/${productId}`,
  mergeCart: '/api/v1/cart/merge',
  checkout: '/api/v1/checkout',
  checkoutTotalsPreview: '/api/v1/checkout/totals-preview',
  membershipCheckoutPreview: '/api/v1/checkout/membership/preview',
  membershipCheckout: '/api/v1/checkout/membership',
  membershipHostedCheckout: '/api/v1/checkout/membership/hosted',
  checkoutConfiguration: '/api/v1/checkout/configuration',
  checkoutDot: '/api/v1/checkout/dot',
  dotPaymentStatus: (paymentAttemptId: string) => `/api/v1/payments/dot/${paymentAttemptId}/status`,
  checkoutDotFawry: '/api/v1/checkout/dot-fawry',
  dotFawryPaymentStatus: (paymentAttemptId: string) => `/api/v1/payments/dot-fawry/${paymentAttemptId}/status`,
  checkoutDotOtp: '/api/v1/checkout/dot-otp',
  dotOtpConfirm: (paymentAttemptId: string) => `/api/v1/payments/dot-otp/${paymentAttemptId}/confirm`,
  dotOtpResend: (paymentAttemptId: string) => `/api/v1/payments/dot-otp/${paymentAttemptId}/resend`,
  dotOtpCancel: (paymentAttemptId: string) => `/api/v1/payments/dot-otp/${paymentAttemptId}/cancel`,
  dotOtpStatus: (paymentAttemptId: string) => `/api/v1/payments/dot-otp/${paymentAttemptId}/status`,
  checkoutCryptomus: '/api/v1/checkout/cryptomus',
  cryptomusPaymentStatus: (paymentAttemptId: string) => `/api/v1/payments/cryptomus/${paymentAttemptId}/status`,
  checkoutOxaPay: '/api/v1/checkout/oxapay',
  oxaPayPaymentStatus: (paymentAttemptId: string) => `/api/v1/payments/oxapay/${paymentAttemptId}/status`,
  order: (orderId: string) => `/api/v1/orders/${orderId}`,
  cartPromotionsApply: '/api/v1/cart/promotions/apply',
  cartPromotions: '/api/v1/cart/promotions',
} as const;

export const GUEST_CART_HEADER = 'X-Guest-Cart-Id';

export const CUSTOMER_ALERTS_API = {
  base: '/api/v1/customer-alerts',
  item: (id: string) => `/api/v1/customer-alerts/${id}`,
  claim: '/api/v1/customer-alerts/claim',
} as const;

export const LOCALIZATION_API = {
  currencies: '/api/v1/localization/currencies',
  exchangeRates: '/api/v1/localization/exchange-rates',
  detectCurrency: '/api/v1/localization/detect-currency',
} as const;

export const AUTH_API = {
  register: '/api/auth/register',
  login: '/api/auth/login',
  google: '/api/auth/google',
  adminLogin: '/api/auth/admin/login',
  adminVerifyOtp: '/api/auth/admin/verify-otp',
  adminResendOtp: '/api/auth/admin/resend-otp',
  adminTotp: '/api/auth/admin/totp',
  adminTotpEnroll: '/api/auth/admin/totp/enroll',
  adminTotpConfirm: '/api/auth/admin/totp/confirm',
  adminTotpDisable: '/api/auth/admin/totp/disable',
  adminTotpRecoveryCodes: '/api/auth/admin/totp/recovery-codes',
  maintenanceBypass: '/api/auth/maintenance-bypass',
  sessions: '/api/auth/sessions',
  revokeAllSessions: '/api/auth/sessions/revoke-all',
  revokeSession: (sessionId: string) => `/api/auth/sessions/${sessionId}`,
  refresh: '/api/auth/refresh',
  logout: '/api/auth/logout',
  verifyEmail: '/api/auth/verify-email',
  forgotPassword: '/api/auth/forgot-password',
  resetPassword: '/api/auth/reset-password',
  resendVerification: '/api/auth/resend-verification',
  me: '/api/auth/me',
  changePassword: '/api/auth/change-password',
} as const;

export const ACCOUNT_API = {
  dashboard: '/api/v1/account/dashboard',
  wishlist: '/api/v1/account/wishlist',
  wishlistItem: (productId: string) => `/api/v1/account/wishlist/${productId}`,
  moveWishlistToCart: (productId: string) => `/api/v1/account/wishlist/${productId}/move-to-cart`,
  orders: '/api/v1/account/orders',
  order: (orderId: string) => `/api/v1/account/orders/${orderId}`,
  productReviews: (productId: string) => `/api/v1/account/products/${productId}/reviews`,
  myReviews: '/api/v1/account/reviews/mine',
  reviews: '/api/v1/account/reviews',
  review: (reviewId: string) => `/api/v1/account/reviews/${reviewId}`,
  reviewVote: (reviewId: string) => `/api/v1/account/reviews/${reviewId}/vote`,
  notifications: '/api/v1/account/notifications',
  unreadCount: '/api/v1/account/notifications/unread-count',
  markNotificationRead: (id: string) => `/api/v1/account/notifications/${id}/read`,
  markAllNotificationsRead: '/api/v1/account/notifications/read-all',
  archiveNotification: (id: string) => `/api/v1/account/notifications/${id}/archive`,
  deleteNotification: (id: string) => `/api/v1/account/notifications/${id}`,
  // SignalR hub (not an HTTP endpoint — base path for the hub connection)
  notificationsHub: '/hubs/notifications',
  referral: '/api/v1/account/referral',
  referralHistory: '/api/v1/account/referral/history',
  points: '/api/v1/account/points',
  loyalty: '/api/v1/account/loyalty',
  archiveClaim: '/api/v1/account/archive/claim',
  missions: '/api/v1/account/missions',
  rewards: '/api/v1/account/rewards',
  rewardRedeem: (id: string) => `/api/v1/account/rewards/${id}/redeem`,
  rewardGoal: (id: string) => `/api/v1/account/rewards/${id}/goal`,
  rewardRedemptions: '/api/v1/account/rewards/redemptions',
  profileStyle: '/api/v1/account/profile-style',
  profileStyleBuy: (id: string) => `/api/v1/account/profile-style/${id}/buy`,
  monthlyGift: '/api/v1/account/membership/gift',
  monthlyGiftClaim: (id: string) => `/api/v1/account/membership/gift/${id}/claim`,
  vault: '/api/v1/account/membership/vault',
  redeemMembershipCode: '/api/v1/account/membership/redeem-code',
  pointsHistory: '/api/v1/account/points/history',
  membership: '/api/v1/account/membership',
  membershipHistory: '/api/v1/account/membership/history',
  membershipTransactions: '/api/v1/account/membership/transactions',
  membershipUpgrade: '/api/v1/account/membership/upgrade',
  membershipDowngrade: '/api/v1/account/membership/downgrade',
  membershipRenew: '/api/v1/account/membership/renew',
  membershipSubscribe: '/api/v1/account/membership/subscribe',
  library: '/api/v1/account/library',
  revealLibraryKey: (id: string) => `/api/v1/account/library/${id}/reveal`,
  requestRevealOtp: (id: string) => `/api/v1/account/library/${id}/reveal/otp`,
  libraryImage: (id: string) => `/api/v1/account/library/${id}/image`,
  libraryItemInstructions: (orderItemId: string) =>
    `/api/v1/account/library/${orderItemId}/instructions`,
  wallet: '/api/v1/account/wallet',
} as const;

export const THEMES_API = {
  active: '/api/v1/themes/active',
  preference: '/api/v1/themes/preference',
  preview: (token: string) => `/api/v1/themes/preview/${token}`,
  themes: '/api/v1/themes',
  statistics: '/api/v1/themes/statistics',
  templates: '/api/v1/themes/templates',
  theme: (themeId: string) => `/api/v1/themes/${themeId}`,
  duplicate: (themeId: string) => `/api/v1/themes/${themeId}/duplicate`,
  publish: (themeId: string) => `/api/v1/themes/${themeId}/publish`,
  archive: (themeId: string) => `/api/v1/themes/${themeId}/archive`,
  rollback: (themeId: string) => `/api/v1/themes/${themeId}/rollback`,
  previewSession: (themeId: string) => `/api/v1/themes/${themeId}/preview`,
  schedule: (themeId: string) => `/api/v1/themes/${themeId}/schedule`,
  assign: (themeId: string) => `/api/v1/themes/${themeId}/assign`,
  assets: (themeId: string) => `/api/v1/themes/${themeId}/assets`,
  history: (themeId: string) => `/api/v1/themes/${themeId}/history`,
  compare: '/api/v1/themes/compare',
  export: (themeId: string) => `/api/v1/themes/${themeId}/export`,
  import: '/api/v1/themes/import',
} as const;

export const CAMPAIGNS_API = {
  campaigns: '/api/v1/campaigns',
  campaign: (id: string) => `/api/v1/campaigns/${id}`,
  publish: (id: string) => `/api/v1/campaigns/${id}/publish`,
  enable: (id: string) => `/api/v1/campaigns/${id}/enable`,
  disable: (id: string) => `/api/v1/campaigns/${id}/disable`,
  archive: (id: string) => `/api/v1/campaigns/${id}/archive`,
  history: (id: string) => `/api/v1/campaigns/${id}/history`,
} as const;

export const DASHBOARD_API = {
  overview: '/api/v1/dashboard',
} as const;

export const OPERATIONS_API = {
  dashboard: '/api/v1/operations/dashboard',
  jobs: '/api/v1/operations/jobs',
  job: (id: string) => `/api/v1/operations/jobs/${id}`,
  jobHistory: (id: string) => `/api/v1/operations/jobs/${id}/history`,
  retryJob: (id: string) => `/api/v1/operations/jobs/${id}/retry`,
  retryAllJobs: '/api/v1/operations/jobs/retry-all',
  cancelJob: (id: string) => `/api/v1/operations/jobs/${id}/cancel`,
  clearCompleted: '/api/v1/operations/jobs/clear-completed',
  recurringJobs: '/api/v1/operations/recurring-jobs',
  delivery: '/api/v1/operations/delivery',
  retryDelivery: (orderId: string) => `/api/v1/operations/delivery/${orderId}/retry`,
  suppliers: '/api/v1/operations/suppliers',
  apiLogs: '/api/v1/operations/api-logs',
  health: '/api/v1/operations/health',
  alerts: '/api/v1/operations/alerts',
  acknowledgeAlert: (id: string) => `/api/v1/operations/alerts/${id}/acknowledge`,
  export: '/api/v1/operations/export',
} as const;

export const ANALYTICS_API = {
  overview: '/api/v1/analytics/overview',
  revenue: '/api/v1/analytics/revenue',
  orders: '/api/v1/analytics/orders',
  products: '/api/v1/analytics/products',
  categories: '/api/v1/analytics/categories',
  customers: '/api/v1/analytics/customers',
  memberships: '/api/v1/analytics/memberships',
  promotions: '/api/v1/analytics/promotions',
  referrals: '/api/v1/analytics/referrals',
  search: '/api/v1/analytics/search',
  operations: '/api/v1/analytics/operations',
  export: '/api/v1/analytics/export',
} as const;

export const REPORTS_API = {
  types: '/api/v1/reports/types',
  library: '/api/v1/reports/library',
  definitions: '/api/v1/reports/definitions',
  definition: (id: string) => `/api/v1/reports/definitions/${id}`,
  favorites: '/api/v1/reports/favorites',
  favorite: (definitionId: string) => `/api/v1/reports/favorites/${definitionId}`,
  downloads: '/api/v1/reports/downloads',
  generate: '/api/v1/reports/generate',
  schedules: '/api/v1/reports/schedules',
  schedule: (id: string) => `/api/v1/reports/schedules/${id}`,
  runSchedule: (id: string) => `/api/v1/reports/schedules/${id}/run`,
  scheduleExecutions: (id: string) => `/api/v1/reports/schedules/${id}/executions`,
} as const;

export const ORDERS_API = {
  orders: '/api/v1/orders',
  statistics: '/api/v1/orders/statistics',
  bulk: '/api/v1/orders/bulk',
  order: (orderId: string) => `/api/v1/orders/${orderId}/manage`,
  status: (orderId: string) => `/api/v1/orders/${orderId}/status`,
  refund: (orderId: string) => `/api/v1/orders/${orderId}/refund`,
  resendCodes: (orderId: string) => `/api/v1/orders/${orderId}/resend-codes`,
  retryFulfillment: (orderId: string) => `/api/v1/orders/${orderId}/fulfillment/retry`,
  hold: (orderId: string) => `/api/v1/orders/${orderId}/hold`,
  releaseHold: (orderId: string) => `/api/v1/orders/${orderId}/hold/release`,
  resolveWalletPayment: (orderId: string) => `/api/v1/orders/${orderId}/wallet-payment/resolve`,
  settleRefund: (orderId: string) => `/api/v1/orders/${orderId}/refund/settle`,
  manualCode: (orderId: string) => `/api/v1/orders/${orderId}/manual-code`,
  markDelivered: (orderId: string) => `/api/v1/orders/${orderId}/mark-delivered`,
  contactCustomer: (orderId: string) => `/api/v1/orders/${orderId}/contact`,
  notes: (orderId: string) => `/api/v1/orders/${orderId}/notes`,
  note: (orderId: string, noteId: string) => `/api/v1/orders/${orderId}/notes/${noteId}`,
  revealLicenseKey: (orderId: string, licenseKeyId: string) =>
    `/api/v1/orders/${orderId}/license-keys/${licenseKeyId}/reveal`,
} as const;

export const SUPPORT_CONTACT_API = {
  click: '/api/v1/support-contact/click',
} as const;

export const ACTIVITY_LOG_API = {
  log: '/api/v1/operations/activity-log',
  export: '/api/v1/operations/activity-log/export',
} as const;

export const ADMIN_REVIEWS_API = {
  reviews: '/api/v1/admin/reviews',
  hide: (id: string) => `/api/v1/admin/reviews/${id}/hide`,
  unhide: (id: string) => `/api/v1/admin/reviews/${id}/unhide`,
} as const;

export const ADMIN_REFERRALS_API = {
  referrals: '/api/v1/admin/referrals',
  referral: (id: string) => `/api/v1/admin/referrals/${id}`,
  reverse: (id: string) => `/api/v1/admin/referrals/${id}/reverse`,
  approve: (id: string) => `/api/v1/admin/referrals/${id}/approve`,
} as const;

export const ADMIN_STARS_API = {
  missions: '/api/v1/admin/stars/missions',
  mission: (id: string) => `/api/v1/admin/stars/missions/${id}`,
  rewards: '/api/v1/admin/stars/rewards',
  reward: (id: string) => `/api/v1/admin/stars/rewards/${id}`,
  redemptions: '/api/v1/admin/stars/redemptions',
  cosmetics: '/api/v1/admin/stars/cosmetics',
  cosmetic: (id: string) => `/api/v1/admin/stars/cosmetics/${id}`,
  rules: '/api/v1/admin/stars/rules',
  rule: (id: string) => `/api/v1/admin/stars/rules/${id}`,
  ruleActive: (id: string) => `/api/v1/admin/stars/rules/${id}/active`,
  account: (userId: string) => `/api/v1/admin/stars/accounts/${encodeURIComponent(userId)}`,
  adjust: (userId: string) => `/api/v1/admin/stars/accounts/${encodeURIComponent(userId)}/adjust`,
} as const;

export const LOYALTY_REPORTS_API = (kind: string) => `/api/v1/admin/loyalty-reports/${kind}`;

export const ADMIN_LOYALTY_API = {
  ranks: '/api/v1/admin/loyalty/ranks',
  rank: (id: string) => `/api/v1/admin/loyalty/ranks/${id}`,
  recalculate: '/api/v1/admin/loyalty/recalculate',
  customer: (userId: string) => `/api/v1/admin/loyalty/customers/${encodeURIComponent(userId)}`,
  setRank: (userId: string) => `/api/v1/admin/loyalty/customers/${encodeURIComponent(userId)}/rank`,
} as const;

export const BUSINESS_API = {
  mine: '/api/v1/account/business',
  respond: (id: string) => `/api/v1/account/business/quotes/${id}/respond`,
  accounts: '/api/v1/admin/business/accounts',
  decision: (id: string) => `/api/v1/admin/business/accounts/${id}/decision`,
  account: (id: string) => `/api/v1/admin/business/accounts/${id}`,
  prices: '/api/v1/admin/business/prices',
  price: (id: string) => `/api/v1/admin/business/prices/${id}`,
  quotes: '/api/v1/admin/business/quotes',
  sendQuote: (id: string) => `/api/v1/admin/business/quotes/${id}/send`,
  quoteOrder: (id: string) => `/api/v1/admin/business/quotes/${id}/order`,
  confirmPayment: (orderId: string) => `/api/v1/admin/business/orders/${orderId}/confirm-payment`,
} as const;

export const PROMOTIONS_API = {
  promotions: '/api/v1/promotions',
  promotion: (promotionId: string) => `/api/v1/promotions/${promotionId}`,
  statistics: (promotionId: string) => `/api/v1/promotions/${promotionId}/statistics`,
  duplicate: (promotionId: string) => `/api/v1/promotions/${promotionId}/duplicate`,
  publish: (promotionId: string) => `/api/v1/promotions/${promotionId}/publish`,
  activate: (promotionId: string) => `/api/v1/promotions/${promotionId}/activate`,
  deactivate: (promotionId: string) => `/api/v1/promotions/${promotionId}/deactivate`,
  archive: (promotionId: string) => `/api/v1/promotions/${promotionId}/archive`,
  targets: (promotionId: string) => `/api/v1/promotions/${promotionId}/targets`,
  productDisplay: (promotionId: string) => `/api/v1/promotions/${promotionId}/product-display`,
  productCoupons: '/api/v1/promotions/product-coupons',
  generateCoupons: (promotionId: string) => `/api/v1/promotions/${promotionId}/coupons/generate`,
  coupons: (promotionId: string) => `/api/v1/promotions/${promotionId}/coupons`,
  redemptions: (promotionId: string) => `/api/v1/promotions/${promotionId}/redemptions`,
} as const;

export const ROLES_API = {
  roles: '/api/v1/roles',
  role: (roleId: string) => `/api/v1/roles/${roleId}`,
  permissionMatrix: '/api/v1/roles/permissions/matrix',
  permissions: (roleId: string) => `/api/v1/roles/${roleId}/permissions`,
  duplicate: (roleId: string) => `/api/v1/roles/${roleId}/duplicate`,
  roleUsers: (roleId: string) => `/api/v1/roles/${roleId}/users`,
  roleUser: (roleId: string, userId: string) => `/api/v1/roles/${roleId}/users/${userId}`,
  userSearch: '/api/v1/roles/users/search',
} as const;

export const MEMBERSHIPS_API = {
  codes: '/api/v1/memberships/codes',
  code: (id: string) => `/api/v1/memberships/codes/${id}/active`,
  plans: '/api/v1/memberships/plans',
  plan: (planId: string) => `/api/v1/memberships/plans/${planId}`,
  statistics: '/api/v1/memberships/statistics',
  compare: '/api/v1/memberships/plans/compare',
  duplicate: (planId: string) => `/api/v1/memberships/plans/${planId}/duplicate`,
  archive: (planId: string) => `/api/v1/memberships/plans/${planId}/archive`,
  activate: (planId: string) => `/api/v1/memberships/plans/${planId}/activate`,
  assign: '/api/v1/memberships/assign',
  assignBulk: '/api/v1/memberships/assign/bulk',
  renewSubscription: (subscriptionId: string) =>
    `/api/v1/memberships/subscriptions/${subscriptionId}/renew`,
  upgradeSubscription: (subscriptionId: string) =>
    `/api/v1/memberships/subscriptions/${subscriptionId}/upgrade`,
  downgradeSubscription: (subscriptionId: string) =>
    `/api/v1/memberships/subscriptions/${subscriptionId}/downgrade`,
  cancelSubscription: (subscriptionId: string) =>
    `/api/v1/memberships/subscriptions/${subscriptionId}/cancel`,
  members: '/api/v1/memberships/members',
} as const;

export const SETTINGS_API = {
  settings: '/api/v1/settings',
  audit: '/api/v1/settings/audit',
  category: (key: string) => `/api/v1/settings/${key}`,
  restore: (key: string) => `/api/v1/settings/${key}/restore-defaults`,
  testEmail: '/api/v1/settings/email/test',
  publicSettings: '/api/v1/platform-settings',
} as const;

export const LEGAL_API = {
  documents: '/api/v1/legal/documents',
  document: (slug: string) => `/api/v1/legal/documents/${slug}`,
  update: (slug: string) => `/api/v1/legal/documents/${slug}`,
  publish: (slug: string) => `/api/v1/legal/documents/${slug}/publish`,
  history: (slug: string) => `/api/v1/legal/documents/${slug}/history`,
  archive: (slug: string) => `/api/v1/legal/documents/${slug}/archive`,
  duplicate: (slug: string) => `/api/v1/legal/documents/${slug}/duplicate`,
  delete: (slug: string) => `/api/v1/legal/documents/${slug}`,
  publicDocuments: '/api/v1/legal/public/documents',
  publicDocument: (slug: string) => `/api/v1/legal/public/documents/${slug}`,
  acceptanceStatus: '/api/v1/legal/acceptance/status',
  acceptance: '/api/v1/legal/acceptance',
} as const;

export const SUPPLIERS_API = {
  suppliers: '/api/v1/suppliers',
  supplier: (id: string) => `/api/v1/suppliers/${id}`,
  providerTypes: '/api/v1/suppliers/provider-types',
  priceSearch: '/api/v1/suppliers/price-search',
  priceSheetTemplate: '/api/v1/suppliers/price-search/sheet/template',
  priceSheetRead: '/api/v1/suppliers/price-search/sheet/read',
  priceSheetMatch: '/api/v1/suppliers/price-search/sheet/match',
  priceSheetExport: '/api/v1/suppliers/price-search/sheet/export',
  useLiveCost: (id: string) => `/api/v1/suppliers/${id}/use-live-cost`,
  acceptPendingCost: (supplierId: string, mappingId: string) =>
    `/api/v1/suppliers/${supplierId}/mappings/${mappingId}/pending-cost/accept`,
  credentials: (id: string) => `/api/v1/suppliers/${id}/credentials`,
  settings: (id: string) => `/api/v1/suppliers/${id}/settings`,
  priority: (id: string) => `/api/v1/suppliers/${id}/priority`,
  enable: (id: string) => `/api/v1/suppliers/${id}/enable`,
  disable: (id: string) => `/api/v1/suppliers/${id}/disable`,
  testConnection: (id: string) => `/api/v1/suppliers/${id}/test-connection`,
  catalog: (id: string) => `/api/v1/suppliers/${id}/catalog`,
  availabilitySummary: (id: string) => `/api/v1/suppliers/${id}/availability-summary`,
  availabilitySync: (id: string) => `/api/v1/suppliers/${id}/availability/sync`,
  mappings: (supplierId: string) => `/api/v1/suppliers/${supplierId}/mappings`,
  mapping: (supplierId: string, mappingId: string) =>
    `/api/v1/suppliers/${supplierId}/mappings/${mappingId}`,
  mappingPriority: (supplierId: string, mappingId: string) =>
    `/api/v1/suppliers/${supplierId}/mappings/${mappingId}/priority`,
  fulfillmentChain: '/api/v1/suppliers/fulfillment-chain',
  mappingCandidates: (supplierId: string) => `/api/v1/suppliers/${supplierId}/mapping-candidates`,
  mappingCandidatesSummary: (supplierId: string) =>
    `/api/v1/suppliers/${supplierId}/mapping-candidates/summary`,
  suggestMappings: (supplierId: string) => `/api/v1/suppliers/${supplierId}/mappings/suggest`,
  bulkMappings: (supplierId: string) => `/api/v1/suppliers/${supplierId}/mappings/bulk`,
  productMappingStatus: '/api/v1/suppliers/product-mapping-status',
  productMappings: '/api/v1/suppliers/product-mappings',
} as const;

export const PAYMENT_GATEWAYS_API = {
  gateways: '/api/v1/admin/payment-gateways',
  gateway: (gatewayKey: string) => `/api/v1/admin/payment-gateways/${gatewayKey}`,
  credentials: (gatewayKey: string) => `/api/v1/admin/payment-gateways/${gatewayKey}/credentials`,
  enable: (gatewayKey: string) => `/api/v1/admin/payment-gateways/${gatewayKey}/enable`,
  disable: (gatewayKey: string) => `/api/v1/admin/payment-gateways/${gatewayKey}/disable`,
  testConnection: (gatewayKey: string) => `/api/v1/admin/payment-gateways/${gatewayKey}/test-connection`,
} as const;

export const COMMUNICATION_API = {
  dashboardStats: '/api/v1/communication/dashboard/stats',
  templates: '/api/v1/communication/templates',
  template: (id: string) => `/api/v1/communication/templates/${id}`,
  publishTemplate: (id: string) => `/api/v1/communication/templates/${id}/publish`,
  previewTemplate: (id: string) => `/api/v1/communication/templates/${id}/preview`,
  messages: '/api/v1/communication/messages',
  message: (id: string) => `/api/v1/communication/messages/${id}`,
  failedDeliveries: '/api/v1/communication/failed-deliveries',
  retryDelivery: (id: string) => `/api/v1/communication/failed-deliveries/${id}/retry`,
  providers: '/api/v1/communication/providers',
  provider: (id: string) => `/api/v1/communication/providers/${id}`,
  auditLog: '/api/v1/communication/audit-log',
  preferences: '/api/v1/communication/preferences',
} as const;

export const SUPPORT_API = {
  // Customer-facing (RequireCustomerContext)
  tickets: '/api/v1/support/tickets',
  ticket: (id: string) => `/api/v1/support/tickets/${id}`,
  ticketMessages: (id: string) => `/api/v1/support/tickets/${id}/messages`,
  ticketClose: (id: string) => `/api/v1/support/tickets/${id}/close`,
  ticketReopen: (id: string) => `/api/v1/support/tickets/${id}/reopen`,
  ticketRate: (id: string) => `/api/v1/support/tickets/${id}/rate`,
  ticketAttachments: (id: string) => `/api/v1/support/tickets/${id}/attachments`,

  // Agent/admin-facing (permission-gated)
  adminTickets: '/api/v1/support/admin/tickets',
  adminTicket: (id: string) => `/api/v1/support/admin/tickets/${id}`,
  adminTicketMessages: (id: string) => `/api/v1/support/admin/tickets/${id}/messages`,
  adminTicketAssign: (id: string) => `/api/v1/support/admin/tickets/${id}/assign`,
  adminTicketStatus: (id: string) => `/api/v1/support/admin/tickets/${id}/status`,
  adminTicketPriority: (id: string) => `/api/v1/support/admin/tickets/${id}/priority`,
  adminTicketClose: (id: string) => `/api/v1/support/admin/tickets/${id}/close`,
  adminTicketReopen: (id: string) => `/api/v1/support/admin/tickets/${id}/reopen`,
  adminTicketMerge: (id: string) => `/api/v1/support/admin/tickets/${id}/merge`,
  adminTicketAttachments: (id: string) => `/api/v1/support/admin/tickets/${id}/attachments`,
  adminTicketTag: (id: string, tagId: string) =>
    `/api/v1/support/admin/tickets/${id}/tags/${tagId}`,

  // Lookups (any authenticated user)
  categories: '/api/v1/support/categories',
  priorities: '/api/v1/support/priorities',
  tags: '/api/v1/support/tags',

  // Lookup admin CRUD (Support.ManageCategories)
  adminCategories: '/api/v1/support/admin/categories',
  adminCategory: (id: string) => `/api/v1/support/admin/categories/${id}`,
  adminPriorities: '/api/v1/support/admin/priorities',
  adminPriority: (id: string) => `/api/v1/support/admin/priorities/${id}`,
  adminTags: '/api/v1/support/admin/tags',
  adminTag: (id: string) => `/api/v1/support/admin/tags/${id}`,

  // Knowledge base — public (storefront) + admin authoring
  kbCategories: '/api/v1/knowledge-base/categories',
  kbArticles: '/api/v1/knowledge-base/articles',
  kbArticle: (id: string) => `/api/v1/knowledge-base/articles/${id}`,
  adminKbArticles: '/api/v1/support/admin/knowledge-base/articles',
  adminKbArticle: (id: string) => `/api/v1/support/admin/knowledge-base/articles/${id}`,
  adminKbArticlePublish: (id: string) =>
    `/api/v1/support/admin/knowledge-base/articles/${id}/publish`,
  adminKbArticleUnpublish: (id: string) =>
    `/api/v1/support/admin/knowledge-base/articles/${id}/unpublish`,
  adminKbCategories: '/api/v1/support/admin/knowledge-base/categories',
  adminKbCategory: (id: string) => `/api/v1/support/admin/knowledge-base/categories/${id}`,

  // Saved replies — agent search/render + admin authoring
  savedReplies: '/api/v1/support/saved-replies',
  savedReplyFolders: '/api/v1/support/saved-replies/folders',
  savedReplyRender: (id: string, ticketId: string) =>
    `/api/v1/support/saved-replies/${id}/render?ticketId=${ticketId}`,
  adminSavedReplies: '/api/v1/support/admin/saved-replies',
  adminSavedReply: (id: string) => `/api/v1/support/admin/saved-replies/${id}`,
  adminSavedReplyFolders: '/api/v1/support/admin/saved-replies/folders',
  adminSavedReplyFolder: (id: string) => `/api/v1/support/admin/saved-replies/folders/${id}`,

  // Analytics
  analytics: '/api/v1/support/admin/analytics',

  // SignalR hub (not an HTTP endpoint — base path for the hub connection)
  hub: '/hubs/support',
} as const;

export const WHATSAPP_API = {
  config: '/api/v1/whatsapp/config',
} as const;

export const SECURITY_API = {
  dashboard: '/api/v1/security/dashboard',
  events: '/api/v1/security/events',
  eventStatus: (id: string) => `/api/v1/security/events/${id}/status`,
  loginHistory: '/api/v1/security/login-history',
  users: '/api/v1/security/users',
  blockUser: (userId: string) => `/api/v1/security/users/${userId}/block`,
  suspendUser: (userId: string) => `/api/v1/security/users/${userId}/suspend`,
  banUser: (userId: string) => `/api/v1/security/users/${userId}/ban`,
  unblockUser: (userId: string) => `/api/v1/security/users/${userId}/unblock`,
  userSessions: (userId: string) => `/api/v1/security/users/${userId}/sessions`,
  revokeAllUserSessions: (userId: string) => `/api/v1/security/users/${userId}/sessions/revoke-all`,
  revokeUserSession: (userId: string, sessionId: string) =>
    `/api/v1/security/users/${userId}/sessions/${sessionId}`,
  emails: '/api/v1/security/emails',
  email: (id: string) => `/api/v1/security/emails/${id}`,
  phones: '/api/v1/security/phones',
  phone: (id: string) => `/api/v1/security/phones/${id}`,
  ips: '/api/v1/security/ips',
  ip: (id: string) => `/api/v1/security/ips/${id}`,
  countries: '/api/v1/security/countries',
  country: (countryCode: string) => `/api/v1/security/countries/${countryCode}`,
  devices: '/api/v1/security/devices',
  trustDevice: (id: string) => `/api/v1/security/devices/${id}/trust`,
  untrustDevice: (id: string) => `/api/v1/security/devices/${id}/untrust`,
  blockDevice: (id: string) => `/api/v1/security/devices/${id}/block`,
  unblockDevice: (id: string) => `/api/v1/security/devices/${id}/unblock`,
} as const;

export const FLOATING_ADS_API = {
  /** Storefront: the ads the current visitor should see. */
  active: '/api/v1/floating-ads',
  admin: '/api/v1/admin/floating-ads',
  adminItem: (id: string) => `/api/v1/admin/floating-ads/${id}`,
  activate: (id: string) => `/api/v1/admin/floating-ads/${id}/activate`,
  deactivate: (id: string) => `/api/v1/admin/floating-ads/${id}/deactivate`,
} as const;
