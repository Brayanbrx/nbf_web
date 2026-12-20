import { Component, computed, input } from '@angular/core';
import { Availability } from './catalog-api';
import { AVAILABILITIES, labelOf } from './catalog-filters';

/** El estado se entiende por el texto; el color solo acompaña. */
@Component({
  selector: 'sp-availability',
  template: `
    <span
      class="text-sm font-medium"
      [class.text-success]="value() === 'AVAILABLE'"
      [class.text-warning]="value() === 'ON_REQUEST'"
      [class.text-danger]="value() === 'OUT_OF_STOCK'"
      >{{ label() }}</span
    >
  `,
})
export class AvailabilityLabel {
  readonly value = input.required<Availability>();
  protected readonly label = computed(() => labelOf(AVAILABILITIES, this.value()));
}
