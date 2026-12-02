/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * FLOWIQ: internal product of IANEL Technologies.
 */
import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MenuItem } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { InputTextModule } from 'primeng/inputtext';
import { MenuModule } from 'primeng/menu';
import { MultiSelectModule } from 'primeng/multiselect';
import { SelectModule } from 'primeng/select';
import { ApiService } from '../api.service';
import { AuthService } from '../auth.service';
import { downloadCsv, fmtDate, fmtNum, saveBlob } from '../format';
import { ItemDraft, ItemFilter, ItemRow, ItemType, Lookups, TYPE_INFO } from '../models';
import { CodeChip, PriorityTag, StatusPill } from '../shared/item-bits';
import { DraftStore } from './draft-store';
import { PdfDialog } from './pdf-dialog';

type SortKey = 'code' | 'header' | 'productName' | 'brandName' | 'statusLabel' | 'priority' | 'assignedToName' | 'expectedEndDate' | 'expectedEffortPd' | 'createdAt';
const PRIORITY_ORDER = { LOW: 0, MEDIUM: 1, HIGH: 2, CRITICAL: 3 };

/** Items of one type (or all types), filtered by product, brand, status, assignee, dates; new by hand or from a PDF. */
@Component({
  selector: 'app-item-list',
  imports: [FormsModule, RouterLink, ButtonModule, CheckboxModule, InputTextModule, MenuModule, MultiSelectModule, SelectModule,
    CodeChip, StatusPill, PriorityTag, PdfDialog],
  template: `
    <div class="p-head">
      <div><h1>{{ title() }}</h1><p>{{ subtitle() }}</p></div>
      <div class="head-actions">
        <p-button label="Export" icon="pi pi-download" severity="secondary" [outlined]="true" (onClick)="export()" [disabled]="!sorted().length" />
        @if (newTypes().length) {
          <p-button label="Download format" icon="pi pi-file-word" severity="secondary" [outlined]="true" (onClick)="formatMenu.toggle($event)" />
          <p-menu #formatMenu [model]="formatItems()" [popup]="true" appendTo="body" />
          <p-button label="Read from PDF" icon="pi pi-file-import" severity="secondary" [outlined]="true" (onClick)="pdfOpen.set(true)" />
          @if (fixedType(); as t) {
            <p-button [label]="'New ' + info[t].label.toLowerCase()" icon="pi pi-plus" [routerLink]="['/portal/items', t, 'new']" />
          } @else {
            <p-button label="New item" icon="pi pi-plus" (onClick)="newMenu.toggle($event)" />
            <p-menu #newMenu [model]="newItems()" [popup]="true" appendTo="body" />
          }
        }
      </div>
    </div>

    <section class="card">
      <form class="toolbar" (ngSubmit)="load()">
        <div class="pf wide"><label for="f-q">Search</label>
          <input pInputText id="f-q" name="q" [(ngModel)]="f.q" placeholder="Code or header" /></div>
        @if (!fixedType()) {
          <div class="pf"><label for="f-type">Type</label>
            <p-select inputId="f-type" name="type" [options]="lk()?.types ?? []" optionLabel="label" optionValue="value" [(ngModel)]="f.type"
                      [showClear]="true" placeholder="All types" (onChange)="load()" /></div>
        }
        @if (!auth.isBrand()) {
          <div class="pf"><label for="f-brand">Brand</label>
            <p-select inputId="f-brand" name="brand" [options]="lk()?.brands ?? []" optionLabel="name" optionValue="id" [ngModel]="f.brandId"
                      (ngModelChange)="brandChanged($event)" [showClear]="true" [filter]="true" placeholder="All" /></div>
        }
        <div class="pf"><label for="f-prod">Product</label>
          <p-select inputId="f-prod" name="prod" [options]="productOptions()" optionLabel="name" optionValue="id" [(ngModel)]="f.productId"
                    [showClear]="true" [filter]="true" placeholder="All" (onChange)="load()" /></div>
        @if (!auth.isBrand()) {
          <div class="pf"><label for="f-who">Assigned to</label>
            <p-select inputId="f-who" name="who" [options]="assigneeOptions()" optionLabel="name" optionValue="id" [(ngModel)]="who"
                      [showClear]="true" [filter]="true" placeholder="Anyone" (onChange)="load()" /></div>
        }
        <div class="pf"><label for="f-st">Status</label>
          <p-multiselect inputId="f-st" name="st" [options]="lk()?.statuses ?? []" optionLabel="label" optionValue="value" [(ngModel)]="f.statuses"
                         placeholder="Any" [maxSelectedLabels]="2" selectedItemsLabel="{0} statuses" (onChange)="load()" display="comma" /></div>
        <div class="pf"><label for="f-from">Created between</label>
          <div class="date-range">
            <input pInputText type="date" id="f-from" name="from" [(ngModel)]="f.from" (change)="load()" aria-label="Created from" />
            <span aria-hidden="true">–</span>
            <input pInputText type="date" id="f-to" name="to" [(ngModel)]="f.to" [min]="f.from ?? ''" (change)="load()" aria-label="Created to" />
          </div></div>
        <div class="checks">
          <label class="check"><p-checkbox name="open" [(ngModel)]="f.open" [binary]="true" (onChange)="load()" /> Open only</label>
          <label class="check"><p-checkbox name="late" [(ngModel)]="f.overdue" [binary]="true" (onChange)="load()" /> Overdue only</label>
        </div>
        <p-button type="submit" icon="pi pi-search" label="Search" />
        <p-button icon="pi pi-filter-slash" [text]="true" severity="secondary" ariaLabel="Clear filters" (onClick)="clear()" />
      </form>

      <div class="table-wrap">
        <table class="tbl">
          <thead><tr>
            @for (c of columns; track c.key) {
              <th class="sortable" [class.num]="c.num" (click)="sortBy(c.key)" [attr.aria-sort]="sort().key === c.key ? (sort().asc ? 'ascending' : 'descending') : null">
                {{ c.label }} @if (sort().key === c.key) { <i class="pi" [class.pi-sort-amount-up-alt]="sort().asc" [class.pi-sort-amount-down]="!sort().asc"></i> }
              </th>
            }
          </tr></thead>
          <tbody>
            @for (r of sorted(); track r.id) {
              <tr class="row-link" tabindex="0" (click)="open(r)" (keydown.enter)="open(r)">
                <td><app-code [code]="r.code" [type]="r.type" /></td>
                <td class="title-cell"><b>{{ r.header }}</b>
                  @if (r.featureCode) { <div class="muted small">in {{ r.featureCode }}</div> }</td>
                <td>{{ r.productName }}</td>
                <td>{{ r.brandName }}</td>
                <td><app-status [status]="r.status" [label]="r.statusLabel" /></td>
                <td><app-priority [priority]="r.priority" /></td>
                <td>{{ r.assignedToName ?? '' }}</td>
                <td class="nowrap" [class.late]="r.overdue">{{ date(r.expectedEndDate) }}</td>
                <td class="num">{{ num(r.expectedEffortPd) }}</td>
                <td class="nowrap muted">{{ date(r.createdAt) }}<div class="small">{{ r.createdByName }}</div></td>
              </tr>
            } @empty {
              <tr><td colspan="10" class="empty">{{ loading() ? 'Loading…' : 'No items match.' }}</td></tr>
            }
          </tbody>
          @if (sorted().length) {
            <tfoot><tr><td colspan="8">{{ sorted().length }} item{{ sorted().length === 1 ? '' : 's' }} · {{ overdueCount() }} overdue</td>
              <td class="num">{{ num(totalEffort()) }}</td><td></td></tr></tfoot>
          }
        </table>
      </div>
    </section>

    <app-pdf-dialog [(visible)]="pdfOpen" [types]="newTypesOptions()" [defaultType]="fixedType() ?? 'BUG'" (done)="fromPdf($event)" />
  `,
  styles: `
    .checks { display: grid; gap: 4px; padding-bottom: 4px; }
    th i { font-size: .7rem; margin-left: 4px; }
  `,
})
export class ItemListPage {
  private readonly api = inject(ApiService);
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly drafts = inject(DraftStore);
  readonly type = input<string>('ALL');

