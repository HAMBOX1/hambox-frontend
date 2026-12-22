import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClientService } from '../../../core/api/api-client.service';
import { CATALOG_BULK_EDIT_API } from '../../../core/api/api-endpoints';
import { API_BASE_URL } from '../../../core/tokens/api-base-url.token';
import { BulkEditPlan, BulkEditRequest, BulkEditRun, BulkEditScope, BulkEditSelection } from './bulk-edit.model';

/** What was ticked before the bulk edit page was opened. */
export interface BulkEditTarget {
  readonly selection: BulkEditSelection;
  readonly count: number;
  readonly scope: BulkEditScope;
  readonly returnUrl: string;
}

@Injectable({ providedIn: 'root' })
export class BulkEditService {
  private readonly api = inject(ApiClientService);
  private readonly http = inject(HttpClient);
  private readonly base = inject(API_BASE_URL).replace(/\/$/, '');

  /** Too long for an address, so it is handed over here. */
  target: BulkEditTarget | null = null;

  preview(request: BulkEditRequest): Observable<BulkEditPlan> {
    return this.api.post(CATALOG_BULK_EDIT_API.preview, request);
  }

  previewFile(request: BulkEditRequest): Observable<Blob> {
    return this.http.post(this.base + CATALOG_BULK_EDIT_API.previewFile, request, { responseType: 'blob' });
  }

  start(request: BulkEditRequest, fingerprint: string): Observable<string> {
    return this.api.post(CATALOG_BULK_EDIT_API.start, { request, fingerprint });
  }

  run(runId: string): Observable<BulkEditRun> {
    return this.api.get(CATALOG_BULK_EDIT_API.run(runId));
  }

  report(runId: string): Observable<Blob> {
    return this.http.get(this.base + CATALOG_BULK_EDIT_API.report(runId), { responseType: 'blob' });
  }
}
