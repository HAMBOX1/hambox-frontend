import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClientService } from '../../../core/api/api-client.service';
import { CATALOG_STRUCTURE_API } from '../../../core/api/api-endpoints';
import { StructurePlan, StructureRequest, StructureResult } from './structure.model';

/** What was ticked before the page was opened: variants of one product, or whole products. */
export interface StructureSelection {
  readonly variantIds?: readonly string[];
  readonly productIds?: readonly string[];
  /** The chosen products by name, so one of them can be picked to hold the others. */
  readonly products?: readonly { readonly id: string; readonly name: string }[];
  readonly returnUrl: string;
}

@Injectable({ providedIn: 'root' })
export class StructureService {
  private readonly api = inject(ApiClientService);

  target: StructureSelection | null = null;

  preview(request: StructureRequest): Observable<StructurePlan> {
    return this.api.post(CATALOG_STRUCTURE_API.preview, request);
  }

  run(request: StructureRequest, fingerprint: string): Observable<StructureResult> {
    return this.api.post(CATALOG_STRUCTURE_API.run, { request, fingerprint });
  }
}
