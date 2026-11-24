import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable, of } from 'rxjs';

import { ACCOUNT_API, AUTH_API, COMMUNICATION_API } from '../../../core/api/api-endpoints';
import { ApiClientService } from '../../../core/api/api-client.service';
import { API_BASE_URL } from '../../../core/tokens/api-base-url.token';
import { PagedResult } from '../../catalog/models/category.model';
import {
  AccountDashboardApiDto,
  ChangePasswordRequest,
  CreateReviewRequest,
  CustomerLibraryItemApiDto,
  CustomerLibraryQuery,
  LibraryItemInstructionsApiDto,
  RevealCustomerLibraryKeyApiDto,
  RevealOtpChallengeApiDto,
  OrderDetailApiDto,
  OrderSummaryApiDto,
  ProductReviewApiDto,
  ReviewVoteSummaryApiDto,
  CommunicationPreferencesApiDto,
  NotificationQuery,
  PointsHistoryQuery,
  LoyaltyStatusApiDto,
  PointsSummaryApiDto,
  PointsTransactionApiDto,
  ReferralDashboardApiDto,
  ReferralHistoryApiDto,
  ReferralHistoryQuery,
  UpdateProfileRequest,
  UpdateReviewRequest,
  UserNotificationApiDto,
  UserProfileApiDto,
  WalletApiDto,
  WishlistItemApiDto,
} from '../models/account-api.model';

// Mock until the rewards system ships its backend (ACCOUNT_API.wallet). Swap the
// `of(MOCK_WALLET)` body below for `this.api.get<WalletApiDto>(ACCOUNT_API.wallet)`.
const MOCK_WALLET: WalletApiDto = {
  points: 12450,
  estimatedValueUsd: 12.5,
  lifetimeEarned: 15200,
  lifetimeSpent: 2750,
  tier: 'Gold',
};

@Injectable({
  providedIn: 'root',
})
export class AccountApiService {
  private readonly api = inject(ApiClientService);
  private readonly http = inject(HttpClient);
  private readonly apiBaseUrl = inject(API_BASE_URL);

  getProfile(): Observable<UserProfileApiDto> {
    return this.api.get<UserProfileApiDto>(AUTH_API.me);
  }

  updateProfile(request: UpdateProfileRequest): Observable<UserProfileApiDto> {
    return this.api.patch<UserProfileApiDto>(AUTH_API.me, request);
  }

  changePassword(request: ChangePasswordRequest): Observable<void> {
    return this.api.post<void>(AUTH_API.changePassword, request);
  }

  getDashboard(): Observable<AccountDashboardApiDto> {
    return this.api.get<AccountDashboardApiDto>(ACCOUNT_API.dashboard);
  }

  getWishlist(): Observable<readonly WishlistItemApiDto[]> {
    return this.api.get<readonly WishlistItemApiDto[]>(ACCOUNT_API.wishlist);
  }

  addWishlistItem(productId: string): Observable<WishlistItemApiDto> {
    return this.api.post<WishlistItemApiDto>(ACCOUNT_API.wishlist, { productId });
  }

  removeWishlistItem(productId: string): Observable<void> {
    return this.api.delete<void>(ACCOUNT_API.wishlistItem(productId));
  }

  moveWishlistToCart(productId: string): Observable<unknown> {
    return this.api.post(ACCOUNT_API.moveWishlistToCart(productId), {});
  }

  getOrders(pageNumber = 1, pageSize = 10): Observable<PagedResult<OrderSummaryApiDto>> {
    return this.api.get<PagedResult<OrderSummaryApiDto>>(ACCOUNT_API.orders, {
      params: { pageNumber, pageSize },
    });
  }

  getOrder(orderId: string): Observable<OrderDetailApiDto> {
    return this.api.get<OrderDetailApiDto>(ACCOUNT_API.order(orderId));
  }

  getProductReviews(productId: string): Observable<readonly ProductReviewApiDto[]> {
    return this.api.get<readonly ProductReviewApiDto[]>(ACCOUNT_API.productReviews(productId));
  }

  getMyReviews(): Observable<readonly ProductReviewApiDto[]> {
    return this.api.get<readonly ProductReviewApiDto[]>(ACCOUNT_API.myReviews);
  }

  createReview(request: CreateReviewRequest): Observable<ProductReviewApiDto> {
    return this.api.post<ProductReviewApiDto>(ACCOUNT_API.reviews, request);
  }

  updateReview(reviewId: string, request: UpdateReviewRequest): Observable<ProductReviewApiDto> {
    return this.api.put<ProductReviewApiDto>(ACCOUNT_API.review(reviewId), request);
  }

  voteOnReview(reviewId: string, vote: 'helpful' | 'not_helpful'): Observable<ReviewVoteSummaryApiDto> {
    return this.api.put<ReviewVoteSummaryApiDto>(ACCOUNT_API.reviewVote(reviewId), { vote });
  }

  removeReviewVote(reviewId: string): Observable<ReviewVoteSummaryApiDto> {
    return this.api.delete<ReviewVoteSummaryApiDto>(ACCOUNT_API.reviewVote(reviewId));
  }

  deleteReview(reviewId: string): Observable<void> {
    return this.api.delete<void>(ACCOUNT_API.review(reviewId));
  }

