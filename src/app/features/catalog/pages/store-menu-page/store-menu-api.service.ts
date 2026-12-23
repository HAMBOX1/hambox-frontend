import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClientService } from '../../../../core/api/api-client.service';
import { MenuEditor, MenuItem } from './store-menu-draft';

const URL = '/api/v1/store-menu';

@Injectable({ providedIn: 'root' })
export class StoreMenuApiService {
  private readonly api = inject(ApiClientService);

  get(): Observable<MenuEditor> {
    return this.api.get<MenuEditor>(URL);
  }

  /** The approved menu matched to this store's categories. Nothing is saved. */
  approved(): Observable<MenuEditor> {
    return this.api.get<MenuEditor>(`${URL}/approved`);
  }

  /** What customers would see of an unsaved menu. */
  preview(items: readonly MenuItem[]): Observable<MenuEditor> {
    return this.api.post<MenuEditor>(`${URL}/preview`, { items });
  }

  save(version: string, items: readonly MenuItem[]): Observable<MenuEditor> {
    return this.api.put<MenuEditor>(URL, { version, items });
  }
}
