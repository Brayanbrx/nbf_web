import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { StoreFooter } from './store-footer';
import { StoreHeader } from './store-header';

@Component({
  selector: 'sp-store-layout',
  imports: [RouterOutlet, StoreFooter, StoreHeader],
  host: { class: 'flex min-h-dvh flex-col' },
  template: `
    <button type="button" class="skip-link btn btn-primary" (click)="content.focus()">
      Saltar al contenido
    </button>
    <sp-store-header />
    <main #content tabindex="-1" class="flex-1 outline-none">
      <router-outlet />
    </main>
    <sp-store-footer />
  `,
})
export class StoreLayout {}