  protected readonly info = TYPE_INFO;
  protected readonly lk = signal<Lookups | null>(null);
  protected readonly rows = signal<ItemRow[]>([]);
  protected readonly loading = signal(true);
  protected readonly pdfOpen = signal(false);
  protected readonly sort = signal<{ key: SortKey; asc: boolean }>({ key: 'createdAt', asc: false });
  protected f: ItemFilter = { open: false };
  protected who: number | 'NONE' | null = null;
  protected readonly date = fmtDate;
  protected readonly num = fmtNum;

  protected readonly columns: { key: SortKey; label: string; num?: boolean }[] = [
    { key: 'code', label: 'ID' }, { key: 'header', label: 'Header' }, { key: 'productName', label: 'Product' },
    { key: 'brandName', label: 'Brand' }, { key: 'statusLabel', label: 'Status' }, { key: 'priority', label: 'Priority' },
    { key: 'assignedToName', label: 'Assigned to' }, { key: 'expectedEndDate', label: 'Expected end' },
    { key: 'expectedEffortPd', label: 'Effort (PD)', num: true }, { key: 'createdAt', label: 'Created' },
  ];

  protected readonly fixedType = computed(() => (this.type() && this.type() !== 'ALL' ? (this.type() as ItemType) : null));
  protected readonly title = computed(() => (this.fixedType() ? TYPE_INFO[this.fixedType()!].plural : 'All work items'));
  protected readonly subtitle = computed(() => {
    const t = this.fixedType();
    return t ? `${TYPE_INFO[t].prefix}1, ${TYPE_INFO[t].prefix}2 … numbered as they are created.` : 'Features, requirements, bugs, stories and release tracks.';
  });
  protected readonly newTypesOptions = computed(() => this.lk()?.types ?? []);
  protected readonly newTypes = computed(() => {
    const t = this.fixedType();
    return this.newTypesOptions().filter((o) => !t || o.value === t);
  });
  protected readonly newItems = computed<MenuItem[]>(() =>
    this.newTypes().map((t) => ({ label: `${t.label} (${t.prefix})`, icon: 'pi ' + TYPE_INFO[t.value].icon, routerLink: ['/portal/items', t.value, 'new'] })));
  /** The brand picked in the filter (a brand login: its own): narrows the product and assignee choices. */
  private readonly brandFilter = signal<number | null>(null);
  private readonly effectiveBrand = computed(() => (this.auth.isBrand() ? (this.lk()?.myBrandId ?? null) : this.brandFilter()));
  protected readonly productOptions = computed(() => {
    const all = this.lk()?.products ?? [];
    const b = this.lk()?.brands.find((x) => x.id === this.effectiveBrand());
    return b && b.productIds.length ? all.filter((p) => b.productIds.includes(p.id)) : all;
  });
  /** Word and PDF format for each category the person may raise (only this list's category on a single-type list). */
  protected readonly formatItems = computed<MenuItem[]>(() => {
    const one = (t: ItemType, label: string): MenuItem[] => [
      { label: label + ' - Word (to fill in)', icon: 'pi pi-file-word', command: () => this.downloadFormat(t, 'docx') },
      { label: label + ' - PDF', icon: 'pi pi-file-pdf', command: () => this.downloadFormat(t, 'pdf') },
    ];
    const types = this.newTypes();
    if (types.length === 1) return one(types[0].value, types[0].label);
    return types.map((t) => ({ label: t.label + ' (' + t.prefix + ')', items: one(t.value, t.label) }));
  });

