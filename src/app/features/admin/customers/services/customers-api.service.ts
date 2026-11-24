import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClientService } from '../../../../core/api/api-client.service';
import { API_BASE_URL } from '../../../../core/tokens/api-base-url.token';
import { PagedResult } from '../../../catalog/models/category.model';

export interface CustomerListItem {
  readonly id: string;
  readonly email: string;
  readonly firstName: string;
  readonly lastName: string;
  readonly phoneNumber: string | null;
  readonly status: string;
  readonly emailConfirmed: boolean;
  readonly preferredLanguage: string;
  readonly preferredCurrency: string;
  readonly registeredOnUtc: string;
  readonly orderCount: number;
  readonly paidOrderCount: number;
  readonly paidSpendUsd: number;
  readonly lastOrderOnUtc: string | null;
  readonly membershipPlan: string | null;
  readonly membershipStatus: string | null;
  readonly membershipExpiresOnUtc: string | null;
  readonly pointsBalance: number;
  readonly referralCode: string | null;
  readonly referralTier: string | null;
  readonly starsPending?: number;
  readonly rankKey?: string | null;
}

export interface CustomerOrderSummary {
  readonly id: string;
  readonly orderNumber: string;
  readonly status: string;
  readonly paymentStatus: string;
  readonly totalUsd: number;
  readonly paymentMethod: string;
  readonly createdOnUtc: string;
}

export interface CustomerStoreProfile {
  readonly rankKey: string | null;
  readonly starsAvailable: number;
  readonly starsPending: number;
  readonly starsLifetime: number;
  readonly recentOrders: readonly CustomerOrderSummary[];
  readonly recentLedger: readonly { type: string; points: number; status: string; description: string; occurredOnUtc: string }[];
  readonly rankHistory: readonly { from: string | null; to: string; reason: string; occurredOnUtc: string }[];
  readonly subscriptions: readonly { planName: string; status: string; startsOnUtc: string; expiresOnUtc: string }[];
  readonly referralsMade: number;
  readonly referralsRewarded: number;
  readonly legacyRecords: readonly { legacyId: string; name: string | null; promisedStars: number; status: string; linkedOnUtc: string | null; orderCount: number }[];
}

export interface Customer360 {
  readonly account: {
    readonly id: string;
    readonly email: string;
    readonly emailConfirmed: boolean;
    readonly firstName: string;
    readonly lastName: string;
    readonly phoneNumber: string | null;
    readonly status: string;
    readonly preferredLanguage: string;
    readonly preferredCurrency: string;
    readonly registeredOnUtc: string;
  };
  readonly store: CustomerStoreProfile;
}

export const CUSTOMER_EXPORT_COLUMNS: readonly { key: string; label: string }[] = [
  { key: 'customerId', label: 'Customer ID' },
  { key: 'email', label: 'Email' },
  { key: 'firstName', label: 'First name' },
  { key: 'lastName', label: 'Last name' },
  { key: 'phone', label: 'Phone' },
  { key: 'status', label: 'Status' },
  { key: 'registeredOnUtc', label: 'Registered (date and time)' },
  { key: 'orders', label: 'Orders' },
  { key: 'paidSpendUsd', label: 'Paid spend (USD)' },
  { key: 'lastOrderOnUtc', label: 'Last order' },
  { key: 'rank', label: 'Loyalty rank' },
  { key: 'membershipPlan', label: 'ELITE plan' },
  { key: 'membershipStatus', label: 'ELITE status' },
  { key: 'membershipExpiresOnUtc', label: 'ELITE expires' },
  { key: 'stars', label: 'Stars available' },
  { key: 'starsPending', label: 'Stars pending' },
  { key: 'referralCode', label: 'Referral code' },
];

export interface CustomerFilters {
  readonly searchTerm: string;
  readonly status: string;
  /** '' = everyone, 'yes' = active members only, 'no' = non-members only. */
  readonly member: '' | 'yes' | 'no';
  readonly registeredFrom: string;
  readonly registeredTo: string;
  readonly rank: string;
}

@Injectable({ providedIn: 'root' })
export class CustomersApiService {
  private readonly api = inject(ApiClientService);
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL);

  list(filters: CustomerFilters, pageNumber: number, pageSize: number): Observable<PagedResult<CustomerListItem>> {
    return this.api.get<PagedResult<CustomerListItem>>('/api/v1/admin/customers', {
      params: { ...this.toParams(filters), pageNumber, pageSize },
    });
  }

  get360(id: string): Observable<Customer360> {
    return this.api.get<Customer360>(`/api/v1/admin/customers/${id}`);
  }

  /** The same rows as CSV or Excel, limited to the chosen columns (account and activity data only). */
  export(filters: CustomerFilters, format: 'csv' | 'xlsx', columns: readonly string[]): Observable<Blob> {
    const params = new HttpParams({ fromObject: { ...this.toParams(filters), format, columns: columns.join(',') } });
    return this.http.get(`${this.baseUrl}/api/v1/admin/customers/export`, { params, responseType: 'blob' });
  }

  private toParams(filters: CustomerFilters): Record<string, string | boolean> {
    const params: Record<string, string | boolean> = {};
    if (filters.searchTerm.trim()) {
      params['searchTerm'] = filters.searchTerm.trim();
    }
    if (filters.status) {
      params['status'] = filters.status;
    }
    if (filters.rank) {
      params['rank'] = filters.rank;
    }
    if (filters.member) {
      params['member'] = filters.member === 'yes';
    }
    if (filters.registeredFrom) {
      params['registeredFrom'] = new Date(filters.registeredFrom).toISOString();
    }
    if (filters.registeredTo) {
      // Up to the end of the chosen day.
      params['registeredTo'] = new Date(`${filters.registeredTo}T23:59:59`).toISOString();
    }
    return params;
  }
}
