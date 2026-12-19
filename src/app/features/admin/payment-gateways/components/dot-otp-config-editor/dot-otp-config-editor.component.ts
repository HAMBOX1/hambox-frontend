import { ChangeDetectionStrategy, Component, effect, inject, input, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';

interface DotOtpWalletConfig {
  key: string;
  nameEn: string;
  nameAr: string;
  opId: number | null;
  country: string;
  currency: string;
  currencyPerUsd: number | null;
  minAmount: number | null;
  otpValiditySeconds: number | null;
  msisdnPrefix: string;
  serviceId: string | null;
  enabled: boolean;
}

interface DotOtpConfigJson {
  otpMessage?: string;
  otpMessageAr?: string | null;
  wallets?: Partial<DotOtpWalletConfig>[];
}

const hasPinPlaceholder = (control: AbstractControl<string>): ValidationErrors | null =>
  !control.value || control.value.includes('##') ? null : { placeholder: true };

const uniqueKeys = (control: AbstractControl<{ key: string }[]>): ValidationErrors | null => {
  const keys = control.value.map((wallet) => wallet.key.trim().toLowerCase());
  return new Set(keys).size === keys.length ? null : { duplicateKey: true };
};

/**
 * Edits the DOT OTP gateway's `additionalConfigJson` (SMS text and the wallet list), so adding a wallet
 * or a country is an admin change. Rules mirror the backend's `DotOtpConfigParser`, which has the final say.
 */
@Component({
  selector: 'app-dot-otp-config-editor',
  standalone: true,
  imports: [ReactiveFormsModule, TranslatePipe, ButtonModule, InputTextModule],
  templateUrl: './dot-otp-config-editor.component.html',
  styleUrl: './dot-otp-config-editor.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DotOtpConfigEditorComponent {
  private readonly fb = inject(FormBuilder);

  readonly configJson = input.required<string | null>();

  protected readonly showInvalid = signal(false);

  protected readonly columns = [
    { field: 'key', label: 'KEY', type: 'text' },
    { field: 'nameEn', label: 'NAME_EN', type: 'text' },
    { field: 'nameAr', label: 'NAME_AR', type: 'text' },
    { field: 'opId', label: 'OP_ID', type: 'number' },
    { field: 'country', label: 'COUNTRY', type: 'text' },
    { field: 'currency', label: 'CURRENCY', type: 'text' },
    { field: 'currencyPerUsd', label: 'RATE', type: 'number' },
    { field: 'minAmount', label: 'MIN_AMOUNT', type: 'number' },
    { field: 'otpValiditySeconds', label: 'VALIDITY', type: 'number' },
    { field: 'msisdnPrefix', label: 'PREFIX', type: 'text' },
    { field: 'serviceId', label: 'SERVICE_ID', type: 'text' },
  ] as const;

  protected readonly form = this.fb.nonNullable.group({
    otpMessage: ['', [Validators.required, hasPinPlaceholder]],
    otpMessageAr: ['', hasPinPlaceholder],
    wallets: this.fb.array([this.walletGroup({})], uniqueKeys),
  });

  constructor() {
    effect(() => {
      const config = this.parse(this.configJson());
      this.form.controls.otpMessage.setValue(config.otpMessage ?? '');
      this.form.controls.otpMessageAr.setValue(config.otpMessageAr ?? '');
      this.form.controls.wallets.clear();
      for (const wallet of config.wallets ?? []) {
        this.form.controls.wallets.push(this.walletGroup(wallet));
      }
      this.showInvalid.set(false);
    });
  }

  /** The configuration to save, or null (with the problems shown) when it is not valid. */
  toJson(): string | null {
    this.showInvalid.set(this.form.invalid);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return null;
    }

    const value = this.form.getRawValue();
    return JSON.stringify({
      otpMessage: value.otpMessage.trim(),
      otpMessageAr: value.otpMessageAr.trim(),
      wallets: value.wallets.map((wallet) => ({
        ...wallet,
        key: wallet.key.trim(),
        nameEn: wallet.nameEn.trim(),
        nameAr: wallet.nameAr.trim(),
        country: wallet.country.toUpperCase(),
        currency: wallet.currency.toUpperCase(),
        serviceId: wallet.serviceId.trim() || null,
      })),
    });
  }

  protected addWallet(): void {
    this.form.controls.wallets.push(this.walletGroup({}));
  }

  protected removeWallet(index: number): void {
    this.form.controls.wallets.removeAt(index);
  }

  private walletGroup(wallet: Partial<DotOtpWalletConfig>) {
    return this.fb.nonNullable.group({
      key: [wallet.key ?? '', [Validators.required, Validators.pattern(/\S/)]],
      nameEn: [wallet.nameEn ?? '', [Validators.required, Validators.pattern(/\S/)]],
      nameAr: [wallet.nameAr ?? ''],
      opId: [wallet.opId ?? null, [Validators.required, Validators.pattern(/^[1-9]\d*$/)]],
      country: [wallet.country ?? '', [Validators.required, Validators.pattern(/^[A-Za-z]{2}$/)]],
      currency: [wallet.currency ?? '', [Validators.required, Validators.pattern(/^[A-Za-z]{3}$/)]],
      currencyPerUsd: [wallet.currencyPerUsd ?? null, [Validators.required, Validators.min(0.000001)]],
      minAmount: [wallet.minAmount ?? null, Validators.min(0)],
      otpValiditySeconds: [wallet.otpValiditySeconds ?? 60, [Validators.required, Validators.pattern(/^[1-9]\d*$/)]],
      msisdnPrefix: [wallet.msisdnPrefix ?? '', [Validators.required, Validators.pattern(/^\d{1,4}$/)]],
      serviceId: [wallet.serviceId ?? ''],
      enabled: [wallet.enabled ?? true],
    });
  }

  private parse(json: string | null): DotOtpConfigJson {
    try {
      return (JSON.parse(json ?? '{}') as DotOtpConfigJson | null) ?? {};
    } catch {
      return {};
    }
  }
}
