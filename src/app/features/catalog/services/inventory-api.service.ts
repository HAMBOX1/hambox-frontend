import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom, Observable, of } from 'rxjs';

import { CATALOG_API, INVENTORY_API } from '../../../core/api/api-endpoints';
import { ApiClientService } from '../../../core/api/api-client.service';
import { API_BASE_URL } from '../../../core/tokens/api-base-url.token';
import { VariantContent, VariantContentDto } from '../components/variant-content-dialog/variant-content.model';
import {
  BulkCodeActionResultDto,
  BulkCodeIdsRequest,
  BulkUpdateVariantsRequest,
  BulkVariantIdsRequest,
  BulkVariantsResultDto,
  CreateBatchRequest,
  CreateOptionGroupRequest,
  CreateOptionRequest,
  CreateSupplierRequest,
  CreateVariantRequest,
  DigitalInventoryCodeDto,
  DuplicateVariantRequest,
  GenerateProductVariantsResultDto,
  VariantCombinationsDto,
  DeletedInventoryCodesPageDto,
  ImportCodesRequest,
  ImportCodesResultDto,
  InventoryAuditLogDto,
  InventoryBatchDto,
  InventoryReservationDto,
  InventoryStatisticsDto,
  InventorySupplierDto,
  CreateOptionDescriptionTemplateRequest,
  CreateOptionGroupTemplateRequest,
  ImportOptionGroupTemplateRequest,
  OptionDescriptionTemplateDto,
  OptionGroupTemplateDto,
  OptionGroupTemplateSummaryDto,
  ProductOptionGroupDto,
  ProductVariantDto,
  ReorderIdsRequest,
  RevealInventoryCodeDto,
  SaveOptionGroupAsTemplateRequest,
  SetVariantDescriptionRequest,
  SetVariantFulfillmentModeRequest,
  StorefrontProductConfigurationDto,
  UpdateOptionDescriptionTemplateRequest,
  UpdateOptionGroupRequest,
  UpdateOptionGroupTemplateRequest,
  UpdateOptionRequest,
  UpdateVariantRequest,
  VariantUsageDto,
} from '../models/inventory-api.model';

@Injectable({
  providedIn: 'root',
})
export class InventoryApiService {
  private readonly api = inject(ApiClientService);
  private readonly http = inject(HttpClient);
  private readonly apiBaseUrl = inject(API_BASE_URL);

  getStatistics(productId?: string, variantId?: string): Observable<InventoryStatisticsDto> {
    return this.api.get<InventoryStatisticsDto>(INVENTORY_API.statistics, {
      params: {
        ...(productId ? { productId } : {}),
        ...(variantId ? { variantId } : {}),
      },
    });
  }

  getProductVariants(productId: string): Observable<readonly ProductVariantDto[]> {
    return this.api.get<readonly ProductVariantDto[]>(INVENTORY_API.productVariants(productId));
  }

  /** Owner-only: archived (deleted) inventory codes. */
  getDeletedCodes(searchTerm: string, page: number, pageSize: number): Observable<DeletedInventoryCodesPageDto> {
    return this.api.get<DeletedInventoryCodesPageDto>(INVENTORY_API.deletedCodes, {
      params: {
        ...(searchTerm ? { searchTerm } : {}),
        page: String(page),
        pageSize: String(pageSize),
      },
    });
  }

  restoreDeletedCode(archiveId: string): Observable<void> {
    return this.api.post<void>(INVENTORY_API.restoreDeletedCode(archiveId), {});
  }

  /** Sets one price tier (cost / member) on every variant of the product; returns how many variants changed. */
  setProductVariantPrices(productId: string, field: 'cost' | 'member', value: number | null): Observable<number> {
    return this.api.put<number>(INVENTORY_API.productVariantPrices(productId), { field, value });
  }

  createVariant(productId: string, request: CreateVariantRequest): Observable<string> {
    return this.api.post<string>(INVENTORY_API.productVariants(productId), request);
  }

