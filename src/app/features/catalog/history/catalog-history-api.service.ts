import { HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClientService } from '../../../core/api/api-client.service';
import { CATALOG_HISTORY_API } from '../../../core/api/api-endpoints';
import { PagedResult } from '../import-export/models/import-export.model';
import {
  CatalogChangeDto,
  CatalogHistoryParams,
  CatalogOperationDto,
  CatalogRestoreBody,
  CatalogRestorePlanDto,
  CatalogRestoreRunDto,
} from './catalog-history.model';

@Injectable({ providedIn: 'root' })
export class CatalogHistoryApiService {
  private readonly api = inject(ApiClientService);

  list(query: CatalogHistoryParams): Observable<PagedResult<CatalogOperationDto>> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== '') {
        params = params.set(key, String(value));
      }
    }
    return this.api.get(CATALOG_HISTORY_API.list, { params });
  }

  get(operationId: string): Observable<CatalogOperationDto> {
    return this.api.get(CATALOG_HISTORY_API.operation(operationId));
  }

  changes(operationId: string, page: number, pageSize: number): Observable<PagedResult<CatalogChangeDto>> {
    return this.api.get(CATALOG_HISTORY_API.changes(operationId), { params: new HttpParams({ fromObject: { page, pageSize } }) });
  }

  preview(operationId: string, body: CatalogRestoreBody): Observable<CatalogRestorePlanDto> {
    return this.api.post(CATALOG_HISTORY_API.preview(operationId), body);
  }

  restore(operationId: string, body: CatalogRestoreBody): Observable<string> {
    return this.api.post(CATALOG_HISTORY_API.restore(operationId), body);
  }

  run(runId: string): Observable<CatalogRestoreRunDto> {
    return this.api.get(CATALOG_HISTORY_API.run(runId));
  }
}
