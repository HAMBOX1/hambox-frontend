import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { firstValueFrom } from 'rxjs';

import { ApiClientService } from '../../../../../core/api/api-client.service';
import { BUSINESS_API } from '../../../../../core/api/api-endpoints';
import { ApiError } from '../../../../../core/models/api-error.model';
import { PERMISSIONS } from '../../../../../core/permissions/permission.constants';
import { PermissionService } from '../../../../../core/permissions/permission.service';
import { AdminPageHeaderComponent, ProductPickerComponent } from '../../../../../shared/components/admin';
import { adminBreadcrumbs } from '../../../../../shared/components/admin/admin-breadcrumb.helpers';
import { ProductVariantDto } from '../../../../catalog/models/inventory-api.model';
import { InventoryApiService } from '../../../../catalog/services/inventory-api.service';

interface Account {
  readonly id: string;
  readonly userId: string;
  readonly companyName: string;
  readonly taxId: string | null;
  readonly country: string;
  readonly notes: string | null;
  readonly status: 'Pending' | 'Approved' | 'Rejected' | 'Suspended';
  readonly salesRepUserId: string | null;
  readonly starsEligible: boolean;
  readonly decisionReason: string | null;
}

interface Price {
  readonly id: string;
  readonly businessAccountId: string | null;
  readonly productId: string;
  readonly productName: string;
  readonly productVariantId: string | null;
  readonly minQuantity: number;
  readonly unitPriceUsd: number;
  readonly isActive: boolean;
}

interface Quote {
  readonly id: string;
  readonly quoteNumber: string;
  readonly businessAccountId: string;
  readonly companyName: string | null;
  readonly status: string;
  readonly validUntilUtc: string;
  readonly total: number;
  readonly orderId: string | null;
  readonly lines: readonly { productName: string; sku: string; quantity: number; unitPriceUsd: number }[];
}

interface LineDraft {
  productId: string;
  productVariantId: string;
  quantity: number;
  unitPriceUsd: number | null;
  variants: readonly ProductVariantDto[];
}

/**
 * ELITE Business: approve business accounts, set wholesale prices (per account, per quantity tier), build and send quotes, and
 * record the resulting order and its payment. Wholesale prices are never shown to unapproved customers.
 */
