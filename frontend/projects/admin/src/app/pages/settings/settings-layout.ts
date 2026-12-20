import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

@Component({
  selector: 'spa-settings-layout',
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  template: `
    <h1 class="text-2xl font-semibold">Ajustes</h1>
    <nav class="mt-4 border-b border-ink/15" aria-label="Ajustes">
      <ul class="flex flex-wrap gap-x-1">
        @for (tab of tabs; track tab.path) {
          <li>
            <a
              [routerLink]="tab.path"
              routerLinkActive="border-primary! text-primary"
              ariaCurrentWhenActive="page"
              class="flex min-h-11 items-center border-b-2 border-transparent px-3 font-medium"
              >{{ tab.label }}</a
            >
          </li>
        }
      </ul>
    </nav>
    <div class="mt-6"><router-outlet /></div>
  `,
})
export class SettingsLayout {
  protected readonly tabs = [
    { path: 'sitio', label: 'Sitio' },
    { path: 'textos', label: 'Textos' },
    { path: 'pedidos', label: 'Pedidos y pagos' },
  ];
}
