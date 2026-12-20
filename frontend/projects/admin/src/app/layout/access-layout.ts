import { Component, input } from '@angular/core';

/** Marco de las pantallas sin menú: acceso y cambio obligatorio de contraseña. */
@Component({
  selector: 'spa-access-layout',
  template: `
    <main class="grid min-h-dvh place-items-center px-4 py-10">
      <section class="card w-full max-w-md sm:p-8">
        <img
          src="brand/logo.svg"
          alt="Salud Plena Bolivia"
          width="144"
          height="109"
          class="mx-auto h-auto w-32"
        />
        <h1 class="mt-6 text-center text-xl font-semibold text-primary">{{ heading() }}</h1>
        <div class="mt-6"><ng-content /></div>
      </section>
    </main>
  `,
})
export class AccessLayout {
  readonly heading = input.required<string>();
}
