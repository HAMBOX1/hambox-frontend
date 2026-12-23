import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { TranslationService } from '../../../core/i18n/translation.service';
import { HamboxScrollLockService } from '../../services/hambox-scroll-lock.service';
import { StoreMenuPanelComponent } from './store-menu-panel.component';
import { StoreMenuService } from './store-menu.service';

/** The menu button of the store's header, and the menu it opens. Nothing at all until the admin has saved a menu. */
@Component({
  selector: 'app-store-menu',
  standalone: true,
  imports: [StoreMenuPanelComponent, TranslatePipe],
  template: `
    @if (service.menu(); as menu) {
      @if (menu.tabs.length) {
        <button type="button" class="store-menu__open" [class.store-menu__open--icon]="iconOnly()" aria-haspopup="dialog" [attr.aria-expanded]="open()" [attr.aria-label]="'STORE_MENU.OPEN' | translate" (click)="show()">
          <i class="pi pi-bars" aria-hidden="true"></i>
          @if (!iconOnly()) {
            <span>{{ 'STORE_MENU.TITLE' | translate }}</span>
          }
        </button>
        <!-- A native dialog: above everything on the page, keeps the focus inside, closes on Escape and gives the focus back. -->
        <dialog #dialog class="store-menu" [attr.aria-label]="'STORE_MENU.TITLE' | translate" (close)="hidden()" (click)="$event.target === dialog && close()">
          @if (open()) {
            <div class="store-menu__body">
              <header class="store-menu__head">
                <strong>{{ 'STORE_MENU.TITLE' | translate }}</strong>
                <button type="button" class="store-menu__close" [attr.aria-label]="'STORE_MENU.CLOSE' | translate" (click)="close()"><i class="pi pi-times" aria-hidden="true"></i></button>
              </header>
              <app-store-menu-panel [menu]="menu" [language]="language()" (followed)="close()" />
            </div>
          }
        </dialog>
      }
    }
  `,
  styleUrl: './store-menu.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StoreMenuComponent {
  protected readonly service = inject(StoreMenuService);
  protected readonly language = inject(TranslationService).language;
  private readonly scrollLock = inject(HamboxScrollLockService);
  private readonly dialog = viewChild<ElementRef<HTMLDialogElement>>('dialog');

  readonly iconOnly = input(false);
  protected readonly open = signal(false);

  constructor() {
    void this.service.refresh();
    inject(DestroyRef).onDestroy(() => this.hidden());
  }

  protected show(): void {
    if (!this.open()) {
      this.open.set(true);
      this.scrollLock.lock();
      this.dialog()?.nativeElement.showModal();
      void this.service.refresh();
    }
  }

  protected close(): void {
    this.dialog()?.nativeElement.close();
  }

  protected hidden(): void {
    if (this.open()) {
      this.open.set(false);
      this.scrollLock.unlock();
    }
  }
}
