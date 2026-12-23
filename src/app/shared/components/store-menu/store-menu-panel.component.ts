import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { SupportedLanguageId } from '../../../core/i18n/locale.model';
import { resolveLocalizedText } from '../../../core/i18n/localized-text.util';
import { StoreMenu, StoreMenuNode } from './store-menu.model';
import { brandLetter, isExternal, menuHref, viewAllHref } from './store-menu.util';

/** The tabs and the tree. The store shows it in its menu, the admin beside the editor. */
@Component({
  selector: 'app-store-menu-panel',
  standalone: true,
  imports: [NgTemplateOutlet, TranslatePipe],
  templateUrl: './store-menu-panel.component.html',
  styleUrl: './store-menu-panel.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StoreMenuPanelComponent {
  private readonly router = inject(Router);

  readonly menu = input.required<StoreMenu>();
  readonly language = input.required<SupportedLanguageId>();
  /** In the admin's preview links show where they go but do not leave the page. */
  readonly preview = input(false);
  readonly followed = output<void>();

  private readonly chosenTab = signal<string | null>(null);
  private readonly opened = signal<ReadonlySet<string>>(new Set());
  protected readonly search = signal('');

  protected readonly tab = computed(() => this.menu().tabs.find((t) => t.key === this.chosenTab()) ?? this.menu().tabs.at(0) ?? null);

  protected label(node: StoreMenuNode): string {
    return resolveLocalizedText(node.labelEn, node.labelAr, this.language());
  }

  protected text(node: StoreMenuNode): string {
    return resolveLocalizedText(node.textEn ?? '', node.textAr, this.language());
  }

  protected href(node: StoreMenuNode): string | null {
    return menuHref(this.router, node);
  }

  protected viewAll(node: StoreMenuNode): string | null {
    return viewAllHref(this.router, node);
  }

  protected readonly isExternal = isExternal;

  protected isOpen(id: string): boolean {
    return this.opened().has(id);
  }

  protected toggle(id: string): void {
    const next = new Set(this.opened());
    if (!next.delete(id)) {
      next.add(id);
    }

    this.opened.set(next);
  }

  protected openTab(key: string): void {
    this.chosenTab.set(key);
    this.search.set('');
  }

  /** The brands that match the search, in groups of one letter. */
  protected brandGroups(node: StoreMenuNode): readonly { letter: string; brands: readonly StoreMenuNode[] }[] {
    const wanted = this.search().trim().toLocaleLowerCase();
    const found = node.children
      .filter((brand) => !wanted || [brand.labelEn, brand.labelAr].some((label) => label.toLocaleLowerCase().includes(wanted)))
      .sort((a, b) => this.label(a).localeCompare(this.label(b), this.language()));
    const groups = new Map<string, StoreMenuNode[]>();
    for (const brand of found) {
      const letter = brandLetter(this.label(brand));
      groups.set(letter, [...(groups.get(letter) ?? []), brand]);
    }

    return [...groups].map(([letter, brands]) => ({ letter, brands }));
  }

  protected follow(event: MouseEvent, href: string): void {
    if (this.preview()) {
      event.preventDefault();
      return;
    }

    // A new tab or window is the browser's business, and so is another site.
    if (isExternal(href) || event.ctrlKey || event.metaKey || event.shiftKey || event.button !== 0) {
      return;
    }

    event.preventDefault();
    this.followed.emit();
    void this.router.navigateByUrl(href);
  }
}
