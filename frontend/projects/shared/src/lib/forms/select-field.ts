import { Component, computed, input } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { controlError } from './form-errors';

export interface SelectOption {
  value: string;
  label: string;
}

let nextId = 0;

@Component({
  selector: 'sps-select-field',
  imports: [ReactiveFormsModule],
  host: { class: 'block' },
  template: `
    <label [for]="id" class="field-label">{{ label() }}</label>
    <select
      [id]="id"
      class="input"
      [formControl]="control()"
      [attr.aria-invalid]="error() ? 'true' : null"
      [attr.aria-describedby]="error() || hint() ? id + '-help' : null"
    >
      <option value="" disabled>Elige una opción</option>
      @for (option of options(); track option.value) {
        <option [value]="option.value">{{ option.label }}</option>
      }
    </select>
    @if (error(); as message) {
      <p [id]="id + '-help'" class="field-error">{{ message }}</p>
    } @else if (hint()) {
      <p [id]="id + '-help'" class="field-hint">{{ hint() }}</p>
    }
  `,
})
export class SelectField {
  readonly control = input.required<FormControl<string>>();
  readonly label = input.required<string>();
  readonly options = input.required<SelectOption[]>();
  readonly hint = input('');

  protected readonly id = `sps-select-${nextId++}`;
  protected readonly error = controlError(
    computed(() => this.control()),
    computed(() => 'Elige una opción válida.'),
  );
}