@Component({
  selector: 'app-admin-business-page',
  standalone: true,
  imports: [FormsModule, ButtonModule, DialogModule, AdminPageHeaderComponent, ProductPickerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="admin-page biz">
      <app-admin-page-header title="ELITE Business" subtitle="Business accounts, wholesale prices, quotes and sales orders." [breadcrumbs]="breadcrumbs" />

      @if (error(); as message) {
        <p class="biz__error" role="alert">{{ message }}</p>
      }

      <h3>Accounts</h3>
      <div class="biz__toolbar">
        <select [(ngModel)]="statusFilter" name="statusFilter" aria-label="Status filter" (ngModelChange)="loadAccounts()">
          <option value="">All</option>
          <option value="Pending">Waiting for review</option>
          <option value="Approved">Approved</option>
          <option value="Rejected">Rejected</option>
          <option value="Suspended">Suspended</option>
        </select>
      </div>
      <table class="biz__table">
        <thead><tr><th>Company</th><th>Status</th><th>Sales rep</th><th>Earns Stars</th><th></th></tr></thead>
        <tbody>
          @for (a of accounts(); track a.id) {
            <tr>
              <td>
                <strong>{{ a.companyName }}</strong>
                <span class="biz__sub">{{ a.country }} · tax {{ a.taxId ?? '—' }} · customer {{ a.userId }}</span>
                @if (a.notes) { <span class="biz__sub">{{ a.notes }}</span> }
                @if (a.decisionReason) { <span class="biz__sub">Reason: {{ a.decisionReason }}</span> }
              </td>
              <td>{{ a.status }}</td>
              <td>{{ a.salesRepUserId ?? '—' }}</td>
              <td>{{ a.starsEligible ? 'Yes' : 'No' }}</td>
              <td class="biz__actions">
                @if (canApprove()) {
                  @if (a.status !== 'Approved') { <button pButton type="button" size="small" label="Approve" (click)="decide(a, 'Approved')"></button> }
                  @if (a.status === 'Pending') { <button pButton type="button" size="small" severity="secondary" label="Reject" (click)="askReason(a, 'Rejected')"></button> }
                  @if (a.status === 'Approved') { <button pButton type="button" size="small" severity="danger" [text]="true" label="Suspend" (click)="askReason(a, 'Suspended')"></button> }
                }
                @if (canManage()) {
                  <button pButton type="button" size="small" severity="secondary" [text]="true" label="Settings" (click)="openSettings(a)"></button>
                }
              </td>
            </tr>
          } @empty {
            <tr><td colspan="5" class="biz__sub">No business accounts.</td></tr>
          }
        </tbody>
      </table>

      <h3>Wholesale prices</h3>
      @if (canManage()) {
        <button pButton type="button" icon="pi pi-plus" size="small" label="Add price" (click)="openPrice()"></button>
      }
      <table class="biz__table">
        <thead><tr><th>Product</th><th>Applies to</th><th>From qty</th><th>Unit price (USD)</th><th>Active</th><th></th></tr></thead>
        <tbody>
          @for (p of prices(); track p.id) {
            <tr>
              <td>{{ p.productName }}</td>
              <td>{{ p.businessAccountId ? companyOf(p.businessAccountId) : 'All approved businesses' }}</td>
              <td>{{ p.minQuantity }}</td>
              <td>{{ p.unitPriceUsd.toFixed(2) }}</td>
              <td>{{ p.isActive ? 'Yes' : 'No' }}</td>
              <td>
                @if (canManage()) {
                  <button pButton type="button" size="small" severity="danger" [text]="true" icon="pi pi-trash" aria-label="Delete price" (click)="deletePrice(p)"></button>
                }
              </td>
            </tr>
          } @empty {
            <tr><td colspan="6" class="biz__sub">No wholesale prices yet.</td></tr>
          }
        </tbody>
      </table>

      <h3>Quotes</h3>
      @if (canManage()) {
        <button pButton type="button" icon="pi pi-plus" size="small" label="New quote" (click)="openQuote()"></button>
      }
      <table class="biz__table">
        <thead><tr><th>Quote</th><th>Company</th><th>Status</th><th>Valid until</th><th>Total (USD)</th><th></th></tr></thead>
        <tbody>
          @for (q of quotes(); track q.id) {
            <tr>
              <td>{{ q.quoteNumber }}<span class="biz__sub">{{ q.lines.length }} line(s)</span></td>
              <td>{{ q.companyName }}</td>
              <td>{{ q.status }}</td>
              <td>{{ q.validUntilUtc.slice(0, 10) }}</td>
              <td>{{ q.total.toFixed(2) }}</td>
              <td class="biz__actions">
                @if (canManage()) {
                  @if (q.status === 'Draft') { <button pButton type="button" size="small" label="Send" (click)="sendQuote(q)"></button> }
                  @if (q.status === 'Accepted') { <button pButton type="button" size="small" label="Create order" (click)="orderQuote.set(q)"></button> }
                  @if (q.status === 'Ordered' && q.orderId) { <button pButton type="button" size="small" severity="secondary" label="Confirm payment" (click)="payQuote.set(q)"></button> }
                }
              </td>
            </tr>
          } @empty {
            <tr><td colspan="6" class="biz__sub">No quotes.</td></tr>
          }
        </tbody>
      </table>
    </section>

    <p-dialog [visible]="!!reasonFor()" (visibleChange)="!$event && reasonFor.set(null)" [modal]="true" [style]="{ width: '28rem', maxWidth: '95vw' }" header="Reason">
      @if (reasonFor(); as target) {
        <form class="biz__form" (submit)="$event.preventDefault(); decide(target.account, target.status, reason)">
          <input [(ngModel)]="reason" name="reason" maxlength="500" placeholder="Reason (required)" required />
          <button pButton type="submit" label="Save" [disabled]="!reason.trim()"></button>
        </form>
      }
    </p-dialog>

    <p-dialog [visible]="!!settingsFor()" (visibleChange)="!$event && settingsFor.set(null)" [modal]="true" [style]="{ width: '28rem', maxWidth: '95vw' }" header="Account settings">
      @if (settingsFor(); as a) {
        <form class="biz__form" (submit)="$event.preventDefault(); saveSettings(a)">
          <label>Sales representative (customer ID) <input [(ngModel)]="repId" name="rep" /></label>
          <label class="biz__check"><input type="checkbox" [(ngModel)]="starsEligible" name="stars" /> Wholesale orders of this account earn Stars</label>
          <button pButton type="submit" label="Save"></button>
        </form>
      }
    </p-dialog>

    <p-dialog [visible]="priceOpen()" (visibleChange)="priceOpen.set($event)" [modal]="true" [style]="{ width: '34rem', maxWidth: '95vw' }" header="Wholesale price">
      <form class="biz__form" (submit)="$event.preventDefault(); savePrice()">
        <label>Business
          <select [(ngModel)]="priceDraft.businessAccountId" name="priceAccount">
            <option [ngValue]="null">All approved businesses</option>
            @for (a of approved(); track a.id) { <option [ngValue]="a.id">{{ a.companyName }}</option> }
          </select>
        </label>
        <div><span>Product</span>
          <app-product-picker [value]="priceDraft.productId ? [priceDraft.productId] : []" [maxItems]="1" (valueChange)="pickPriceProduct($event)" />
        </div>
        <label>Variant (optional)
          <select [(ngModel)]="priceDraft.productVariantId" name="priceVariant">
            <option [ngValue]="null">Every variant</option>
            @for (v of priceVariants(); track v.id) { <option [ngValue]="v.id">{{ v.sku }}</option> }
          </select>
        </label>
        <label>From quantity <input type="number" min="1" [(ngModel)]="priceDraft.minQuantity" name="priceQty" /></label>
        <label>Unit price (USD) <input type="number" min="0.01" step="0.01" [(ngModel)]="priceDraft.unitPriceUsd" name="priceAmount" /></label>
        <button pButton type="submit" label="Save price" [disabled]="!priceDraft.productId || !priceDraft.unitPriceUsd"></button>
      </form>
    </p-dialog>

    <p-dialog [visible]="quoteOpen()" (visibleChange)="quoteOpen.set($event)" [modal]="true" [style]="{ width: '46rem', maxWidth: '95vw' }" header="New quote">
      <form class="biz__form" (submit)="$event.preventDefault(); saveQuote()">
        <label>Business
          <select [(ngModel)]="quoteAccountId" name="quoteAccount" required>
            <option [ngValue]="''">Choose…</option>
            @for (a of approved(); track a.id) { <option [ngValue]="a.id">{{ a.companyName }}</option> }
          </select>
        </label>
        <label>Valid for (days) <input type="number" min="1" max="365" [(ngModel)]="quoteDays" name="quoteDays" /></label>
        <label>Terms <input [(ngModel)]="quoteTerms" name="quoteTerms" maxlength="2000" /></label>
        @for (line of quoteLines(); track $index) {
          <div class="biz__line">
            <app-product-picker [value]="line.productId ? [line.productId] : []" [maxItems]="1" (valueChange)="pickLineProduct($index, $event)" />
            <select [(ngModel)]="line.productVariantId" [name]="'lv' + $index" aria-label="Variant">
              <option value="">Variant…</option>
              @for (v of line.variants; track v.id) { <option [value]="v.id">{{ v.sku }}</option> }
            </select>
            <input type="number" min="1" [(ngModel)]="line.quantity" [name]="'lq' + $index" aria-label="Quantity" />
            <input type="number" min="0.01" step="0.01" [(ngModel)]="line.unitPriceUsd" [name]="'lp' + $index" placeholder="Price list" aria-label="Unit price (leave empty to use the price list)" />
          </div>
        }
        <div class="biz__actions">
          <button pButton type="button" severity="secondary" [text]="true" icon="pi pi-plus" label="Add line" (click)="addLine()"></button>
          <label class="biz__check"><input type="checkbox" [(ngModel)]="quoteSendNow" name="sendNow" /> Send to the customer now</label>
          <button pButton type="submit" label="Create quote" [disabled]="!quoteAccountId || !quoteReady()"></button>
        </div>
      </form>
    </p-dialog>

    <p-dialog [visible]="!!orderQuote()" (visibleChange)="!$event && orderQuote.set(null)" [modal]="true" [style]="{ width: '28rem', maxWidth: '95vw' }" header="Create order">
      @if (orderQuote(); as q) {
        <form class="biz__form" (submit)="$event.preventDefault(); createOrder(q)">
          <p>Quote {{ q.quoteNumber }} — {{ q.total.toFixed(2) }} USD</p>
          <label class="biz__check"><input type="checkbox" [(ngModel)]="paymentConfirmed" name="paid" /> Payment already received</label>
          <input [(ngModel)]="paymentRef" name="payref" placeholder="Payment reference" maxlength="200" />
          <button pButton type="submit" label="Create order"></button>
        </form>
      }
    </p-dialog>

    <p-dialog [visible]="!!payQuote()" (visibleChange)="!$event && payQuote.set(null)" [modal]="true" [style]="{ width: '28rem', maxWidth: '95vw' }" header="Confirm payment">
      @if (payQuote(); as q) {
        <form class="biz__form" (submit)="$event.preventDefault(); confirmPayment(q)">
          <p>Records the payment for quote {{ q.quoteNumber }} and releases the order to delivery.</p>
          <input [(ngModel)]="paymentRef" name="payref2" placeholder="Payment reference (required)" maxlength="200" required />
          <button pButton type="submit" label="Confirm payment" [disabled]="!paymentRef.trim()"></button>
        </form>
      }
    </p-dialog>
  `,
  styles: `
    .biz h3 { margin: 1.5rem 0 0.5rem; }
    .biz__toolbar { margin-bottom: 0.5rem; }
    .biz__table { width: 100%; border-collapse: collapse; font-size: 0.875rem; margin: 0.5rem 0 1rem; }
    .biz__table th, .biz__table td { padding: 0.5rem 0.6rem; border-bottom: 1px solid var(--color-border); text-align: start; vertical-align: top; }
    .biz__sub { display: block; font-size: 0.75rem; color: var(--color-text-secondary); }
    .biz__actions { display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: center; }
    .biz__form { display: grid; gap: 0.75rem; }
    .biz__form label { display: grid; gap: 0.25rem; font-size: 0.85rem; }
    .biz__form input, .biz__form select, .biz__toolbar select { min-height: 2.25rem; padding: 0 0.6rem; border: 1px solid var(--color-border); border-radius: 8px; background: transparent; color: inherit; }
    .biz__check { display: flex !important; align-items: center; gap: 0.5rem; }
    .biz__line { display: grid; grid-template-columns: 2fr 1fr 6rem 8rem; gap: 0.5rem; align-items: start; }
    .biz__error { color: var(--color-danger); }
  `,
})
export class AdminBusinessPageComponent implements OnInit {
  private readonly api = inject(ApiClientService);
  private readonly inventory = inject(InventoryApiService);
  private readonly permissions = inject(PermissionService);

  protected readonly breadcrumbs = adminBreadcrumbs({ label: 'ADMIN.NAV.BUSINESS' });
  protected readonly accounts = signal<readonly Account[]>([]);
  protected readonly prices = signal<readonly Price[]>([]);
  protected readonly quotes = signal<readonly Quote[]>([]);
  protected readonly error = signal<string | null>(null);

  protected readonly reasonFor = signal<{ account: Account; status: 'Rejected' | 'Suspended' } | null>(null);
  protected readonly settingsFor = signal<Account | null>(null);
  protected readonly priceOpen = signal(false);
  protected readonly priceVariants = signal<readonly ProductVariantDto[]>([]);
  protected readonly quoteOpen = signal(false);
  protected readonly quoteLines = signal<LineDraft[]>([]);
  protected readonly orderQuote = signal<Quote | null>(null);
  protected readonly payQuote = signal<Quote | null>(null);

  protected statusFilter = '';
  protected reason = '';
  protected repId = '';
  protected starsEligible = false;
  protected paymentConfirmed = false;
  protected paymentRef = '';
  protected quoteAccountId = '';
  protected quoteDays = 14;
  protected quoteTerms = '';
  protected quoteSendNow = true;
  protected priceDraft: { businessAccountId: string | null; productId: string; productVariantId: string | null; minQuantity: number; unitPriceUsd: number | null } = this.emptyPrice();

  protected canManage = () => this.permissions.hasPermission(PERMISSIONS.B2B.Manage);
  protected canApprove = () => this.permissions.hasPermission(PERMISSIONS.B2B.Approve);
  protected approved = () => this.accounts().filter((a) => a.status === 'Approved');

  ngOnInit(): void {
    void this.loadAll();
  }

  protected companyOf(id: string): string {
    return this.accounts().find((a) => a.id === id)?.companyName ?? id;
  }

  protected async loadAccounts(): Promise<void> {
    await this.run(async () => {
      this.accounts.set(await firstValueFrom(this.api.get<Account[]>(BUSINESS_API.accounts, { params: this.statusFilter ? { status: this.statusFilter } : {} })));
    });
  }

  protected askReason(account: Account, status: 'Rejected' | 'Suspended'): void {
    this.reason = '';
    this.reasonFor.set({ account, status });
  }

  protected async decide(account: Account, status: 'Approved' | 'Rejected' | 'Suspended', reason?: string): Promise<void> {
    await this.run(async () => {
      await firstValueFrom(this.api.post(BUSINESS_API.decision(account.id), { status, reason: reason?.trim() || null }));
      this.reasonFor.set(null);
      await this.loadAccounts();
    });
  }

  protected openSettings(account: Account): void {
    this.repId = account.salesRepUserId ?? '';
    this.starsEligible = account.starsEligible;
    this.settingsFor.set(account);
  }

  protected async saveSettings(account: Account): Promise<void> {
    await this.run(async () => {
      await firstValueFrom(this.api.put(BUSINESS_API.account(account.id), { salesRepUserId: this.repId.trim() || null, starsEligible: this.starsEligible }));
      this.settingsFor.set(null);
      await this.loadAccounts();
    });
  }

  protected openPrice(): void {
    this.priceDraft = this.emptyPrice();
    this.priceVariants.set([]);
    this.priceOpen.set(true);
  }

  protected async pickPriceProduct(ids: readonly string[]): Promise<void> {
    this.priceDraft.productId = ids.at(0) ?? '';
    this.priceDraft.productVariantId = null;
    this.priceVariants.set(this.priceDraft.productId ? await this.variantsOf(this.priceDraft.productId) : []);
  }

  protected async savePrice(): Promise<void> {
    await this.run(async () => {
      await firstValueFrom(this.api.post(BUSINESS_API.prices, { ...this.priceDraft, validFromUtc: null, validToUtc: null, isActive: true }));
      this.priceOpen.set(false);
      await this.loadPrices();
    });
  }

  protected async deletePrice(price: Price): Promise<void> {
    await this.run(async () => {
      await firstValueFrom(this.api.delete(BUSINESS_API.price(price.id)));
      await this.loadPrices();
    });
  }

  protected openQuote(): void {
    this.quoteAccountId = '';
    this.quoteTerms = '';
    this.quoteDays = 14;
    this.quoteSendNow = true;
    this.quoteLines.set([this.emptyLine()]);
    this.quoteOpen.set(true);
  }

  protected addLine(): void {
    this.quoteLines.update((lines) => [...lines, this.emptyLine()]);
  }

  protected async pickLineProduct(index: number, ids: readonly string[]): Promise<void> {
    const productId = ids.at(0) ?? '';
    const variants = productId ? await this.variantsOf(productId) : [];
    this.quoteLines.update((lines) => lines.map((l, i) => (i === index ? { ...l, productId, productVariantId: variants.length === 1 ? variants[0].id : '', variants } : l)));
  }

  protected quoteReady(): boolean {
    return this.quoteLines().length > 0 && this.quoteLines().every((l) => l.productId && l.productVariantId && l.quantity >= 1);
  }

  protected async saveQuote(): Promise<void> {
    await this.run(async () => {
      await firstValueFrom(
        this.api.post(BUSINESS_API.quotes, {
          accountId: this.quoteAccountId,
          validDays: this.quoteDays,
          terms: this.quoteTerms.trim() || null,
          sendNow: this.quoteSendNow,
          lines: this.quoteLines().map((l) => ({ productId: l.productId, productVariantId: l.productVariantId, quantity: l.quantity, unitPriceUsd: l.unitPriceUsd || null })),
        }),
      );
      this.quoteOpen.set(false);
      await this.loadQuotes();
    });
  }

  protected async sendQuote(quote: Quote): Promise<void> {
    await this.run(async () => {
      await firstValueFrom(this.api.post(BUSINESS_API.sendQuote(quote.id), {}));
      await this.loadQuotes();
    });
  }

  protected async createOrder(quote: Quote): Promise<void> {
    await this.run(async () => {
      await firstValueFrom(this.api.post(BUSINESS_API.quoteOrder(quote.id), { paymentConfirmed: this.paymentConfirmed, paymentReference: this.paymentRef.trim() || null }));
      this.orderQuote.set(null);
      this.paymentRef = '';
      this.paymentConfirmed = false;
      await this.loadQuotes();
    });
  }

  protected async confirmPayment(quote: Quote): Promise<void> {
    if (!quote.orderId) {
      return;
    }

    await this.run(async () => {
      await firstValueFrom(this.api.post(BUSINESS_API.confirmPayment(quote.orderId!), { reference: this.paymentRef.trim() }));
      this.payQuote.set(null);
      this.paymentRef = '';
    });
  }

  private async loadAll(): Promise<void> {
    await this.run(async () => {
      await Promise.all([this.loadAccountsInner(), this.loadPrices(), this.loadQuotes()]);
    });
  }

  private async loadAccountsInner(): Promise<void> {
    this.accounts.set(await firstValueFrom(this.api.get<Account[]>(BUSINESS_API.accounts)));
  }

  private async loadPrices(): Promise<void> {
    this.prices.set(await firstValueFrom(this.api.get<Price[]>(BUSINESS_API.prices)));
  }

  private async loadQuotes(): Promise<void> {
    this.quotes.set(await firstValueFrom(this.api.get<Quote[]>(BUSINESS_API.quotes)));
  }

  private async variantsOf(productId: string): Promise<readonly ProductVariantDto[]> {
    try {
      return await firstValueFrom(this.inventory.getProductVariants(productId));
    } catch {
      return [];
    }
  }

  private emptyPrice() {
    return { businessAccountId: null, productId: '', productVariantId: null, minQuantity: 1, unitPriceUsd: null };
  }

  private emptyLine(): LineDraft {
    return { productId: '', productVariantId: '', quantity: 1, unitPriceUsd: null, variants: [] };
  }

  private async run(action: () => Promise<void>): Promise<void> {
    this.error.set(null);
    try {
      await action();
    } catch (error) {
      this.error.set(error instanceof ApiError && error.message ? error.message : 'Something went wrong. Please try again.');
    }
  }
}
