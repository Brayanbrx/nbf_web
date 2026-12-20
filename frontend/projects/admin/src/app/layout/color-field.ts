import { Component, computed, input } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { controlError } from 'shared';

let nextId = 0;

/** Color en hexadecimal, escrito a mano o con el selector del sistema. */
@Component({
  selector: 'spa-color-field',
  imports: [ReactiveFormsModule],
  host: { class: 'block' },
  template: `
    <label [for]="id" class="field-label">{{ label() }}</label>
    <div class="flex gap-2">
      <input
        type="color"
        class="h-11 w-14 shrink-0 cursor-pointer rounded-brand border border-ink/50 bg-surface p-1"
        [attr.aria-label]="'Selector: ' + label()"
        [formControl]="control()"
      />
      <input
        [id]="id"
        class="input font-mono"
        maxlength="7"
        autocomplete="off"
        spellcheck="false"
        [formControl]="control()"
        [attr.aria-invalid]="error() ? 'true' : null"
        [attr.aria-describedby]="error() || hint() ? id + '-help' : null"
      />
    </div>
    @if (error(); as message) {
      <p [id]="id + '-help'" class="field-error">{{ message }}</p>
    } @else if (hint()) {
      <p [id]="id + '-help'" class="field-hint">{{ hint() }}</p>
    }
  `,
})
export class ColorField {
  readonly control = input.required<FormControl<string>>();
  readonly label = input.required<string>();
  readonly hint = input('');

  protected readonly id = `spa-color-${nextId++}`;
  protected readonly error = controlError(
    computed(() => this.control()),
    computed(() => 'Escribe un color como #1A2B3C.'),
  );
}
