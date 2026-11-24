import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, input, output, signal } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';

import { ImportCodesResultDto } from '../../models/inventory-api.model';

/**
 * The "Import completed" summary shown after codes or pictures were added: what was imported, which lines were rejected
 * and which codes already existed. Shared by the variant inventory panel and the products-list quick add-stock dialog.
 */
@Component({
  selector: 'app-import-result-dialog',
  standalone: true,
  imports: [TranslatePipe, ButtonModule, DialogModule, DatePipe],
  templateUrl: './import-result-dialog.component.html',
  styleUrl: './import-result-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ImportResultDialogComponent {
  /** The result to show; `null` keeps the dialog closed. */
  readonly result = input<ImportCodesResultDto | null>(null);
  readonly closed = output<void>();

  protected readonly duplicatesExpanded = signal(false);
  protected readonly copied = signal(false);

  protected readonly summaryLine = computed(() => {
    const result = this.result();
    if (!result) {
      return '';
    }
    return result.duplicateCount === 0
      ? `${result.importedCount} codes imported successfully.`
      : `${result.importedCount} imported • ${result.duplicateCount} skipped because they already exist.`;
  });

  constructor() {
    effect(() => {
      this.result();
      this.duplicatesExpanded.set(false);
      this.copied.set(false);
    });
  }

  protected async copyDuplicates(): Promise<void> {
    const duplicates = this.result()?.duplicates;
    if (!duplicates?.length) {
      return;
    }

    await navigator.clipboard.writeText(duplicates.map((d) => d.code).join('\n'));
    this.copied.set(true);
  }

  protected exportDuplicates(): void {
    const duplicates = this.result()?.duplicates;
    if (!duplicates?.length) {
      return;
    }

    const url = URL.createObjectURL(new Blob([duplicates.map((d) => d.code).join('\n')], { type: 'text/plain' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `duplicate-codes-${Date.now()}.txt`;
    anchor.click();
    URL.revokeObjectURL(url);
  }
}
