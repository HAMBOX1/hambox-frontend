import { inject, Injectable, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { ApiClientService } from '../../../core/api/api-client.service';
import { StoreMenu } from './store-menu.model';

const KEEP_FOR_MS = 60_000;

/** The store's menu, asked for once for every page and again when it is opened after a while. */
@Injectable({ providedIn: 'root' })
export class StoreMenuService {
  private readonly api = inject(ApiClientService);
  private readonly menuState = signal<StoreMenu | null>(null);
  private askedAt = 0;

  readonly menu = this.menuState.asReadonly();

  /** Without an answer the header simply stays without a menu. */
  async refresh(): Promise<void> {
    if (Date.now() - this.askedAt < KEEP_FOR_MS) {
      return;
    }

    this.askedAt = Date.now();
    try {
      this.menuState.set(await firstValueFrom(this.api.get<StoreMenu>('/api/v1/storefront/menu')));
    } catch {
      this.askedAt = 0;
    }
  }
}
