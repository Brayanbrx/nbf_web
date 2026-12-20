import { Component, computed, input, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { controlError } from './form-errors';

let nextId = 0;

/** Campo de texto con etiqueta, ayuda y error asociados para lectores de pantalla. */
@Component({
  selector: 'sps-text-field',
  imports: [ReactiveFormsModule],
  host: { class: 'block' },
  template: `
    <label [for]="id" class="field-label">
      {{ label() }}
      @if (optional()) {
        <span class="font-normal text-ink-muted">(opcional)</span>
      }
    </label>
    <div class="relative">
      <input
        [id]="id"
        class="input"
        [class.pr-24]="type() === 'password'"
        [type]="revealed() ? 'text' : type()"
        [formControl]="control()"
        [attr.autocomplete]="autocomplete()"
        [attr.autocapitalize]="type() === 'text' ? null : 'none'"
        [attr.spellcheck]="type() === 'text' ? null : 'false'"
        [attr.aria-invalid]="error() ? 'true' : null"
        [attr.aria-describedby]="error() || hint() ? id + '-help' : null"
      />
      @if (type() === 'password') {
        <button
          type="button"
          class="absolute inset-y-0 right-0 rounded-brand px-3 text-sm font-medium text-primary hover:text-primary-strong"
          [attr.aria-pressed]="revealed()"
          [attr.aria-label]="'Mostrar: ' + label()"
          (click)="revealed.set(!revealed())"
        >
          {{ revealed() ? 'Ocultar' : 'Mostrar' }}
        </button>
      }
    </div>
    @if (error(); as message) {
      <p [id]="id + '-help'" class="field-error">{{ message }}</p>
    } @else if (hint()) {
      <p [id]="id + '-help'" class="field-hint">{{ hint() }}</p>
    }
  `,
})
export class TextField {
  readonly control = input.required<FormControl<string>>();
  readonly label = input.required<string>();
  readonly type = input<'text' | 'email' | 'password' | 'tel'>('text');
  readonly autocomplete = input('off');
  readonly hint = input('');
  readonly optional = input(false);
  readonly patternError = input('El formato no es válido.');

  protected readonly id = `sps-text-${nextId++}`;
  protected readonly revealed = signal(false);
  protected readonly error = controlError(
    computed(() => this.control()),
    computed(() => this.patternError()),
  );
}
