import { Directive, effect, inject, input } from '@angular/core';
import { provideTranslateService, TranslateService } from '@ngx-translate/core';

import { SupportedLanguageId } from '../../../../core/i18n/locale.model';
import { hamboxTranslateLoader } from '../../../../core/i18n/i18n.providers';

/** Shows one component in a language of its own, whatever language the admin works in. */
@Directive({
  selector: '[appPreviewLanguage]',
  providers: [provideTranslateService({ fallbackLang: 'en', loader: hamboxTranslateLoader() })],
})
export class PreviewLanguageDirective {
  readonly appPreviewLanguage = input.required<SupportedLanguageId>();

  constructor() {
    const translate = inject(TranslateService);
    effect(() => void translate.use(this.appPreviewLanguage()));
  }
}
