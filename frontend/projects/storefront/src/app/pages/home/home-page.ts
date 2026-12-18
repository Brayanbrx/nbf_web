import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Meta, Title } from '@angular/platform-browser';
import { catchError, map, of } from 'rxjs';
import { SystemStatusService } from 'shared';

type ApiState = 'checking' | 'up' | 'down';

/**
 * Portada técnica de F1: valida SSR, metadatos en el HTML inicial, llamada a la API por la red
 * interna y estilos con los tokens de marca. El diseño definitivo de la portada es de F5.
 */
@Component({
  selector: 'sp-home-page',
  templateUrl: './home-page.html',
})
export class HomePage {
  private readonly status = inject(SystemStatusService);

  protected readonly apiState = toSignal(
    this.status.health().pipe(
      map((h): ApiState => (h.status === 'UP' ? 'up' : 'down')),
      catchError(() => of<ApiState>('down')),
    ),
    { initialValue: 'checking' as ApiState },
  );

  protected readonly apiLabel = computed(() => {
    switch (this.apiState()) {
      case 'up':
        return 'Operativo';
      case 'down':
        return 'No disponible';
      default:
        return 'Comprobando…';
    }
  });

  constructor() {
    inject(Title).setTitle('Salud Plena Bolivia | Suplementos y bienestar');
    inject(Meta).updateTag({
      name: 'description',
      content:
        'Salud Plena Bolivia reúne marcas de suplementos, cuidado personal y bienestar. Compra fácil por WhatsApp.',
    });
  }
}
