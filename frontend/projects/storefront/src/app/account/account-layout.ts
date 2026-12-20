import { Component, input } from '@angular/core';

/** Marco sobrio de las pantallas de cuenta. */
@Component({
  selector: 'sp-account-layout',
  template: `
    <div class="mx-auto w-full px-4 py-8 sm:py-12" [class]="wide() ? 'max-w-3xl' : 'max-w-md'">
      <h1 class="text-headline font-bold text-primary">{{ heading() }}</h1>
      <div class="mt-6"><ng-content /></div>
    </div>
  `,
})
export class AccountLayout {
  readonly heading = input.required<string>();
  readonly wide = input(false);
}
