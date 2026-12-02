/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * FLOWIQ: internal product of IANEL Technologies.
 */
import { Component, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';
import { ApiService } from './api.service';

/**
 * An image of a document, fetched with the login token (an <img src> could not send it) and shown from a local
 * object URL, released again when the image leaves the page.
 */
@Component({
  selector: 'app-secure-image',
  template: `
    @if (url(); as u) {
      <img [src]="u" [alt]="alt()" loading="lazy" (click)="open()" />
    } @else if (failed()) {
      <span class="ph">Image could not be loaded</span>
    } @else {
      <span class="ph">Loading image…</span>
    }
  `,
  styles: `
    :host { display: block; }
    img { display: block; max-width: 100%; max-height: 520px; margin: 0 auto; border-radius: 8px; cursor: zoom-in; background: #fff; }
    .ph { display: grid; place-items: center; min-height: 120px; color: var(--muted); font-size: .85rem; background: var(--brand-softer); border-radius: 8px; }
  `,
})
export class SecureImage {
  private readonly api = inject(ApiService);
  readonly documentId = input.required<number>();
  readonly assetId = input.required<number>();
  readonly alt = input('');
  protected readonly url = signal<string | null>(null);
  protected readonly failed = signal(false);

  constructor() {
    // only the document and image ids are watched; the download itself is untracked
    effect((onCleanup) => {
      const documentId = this.documentId();
      const assetId = this.assetId();
      const sub = untracked(() => this.api.assetBlob(documentId, assetId).subscribe({
        next: (blob) => {
          const old = untracked(this.url);
          if (old) URL.revokeObjectURL(old);
          this.url.set(URL.createObjectURL(blob));
        },
        error: () => this.failed.set(true),
      }));
      onCleanup(() => sub.unsubscribe());
    });
    inject(DestroyRef).onDestroy(() => {
      const u = this.url();
      if (u) URL.revokeObjectURL(u);
    });
  }

  protected open(): void {
    const u = this.url();
    if (u) window.open(u, '_blank', 'noopener');
  }
}
