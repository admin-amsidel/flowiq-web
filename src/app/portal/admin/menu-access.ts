/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * FLOWIQ: internal product of IANEL Technologies.
 */
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import { ApiService } from '../api.service';
import { apiProblem, AuthService } from '../auth.service';
import { MenuDef, Role, ROLE_LABELS, User } from '../models';

/**
 * Checkpoint menu control: which menus each role, or one user, may open. A ticked menu gives its sub-menus (except
 * "own tick" ones such as Evaluate & assign); a user with ticks of their own gets only those. Admins have everything.
 */
@Component({
  selector: 'app-menu-access',
  imports: [FormsModule, ButtonModule, CheckboxModule, SelectModule, SelectButtonModule],
  template: `
    <div class="p-head"><div><h1>Menu access</h1><p>Tick what a role or a person may open. Every page and its API checks these checkpoints. Owners and admins always have everything.</p></div></div>
    <section class="card">
      <div class="toolbar">
        <p-selectbutton [options]="kinds" optionLabel="label" optionValue="value" [ngModel]="kind()" (ngModelChange)="kind.set($event); key.set(null)" [allowEmpty]="false" />
        @if (kind() === 'ROLE') {
          <p-select [options]="roles" optionLabel="label" optionValue="value" [ngModel]="key()" (ngModelChange)="pick($event)" placeholder="Choose a role" />
        } @else {
          <p-select [options]="users()" optionLabel="name" optionValue="userId" [ngModel]="key()" (ngModelChange)="pick($event)" [filter]="true" placeholder="Choose a user" />
        }
        <label class="check"><p-checkbox [ngModel]="all()" (ngModelChange)="all.set($event)" [binary]="true" [disabled]="!key()" /> Every menu</label>
        <span class="grow"></span>
        <p-button label="Save" icon="pi pi-check" [disabled]="!key() || !auth.isAdmin()" (onClick)="save()" />
      </div>
      @if (kind() === 'USER' && key()) { <p class="muted small">No ticks for a user = they get their role's menus.</p> }
      @if (key() && !all()) {
        <div class="tree">
          @for (top of tops(); track top.code) {
            <div class="branch">
              <label class="check top"><p-checkbox [ngModel]="has(top)" (ngModelChange)="toggle(top, $event)" [binary]="true" />
                <i class="pi {{ top.icon }}"></i> {{ top.name }} <small class="muted">#{{ top.checkpoint }}</small></label>
              @for (c of childrenOf(top); track c.code) {
                <label class="check child" [title]="c.description"><p-checkbox [ngModel]="has(c) || (has(top) && !ownTick(c))" (ngModelChange)="toggle(c, $event)"
                  [binary]="true" [disabled]="has(top) && !ownTick(c)" /> {{ c.name }} <small class="muted">#{{ c.checkpoint }}</small>
                  @if (ownTick(c)) { <span class="badge warn">own tick</span> }</label>
              }
            </div>
          }
        </div>
      }
    </section>
  `,
  styles: `
    .tree { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 16px; }
    .branch { display: grid; gap: 6px; padding: 12px; border: 1px solid var(--line); border-radius: 10px; }
    .top { font-weight: 700; } .top i { color: var(--brand); }
    .child { padding-left: 26px; font-size: .88rem; }
  `,
})
export class MenuAccessPage {
  private readonly api = inject(ApiService);
  protected readonly auth = inject(AuthService);
  private readonly toast = inject(MessageService);
  protected readonly kinds = [{ label: 'By role', value: 'ROLE' }, { label: 'For one user', value: 'USER' }];
  protected readonly roles = (['MANAGER', 'DEVELOPER', 'TESTER', 'BRAND'] as Role[]).map((r) => ({ value: r, label: ROLE_LABELS[r] }));
  protected readonly defs = signal<MenuDef[]>([]);
  protected readonly users = signal<User[]>([]);
  protected readonly kind = signal<'ROLE' | 'USER'>('ROLE');
  protected readonly key = signal<string | null>(null);
  protected readonly ticks = signal<Set<string>>(new Set());
  protected readonly all = signal(false);
  protected readonly tops = computed(() => this.defs().filter((d) => !d.parent));
  private readonly own = new Set(['ITEM_EVALUATE']);

  constructor() {
    this.api.menuDefs().subscribe((d) => this.defs.set(d));
    this.api.users().subscribe({ next: (u) => this.users.set(u.filter((x) => x.role !== 'ADMIN' && x.role !== 'OWNER')), error: () => this.users.set([]) });
  }

  protected childrenOf(d: MenuDef): MenuDef[] {
    return this.defs().filter((c) => c.parent === d.code);
  }

  protected ownTick(d: MenuDef): boolean {
    return this.own.has(d.code);
  }

  protected has(d: MenuDef): boolean {
    return this.ticks().has(String(d.checkpoint));
  }

  protected pick(key: string): void {
    this.key.set(key);
    this.api.ticks(this.kind(), key).subscribe((t) => {
      this.all.set(t.checkpoints.includes('*'));
      this.ticks.set(new Set(t.checkpoints.filter((c) => c !== '*')));
    });
  }

  protected toggle(d: MenuDef, on: boolean): void {
    const s = new Set(this.ticks());
    if (on) s.add(String(d.checkpoint));
    else s.delete(String(d.checkpoint));
    if (on && !d.parent) this.childrenOf(d).filter((c) => !this.ownTick(c)).forEach((c) => s.delete(String(c.checkpoint)));
    this.ticks.set(s);
  }

  protected save(): void {
    const list = this.all() ? ['*'] : [...this.ticks()];
    this.api.saveTicks(this.kind(), this.key()!, list).subscribe({
      next: () => this.toast.add({ severity: 'success', summary: 'Menu access saved', detail: 'It applies at their next page load.' }),
      error: (e) => this.toast.add({ severity: 'error', summary: apiProblem(e).message }),
    });
  }
}
