import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { CATALOG_IMPORT_EXPORT_API } from '../../../../core/api/api-endpoints';
import { ApiClientService } from '../../../../core/api/api-client.service';
import { API_BASE_URL } from '../../../../core/tokens/api-base-url.token';
import {
  CatalogDuplicateStrategy,
  CatalogExportRequest,
  CatalogImportCorrection,
  CatalogImportEntityType,
  CatalogImportMode,
  CatalogImportLookups,
  CatalogImportOutcome,
  CatalogImportRowOverride,
  CatalogImportRowsDto,
  CatalogImportValidationReport,
  CatalogPackageJobDto,
  CatalogPackageOptions,
  CatalogSkuStrategy,
  PagedResult,
} from '../models/import-export.model';

export interface CatalogPackageJobListParams {
  readonly direction?: string;
  readonly status?: string;
  readonly search?: string;
  readonly page: number;
  readonly pageSize: number;
  readonly sort?: string;
}

@Injectable({
  providedIn: 'root',
})
export class CatalogImportExportApiService {
  private readonly api = inject(ApiClientService);
  private readonly http = inject(HttpClient);
  private readonly apiBaseUrl = inject(API_BASE_URL);

  exportCatalog(request: CatalogExportRequest): Observable<string> {
    return this.api.post<string>(CATALOG_IMPORT_EXPORT_API.export, request);
  }

  downloadTemplate(entityType: CatalogImportEntityType): Observable<Blob> {
    return this.http.get(this.resolveUrl(CATALOG_IMPORT_EXPORT_API.importTemplate(entityType)), {
      responseType: 'blob',
    });
  }

  uploadImport(file: File, entityType: CatalogImportEntityType): Observable<CatalogPackageJobDto> {
    const formData = new FormData();
    formData.append('file', file, file.name);
    formData.append('entityType', entityType);

    return this.api.post<CatalogPackageJobDto>(CATALOG_IMPORT_EXPORT_API.importUpload, formData);
  }

  validateImport(
    uploadId: string,
    packagePassword?: string,
    skuStrategy?: CatalogSkuStrategy,
    corrections?: readonly CatalogImportCorrection[],
    rowOverrides?: readonly CatalogImportRowOverride[],
    mode: CatalogImportMode = 'Upsert',
    strategy: CatalogDuplicateStrategy = 'Update',
  ): Observable<CatalogImportValidationReport> {
    return this.api.post<CatalogImportValidationReport>(CATALOG_IMPORT_EXPORT_API.importValidate(uploadId), {
      packagePassword: packagePassword || null,
      skuStrategy: skuStrategy ?? 'UseImportedSku',
      corrections: corrections ?? [],
      rowOverrides: rowOverrides ?? [],
      mode,
      strategy,
    });
  }

  executeImport(
    uploadId: string,
    strategy: CatalogDuplicateStrategy,
    options: CatalogPackageOptions,
    packagePassword?: string,
    skuStrategy?: CatalogSkuStrategy,
    corrections?: readonly CatalogImportCorrection[],
    rowOverrides?: readonly CatalogImportRowOverride[],
    mode: CatalogImportMode = 'Upsert',
    allowPartial = false,
    expectedFingerprint?: string | null,
  ): Observable<string> {
    return this.api.post<string>(CATALOG_IMPORT_EXPORT_API.importExecute(uploadId), {
      strategy,
      options,
      packagePassword: packagePassword || null,
      skuStrategy: skuStrategy ?? 'UseImportedSku',
      corrections: corrections ?? [],
      rowOverrides: rowOverrides ?? [],
      mode,
      allowPartial,
      expectedFingerprint: expectedFingerprint ?? null,
    });
  }

  getImportLookups(): Observable<CatalogImportLookups> {
    return this.api.get<CatalogImportLookups>(CATALOG_IMPORT_EXPORT_API.importLookups);
  }

  getJob(jobId: string): Observable<CatalogPackageJobDto> {
    return this.api.get<CatalogPackageJobDto>(CATALOG_IMPORT_EXPORT_API.job(jobId));
  }

  listJobs(params: CatalogPackageJobListParams): Observable<PagedResult<CatalogPackageJobDto>> {
    const query: Record<string, string | number> = { page: params.page, pageSize: params.pageSize };
    if (params.direction) {
      query['direction'] = params.direction;
    }
    if (params.status) {
      query['status'] = params.status;
    }
    if (params.search) {
      query['search'] = params.search;
    }
    if (params.sort) {
      query['sort'] = params.sort;
    }

    return this.api.get<PagedResult<CatalogPackageJobDto>>(CATALOG_IMPORT_EXPORT_API.jobs, { params: query });
  }

  getImportRows(jobId: string, outcome: CatalogImportOutcome | null, page: number, pageSize: number): Observable<CatalogImportRowsDto> {
    return this.api.get<CatalogImportRowsDto>(CATALOG_IMPORT_EXPORT_API.jobRows(jobId), { params: { page, pageSize, ...(outcome ? { outcome } : {}) } });
  }

  downloadJobResult(jobId: string): Observable<Blob> {
    return this.http.get(this.resolveUrl(CATALOG_IMPORT_EXPORT_API.jobDownload(jobId)), { responseType: 'blob' });
  }

  private resolveUrl(path: string): string {
    const base = this.apiBaseUrl.replace(/\/$/, '');
    return `${base}${path}`;
  }
}
