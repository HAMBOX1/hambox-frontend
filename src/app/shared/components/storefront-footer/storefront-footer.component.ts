import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { TranslationService } from '../../../core/i18n/translation.service';
import { StorefrontFooterContent } from '../../../features/home/models/storefront-content.model';
import { StorefrontNavLinksService } from '../../../features/home/services/storefront-nav-links.service';
import { PublicLegalSectionSummaryDto } from '../../../features/legal/models/legal-section.model';
import { LegalService } from '../../../features/legal/services/legal.service';
import { navLinkQueryParams } from '../../utils/storefront-nav.utils';
import { StorefrontFooterContentService } from './storefront-footer-content.service';

@Component({
  selector: 'app-storefront-footer',
  standalone: true,
  imports: [RouterLink, TranslatePipe],
  templateUrl: './storefront-footer.component.html',
  styleUrl: './storefront-footer.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StorefrontFooterComponent {
  private readonly legal = inject(LegalService);
  private readonly translation = inject(TranslationService);
  private readonly footerContent = inject(StorefrontFooterContentService);

  readonly footer = input<StorefrontFooterContent | null>(null);

  // Falls back to a self-fetched copy when the host page doesn't pass `[footer]` explicitly
  // (only the home page does today) — see storefront-footer-content.service.ts.
  private readonly resolvedFooter = computed(() => this.footer() ?? this.footerContent.footer());

  protected readonly legalLinks = computed(() =>
    [...this.legal.documents()].filter((d) => d.showInFooter).sort((a, b) => a.sortOrder - b.sortOrder),
  );

  constructor() {
    void this.legal.loadDocuments();
    this.footerContent.load();
  }

  protected legalLinkTitle(item: PublicLegalSectionSummaryDto): string {
    return this.translation.language() === 'ar' && item.titleAr ? item.titleAr : item.titleEn;
  }

  protected readonly logoSrc = 'assets/images/top-nav/hambox-title.png';
  protected readonly facebookIcon = 'assets/images/footer/facebook.svg';
  protected readonly telegramIcon = 'assets/images/footer/telegram.svg';
  protected readonly whatsAppIcon = 'assets/images/footer/whatsapp.svg';

  protected readonly companyName = computed(() => this.resolvedFooter()?.companyName || 'HAMBOX');
  protected readonly copyright = computed(
    () => this.resolvedFooter()?.copyright || `© ${new Date().getFullYear()} HAMBOX. All rights reserved.`,
  );
  protected readonly supportEmail = computed(() => this.resolvedFooter()?.supportEmail || '');
  protected readonly supportPhone = computed(() => this.resolvedFooter()?.supportPhone || '');
  protected readonly address = computed(() => this.resolvedFooter()?.address || '');
  protected readonly workingHours = computed(() => this.resolvedFooter()?.workingHours || '');

  protected readonly socialLinks = computed(() => {
    const f = this.resolvedFooter();
    if (!f) {
      return [];
    }

    return [
      { label: 'Facebook', url: f.facebookUrl, icon: this.facebookIcon, pi: null },
      { label: 'Instagram', url: f.instagramUrl, icon: null, pi: 'pi-instagram' },
      { label: 'X', url: f.xUrl, icon: null, pi: 'pi-twitter' },
      { label: 'Discord', url: f.discordUrl, icon: null, pi: 'pi-discord' },
      { label: 'Telegram', url: f.telegramUrl, icon: this.telegramIcon, pi: null },
      { label: 'YouTube', url: f.youTubeUrl, icon: null, pi: 'pi-youtube' },
      { label: 'TikTok', url: f.tikTokUrl, icon: null, pi: 'pi-tiktok' },
      { label: 'WhatsApp', url: f.whatsAppUrl, icon: this.whatsAppIcon, pi: null },
    ].filter((link) => !!link.url);
  });

  // Admin-editable (Platform Settings → Storefront → Navigation Links), but gated by its own
  // "Show in Footer" flag rather than the top-nav's "Visible" flag — hiding a category from the
  // top nav bar shouldn't silently hide it from the footer too, and vice versa.
  protected readonly navigationLinks = inject(StorefrontNavLinksService).footerLinks;
  protected readonly linkQueryParams = navLinkQueryParams;
}