  getNotifications(pageNumber = 1, pageSize = 20, query: NotificationQuery = {}): Observable<PagedResult<UserNotificationApiDto>> {
    const params: Record<string, string | number | boolean> = { pageNumber, pageSize };

    if (query.includeArchived !== undefined) {
      params['includeArchived'] = query.includeArchived;
    }
    if (query.isRead !== undefined) {
      params['isRead'] = query.isRead;
    }
    if (query.category) {
      params['category'] = query.category;
    }
    if (query.search) {
      params['search'] = query.search;
    }

    return this.api.get<PagedResult<UserNotificationApiDto>>(ACCOUNT_API.notifications, { params });
  }

  getUnreadNotificationCount(): Observable<number> {
    return this.api.get<number>(ACCOUNT_API.unreadCount);
  }

  markNotificationRead(id: string): Observable<void> {
    return this.api.patch<void>(ACCOUNT_API.markNotificationRead(id), {});
  }

  markAllNotificationsRead(): Observable<void> {
    return this.api.post<void>(ACCOUNT_API.markAllNotificationsRead, {});
  }

  archiveNotification(id: string): Observable<void> {
    return this.api.post<void>(ACCOUNT_API.archiveNotification(id), {});
  }

  deleteNotification(id: string): Observable<void> {
    return this.api.delete<void>(ACCOUNT_API.deleteNotification(id));
  }

  getNotificationPreferences(): Observable<CommunicationPreferencesApiDto> {
    return this.api.get<CommunicationPreferencesApiDto>(COMMUNICATION_API.preferences);
  }

  updateNotificationPreferences(preferences: CommunicationPreferencesApiDto): Observable<void> {
    return this.api.put<void>(COMMUNICATION_API.preferences, preferences);
  }

  getReferralDashboard(): Observable<ReferralDashboardApiDto> {
    return this.api.get<ReferralDashboardApiDto>(ACCOUNT_API.referral);
  }

  getReferralHistory(query: ReferralHistoryQuery = {}): Observable<PagedResult<ReferralHistoryApiDto>> {
    const params: Record<string, string | number> = {
      pageNumber: query.pageNumber ?? 1,
      pageSize: query.pageSize ?? 10,
    };

    if (query.search?.trim()) {
      params['search'] = query.search.trim();
    }

    if (query.status) {
      params['status'] = query.status;
    }

    return this.api.get(ACCOUNT_API.referralHistory, { params });
  }

  getPointsSummary(): Observable<PointsSummaryApiDto> {
    return this.api.get<PointsSummaryApiDto>(ACCOUNT_API.points);
  }

  /** Links old-archive records that match the customer's verified e-mail (a no-op when there are none). */
  claimArchive(): Observable<{ linked: number; starsCredited: number }> {
    return this.api.post<{ linked: number; starsCredited: number }>(ACCOUNT_API.archiveClaim, {});
  }

  getLoyalty(): Observable<LoyaltyStatusApiDto> {
    return this.api.get<LoyaltyStatusApiDto>(ACCOUNT_API.loyalty);
  }

  getPointsHistory(query: PointsHistoryQuery = {}): Observable<PagedResult<PointsTransactionApiDto>> {
    const params: Record<string, string | number> = {
      pageNumber: query.pageNumber ?? 1,
      pageSize: query.pageSize ?? 10,
    };

    if (query.type) {
      params['type'] = query.type;
    }

    return this.api.get(ACCOUNT_API.pointsHistory, { params });
  }

  getLibrary(query: CustomerLibraryQuery = {}): Observable<PagedResult<CustomerLibraryItemApiDto>> {
    const params: Record<string, string | number> = {
      pageNumber: query.pageNumber ?? 1,
      pageSize: query.pageSize ?? 20,
    };

    if (query.searchTerm?.trim()) {
      params['searchTerm'] = query.searchTerm.trim();
    }

    if (query.deliveryStatus) {
      params['deliveryStatus'] = query.deliveryStatus;
    }

    if (query.sort) {
      params['sort'] = query.sort;
    }

    if (query.group) {
      params['group'] = query.group;
    }

    return this.api.get(ACCOUNT_API.library, { params });
  }

  revealLibraryKey(libraryItemId: string): Observable<RevealCustomerLibraryKeyApiDto> {
    return this.api.get<RevealCustomerLibraryKeyApiDto>(ACCOUNT_API.revealLibraryKey(libraryItemId));
  }

  /** Reveals a key with the e-mailed code; the code travels in the body, never the URL. */
  revealLibraryKeyWithOtp(libraryItemId: string, otpCode: string): Observable<RevealCustomerLibraryKeyApiDto> {
    return this.api.post<RevealCustomerLibraryKeyApiDto>(ACCOUNT_API.revealLibraryKey(libraryItemId), { otpCode });
  }

  /** The picture of a picture-type code, only available right after revealing it. */
  getLibraryImage(libraryItemId: string): Observable<Blob> {
    return this.http.get(`${this.apiBaseUrl.replace(/\/$/, '')}${ACCOUNT_API.libraryImage(libraryItemId)}`, {
      responseType: 'blob',
    });
  }

  requestRevealOtp(libraryItemId: string): Observable<RevealOtpChallengeApiDto> {
    return this.api.post<RevealOtpChallengeApiDto>(ACCOUNT_API.requestRevealOtp(libraryItemId), {});
  }

  getLibraryItemInstructions(orderItemId: string): Observable<LibraryItemInstructionsApiDto> {
    return this.api.get<LibraryItemInstructionsApiDto>(ACCOUNT_API.libraryItemInstructions(orderItemId));
  }

  getWallet(): Observable<WalletApiDto> {
    return of(MOCK_WALLET);
  }
}