  getVariantCombinations(productId: string): Observable<VariantCombinationsDto> {
    return this.api.get<VariantCombinationsDto>(INVENTORY_API.productVariantCombinations(productId));
  }

  /** Creates the variants for the chosen combinations only (none given = every missing combination). */
  generateVariants(productId: string, combinations?: readonly (readonly string[])[]): Observable<GenerateProductVariantsResultDto> {
    return this.api.post<GenerateProductVariantsResultDto>(
      INVENTORY_API.generateProductVariants(productId),
      combinations ? { combinations } : {},
    );
  }

  bulkUpdateVariants(
    productId: string,
    request: BulkUpdateVariantsRequest,
  ): Observable<number> {
    return this.api.post<number>(INVENTORY_API.bulkUpdateProductVariants(productId), request);
  }

  updateVariant(variantId: string, request: UpdateVariantRequest): Observable<void> {
    return this.api.put<void>(INVENTORY_API.variant(variantId), request);
  }

  deleteVariant(variantId: string): Observable<void> {
    return this.api.delete<void>(INVENTORY_API.variant(variantId));
  }

  duplicateVariant(variantId: string, request?: DuplicateVariantRequest): Observable<string> {
    return this.api.post<string>(INVENTORY_API.variantDuplicate(variantId), request ?? {});
  }

  activateVariant(variantId: string): Observable<void> {
    return this.api.post<void>(INVENTORY_API.variantActivate(variantId), {});
  }

  deactivateVariant(variantId: string): Observable<void> {
    return this.api.post<void>(INVENTORY_API.variantDeactivate(variantId), {});
  }

  archiveVariant(variantId: string): Observable<void> {
    return this.api.post<void>(INVENTORY_API.variantArchive(variantId), {});
  }

  setVariantFulfillmentMode(variantId: string, request: SetVariantFulfillmentModeRequest): Observable<void> {
    return this.api.put<void>(INVENTORY_API.variantFulfillmentMode(variantId), request);
  }

  getVariantContent(variantId: string): Observable<VariantContentDto> {
    return this.api.get<VariantContentDto>(INVENTORY_API.variantContent(variantId));
  }

  setVariantContent(variantId: string, content: VariantContent): Observable<void> {
    return this.api.put<void>(INVENTORY_API.variantContent(variantId), content);
  }

  setVariantDescription(variantId: string, request: SetVariantDescriptionRequest): Observable<void> {
    return this.api.put<void>(INVENTORY_API.variantDescription(variantId), request);
  }

  getVariantUsage(variantId: string): Observable<VariantUsageDto> {
    return this.api.get<VariantUsageDto>(INVENTORY_API.variantUsage(variantId));
  }

  cleanupVariant(variantId: string): Observable<VariantUsageDto> {
    return this.api.post<VariantUsageDto>(INVENTORY_API.variantCleanup(variantId), {});
  }

  activateProductVariants(productId: string): Observable<number> {
    return this.api.post<number>(INVENTORY_API.activateProductVariants(productId), {});
  }

  bulkDeleteVariants(productId: string, request: BulkVariantIdsRequest): Observable<BulkVariantsResultDto> {
    return this.api.post<BulkVariantsResultDto>(INVENTORY_API.bulkDeleteProductVariants(productId), request);
  }

  bulkDuplicateVariants(productId: string, request: BulkVariantIdsRequest): Observable<BulkVariantsResultDto> {
    return this.api.post<BulkVariantsResultDto>(INVENTORY_API.bulkDuplicateProductVariants(productId), request);
  }

  exportVariantsCodes(productId: string, variantIds: readonly string[], status?: string): Observable<Blob> {
    let params = new HttpParams();
    for (const variantId of variantIds) {
      params = params.append('variantIds', variantId);
    }
    if (status) {
      params = params.set('status', status);
    }

    return this.http.get(this.resolveUrl(INVENTORY_API.bulkExportProductVariantCodes(productId)), {
      params,
      responseType: 'blob',
    });
  }

