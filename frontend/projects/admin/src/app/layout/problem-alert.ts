import { Component, input, output } from '@angular/core';
import { Problem } from 'shared';

/** Error de una operación: qué pasó, qué falta y, si otra persona editó lo mismo, cómo seguir. */
@Component({
  selector: 'spa-problem-alert',
  template: `
    @if (problem(); as error) {
      <div class="alert alert-error" role="alert">
        <p>{{ error.detail }}</p>
        @if (error.fieldErrors.length) {
          <ul class="mt-1 list-disc pl-5">
            @for (item of error.fieldErrors; track item.field) {
              <li>{{ item.message }}</li>
            }
          </ul>
        }
        @if (error.code === 'STALE_VERSION') {
          <button type="button" class="btn-link" (click)="reload.emit()">Recargar datos</button>
        }
      </div>
    }
  `,
})
export class ProblemAlert {
  readonly problem = input.required<Problem | null>();
  readonly reload = output<void>();
}
