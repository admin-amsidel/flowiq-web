/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * FLOWIQ: internal product of IANEL Technologies.
 */
import { Component, input } from '@angular/core';
import { ItemStatus, ItemType, Priority } from '../models';

/** The item code chip (FT3, BG12...), coloured by type. */
@Component({
  selector: 'app-code',
  template: `<span class="code t-{{ type() }}">{{ code() }}</span>`,
})
export class CodeChip {
  readonly code = input.required<string>();
  readonly type = input.required<ItemType>();
}

/** The status pill, coloured by status. */
@Component({
  selector: 'app-status',
  template: `<span class="st s-{{ status() }}">{{ label() }}</span>`,
})
export class StatusPill {
  readonly status = input.required<ItemStatus>();
  readonly label = input.required<string>();
}

@Component({
  selector: 'app-priority',
  template: `<span class="pri p-{{ priority() }}">{{ priority() }}</span>`,
})
export class PriorityTag {
  readonly priority = input.required<Priority>();
}
