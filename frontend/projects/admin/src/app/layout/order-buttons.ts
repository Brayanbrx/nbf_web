import {
  Component,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
} from '@angular/core';

/** Subir y bajar un elemento de una lista: funciona igual con teclado, ratón y pantalla táctil. */
@Component({
  selector: 'spa-order-buttons',
  host: { class: 'flex gap-1' },
  template: `
    <button
      type="button"
      class="btn btn-secondary px-3 aria-disabled:cursor-not-allowed aria-disabled:opacity-60"
      [attr.aria-label]="'Subir ' + name()"
      [attr.aria-disabled]="first()"
      (click)="move($event, -1)"
    >
      ↑
    </button>
    <button
      type="button"
      class="btn btn-secondary px-3 aria-disabled:cursor-not-allowed aria-disabled:opacity-60"
      [attr.aria-label]="'Bajar ' + name()"
      [attr.aria-disabled]="last()"
      (click)="move($event, 1)"
    >
      ↓
    </button>
  `,
})
export class OrderButtons {
  readonly name = input.required<string>();
  readonly index = input.required<number>();
  readonly count = input.required<number>();
  readonly moved = output<-1 | 1>();

  protected readonly first = computed(() => this.index() === 0);
  protected readonly last = computed(() => this.index() === this.count() - 1);
  private pressed: HTMLElement | null = null;

  constructor() {
    const injector = inject(Injector);
    // Al mover el elemento en la página, el navegador puede quitar el foco del botón pulsado.
    effect(() => {
      this.index();
      const button = this.pressed;
      this.pressed = null;
      if (button) {
        afterNextRender(
          () => {
            if (document.activeElement === document.body) {
              button.focus();
            }
          },
          { injector },
        );
      }
    });
  }

  protected move(event: Event, step: -1 | 1): void {
    if (!(step === -1 ? this.first() : this.last())) {
      this.pressed = event.currentTarget as HTMLElement;
      this.moved.emit(step);
    }
  }
}
