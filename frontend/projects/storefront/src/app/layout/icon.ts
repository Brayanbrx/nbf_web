import { Component, computed, input } from '@angular/core';

/** Trazos propios sobre una cuadrícula de 24. Los de objetivos se llaman como en la API. */
const PATHS: Record<string, string> = {
  SEARCH: 'M10.5 4a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zM15.5 15.5l5 5',
  ACCOUNT: 'M12 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM4.5 20.5c.6-3.6 3.6-5.5 7.5-5.5s6.9 1.9 7.5 5.5',
  CART: 'M3 4h2.3l2.4 11.5h9.8L20 7.5H6M9.5 20h.01M16.5 20h.01',
  MENU: 'M4 7h16M4 12h16M4 17h16',
  GENERAL:
    'M12 21v-9M12 12c0-4.5 3-7.5 8.5-7.5 0 5-3 7.5-8.5 7.5zM12 15.5c0-3-2.7-5-7.5-5 0 3.5 2.7 5 7.5 5z',
  ENERGY: 'M13.5 3 5 14h6l-.5 7L19 10h-6z',
  DIGESTION:
    'M9 3v4.5C9 11 5 11 5 16a5 5 0 0 0 5 5c5.5 0 9-4 9-8.5A4.5 4.5 0 0 0 14.5 8c-1.5 0-2-1-2-2.5V3',
  SLEEP: 'M20 14.2A8.3 8.3 0 1 1 9.8 4 6.6 6.6 0 0 0 20 14.2z',
  SKIN: 'M12 3.5s6.5 6.6 6.5 11a6.5 6.5 0 0 1-13 0c0-4.4 6.5-11 6.5-11zM9 15a3 3 0 0 0 3 3',
  IMMUNITY: 'M12 3 5 5.8V11c0 4.8 2.8 8 7 10 4.2-2 7-5.2 7-10V5.8zM12 8.5v6M9 11.5h6',
  JOINTS: 'M8 3v4a4 4 0 0 0 8 0V3M8 21v-4a4 4 0 0 1 8 0v4M4 12h2.5M17.5 12H20',
  HEART: 'M12 20s-8-4.7-8-10.4A4.4 4.4 0 0 1 12 7a4.4 4.4 0 0 1 8 2.6C20 15.3 12 20 12 20z',
  MIND: 'M9 17.5a7 7 0 1 1 6 0V20H9zM12 17v-4.5M9.8 10.5l2.2 2 2.2-2',
  WEIGHT: 'M4.5 4.5h15v15h-15zM8 10.5a5.6 5.6 0 0 1 8 0L14 13h-4z',
};

/** Adorno: el texto que lo acompaña dice lo mismo. */
@Component({
  selector: 'sp-icon',
  host: { class: 'inline-block shrink-0', 'aria-hidden': 'true' },
  template: `
    <svg
      viewBox="0 0 24 24"
      class="size-full"
      fill="none"
      stroke="currentColor"
      stroke-width="1.75"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <path [attr.d]="path()" />
    </svg>
  `,
})
export class Icon {
  readonly name = input.required<string>();
  protected readonly path = computed(() => PATHS[this.name()] ?? PATHS['GENERAL']);
}