  getOptionGroups(productId: string): Observable<readonly ProductOptionGroupDto[]> {
    return this.api.get<readonly ProductOptionGroupDto[]>(INVENTORY_API.productOptionGroups(productId));
  }

  createOptionGroup(productId: string, request: CreateOptionGroupRequest): Observable<string> {
    return this.api.post<string>(INVENTORY_API.productOptionGroups(productId), request);
  }

  updateOptionGroup(groupId: string, request: UpdateOptionGroupRequest): Observable<void> {
    return this.api.put<void>(INVENTORY_API.optionGroup(groupId), request);
  }

  deleteOptionGroup(groupId: string, force = false): Observable<void> {
    return this.api.delete<void>(INVENTORY_API.optionGroup(groupId), { params: { force } });
  }

  reorderOptionGroups(productId: string, request: ReorderIdsRequest): Observable<void> {
    return this.api.put<void>(INVENTORY_API.productOptionGroupsReorder(productId), request);
  }

  createOption(groupId: string, request: CreateOptionRequest): Observable<string> {
    return this.api.post<string>(INVENTORY_API.optionGroupOptions(groupId), request);
  }

  updateOption(optionId: string, request: UpdateOptionRequest): Observable<void> {
    return this.api.put<void>(INVENTORY_API.option(optionId), request);
  }

  /** Hides / shows an option value by deactivating / reactivating the variants that use it (nothing is deleted). */
  setOptionVisibility(optionId: string, visible: boolean): Observable<void> {
    return this.api.post<void>(INVENTORY_API.optionVisibility(optionId), { visible });
  }

  deleteOption(optionId: string, force = false): Observable<void> {
    return this.api.delete<void>(INVENTORY_API.option(optionId), { params: { force } });
  }

  reorderOptions(groupId: string, request: ReorderIdsRequest): Observable<void> {
    return this.api.put<void>(INVENTORY_API.optionGroupOptionsReorder(groupId), request);
  }

  searchOptionGroupTemplates(search: string): Observable<OptionGroupTemplateSummaryDto[]> {
    return this.api.get<OptionGroupTemplateSummaryDto[]>(INVENTORY_API.optionGroupTemplates, {
      params: search ? { search } : undefined,
    });
  }

  getOptionGroupTemplate(templateId: string): Observable<OptionGroupTemplateDto> {
    return this.api.get<OptionGroupTemplateDto>(INVENTORY_API.optionGroupTemplate(templateId));
  }

  saveOptionGroupAsTemplate(groupId: string, request: SaveOptionGroupAsTemplateRequest): Observable<string> {
    return this.api.post<string>(INVENTORY_API.saveOptionGroupAsTemplate(groupId), request);
  }

  createOptionGroupTemplate(request: CreateOptionGroupTemplateRequest): Observable<string> {
    return this.api.post<string>(INVENTORY_API.optionGroupTemplates, request);
  }

  updateOptionGroupTemplate(templateId: string, request: UpdateOptionGroupTemplateRequest): Observable<void> {
    return this.api.put<void>(INVENTORY_API.optionGroupTemplate(templateId), request);
  }

  deleteOptionGroupTemplate(templateId: string): Observable<void> {
    return this.api.delete<void>(INVENTORY_API.optionGroupTemplate(templateId));
  }

  importOptionGroupTemplate(productId: string, request: ImportOptionGroupTemplateRequest): Observable<string> {
    return this.api.post<string>(INVENTORY_API.importOptionGroupTemplate(productId), request);
  }

  searchOptionDescriptionTemplates(search: string): Observable<OptionDescriptionTemplateDto[]> {
    return this.api.get<OptionDescriptionTemplateDto[]>(INVENTORY_API.optionDescriptionTemplates, {
      params: search ? { search } : undefined,
    });
  }

