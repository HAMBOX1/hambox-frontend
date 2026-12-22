import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { CATALOG_API, INVENTORY_API } from '../../../core/api/api-endpoints';
import { ApiClientService } from '../../../core/api/api-client.service';
import { API_BASE_URL } from '../../../core/tokens/api-base-url.token';
import { PagedResult } from '../models/category.model';
import {
  BulkProductAction,
  BulkProductsResult,
  CreateProductRequest,
  ApplyImageResult,
  MergeProductsRequest,
  MergeProductsResult,
  PriceAdjustmentMode,
  Product,
  ProductBulkSelection,
  ProductFacetGroup,
  ProductPriceRange,
  ProductFacetQuery,
  ProductImage,
  ProductImageLibraryPage,
  ProductImageLibraryQuery,
  ProductListQuery,
  ProductStatusCounts,
  UpdateProductRequest,
} from '../models/product.model';
import { productStatusToApi } from '../utils/product-display.utils';

/** Prices are stored with 2 decimals; the API rejects more, so never send more. */
function roundToCents(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

@Injectable({
  providedIn: 'root',
})
export class ProductApiService {
  private readonly api = inject(ApiClientService);
  private readonly http = inject(HttpClient);
  private readonly apiBaseUrl = inject(API_BASE_URL);

  getProducts(query: ProductListQuery): Observable<PagedResult<Product>> {
    const params: Record<string, string | number | boolean> = {
      pageNumber: query.pageNumber,
      pageSize: query.pageSize,
    };

    const searchTerm = query.searchTerm?.trim();
    if (searchTerm) {
      params['searchTerm'] = searchTerm;
    }

    if (query.status) {
      params['status'] = query.status;
    }

    if (query.categoryId) {
      params['categoryId'] = query.categoryId;
    }

    if (query.sortBy) {
      params['sortBy'] = query.sortBy;
    }

    const attributes = this.serializeAttributes(query.attributes);
    if (attributes) {
      params['attributes'] = attributes;
    }

    if (query.minPrice !== undefined) {
      params['minPrice'] = query.minPrice;
    }

    if (query.maxPrice !== undefined) {
      params['maxPrice'] = query.maxPrice;
    }

    if (query.collectionId) {
      params['collectionId'] = query.collectionId;
    }

    if (query.pendingMergeOnly) {
      params['pendingMergeOnly'] = true;
    }

    if (query.favoritesOnly) {
      params['favoritesOnly'] = true;
    }

    if (query.productIds && query.productIds.length > 0) {
      // Repeated query params (?productIds=a&productIds=b) — the plain Record shape above can't
      // express an array value, so build HttpParams directly only for this one case.
      let httpParams = new HttpParams();
      for (const [key, value] of Object.entries(params)) {
        httpParams = httpParams.set(key, value);
      }
      for (const id of query.productIds) {
        httpParams = httpParams.append('productIds', id);
      }
      return this.api.get<PagedResult<Product>>(CATALOG_API.products, { params: httpParams });
    }

    return this.api.get<PagedResult<Product>>(CATALOG_API.products, { params });
  }

  /** The lowest and highest selling price among the products in view (search + category + chosen filters). */
  getPriceRange(query: ProductFacetQuery): Observable<ProductPriceRange> {
    const params: Record<string, string> = {};
    const searchTerm = query.searchTerm?.trim();
    if (searchTerm) {
      params['searchTerm'] = searchTerm;
    }
    if (query.categoryId) {
      params['categoryId'] = query.categoryId;
    }
    const attributes = this.serializeAttributes(query.attributes);
    if (attributes) {
      params['attributes'] = attributes;
    }

    return this.api.get<ProductPriceRange>(CATALOG_API.productPriceRange, { params });
  }

  getProductFacets(query: ProductFacetQuery): Observable<readonly ProductFacetGroup[]> {
    const params: Record<string, string> = {};

    const searchTerm = query.searchTerm?.trim();
    if (searchTerm) {
      params['searchTerm'] = searchTerm;
    }

    if (query.categoryId) {
      params['categoryId'] = query.categoryId;
    }

    const attributes = this.serializeAttributes(query.attributes);
    if (attributes) {
      params['attributes'] = attributes;
    }

    return this.api.get<readonly ProductFacetGroup[]>(CATALOG_API.productFacets, { params });
  }

  private serializeAttributes(attributes: Readonly<Record<string, readonly string[]>> | undefined): string | null {
    if (!attributes) {
      return null;
    }

    const entries = Object.entries(attributes).filter(([, values]) => values.length > 0);
    return entries.length ? JSON.stringify(Object.fromEntries(entries)) : null;
  }

  getProductById(id: string): Observable<Product> {
    return this.api.get<Product>(CATALOG_API.product(id));
  }

  createProduct(request: CreateProductRequest): Observable<string> {
    return this.api.post<string>(CATALOG_API.products, { ...request, price: roundToCents(request.price) });
  }

  updateProduct(id: string, request: UpdateProductRequest): Observable<void> {
    return this.api.put<void>(CATALOG_API.product(id), {
      ...request,
      price: roundToCents(request.price),
      status: productStatusToApi(request.status),
    });
  }

  deleteProduct(id: string): Observable<void> {
    return this.api.delete<void>(CATALOG_API.product(id));
  }

  publishProduct(id: string): Observable<void> {
    return this.api.post<void>(CATALOG_API.productPublish(id), {});
  }

  deactivateProduct(id: string): Observable<void> {
    return this.api.post<void>(CATALOG_API.productDeactivate(id), {});
  }

  archiveProduct(id: string): Observable<void> {
    return this.api.post<void>(CATALOG_API.productArchive(id), {});
  }

  restoreProduct(id: string): Observable<void> {
    return this.api.post<void>(CATALOG_API.productRestore(id), {});
  }

  quickSetChatDelivery(id: string, capacity: number, instant = false, variantId: string | null = null): Observable<void> {
    return this.api.post<void>(INVENTORY_API.quickSetChatDelivery(id), { capacity, instant, variantId });
  }

  duplicateProduct(id: string, nameSuffix?: string | null): Observable<string> {
    return this.api.post<string>(CATALOG_API.productDuplicate(id), { nameSuffix: nameSuffix ?? null });
  }

  changeProductCategory(id: string, categoryId: string): Observable<void> {
    return this.api.post<void>(CATALOG_API.productCategory(id), { categoryId });
  }

  adjustProductPrice(id: string, mode: PriceAdjustmentMode, value: number): Observable<void> {
    return this.api.post<void>(CATALOG_API.productPrice(id), { mode, value });
  }

  bulkProducts(
    selection: ProductBulkSelection,
    action: BulkProductAction,
    extra?: {
      targetCategoryId?: string;
      priceMode?: PriceAdjustmentMode;
      priceValue?: number;
      targetCollectionId?: string;
      targetFulfillmentMode?: string;
      badgeTextEn?: string | null;
      badgeTextAr?: string | null;
      badgeColor?: string | null;
      maxQuantityPerOrder?: number | null;
      maxQuantityPerUserPerDay?: number | null;
      requiresManualReview?: boolean;
      exemptMembers?: boolean;
    },
  ): Observable<BulkProductsResult> {
    return this.api.post<BulkProductsResult>(CATALOG_API.productsBulk, {
      ...this.selectionBody(selection),
      action,
      targetCategoryId: extra?.targetCategoryId ?? null,
      priceMode: extra?.priceMode ?? null,
      priceValue: extra?.priceValue ?? null,
      targetCollectionId: extra?.targetCollectionId ?? null,
      targetFulfillmentMode: extra?.targetFulfillmentMode ?? null,
      badgeTextEn: extra?.badgeTextEn ?? null,
      badgeTextAr: extra?.badgeTextAr ?? null,
      badgeColor: extra?.badgeColor ?? null,
      maxQuantityPerOrder: extra?.maxQuantityPerOrder ?? null,
      maxQuantityPerUserPerDay: extra?.maxQuantityPerUserPerDay ?? null,
      requiresManualReview: extra?.requiresManualReview ?? false,
      exemptMembers: extra?.exemptMembers ?? false,
    });
  }

  bulkDeleteProducts(selection: ProductBulkSelection): Observable<BulkProductsResult> {
    return this.api.post<BulkProductsResult>(CATALOG_API.productsBulkDelete, this.selectionBody(selection));
  }

  bulkDuplicateProducts(selection: ProductBulkSelection, nameSuffix?: string | null): Observable<BulkProductsResult> {
    return this.api.post<BulkProductsResult>(CATALOG_API.productsBulkDuplicate, {
      ...this.selectionBody(selection),
      nameSuffix: nameSuffix ?? null,
    });
  }

  mergeProducts(request: MergeProductsRequest): Observable<MergeProductsResult> {
    return this.api.post<MergeProductsResult>(CATALOG_API.productsBulkMerge, request);
  }

  setPendingMerge(productId: string, targetProductId: string): Observable<void> {
    return this.api.post<void>(CATALOG_API.productPendingMerge(productId), { targetProductId });
  }

  clearPendingMerge(productId: string): Observable<void> {
    return this.api.delete<void>(CATALOG_API.productPendingMerge(productId));
  }

  /** Sets (empty clears) the product's own public "How to use" text shown on its storefront page. */
  setUsageInstructions(productId: string, html: string): Observable<void> {
    return this.api.put<void>(CATALOG_API.productUsageInstructions(productId), { html });
  }

  /** Marks the product as a parent (a doorway to its variants) or back as a normal product. */
  setParentProduct(productId: string, isParentProduct: boolean): Observable<void> {
    return this.api.put<void>(CATALOG_API.productParent(productId), { isParentProduct });
  }

  setFavorite(productId: string, isFavorite: boolean): Observable<void> {
    return this.api.put<void>(CATALOG_API.productFavorite(productId), { isFavorite });
  }

  getProductStatusCounts(query: { searchTerm?: string; categoryId?: string; collectionId?: string }): Observable<ProductStatusCounts> {
    const params: Record<string, string> = {};

    const searchTerm = query.searchTerm?.trim();
    if (searchTerm) {
      params['searchTerm'] = searchTerm;
    }

    if (query.categoryId) {
      params['categoryId'] = query.categoryId;
    }

    if (query.collectionId) {
      params['collectionId'] = query.collectionId;
    }

    return this.api.get<ProductStatusCounts>(CATALOG_API.productStatusCounts, { params });
  }

  exportProducts(selection: ProductBulkSelection): Observable<Blob> {
    return this.http.post(this.resolveUrl(CATALOG_API.productsBulkExport), this.selectionBody(selection), {
      responseType: 'blob',
    });
  }

  private selectionBody(selection: ProductBulkSelection) {
    return {
      productIds: selection.productIds ?? null,
      searchTerm: selection.searchTerm ?? null,
      status: selection.status ?? null,
      categoryId: selection.categoryId ?? null,
      collectionId: selection.collectionId ?? null,
      selectAllMatching: selection.selectAllMatching,
    };
  }

  getProductImages(productId: string): Observable<readonly ProductImage[]> {
    return this.api.get<readonly ProductImage[]>(CATALOG_API.productImages(productId));
  }

  getProductImageLibrary(query: ProductImageLibraryQuery): Observable<ProductImageLibraryPage> {
    return this.api.get<ProductImageLibraryPage>(CATALOG_API.productImageLibrary, {
      params: {
        ...(query.searchTerm ? { searchTerm: query.searchTerm } : {}),
        ...(query.categoryId ? { categoryId: query.categoryId } : {}),
        ...(query.withoutImages ? { withoutImages: 'true' } : {}),
        page: String(query.page),
        pageSize: String(query.pageSize),
      },
    });
  }

  replaceProductImage(productId: string, imageId: string, file: File): Observable<ProductImage> {
    const formData = new FormData();
    formData.append('file', file, file.name);

    return this.http.post<ProductImage>(this.resolveUrl(CATALOG_API.productImageReplace(productId, imageId)), formData);
  }

  applyImageToProducts(sourceImageId: string, productIds: readonly string[]): Observable<ApplyImageResult> {
    return this.api.post<ApplyImageResult>(CATALOG_API.productImagesApply, { sourceImageId, productIds });
  }

  importProductImageFromUrl(productId: string, url: string): Observable<ProductImage> {
    return this.api.post<ProductImage>(CATALOG_API.productImageFromUrl(productId), { url });
  }

  uploadProductImage(productId: string, file: File): Observable<ProductImage> {
    const formData = new FormData();
    formData.append('file', file, file.name);

    return this.http.post<ProductImage>(this.resolveUrl(CATALOG_API.productImages(productId)), formData);
  }

  deleteProductImage(productId: string, imageId: string): Observable<void> {
    return this.api.delete<void>(CATALOG_API.productImage(productId, imageId));
  }

  setPrimaryProductImage(productId: string, imageId: string): Observable<ProductImage> {
    return this.api.put<ProductImage>(CATALOG_API.productImagePrimary(productId, imageId), {});
  }

  reorderProductImages(productId: string, orderedImageIds: readonly string[]): Observable<readonly ProductImage[]> {
    return this.api.put<readonly ProductImage[]>(CATALOG_API.productImagesReorder(productId), {
      orderedImageIds,
    });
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