  protected readonly assigneeOptions = computed(() => {
    const brand = this.effectiveBrand();
    const people = (this.lk()?.assignees ?? [])
      .filter((u) => !brand || u.role === 'OWNER' || u.role === 'ADMIN' || u.brandIds.includes(brand));
    return [{ id: 'NONE', name: '— Not assigned —' }, ...people];
  });
  protected readonly sorted = computed(() => {
    const { key, asc } = this.sort();
    const rows = [...this.rows()];
    const val = (r: ItemRow): string | number => {
      if (key === 'priority') return PRIORITY_ORDER[r.priority];
      if (key === 'code') return r.type + String(Number(r.code.replace(/\D/g, ''))).padStart(8, '0');
      const v = r[key];
      return v === null || v === undefined ? '' : typeof v === 'number' ? v : String(v).toLowerCase();
    };
    rows.sort((a, b) => {
      const x = val(a), y = val(b);
      const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y));
      return asc ? c : -c;
    });
    return rows;
  });
  protected readonly overdueCount = computed(() => this.sorted().filter((r) => r.overdue).length);
  protected readonly totalEffort = computed(() => this.sorted().reduce((s, r) => s + (Number(r.expectedEffortPd) || 0), 0));

  constructor() {
    this.api.lookups().subscribe((l) => this.lk.set(l));
    // a new list type (Bugs → Features...): fresh filters and a fresh load. Only the type is watched.
    effect(() => {
      this.fixedType();
      untracked(() => {
        this.f = { open: false };
        this.brandFilter.set(null);
        this.who = null;
        this.load();
      });
    });
  }

  protected load(): void {
    this.loading.set(true);
    const filter: ItemFilter = {
      ...this.f,
      type: this.fixedType() ?? this.f.type,
      assignedToId: typeof this.who === 'number' ? this.who : null,
      unassigned: this.who === 'NONE',
    };
    this.api.items(filter).subscribe({
      next: (r) => {
        this.rows.set(r);
        this.loading.set(false);
      },
      error: () => {
        this.rows.set([]);
        this.loading.set(false);
      },
    });
  }

  protected clear(): void {
    this.f = { open: false };
    this.who = null;
    this.brandFilter.set(null);
    this.load();
  }

  /** Brand first: a product or person not of that brand drops out of the filter. */
  protected brandChanged(id: number | null): void {
    this.f.brandId = id;
    this.brandFilter.set(id);
    if (this.f.productId && !this.productOptions().some((p) => p.id === this.f.productId)) this.f.productId = null;
    if (typeof this.who === 'number' && !this.assigneeOptions().some((u) => u.id === this.who)) this.who = null;
    this.load();
  }

  protected sortBy(key: SortKey): void {
    const s = this.sort();
    this.sort.set({ key, asc: s.key === key ? !s.asc : key !== 'createdAt' });
  }

  protected open(r: ItemRow): void {
    this.router.navigate(['/portal/item', r.code]);
  }

  protected fromPdf(d: ItemDraft): void {
    this.drafts.draft.set(d);
    this.router.navigate(['/portal/items', d.draft.type ?? this.fixedType() ?? 'BUG', 'new']);
  }

  protected downloadFormat(type: ItemType, format: 'docx' | 'pdf'): void {
    this.api.itemFormat(type, format).subscribe({
      next: (b) => saveBlob(b, 'FLOWIQ-format-' + TYPE_INFO[type].label.toLowerCase().replace(/ /g, '-') + '.' + format),
    });
  }

  protected export(): void {
    downloadCsv(`flowiq-${(this.fixedType() ?? 'items').toLowerCase()}.csv`,
      ['ID', 'Type', 'Header', 'Product', 'Brand', 'Feature', 'Status', 'Priority', 'Assigned to', 'Expected start', 'Expected end',
        'Effort (PD)', 'Overdue', 'Created', 'Created by', 'Source'],
      this.sorted().map((r) => [r.code, TYPE_INFO[r.type].label, r.header, r.productName, r.brandName, r.featureCode, r.statusLabel,
        r.priority, r.assignedToName, r.expectedStartDate, r.expectedEndDate, r.expectedEffortPd, r.overdue ? 'Yes' : '',
        r.createdAt?.slice(0, 10), r.createdByName, r.source]));
  }
}