  getOptionDescriptionTemplate(templateId: string): Observable<OptionDescriptionTemplateDto> {
    return this.api.get<OptionDescriptionTemplateDto>(INVENTORY_API.optionDescriptionTemplate(templateId));
  }

  createOptionDescriptionTemplate(request: CreateOptionDescriptionTemplateRequest): Observable<string> {
    return this.api.post<string>(INVENTORY_API.optionDescriptionTemplates, request);
  }

  updateOptionDescriptionTemplate(templateId: string, request: UpdateOptionDescriptionTemplateRequest): Observable<void> {
    return this.api.put<void>(INVENTORY_API.optionDescriptionTemplate(templateId), request);
  }

  deleteOptionDescriptionTemplate(templateId: string): Observable<void> {
    return this.api.delete<void>(INVENTORY_API.optionDescriptionTemplate(templateId));
  }

  getSuppliers(pageNumber = 1, pageSize = 50, searchTerm?: string): Observable<readonly InventorySupplierDto[]> {
    return this.api.get<readonly InventorySupplierDto[]>(INVENTORY_API.suppliers, {
      params: {
        pageNumber,
        pageSize,
        ...(searchTerm ? { searchTerm } : {}),
      },
    });
  }

  createSupplier(request: CreateSupplierRequest): Observable<string> {
    return this.api.post<string>(INVENTORY_API.suppliers, request);
  }

  getBatches(variantId: string): Observable<readonly InventoryBatchDto[]> {
    return this.api.get<readonly InventoryBatchDto[]>(INVENTORY_API.variantBatches(variantId));
  }

  createBatch(variantId: string, request: CreateBatchRequest): Observable<string> {
    return this.api.post<string>(INVENTORY_API.variantBatches(variantId), request);
  }

  /** Uploads pictures as stock: every image becomes one code the customer later receives as that picture. */
  importImageCodes(variantId: string, batchId: string, files: readonly File[]): Observable<ImportCodesResultDto> {
    const formData = new FormData();
    for (const file of files) {
      formData.append('files', file, file.name);
    }

    return this.http.post<ImportCodesResultDto>(this.resolveUrl(INVENTORY_API.batchImportImages(variantId, batchId)), formData);
  }

  importCodes(variantId: string, batchId: string, request: ImportCodesRequest): Observable<ImportCodesResultDto> {
    return this.api.post<ImportCodesResultDto>(INVENTORY_API.batchImport(variantId, batchId), request);
  }

  getCodes(
    variantId: string,
    pageNumber = 1,
    pageSize = 50,
    status?: string,
    searchTerm?: string,
  ): Observable<readonly DigitalInventoryCodeDto[]> {
    return this.api.get<readonly DigitalInventoryCodeDto[]>(INVENTORY_API.variantCodes(variantId), {
      params: {
        pageNumber,
        pageSize,
        ...(status ? { status } : {}),
        ...(searchTerm ? { searchTerm } : {}),
      },
    });
  }

  disableCode(codeId: string): Observable<void> {
    return this.api.post<void>(INVENTORY_API.codeDisable(codeId), {});
  }

  enableCode(codeId: string): Observable<void> {
    return this.api.post<void>(INVENTORY_API.codeEnable(codeId), {});
  }

  deleteCode(codeId: string): Observable<void> {
    return this.api.delete<void>(INVENTORY_API.code(codeId));
  }

  revealCode(codeId: string, reason: string): Observable<RevealInventoryCodeDto> {
    return this.api.post<RevealInventoryCodeDto>(INVENTORY_API.codeReveal(codeId), { reason });
  }

  markCodeFailed(codeId: string, reason: string): Observable<void> {
    return this.api.post<void>(INVENTORY_API.codeMarkFailed(codeId), { reason });
  }

  bulkDisableCodes(variantId: string, request: BulkCodeIdsRequest): Observable<BulkCodeActionResultDto> {
    return this.api.post<BulkCodeActionResultDto>(INVENTORY_API.variantCodesBulkDisable(variantId), request);
  }

