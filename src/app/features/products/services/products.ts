import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { CategoryApiService } from '../../catalog/services/category-api.service';
import { ProductApiService } from '../../catalog/services/product-api.service';
import { Category, PagedResult } from '../../catalog/models/category.model';
import { Product, ProductSortBy, StorefrontFilterPanel, StorefrontFilterQuery } from '../../catalog/models/product.model';
import { StoreCategoryNode, StoreCategoryPill } from '../models/product';
import { TranslationService } from '../../../core/i18n/translation.service';
import { resolveLocalizedText } from '../../../core/i18n/localized-text.util';

const CATEGORY_PAGE_SIZE = 100;

export interface StorefrontProductQuery extends StorefrontFilterQuery {
  readonly pageNumber: number;
  readonly pageSize: number;
  readonly sortBy?: ProductSortBy;
}

@Injectable({
  providedIn: 'root',
})
export class Products {
  private readonly productApi = inject(ProductApiService);
  private readonly categoryApi = inject(CategoryApiService);
  private readonly translation = inject(TranslationService);

  getActiveProducts(query: StorefrontProductQuery): Promise<PagedResult<Product>> {
    return firstValueFrom(this.productApi.getProducts({ ...query, status: 'Active', storefront: true }));
  }

  getFilterPanel(query: StorefrontFilterQuery): Promise<StorefrontFilterPanel> {
    return firstValueFrom(this.productApi.getFilterPanel(query));
  }

  getProductById(id: string): Promise<Product> {
    return firstValueFrom(this.productApi.getProductById(id));
  }

  /** Every public category with its parent. */
  async getCategoryNodes(): Promise<readonly StoreCategoryNode[]> {
    return (await this.loadCategories()).map((category) => ({
      id: category.id,
      parentId: category.parentId,
      nameEn: category.nameEn,
      nameAr: category.nameAr,
      imageUrl: category.imageUrl ?? null,
    }));
  }

  async getCategoryPills(): Promise<readonly StoreCategoryPill[]> {
    const lang = this.translation.language();
    return [
      { id: 'all', label: 'All Items' },
      ...(await this.loadCategories()).map((category) => ({
        id: category.id,
        label: resolveLocalizedText(category.nameEn, category.nameAr, lang),
        imageUrl: category.imageUrl ?? null,
      })),
    ];
  }

  private async loadCategories(): Promise<readonly Category[]> {
    const page = (pageNumber: number) =>
      firstValueFrom(this.categoryApi.getCategories({ pageNumber, pageSize: CATEGORY_PAGE_SIZE, activeOnly: true }));
    const first = await page(1);
    const more = Math.ceil((first.totalCount ?? 0) / CATEGORY_PAGE_SIZE) - 1;
    const rest = await Promise.all(Array.from({ length: Math.max(0, more) }, (_, i) => page(i + 2)));
    return [first, ...rest].flatMap((result) => result.items ?? []);
  }
}
