import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { StorefrontAppliedFilterChip } from '../../services/products.facade';

@Component({
  selector: 'app-store-applied-filters',
  standalone: true,
  imports: [TranslatePipe],
  templateUrl: './store-applied-filters.component.html',
  styleUrl: './store-applied-filters.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StoreAppliedFiltersComponent {
  readonly chips = input<readonly StorefrontAppliedFilterChip[]>([]);

  readonly removeChip = output<StorefrontAppliedFilterChip>();
  readonly clearAll = output<void>();
}
