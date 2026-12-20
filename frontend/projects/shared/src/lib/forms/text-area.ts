import { Component, computed, input } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { controlError } from './form-errors';

let nextId = 0;

/** Texto de varias líneas, con la misma etiqueta, ayuda y error que los demás campos. */
@Component({
  selector: 'sps-text-area',
  imports: [ReactiveFormsModule],
  host: { class: 'block' },
  template: `
    <label [for]="id" class="field-label">
      {{ label() }}
      @if (optional()) {
        <span class="font-normal text-ink-muted">(opcional)</span>
      }
    </label>
    <textarea
      [id]="id"
      class="input"
      [rows]="rows()"
      [formControl]="control()"
      [attr.aria-invalid]="error() ? 'true' : null"
      [attr.aria-describedby]="error() || hint() ? id + '-help' : null"
    ></textarea>
    @if (error(); as message) {
      <p [id]="id + '-help'" class="field-error">{{ message }}</p>
    } @else if (hint()) {
      <p [id]="id + '-help'" class="field-hint">{{ hint() }}</p>
    }
  `,
})
export class TextArea {
  readonly control = input.required<FormControl<string>>();
  readonly label = input.required<string>();
  readonly hint = input('');
  readonly optional = input(false);
  readonly rows = input(4);

  protected readonly id = `sps-area-${nextId++}`;
  protected readonly error = controlError(
    computed(() => this.control()),
    computed(() => 'El formato no es válido.'),
  );
}
