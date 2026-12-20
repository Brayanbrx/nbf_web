import { Component, computed, inject } from '@angular/core';
import { Site } from '../../core/site';

/** Es una secuencia de verdad: por eso los números. Los pasos se escriben en el panel. */
@Component({
  selector: 'sp-buy-steps',
  host: { class: 'block' },
  template: `
    <ol class="grid gap-x-8 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
      @for (step of steps(); track $index) {
        <li class="flex gap-4 lg:block">
          <span class="w-9 shrink-0 text-5xl leading-none font-extrabold text-primary lg:block">{{
            $index + 1
          }}</span>
          <div class="lg:mt-4">
            <h3 class="text-xl font-bold">{{ step.title }}</h3>
            <p class="mt-1 max-w-prose">{{ step.text }}</p>
          </div>
        </li>
      }
    </ol>
  `,
})
export class BuySteps {
  private readonly site = inject(Site);
  protected readonly steps = computed(() => this.site.texts().steps);
}
