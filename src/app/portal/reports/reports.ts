/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * FLOWIQ: internal product of IANEL Technologies.
 */
import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { ApiService } from '../api.service';
import { AuthService } from '../auth.service';
import { downloadCsv, fmtDate, fmtNum } from '../format';
import { Bucket, ItemFilter, Lookups, Summary, TYPE_INFO } from '../models';
import { CodeChip, StatusPill } from '../shared/item-bits';

type View = 'category' | 'status' | 'assignee' | 'product' | 'brand' | 'priority';

/**
 * The reports: totals; counts and effort by category (type), status, assigned employee, product, brand and priority;
 * items past their expected end date and not completed; what is due within a week; items in and closed per month.
 */
@Component({
  selector: 'app-reports',
  imports: [FormsModule, RouterLink, NgTemplateOutlet, ButtonModule, InputTextModule, SelectModule, CodeChip, StatusPill],
  template: `
    <div class="p-head">
      <div><h1>Reports</h1><p>Category, status, effort, assignee and date-expired views of the work items.</p></div>
      <div class="head-actions no-print"><p-button label="Print" icon="pi pi-print" severity="secondary" [outlined]="true" (onClick)="print()" /></div>
    </div>

    <section class="card no-print">
      <div class="toolbar" style="margin:0">
        <div class="pf"><label for="r-type">Category</label>
          <p-select inputId="r-type" [options]="lk()?.types ?? []" optionLabel="label" optionValue="value" [(ngModel)]="f.type" [showClear]="true" placeholder="All" (onChange)="load()" /></div>
        <div class="pf"><label for="r-prod">Product</label>
          <p-select inputId="r-prod" [options]="lk()?.products ?? []" optionLabel="name" optionValue="id" [(ngModel)]="f.productId" [showClear]="true" [filter]="true" placeholder="All" (onChange)="load()" /></div>
        @if (!auth.isBrand()) {
          <div class="pf"><label for="r-brand">Brand</label>
            <p-select inputId="r-brand" [options]="lk()?.brands ?? []" optionLabel="name" optionValue="id" [(ngModel)]="f.brandId" [showClear]="true" [filter]="true" placeholder="All" (onChange)="load()" /></div>
          <div class="pf"><label for="r-who">Assigned to</label>
            <p-select inputId="r-who" [options]="lk()?.assignees ?? []" optionLabel="name" optionValue="id" [(ngModel)]="f.assignedToId" [showClear]="true" [filter]="true" placeholder="Anyone" (onChange)="load()" /></div>
        }
        <div class="pf"><label for="r-from">Created between</label>
          <div class="date-range">
            <input pInputText type="date" id="r-from" [(ngModel)]="f.from" (change)="load()" aria-label="Created from" />
            <span aria-hidden="true">–</span>
            <input pInputText type="date" id="r-to" [(ngModel)]="f.to" [min]="f.from ?? ''" (change)="load()" aria-label="Created to" />
          </div></div>
      </div>
    </section>

    @if (s(); as s) {
      <div class="kpis">
        <div class="kpi"><b>{{ s.totals.total }}</b><small>Items</small></div>
        <div class="kpi"><b>{{ s.totals.open }}</b><small>Open</small></div>
        <div class="kpi ok"><b>{{ s.totals.closed }}</b><small>Closed</small></div>
        <div class="kpi bad"><b>{{ s.totals.overdue }}</b><small>Date expired, not done</small></div>
        <div class="kpi warn"><b>{{ s.totals.dueThisWeek }}</b><small>Due within 7 days</small></div>
        <div class="kpi"><b>{{ num(s.totals.effortPd) }}</b><small>Effort, all (PD)</small></div>
        <div class="kpi"><b>{{ num(s.totals.openEffortPd) }}</b><small>Effort still open (PD)</small></div>
        <div class="kpi bad"><b>{{ num(s.totals.overdueEffortPd) }}</b><small>Effort overdue (PD)</small></div>
      </div>

      <section class="card">
        <div class="views no-print" role="tablist">
          @for (v of views; track v.key) {
            @if (v.key !== 'brand' || !auth.isBrand()) {
              <button type="button" role="tab" [class.on]="view() === v.key" [attr.aria-selected]="view() === v.key" (click)="view.set(v.key)">{{ v.label }}</button>
            }
          }
          <span class="grow"></span>
          <p-button icon="pi pi-download" label="CSV" [text]="true" size="small" (onClick)="exportBuckets()" />
        </div>
        <ng-container *ngTemplateOutlet="bucketTable; context: { rows: buckets(), status: view() === 'status' }" />
      </section>

      <div class="grid-2 gap">
        <section class="card">
          <h2 class="card-title"><i class="pi pi-exclamation-triangle late"></i> Date expired, not completed ({{ s.overdue.length }})
            <span class="grow"></span><p-button icon="pi pi-download" [text]="true" size="small" ariaLabel="Export CSV" (onClick)="exportOverdue()" /></h2>
          <div class="table-wrap">
            <table class="tbl">
              <thead><tr><th>ID</th><th>Header</th><th>Status</th><th>Assigned to</th><th>Expected end</th><th class="num">Late by</th></tr></thead>
              <tbody>
                @for (o of s.overdue; track o.item.id) {
                  <tr><td><a [routerLink]="['/portal/item', o.item.code]"><app-code [code]="o.item.code" [type]="o.item.type" /></a></td>
                    <td>{{ o.item.header }}</td><td><app-status [status]="o.item.status" [label]="o.item.statusLabel" /></td>
                    <td>{{ o.item.assignedToName ?? 'Not assigned' }}</td><td class="nowrap">{{ date(o.item.expectedEndDate) }}</td>
                    <td class="num late">{{ o.daysOverdue }} d</td></tr>
                } @empty { <tr><td colspan="6" class="empty">Nothing past its end date.</td></tr> }
              </tbody>
            </table>
          </div>
        </section>
        <section class="card">
          <h2 class="card-title"><i class="pi pi-calendar"></i> Due within 7 days ({{ s.dueSoon.length }})</h2>
          <div class="table-wrap">
            <table class="tbl">
              <thead><tr><th>ID</th><th>Header</th><th>Status</th><th>Assigned to</th><th>Expected end</th></tr></thead>
              <tbody>
                @for (r of s.dueSoon; track r.id) {
                  <tr><td><a [routerLink]="['/portal/item', r.code]"><app-code [code]="r.code" [type]="r.type" /></a></td>
                    <td>{{ r.header }}</td><td><app-status [status]="r.status" [label]="r.statusLabel" /></td>
                    <td>{{ r.assignedToName ?? 'Not assigned' }}</td><td class="nowrap">{{ date(r.expectedEndDate) }}</td></tr>
                } @empty { <tr><td colspan="5" class="empty">Nothing due this week.</td></tr> }
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <section class="card gap">
        <h2 class="card-title"><i class="pi pi-chart-line"></i> Last six months: items raised and closed</h2>
        <div class="trend">
          @for (m of s.trend; track m.month) {
            <div class="col">
              <div class="pair">
                <span class="b in" [style.height.%]="pct(m.created, trendMax())" [title]="m.created + ' raised'"></span>
                <span class="b out" [style.height.%]="pct(m.closed, trendMax())" [title]="m.closed + ' closed'"></span>
              </div>
              <small>{{ monthLabel(m.month) }}</small><small class="muted">{{ m.created }} / {{ m.closed }}</small>
            </div>
          }
        </div>
        <p class="legend"><span class="dot in"></span> Raised <span class="dot out"></span> Closed</p>
      </section>
    }

    <ng-template #bucketTable let-rows="rows" let-status="status">
      <div class="table-wrap">
        <table class="tbl">
          <thead><tr><th>{{ viewLabel() }}</th><th class="barcol"></th><th class="num">Total</th><th class="num">Open</th><th class="num">Closed</th>
            <th class="num">Overdue</th><th class="num">Effort (PD)</th><th class="num">Open effort (PD)</th></tr></thead>
          <tbody>
            @for (b of rows; track b.key) {
              <tr>
                <td>@if (status) { <app-status [status]="$any(b.key)" [label]="b.label" /> } @else { {{ b.label }} }</td>
                <td class="barcol"><span class="bar-track" [title]="b.open + ' open, ' + b.closed + ' closed'">
                  <span class="bar-fill" [style.width.%]="pct(b.open, bucketMax())"></span>
                  <span class="bar-fill closed" [style.width.%]="pct(b.closed, bucketMax())"></span></span></td>
                <td class="num"><b>{{ b.total }}</b></td><td class="num">{{ b.open }}</td><td class="num">{{ b.closed }}</td>
                <td class="num" [class.late]="b.overdue > 0">{{ b.overdue }}</td>
                <td class="num">{{ num(b.effortPd) }}</td><td class="num">{{ num(b.openEffortPd) }}</td>
              </tr>
            } @empty { <tr><td colspan="8" class="empty">No items match.</td></tr> }
          </tbody>
        </table>
      </div>
    </ng-template>
  `,
  styles: `
    .kpis { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 12px; margin: 18px 0; }
    .kpi { background: #fff; border: 1px solid var(--line); border-left: 4px solid var(--brand); border-radius: 12px; padding: 12px 14px; }
    .kpi.ok { border-left-color: var(--ok); } .kpi.bad { border-left-color: var(--bad); } .kpi.warn { border-left-color: var(--warn); }
    .kpi b { display: block; font: 800 1.35rem/1.15 var(--display); color: var(--pine); }
    .kpi small { color: var(--muted); font-size: .76rem; }
    .views { display: flex; gap: 4px; flex-wrap: wrap; align-items: center; margin-bottom: 12px; }
    .views button { border: 1px solid var(--line); background: #fff; border-radius: 99px; padding: 6px 14px; font: 600 .82rem var(--body); color: var(--muted); cursor: pointer; }
    .views button.on { background: var(--brand-soft); border-color: var(--brand-line); color: var(--brand-dark); }
    .barcol { width: 32%; min-width: 120px; }
    .barcol .bar-track { display: flex; }
    .gap { margin-top: 18px; }
    .card-title .grow { flex: 1; }
    .trend { display: grid; grid-template-columns: repeat(6, 1fr); gap: 12px; align-items: end; height: 190px; }
    .col { display: grid; justify-items: center; gap: 4px; height: 100%; grid-template-rows: 1fr auto auto; }
    .pair { display: flex; gap: 4px; align-items: flex-end; height: 100%; }
    .b { width: 18px; border-radius: 5px 5px 0 0; min-height: 2px; }
    .b.in { background: var(--gradient); } .b.out { background: #6fcf97; }
    .col small { font-size: .74rem; }
    .legend { margin: 12px 0 0; font-size: .76rem; color: var(--muted); display: flex; gap: 8px; align-items: center; }
    .dot { width: 9px; height: 9px; border-radius: 50%; display: inline-block; }
    .dot.in { background: var(--brand); } .dot.out { background: #6fcf97; margin-left: 8px; }
  `,
})
export class ReportsPage {
  private readonly api = inject(ApiService);
  protected readonly auth = inject(AuthService);
  protected readonly lk = signal<Lookups | null>(null);
  protected readonly s = signal<Summary | null>(null);
  protected readonly view = signal<View>('category');
  protected f: ItemFilter = {};
  protected readonly date = fmtDate;
  protected readonly num = fmtNum;
  protected readonly views: { key: View; label: string }[] = [
    { key: 'category', label: 'By category' }, { key: 'status', label: 'By status' }, { key: 'assignee', label: 'By employee' },
    { key: 'product', label: 'By product' }, { key: 'brand', label: 'By brand' }, { key: 'priority', label: 'By priority' },
  ];
  protected readonly viewLabel = computed(() => ({ category: 'Category', status: 'Status', assignee: 'Assigned to', product: 'Product', brand: 'Brand', priority: 'Priority' })[this.view()]);
  protected readonly buckets = computed<Bucket[]>(() => {
    const s = this.s();
    if (!s) return [];
    return ({ category: s.byType, status: s.byStatus, assignee: s.byAssignee, product: s.byProduct, brand: s.byBrand, priority: s.byPriority })[this.view()];
  });
  protected readonly bucketMax = computed(() => this.buckets().reduce((m, b) => Math.max(m, b.total), 0));
  protected readonly trendMax = computed(() => (this.s()?.trend ?? []).reduce((m, t) => Math.max(m, t.created, t.closed), 0));