  bulkDeleteCodes(variantId: string, request: BulkCodeIdsRequest): Observable<BulkCodeActionResultDto> {
    return this.api.post<BulkCodeActionResultDto>(INVENTORY_API.variantCodesBulkDelete(variantId), request);
  }

  /** The real codes as a plain-text file (the CSV export is masked). Pictures cannot be in a text file; their count comes back in `pictureCount`. */
  /** The pictures uploaded as stock, as a .zip (the text download cannot carry them). */
  async exportCodesPictures(
    variantId: string,
    status?: string,
  ): Promise<{ readonly blob: Blob; readonly pictureCount: number; readonly missingCount: number }> {
    const response = await firstValueFrom(
      this.http.get(this.resolveUrl(INVENTORY_API.variantCodesExportPictures(variantId)), {
        params: status ? { status } : {},
        responseType: 'blob',
        observe: 'response',
      }),
    );
    return {
      blob: response.body as Blob,
      pictureCount: Number(response.headers.get('X-Picture-Count') ?? 0),
      missingCount: Number(response.headers.get('X-Missing-Count') ?? 0),
    };
  }

  async exportCodesText(
    variantId: string,
    status?: string,
  ): Promise<{ readonly blob: Blob; readonly codeCount: number; readonly pictureCount: number }> {
    const response = await firstValueFrom(
      this.http.get(this.resolveUrl(INVENTORY_API.variantCodesExportText(variantId)), {
        params: status ? { status } : {},
        responseType: 'blob',
        observe: 'response',
      }),
    );
    return {
      blob: response.body as Blob,
      codeCount: Number(response.headers.get('X-Code-Count') ?? 0),
      pictureCount: Number(response.headers.get('X-Picture-Count') ?? 0),
    };
  }

  exportCodes(variantId: string, status?: string): Observable<Blob> {
    return this.http.get(this.resolveUrl(INVENTORY_API.variantCodesExport(variantId)), {
      params: status ? { status } : {},
      responseType: 'blob',
    });
  }

  getAuditLogs(variantId?: string, pageNumber = 1, pageSize = 50): Observable<readonly InventoryAuditLogDto[]> {
    return this.api.get<readonly InventoryAuditLogDto[]>(INVENTORY_API.auditLogs, {
      params: {
        pageNumber,
        pageSize,
        ...(variantId ? { variantId } : {}),
      },
    });
  }

  getReservations(pageNumber = 1, pageSize = 50): Observable<readonly InventoryReservationDto[]> {
    return this.api.get<readonly InventoryReservationDto[]>(INVENTORY_API.reservations, {
      params: { pageNumber, pageSize },
    });
  }

  releaseReservation(codeId: string): Observable<void> {
    return this.api.post<void>(INVENTORY_API.releaseReservation(codeId), {});
  }

  getStorefrontConfiguration(
    productId: string,
    preview = false,
  ): Observable<StorefrontProductConfigurationDto> {
    const path = preview
      ? CATALOG_API.storefrontProductConfigurationPreview(productId)
      : CATALOG_API.storefrontProductConfiguration(productId);
    return this.api.get<StorefrontProductConfigurationDto>(path);
  }

  /** Bulk form for product listing pages — one request for the whole page of cards. */
  getStorefrontConfigurations(
    productIds: readonly string[],
  ): Observable<readonly StorefrontProductConfigurationDto[]> {
    if (!productIds.length) {
      return of([]);
    }

    let params = new HttpParams();
    for (const id of productIds) {
      params = params.append('ids', id);
    }

    return this.api.get<readonly StorefrontProductConfigurationDto[]>(
      CATALOG_API.storefrontProductConfigurations,
      { params },
    );
  }

  private resolveUrl(path: string): string {
    if (/^https?:\/\//i.test(path)) {
      return path;
    }

    const normalizedPath = path.startsWith('/') ? path : `/${path}`;
    const base = this.apiBaseUrl.replace(/\/$/, '');
    return `${base}${normalizedPath}`;
  }
}
