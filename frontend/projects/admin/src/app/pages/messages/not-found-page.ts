import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'spa-not-found-page',
  imports: [RouterLink],
  template: `
    <h1 class="text-2xl font-semibold">No encontramos esta página</h1>
    <a routerLink="/" class="btn-link mt-2">Volver al inicio</a>
  `,
})
export class NotFoundPage {}