  constructor() {
    this.api.lookups().subscribe((l) => this.lk.set(l));
    this.load();
  }

  protected load(): void {
    this.api.summary(this.f).subscribe((s) => this.s.set(s));
  }

  protected pct(v: number, of: number): number {
    return of ? (v / of) * 100 : 0;
  }

  protected monthLabel(m: string): string {
    const [y, mo] = m.split('-').map(Number);
    return new Date(y, mo - 1, 1).toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
  }

  protected exportBuckets(): void {
    downloadCsv(`flowiq-report-${this.view()}.csv`, [this.viewLabel(), 'Total', 'Open', 'Closed', 'Overdue', 'Effort (PD)', 'Open effort (PD)'],
      this.buckets().map((b) => [this.view() === 'category' ? TYPE_INFO[b.key as keyof typeof TYPE_INFO]?.label ?? b.label : b.label,
        b.total, b.open, b.closed, b.overdue, b.effortPd, b.openEffortPd]));
  }

  protected exportOverdue(): void {
    downloadCsv('flowiq-overdue.csv', ['ID', 'Header', 'Status', 'Product', 'Brand', 'Assigned to', 'Expected end', 'Days late', 'Effort (PD)'],
      (this.s()?.overdue ?? []).map((o) => [o.item.code, o.item.header, o.item.statusLabel, o.item.productName, o.item.brandName,
        o.item.assignedToName, o.item.expectedEndDate, o.daysOverdue, o.item.expectedEffortPd]));
  }

  protected print(): void {
    window.print();
  }
}
